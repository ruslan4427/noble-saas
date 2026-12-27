import { supabaseAdmin as db } from '@/lib/supabase-server'
import { localToUtcMs, toMinutes } from '@/lib/slots'
import { logger } from '@/lib/logger'
import { visitDate, SITE } from '@/lib/email-templates'
import { toAmPm } from '@/lib/time'
import { sendClientCancelled, sendOwnerCancelled, sendClientRescheduled, sendOwnerRescheduled } from '@/lib/email'
import { sendSMS, smsCancellation, smsReschedule, SMS_ENABLED } from '@/lib/sms'
import { deleteLookForBooking } from '@/lib/ai-looks/service'
import { bookingIdForToken, canChange, clampWindow, extendLinks, issueLink, manageUrl } from '@/lib/booking/manage-token'
import { moveBooking } from '@/lib/booking/move'
import { pushOwner } from '@/lib/owner/push'

// Spec 005: what the client's manage page shows and does. All writes use the service role, only after
// the token resolved to a booking. State changes are conditional on the booking still being active.

export interface ManageView {
  salon: { name: string; slug: string; phone: string | null; address: string | null }
  barber: string
  service: string
  date: string
  time: string
  duration_min: number
  price_cents: number
  status: string
  active: boolean
  can_change: boolean
  window_hours: number
  client_first_name: string
  /** for the reschedule picker (/api/availability); both are public on the salon page anyway */
  org_id: string
  master_id: string
  /** salon timezone: the reschedule strip starts at the salon's today */
  tz: string
  changes_close_at: string
  /** the visit has started (or passed): no changes at all, only "call the salon" */
  started: boolean
}

interface Row { id: string; org_id: string; master_id: string; client_name: string; client_phone: string | null; client_email: string | null; service_name: string; price_cents: number | null; date: string; time_slot: string; start_time: string | null; duration_min: number | null; status: string }
interface Org { name: string; slug: string; phone: string | null; address: string | null; timezone: string | null; owner_id: string; cancel_window_hours: number }
export interface Managed { view: ManageView; row: Row; org: Org; tz: string }

const ACTIVE = ['confirmed', 'pending']

export async function loadManaged(token: string, nowMs = Date.now()): Promise<Managed | null> {
  const id = await bookingIdForToken(token, nowMs)
  if (!id) return null
  return loadManagedById(id, nowMs)
}

/** Same view by booking id. Callers must have checked access first (token, or the client app's verified phone). */
export async function loadManagedById(id: string, nowMs = Date.now()): Promise<Managed | null> {
  const { data: row } = await db.from('bookings')
    .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot, start_time, duration_min, status')
    .eq('id', id).maybeSingle<Row>()
  if (!row) return null
  const [{ data: org, error }, { data: master }] = await Promise.all([
    db.from('organizations').select('name, slug, phone, address, timezone, owner_id, cancel_window_hours').eq('id', row.org_id).maybeSingle<Org>(),
    db.from('staff').select('name').eq('id', row.master_id).maybeSingle<{ name: string }>(),
  ])
  if (error || !org) return null // column missing → feature off
  const tz = org.timezone || 'America/New_York'
  const time = String(row.time_slot).slice(0, 5)
  const startMs = row.start_time ? Date.parse(row.start_time) : localToUtcMs(row.date, toMinutes(time), tz)
  const window = clampWindow(org.cancel_window_hours)
  const active = ACTIVE.includes(row.status)
  return {
    row, org, tz,
    view: {
      salon: { name: org.name, slug: org.slug, phone: org.phone, address: org.address },
      barber: master?.name ?? '', service: row.service_name, date: row.date, time,
      duration_min: row.duration_min ?? 30, price_cents: row.price_cents ?? 0, status: row.status,
      active, can_change: active && canChange(startMs, window, nowMs), window_hours: window,
      client_first_name: (row.client_name || '').trim().split(/\s+/)[0] ?? '',
      org_id: row.org_id, master_id: row.master_id, tz,
      changes_close_at: new Date(startMs - window * 3_600_000).toISOString(),
      started: nowMs > startMs,
    },
  }
}

export type ActionResult = { ok: true; notify: () => Promise<void> } | { ok: false; status: number; code: string; error: string }

async function ownerEmail(ownerId: string): Promise<string | null> {
  try {
    const { data } = await db.auth.admin.getUserById(ownerId)
    return data?.user?.email ?? null
  } catch (err) { logger.warn({ event: 'manage_owner_lookup_failed', err: String(err) }); return null }
}
async function smsAllowed(orgId: string, phone: string | null): Promise<boolean> {
  if (!SMS_ENABLED || !phone) return false
  const { data } = await db.from('sms_consent').select('consented').eq('org_id', orgId).eq('phone', phone).maybeSingle()
  return !!data?.consented
}
const safe = (event: string, id: string) => (err: unknown) => logger.error({ event, bookingId: id, err })

export async function cancelByClient(m: Managed): Promise<ActionResult> {
  const { data, error } = await db.from('bookings').update({ status: 'cancelled' })
    .eq('id', m.row.id).in('status', ACTIVE).select('id')
  if (error) { logger.error({ event: 'client_cancel_failed', bookingId: m.row.id, err: error }); return { ok: false, status: 500, code: 'SERVER_ERROR', error: 'Could not cancel. Please try again.' } }
  if (!data?.length) return { ok: false, status: 409, code: 'NOT_ACTIVE', error: 'This booking is no longer active.' }
  logger.info({ event: 'booking_cancelled_by_client', bookingId: m.row.id, orgId: m.row.org_id })
  // The client's AI look goes with the booking (the AI cleanup cron would also remove it within 15 min).
  await deleteLookForBooking(m.row.id).catch(safe('client_cancel_look_delete_failed', m.row.id))

  const r = m.row, v = m.view
  const visit = { salonName: m.org.name, masterName: v.barber, serviceName: r.service_name, date: visitDate(r.date), time: v.time, address: m.org.address }
  return { ok: true, notify: async () => {
    const owner = await ownerEmail(m.org.owner_id)
    if (owner) await sendOwnerCancelled({ ...visit, to: owner, clientName: r.client_name, clientPhone: r.client_phone || '—' }).catch(safe('client_cancel_owner_email_failed', r.id))
    await pushOwner('cancel', { bookingId: r.id, orgId: r.org_id, clientName: r.client_name, serviceName: r.service_name, date: visit.date, time: v.time, masterName: v.barber })
    if (r.client_email) await sendClientCancelled({ ...visit, to: r.client_email, clientName: r.client_name, by: 'client', bookUrl: `${SITE}/salon/${m.org.slug}` }).catch(safe('client_cancel_email_failed', r.id))
    if (await smsAllowed(r.org_id, r.client_phone)) {
      await sendSMS(r.client_phone!, smsCancellation({ clientName: r.client_name, salonName: m.org.name, masterName: v.barber, serviceName: r.service_name, date: r.date, time: v.time, timezone: m.tz }))
        .catch(safe('client_cancel_sms_failed', r.id))
    }
  } }
}

/** `token` = the link the client used; null from the client app (a fresh link is issued for the messages). */
export async function rescheduleByClient(m: Managed, token: string | null, date: string, time: string): Promise<ActionResult> {
  const moved = await moveBooking({ bookingId: m.row.id, newDate: date, newTime: time, asClient: true })
  if (!moved.ok) return moved
  await extendLinks(m.row.id, date, moved.tz)
  const link = token ? manageUrl(token) : await issueLink(m.row.id, date, moved.tz).catch(() => null)

  const r = m.row, v = m.view
  const was = `${visitDate(moved.old.date)} at ${toAmPm(moved.old.time)}`
  const visit = { salonName: m.org.name, masterName: v.barber, serviceName: r.service_name, date: visitDate(date), time, address: m.org.address }
  return { ok: true, notify: async () => {
    const owner = await ownerEmail(m.org.owner_id)
    if (owner) await sendOwnerRescheduled({ ...visit, to: owner, clientName: r.client_name, clientPhone: r.client_phone || '—', was, by: 'client' }).catch(safe('client_move_owner_email_failed', r.id))
    await pushOwner('move', { bookingId: r.id, orgId: r.org_id, clientName: r.client_name, serviceName: r.service_name, date: visit.date, time, masterName: v.barber })
    if (r.client_email) await sendClientRescheduled({ ...visit, to: r.client_email, clientName: r.client_name, was, by: 'client', manageUrl: link }).catch(safe('client_move_email_failed', r.id))
    if (await smsAllowed(r.org_id, r.client_phone)) {
      await sendSMS(r.client_phone!, smsReschedule({ clientName: r.client_name, salonName: m.org.name, masterName: v.barber, serviceName: r.service_name, date, time, timezone: m.tz, oldDate: moved.old.date, oldTime: moved.old.time, manageUrl: link }))
        .catch(safe('client_move_sms_failed', r.id))
    }
  } }
}
