// Spec 003 · server-side data access for the AI consultant. Service role only.
// Photos never pass through here except as the generated draft (bucket ai-drafts, ≤24h) and, only when
// the client shares the look with the salon, their current photo next to it (addendum A4, privacy.md).
import { randomUUID } from 'crypto'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { limitKey } from '@/lib/rate-limit'
import { AI_CONSENT_VERSION, AI_LIMITS, AI_TEST_LIMITS, aiFeatureOn, globalBudgetUsd, orgAiOn, subscriptionAllows, testSalon, unlimitedSalon } from './config'
import type { StoredCutCard } from './types'

export type CatalogDefault = 'men' | 'women' | 'ask'
import { readComment, stripJpegMetadata, withComment } from './jpeg'

export const DEVICE_COOKIE = 'nb_ai_dev'
const DRAFTS = 'ai-drafts'
const LOOKS = 'ai-looks'

export type Unavailable = 'feature_off' | 'not_found' | 'salon_off' | 'plan' | 'salon_cap' | 'budget'

export interface AiOrg { id: string; name: string; tries: number; cards: string[] | null; /** test salon (AI_UNLIMITED_SLUGS) */ unlimited?: boolean
  /** Friends test salon (AI_TEST_SLUGS until AI_TEST_UNTIL, addendum-women §5). */ test?: boolean
  /** Which catalogue opens first (addendum-women §1). */ catalog?: CatalogDefault }

/** organizations.ai_catalog_default (women_test_mode.sql). Before the SQL runs: men, or ask for the test salon. */
export async function catalogDefault(orgId: string, test = false): Promise<CatalogDefault> {
  const { data, error } = await db.from('organizations').select('ai_catalog_default').eq('id', orgId).maybeSingle()
  const v = !error && data ? (data as { ai_catalog_default?: string }).ai_catalog_default : null
  return v === 'men' || v === 'women' || v === 'ask' ? v : test ? 'ask' : 'men'
}

/** Barber settings (addendum A3). Columns come from ai_looks_settings.sql; before it runs → defaults. */
export interface AiPrefs { tries: number; cards: string[] | null; ready: boolean }
export async function orgPrefs(orgId: string): Promise<AiPrefs> {
  const { data, error } = await db.from('organizations').select('ai_tries_per_client, ai_card_ids').eq('id', orgId).maybeSingle()
  if (error || !data) return { tries: AI_LIMITS.triesPerClient, cards: null, ready: false }
  const t = Number(data.ai_tries_per_client)
  return { tries: Number.isInteger(t) && t >= 1 && t <= AI_LIMITS.triesPerClient ? t : AI_LIMITS.triesPerClient,
    cards: Array.isArray(data.ai_card_ids) && data.ai_card_ids.length ? data.ai_card_ids as string[] : null, ready: true }
}

export async function setOrgPrefs(orgId: string, p: { tries?: number; cards?: string[] | null; catalog?: CatalogDefault }): Promise<'ok' | 'no_sql' | 'failed'> {
  const patch: Record<string, unknown> = {}
  if (p.catalog !== undefined) patch.ai_catalog_default = p.catalog
  if (p.tries !== undefined) patch.ai_tries_per_client = p.tries
  if (p.cards !== undefined) patch.ai_card_ids = p.cards
  if (!Object.keys(patch).length) return 'ok'
  const { error } = await db.from('organizations').update(patch).eq('id', orgId)
  if (!error) return 'ok'
  return error.code === '42703' || /column/i.test(error.message ?? '') ? 'no_sql' : 'failed'
}
export interface AiSession { id: string; org_id: string; device_hash: string; ip_hash: string; tries_used: number; created_at: string; expires_at: string }

const monthStart = (d = new Date()) => `${d.toISOString().slice(0, 7)}-01`
export const deviceHash = (cookie: string) => limitKey('ai:dev', cookie)
export const ipHash = (ip: string) => limitKey('ai:ip', ip)

/** Is the consultant available for this salon right now? Fails closed (any error → unavailable). */
export async function availability(by: { slug: string } | { id: string }, env = process.env): Promise<{ ok: true; org: AiOrg } | { ok: false; reason: Unavailable }> {
  if (!aiFeatureOn(env)) return { ok: false, reason: 'feature_off' }
  const q = db.from('organizations')
    .select('id, name, slug, sub_status, trial_ends_at, ai_looks_enabled, ai_terms_version, ai_terms_accepted_at')
  const { data: org, error } = await ('slug' in by ? q.eq('slug', by.slug) : q.eq('id', by.id)).maybeSingle()
  if (error || !org) return { ok: false, reason: 'not_found' }
  if (!orgAiOn(org)) return { ok: false, reason: 'salon_off' }
  if (!subscriptionAllows(org)) return { ok: false, reason: 'plan' }
  const unlimited = unlimitedSalon(org.slug, env)
  const test = !unlimited && testSalon(org.slug, env)
  const caps = await capsLeft(org.id, env, unlimited, test)
  if (!caps.ok) return { ok: false, reason: caps.reason }
  const [prefs, catalog] = await Promise.all([orgPrefs(org.id), catalogDefault(org.id, test)])
  return { ok: true, org: { id: org.id, name: org.name, tries: test ? AI_TEST_LIMITS.triesPerDevice : prefs.tries, cards: prefs.cards, unlimited, test, catalog } }
}

/** Salon monthly cap and the global Noble budget (P2). */
export async function capsLeft(orgId: string, env = process.env, unlimited = false, test = false): Promise<{ ok: true } | { ok: false; reason: 'salon_cap' | 'budget' }> {
  const month = monthStart()
  const { data, error } = await db.from('ai_usage').select('org_id, generations, cost_cents').eq('month', month)
  if (error) return { ok: false, reason: 'budget' }
  const rows = (data ?? []) as { org_id: string; generations: number; cost_cents: number }[]
  const mine = rows.find((r) => r.org_id === orgId)
  if (!unlimited && (mine?.generations ?? 0) >= AI_LIMITS.perSalonPerMonth) return { ok: false, reason: 'salon_cap' }
  // Friends test: all images (front, retries, side views) counted by cost, capped at AI_TEST_LIMITS.images.
  if (test && testImagesUsed(Number(mine?.cost_cents ?? 0)) >= AI_TEST_LIMITS.images) return { ok: false, reason: 'salon_cap' }
  const spentUsd = rows.reduce((s, r) => s + Number(r.cost_cents || 0), 0) / 100
  if (spentUsd + AI_LIMITS.estCostPerImageUsd > globalBudgetUsd(env)) return { ok: false, reason: 'budget' }
  return { ok: true }
}

export const testImagesUsed = (costCents: number) => Math.floor(costCents / (AI_LIMITS.estCostPerImageUsd * 100) + 1e-9)

export async function createSession(org: AiOrg, device: string, ip: string): Promise<AiSession | null> {
  const row = { org_id: org.id, device_hash: deviceHash(device), ip_hash: ipHash(ip), consent_version: AI_CONSENT_VERSION,
    expires_at: new Date(Date.now() + AI_LIMITS.sessionTtlMinutes * 60_000).toISOString() }
  const { data, error } = await db.from('ai_sessions').insert(row).select('*').single()
  if (error || !data) return null
  await db.from('ai_consents').insert({ session_id: data.id, org_id: org.id, kind: 'process', version: AI_CONSENT_VERSION, ip_hash: row.ip_hash })
  return data as AiSession
}

/** Session must exist, be fresh, and belong to this device cookie. */
export async function getSession(id: string, device: string | undefined): Promise<AiSession | null> {
  if (!device) return null
  const { data } = await db.from('ai_sessions').select('*').eq('id', id).maybeSingle()
  if (!data || data.device_hash !== deviceHash(device) || new Date(data.expires_at) < new Date()) return null
  return data as AiSession
}

/** Tries used by this device / IP in the last 24h, across sessions (so a new session doesn't reset). */
export async function triesToday(session: AiSession): Promise<{ device: number; ip: number }> {
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const [dev, ip] = await Promise.all([
    db.from('ai_sessions').select('tries_used').eq('device_hash', session.device_hash).gte('created_at', since),
    db.from('ai_sessions').select('tries_used').eq('ip_hash', session.ip_hash).gte('created_at', since),
  ])
  const sum = (r: { data: { tries_used: number }[] | null }) => (r.data ?? []).reduce((s, x) => s + (x.tries_used || 0), 0)
  return { device: sum(dev), ip: sum(ip) }
}

/** Shared networks (salon Wi-Fi) get more room than one device. */
export const IP_TRIES_PER_DAY = AI_LIMITS.triesPerDevicePerDay * 3

/** Reserve one try (optimistic: only if nobody else took it). Returns the new count or null. */
export async function reserveTry(session: AiSession, limit: number = AI_LIMITS.triesPerClient, unlimited = false, max: number = AI_LIMITS.triesPerClient): Promise<number | null> {
  const next = session.tries_used + 1
  if (!unlimited && next > Math.min(limit, max)) return null
  const { data } = await db.from('ai_sessions').update({ tries_used: next }).eq('id', session.id).eq('tries_used', session.tries_used).select('tries_used')
  return data && data.length ? next : null
}

/** Failed or blocked attempts don't count (spec states table). */
export async function refundTry(sessionId: string, reserved: number): Promise<void> {
  await db.from('ai_sessions').update({ tries_used: reserved - 1 }).eq('id', sessionId).eq('tries_used', reserved)
}

export async function recordUsage(orgId: string, costUsd: number): Promise<void> {
  const month = monthStart()
  const { data } = await db.from('ai_usage').select('generations, cost_cents').eq('org_id', orgId).eq('month', month).maybeSingle()
  await db.from('ai_usage').upsert({ org_id: orgId, month,
    generations: (data?.generations ?? 0) + 1, cost_cents: Number(data?.cost_cents ?? 0) + costUsd * 100 })
}

export async function saveDraft(sessionId: string, image: Buffer, card: StoredCutCard): Promise<string> {
  const id = randomUUID()
  const base = `${sessionId}/${id}`
  // The cut card rides inside the JPEG (the bucket accepts image/jpeg only; see jpeg.ts withComment).
  const tagged = withComment(image, JSON.stringify(card))
  if (!tagged) throw new Error('draft_not_jpeg')
  const up = await db.storage.from(DRAFTS).upload(`${base}.jpg`, tagged, { contentType: 'image/jpeg' })
  if (up.error) throw new Error('draft_upload_failed')
  return id
}

const sideKey = (sessionId: string, draftId: string) => `${sessionId}/${draftId}-side.jpg`

/** The front preview of a draft, for the side view (addendum A5). */
export async function draftImage(sessionId: string, draftId: string): Promise<Buffer | null> {
  const r = await db.storage.from(DRAFTS).download(`${sessionId}/${draftId}.jpg`)
  if (r.error || !r.data) return null
  const b = Buffer.from(await r.data.arrayBuffer())
  return stripJpegMetadata(b) ?? b
}

/** One side view per client session: the existing one for this draft, 'other' if used on another draft. */
export async function sideDraftState(sessionId: string, draftId: string): Promise<'none' | 'this' | 'other'> {
  const { data } = await db.storage.from(DRAFTS).list(sessionId, { limit: 100 })
  const sides = (data ?? []).map((f) => f.name).filter((n) => n.endsWith('-side.jpg'))
  if (sides.includes(`${draftId}-side.jpg`)) return 'this'
  return sides.length ? 'other' : 'none'
}

export async function saveSideDraft(sessionId: string, draftId: string, image: Buffer): Promise<void> {
  const up = await db.storage.from(DRAFTS).upload(sideKey(sessionId, draftId), image, { contentType: 'image/jpeg', upsert: false })
  if (up.error) throw new Error('side_upload_failed')
}

/** Files of a shared look sit next to each other: {org}/{booking}.jpg, -original.jpg, -side.jpg. */
export const lookFiles = (storagePath: string) => {
  const base = storagePath.replace(/\.jpg$/, '')
  return { look: storagePath, original: `${base}-original.jpg`, side: `${base}-side.jpg` }
}
const allLookFiles = (storagePath: string) => Object.values(lookFiles(storagePath))

/** Attach a draft to a booking made in this session (spec flow step 7). With `original` (the client's
 *  current photo, already stripped of metadata) the barber sees "now" next to "wants" (addendum A4). */
export async function attachDraft(session: AiSession, draftId: string, bookingId: string, original?: Buffer): Promise<'ok' | 'not_found' | 'forbidden' | 'exists' | 'failed'> {
  const { data: booking } = await db.from('bookings').select('id, org_id, date, status, created_at').eq('id', bookingId).maybeSingle()
  if (!booking) return 'not_found'
  if (booking.org_id !== session.org_id || booking.status === 'cancelled') return 'forbidden'
  if (booking.created_at && new Date(booking.created_at) < new Date(session.created_at)) return 'forbidden'

  const img = await db.storage.from(DRAFTS).download(`${session.id}/${draftId}.jpg`)
  if (img.error || !img.data) return 'not_found'
  const raw = Buffer.from(await img.data.arrayBuffer())
  const cardText = readComment(raw)
  let stored: StoredCutCard
  try { stored = JSON.parse(cardText ?? '') as StoredCutCard } catch { return 'not_found' }
  const clean = stripJpegMetadata(raw)
  if (!clean) return 'failed'

  const path = `${session.org_id}/${bookingId}.jpg`
  const up = await db.storage.from(LOOKS).upload(path, clean, { contentType: 'image/jpeg', upsert: false })
  if (up.error) return 'exists'
  const deleteAfter = addDays(booking.date, AI_LIMITS.keepAfterVisitDays)
  const ins = await db.from('ai_looks').insert({ org_id: session.org_id, booking_id: bookingId, storage_path: path,
    path_kind: stored.path, cut_card: stored, delete_after: deleteAfter })
  if (ins.error) { await db.storage.from(LOOKS).remove([path]); return ins.error.code === '23505' ? 'exists' : 'failed' }
  const files = lookFiles(path)
  if (original) await db.storage.from(LOOKS).upload(files.original, original, { contentType: 'image/jpeg', upsert: true })
  const side = await db.storage.from(DRAFTS).download(sideKey(session.id, draftId))
  if (!side.error && side.data) await db.storage.from(LOOKS).upload(files.side, Buffer.from(await side.data.arrayBuffer()), { contentType: 'image/jpeg', upsert: true })
  await db.from('ai_consents').insert({ session_id: session.id, org_id: session.org_id, kind: 'share', version: AI_CONSENT_VERSION, ip_hash: session.ip_hash })
  await removeSessionDrafts(session.id)
  return 'ok'
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export async function removeSessionDrafts(sessionId: string): Promise<number> {
  const { data } = await db.storage.from(DRAFTS).list(sessionId, { limit: 100 })
  const paths = (data ?? []).map((f) => `${sessionId}/${f.name}`)
  if (paths.length) await db.storage.from(DRAFTS).remove(paths)
  return paths.length
}

/** Daily/15-min cleanup (privacy.md retention schedule). Missing tables → skipped, not an error. */
export async function cleanup(now = new Date()): Promise<{ skipped?: true; drafts: number; sessions: number; looks: number; consents: number }> {
  const res = { drafts: 0, sessions: 0, looks: 0, consents: 0 }
  const draftCutoff = new Date(now.getTime() - AI_LIMITS.draftTtlHours * 3_600_000).toISOString()
  const old = await db.from('ai_sessions').select('id').lt('created_at', draftCutoff).limit(200)
  if (old.error) return { skipped: true, ...res }
  for (const s of old.data ?? []) res.drafts += await removeSessionDrafts(s.id)
  const ids = (old.data ?? []).map((s) => s.id)
  if (ids.length) { await db.from('ai_sessions').delete().in('id', ids); res.sessions = ids.length }

  const today = now.toISOString().slice(0, 10)
  const expired = await db.from('ai_looks').select('id, storage_path').lt('delete_after', today).limit(500)
  const looks = await db.from('ai_looks').select('id, booking_id, storage_path').limit(1000)
  const bookingIds = (looks.data ?? []).map((l) => l.booking_id)
  const cancelled = bookingIds.length
    ? await db.from('bookings').select('id').in('id', bookingIds).eq('status', 'cancelled')
    : { data: [] as { id: string }[] }
  const cancelledSet = new Set((cancelled.data ?? []).map((b) => b.id))
  const doomed = [...(expired.data ?? []), ...(looks.data ?? []).filter((l) => cancelledSet.has(l.booking_id))]
  const unique = [...new Map(doomed.map((l) => [l.id, l])).values()]
  if (unique.length) {
    await db.storage.from(LOOKS).remove(unique.flatMap((l) => allLookFiles(l.storage_path)))
    await db.from('ai_looks').delete().in('id', unique.map((l) => l.id))
    res.looks = unique.length
  }

  const consentCutoff = new Date(now.getTime() - 3 * 365 * 86_400_000).toISOString()
  const c = await db.from('ai_consents').delete().lt('accepted_at', consentCutoff).select('id')
  res.consents = c.data?.length ?? 0
  return res
}

// ── Owner side (PR 4) ─────────────────────────────────────────────────────────────────
export interface OwnerState {
  enabled: boolean
  terms_version: string | null
  terms_accepted_at: string | null
  usage: { generations: number; cap: number }
  looks: string[]
  tries_per_client: number
  card_ids: string[] | null
  settings_ready: boolean
  /** addendum-women §1: which catalogue opens first on the salon page and in the client app. */
  catalog_default: CatalogDefault
}

export async function ownerState(orgId: string): Promise<OwnerState | null> {
  const { data: org, error } = await db.from('organizations').select('ai_looks_enabled, ai_terms_version, ai_terms_accepted_at').eq('id', orgId).maybeSingle()
  if (error || !org) return null
  const [usage, looks, prefs, catalog] = await Promise.all([
    db.from('ai_usage').select('generations').eq('org_id', orgId).eq('month', monthStart()).maybeSingle(),
    db.from('ai_looks').select('booking_id').eq('org_id', orgId).order('created_at', { ascending: false }).limit(500),
    orgPrefs(orgId),
    catalogDefault(orgId),
  ])
  return {
    enabled: !!org.ai_looks_enabled, terms_version: org.ai_terms_version, terms_accepted_at: org.ai_terms_accepted_at,
    usage: { generations: usage.data?.generations ?? 0, cap: AI_LIMITS.perSalonPerMonth },
    looks: (looks.data ?? []).map((l) => l.booking_id),
    tries_per_client: prefs.tries, card_ids: prefs.cards, settings_ready: prefs.ready, catalog_default: catalog,
  }
}

/** Turn on (needs the current terms version accepted now or earlier) or off. */
export async function setOwnerAi(orgId: string, enabled: boolean, acceptVersion: string | undefined, current: OwnerState, termsVersion: string): Promise<'ok' | 'terms' | 'failed'> {
  const patch: Record<string, unknown> = { ai_looks_enabled: enabled }
  if (enabled) {
    if (acceptVersion === termsVersion) { patch.ai_terms_version = termsVersion; patch.ai_terms_accepted_at = new Date().toISOString() }
    else if (current.terms_version !== termsVersion || !current.terms_accepted_at) return 'terms'
  }
  const { error } = await db.from('organizations').update(patch).eq('id', orgId)
  return error ? 'failed' : 'ok'
}

export interface LookView { url: string; original_url: string | null; side_url: string | null; stored: StoredCutCard; created_at: string; delete_after: string }

export async function lookForBooking(bookingId: string): Promise<LookView | null> {
  const { data } = await db.from('ai_looks').select('storage_path, cut_card, created_at, delete_after').eq('booking_id', bookingId).maybeSingle()
  if (!data) return null
  const files = lookFiles(data.storage_path)
  const dir = files.look.slice(0, files.look.lastIndexOf('/'))
  const name = (p: string) => p.slice(p.lastIndexOf('/') + 1)
  const listed = await db.storage.from(LOOKS).list(dir, { limit: 10, search: name(files.look).replace(/\.jpg$/, '') })
  const present = new Set((listed.data ?? []).map((f) => f.name))
  const sign = async (p: string) => {
    if (p !== files.look && !present.has(name(p))) return null
    const s = await db.storage.from(LOOKS).createSignedUrl(p, 600)
    return s.error || !s.data ? null : s.data.signedUrl
  }
  const [url, original_url, side_url] = await Promise.all([sign(files.look), sign(files.original), sign(files.side)])
  if (!url) return null
  return { url, original_url, side_url, stored: data.cut_card as StoredCutCard, created_at: data.created_at, delete_after: data.delete_after }
}

export async function deleteLookForBooking(bookingId: string): Promise<boolean> {
  const { data } = await db.from('ai_looks').select('id, storage_path').eq('booking_id', bookingId).maybeSingle()
  if (!data) return false
  await db.storage.from(LOOKS).remove(allLookFiles(data.storage_path))
  await db.from('ai_looks').delete().eq('id', data.id)
  return true
}
