// Spec 007 · 2d: owner account deletion (open-questions.md §5, Ruslan's decision: the salon is switched off at
// once, the data is deleted after 30 days).
//   At once: Stripe subscription cancelled; booking page offline (slug moved aside, barbers and services off);
//   future bookings cancelled with the usual "the salon cancelled" message; push devices removed; sign-in blocked.
//   After 30 days (purgeDeletedSalons, behind OWNER_PURGE_ENABLED): bookings, staff, services, hours, time off,
//   photos, AI looks, the salon row and the login are deleted for good. Billing events are kept (tax records).
import type { User } from '@supabase/supabase-js'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { getStripe } from '@/lib/stripe'
import { cancelByOwner, ACTIVE } from '@/lib/booking/owner'
import { deleteLookForBooking } from '@/lib/ai-looks/service'
import { WORKS_BUCKET } from '@/lib/ai-looks/works'
import { missingTable } from '@/lib/owner/auth'
import { logger } from '@/lib/logger'

export const PURGE_DAYS = 30
const BAN = '876000h' // ~100 years: no sign-in until the purge deletes the login
const missingColumn = (e: { code?: string } | null | undefined) => e?.code === '42703' || e?.code === 'PGRST204'

export type DeleteResult =
  | { ok: true; purge_after: string | null; notify: () => Promise<void> }
  | { ok: false; status: number; code: string; error: string }
const fail = (status: number, code: string, error: string) => ({ ok: false as const, status, code, error })

export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()

export async function requestOwnerDeletion(user: User, orgId: string | null, confirmName: string, nowMs = Date.now()): Promise<DeleteResult> {
  if (!orgId) {
    // no salon: nothing to keep, the login goes now
    const { error } = await db.auth.admin.deleteUser(user.id)
    if (error) { logger.error({ event: 'owner_delete_user_failed', userId: user.id, err: error }); return fail(503, 'TRY_AGAIN', 'Could not delete the account. Please try again.') }
    logger.info({ event: 'owner_account_deleted_no_salon', userId: user.id })
    return { ok: true, purge_after: null, notify: async () => {} }
  }

  const { data: org, error } = await db.from('organizations')
    .select('id, name, slug, timezone, stripe_subscription_id, deleted_at').eq('id', orgId).maybeSingle()
  if (missingColumn(error)) return fail(503, 'UNAVAILABLE', 'Account deletion is not available in the app yet. Please write to support.')
  if (error || !org) return fail(503, 'TRY_AGAIN', 'Could not delete the account. Please try again.')
  if (org.deleted_at) return fail(409, 'ALREADY_DELETED', 'This salon is already being deleted.')
  if (!sameName(confirmName, org.name)) return fail(400, 'CONFIRM_MISMATCH', 'Type the salon name exactly to confirm.')

  // 1. Stop billing first: if Stripe fails, nothing else changes and the owner can try again.
  if (org.stripe_subscription_id) {
    try {
      await getStripe().subscriptions.cancel(org.stripe_subscription_id)
    } catch (err) {
      const e = err as { code?: string; message?: string }
      const gone = e.code === 'resource_missing' || /canceled|cancelled/i.test(e.message ?? '')
      if (!gone) { logger.error({ event: 'owner_delete_stripe_failed', orgId, err }); return fail(503, 'TRY_AGAIN', 'Could not cancel the subscription. Please try again.') }
    }
  }

  // 2. Booking page offline: the slug is moved aside (kept for a restore), barbers and services off.
  const purgeAfter = new Date(nowMs + PURGE_DAYS * 86_400_000).toISOString()
  const up = await db.from('organizations').update({
    deleted_at: new Date(nowMs).toISOString(), purge_after: purgeAfter, deleted_slug: org.slug,
    slug: `deleted-${org.id.slice(0, 8)}-${nowMs.toString(36)}`, sub_status: 'canceled',
  }).eq('id', orgId)
  if (up.error) { logger.error({ event: 'owner_delete_mark_failed', orgId, err: up.error }); return fail(503, 'TRY_AGAIN', 'Could not delete the account. Please try again.') }
  await Promise.all([
    db.from('staff').update({ is_active: false }).eq('org_id', orgId),
    db.from('services').update({ is_active: false }).eq('org_id', orgId),
  ])

  // 3. Future bookings: cancelled, clients told as when the salon cancels.
  const today = new Date(nowMs).toLocaleDateString('en-CA', { timeZone: org.timezone || 'America/New_York' })
  const { data: future } = await db.from('bookings').select('id').eq('org_id', orgId).gte('date', today).in('status', ACTIVE).limit(500)
  const notifies: (() => Promise<void>)[] = []
  for (const b of (future ?? []) as { id: string }[]) {
    const r = await cancelByOwner(orgId, b.id, true)
    if (r.ok) notifies.push(r.notify)
  }

  // 4. No more pushes, no more sign-in.
  const dev = await db.from('owner_devices').delete().eq('user_id', user.id)
  if (dev.error && !missingTable(dev.error)) logger.warn({ event: 'owner_delete_devices_failed', userId: user.id, err: dev.error })
  const ban = await db.auth.admin.updateUserById(user.id, { ban_duration: BAN })
  if (ban.error) logger.error({ event: 'owner_delete_ban_failed', userId: user.id, err: ban.error })

  logger.info({ event: 'owner_account_deleted', orgId, userId: user.id, cancelledBookings: notifies.length, purgeAfter })
  return { ok: true, purge_after: purgeAfter, notify: async () => { for (const n of notifies) await n() } }
}

// ── After 30 days ───────────────────────────────────────────────────────────────────────────────────────
/** Tables with org_id, deleted in this order (children first). Missing tables are skipped. */
export const PURGE_TABLES = [
  'staff_schedule', 'calendar_blocks', 'vacation_blocks', 'sms_consent', 'client_favorites', 'ai_usage',
  'onboarding_progress', 'owner_devices', 'salon_works', 'bookings', 'services', 'staff',
] as const

export type PurgeResult = { skipped: 'disabled' | 'no_sql' } | { purged: number; failed: number }

export async function purgeDeletedSalons(nowMs = Date.now(), limit = 5): Promise<PurgeResult> {
  if (process.env.OWNER_PURGE_ENABLED !== 'true') return { skipped: 'disabled' }
  const { data, error } = await db.from('organizations').select('id, owner_id')
    .not('deleted_at', 'is', null).lt('purge_after', new Date(nowMs).toISOString()).limit(limit)
  if (missingColumn(error)) return { skipped: 'no_sql' }
  if (error) throw error
  let purged = 0, failed = 0
  for (const org of (data ?? []) as { id: string; owner_id: string }[]) {
    try { await purgeOne(org); purged++ } catch (err) { failed++; logger.error({ event: 'owner_purge_failed', orgId: org.id, err }) }
  }
  return { purged, failed }
}

async function must(p: PromiseLike<{ error: { code?: string; message?: string } | null }>, what: string) {
  const { error } = await p
  if (error && !missingTable(error)) throw new Error(`${what}: ${error.message ?? error.code}`)
}

async function purgeOne(org: { id: string; owner_id: string }) {
  // photos and AI looks first (storage files are not removed by row deletes)
  const { data: bookings } = await db.from('bookings').select('id').eq('org_id', org.id)
  const ids = ((bookings ?? []) as { id: string }[]).map((b) => b.id)
  for (let i = 0; i < ids.length; i += 200) await must(db.from('booking_links').delete().in('booking_id', ids.slice(i, i + 200)), 'booking_links')
  const { data: looks } = await db.from('ai_looks').select('booking_id').eq('org_id', org.id)
  for (const l of (looks ?? []) as { booking_id: string }[]) await deleteLookForBooking(l.booking_id)
  const { data: works } = await db.from('salon_works').select('storage_path').eq('org_id', org.id)
  const paths = ((works ?? []) as { storage_path: string }[]).map((w) => w.storage_path)
  if (paths.length) await db.storage.from(WORKS_BUCKET).remove(paths)
  const { data: staff } = await db.from('staff').select('id').eq('org_id', org.id)
  const avatarFiles: string[] = []
  for (const [dir, id] of [['managers', org.id], ...((staff ?? []) as { id: string }[]).map((s) => ['staff', s.id])] as [string, string][]) {
    const { data: files } = await db.storage.from('avatars').list(dir, { search: id, limit: 20 })
    for (const f of (files ?? []) as { name: string }[]) if (f.name.startsWith(id)) avatarFiles.push(`${dir}/${f.name}`)
  }
  if (avatarFiles.length) await db.storage.from('avatars').remove(avatarFiles)

  for (const t of PURGE_TABLES) await must(db.from(t).delete().eq('org_id', org.id), t)
  await must(db.from('organizations').delete().eq('id', org.id), 'organizations')
  const u = await db.auth.admin.deleteUser(org.owner_id)
  if (u.error && !/not found/i.test(u.error.message)) throw new Error(`auth user: ${u.error.message}`)
  logger.info({ event: 'owner_purged', orgId: org.id, bookings: ids.length })
}
