import { randomBytes, createHash } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-server'
import { localToUtcMs } from '@/lib/slots'
import { logger } from '@/lib/logger'
import { SITE } from '@/lib/email-templates'

// Spec 005: the "Manage booking" link. 32 random bytes (256 bits) as base64url; only sha256(token) is
// stored, in booking_links (one row per message, so every link sent keeps working). A link is valid
// until the end of the visit day in the salon's timezone. Missing table (SQL not run) → no links.

export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
export const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const manageUrl = (token: string) => `${SITE}/b/${token}`

/** The last millisecond of `date` (YYYY-MM-DD) in `tz`. */
export function endOfLocalDay(date: string, tz: string): number {
  const next = new Date(date + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1)
  return localToUtcMs(next.toISOString().slice(0, 10), 0, tz) - 1
}

/** Client may still change the booking: at least `windowHours` before it starts. */
export function canChange(startMs: number, windowHours: number, nowMs = Date.now()): boolean {
  return startMs - nowMs >= windowHours * 3_600_000
}

/** 0 = the client can change the booking any time until it starts (Ruslan, 2026-12-26). */
export const DEFAULT_WINDOW_HOURS = 0
export const clampWindow = (n: unknown) => {
  if (n === null || n === undefined || n === '') return DEFAULT_WINDOW_HOURS
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.min(48, Math.max(0, v)) : DEFAULT_WINDOW_HOURS
}

/** Feature switch: both SQL parts exist (booking_links table and organizations.cancel_window_hours). */
export async function manageEnabled(): Promise<boolean> {
  const [a, b] = await Promise.all([
    supabaseAdmin.from('booking_links').select('token_hash').limit(1),
    supabaseAdmin.from('organizations').select('cancel_window_hours').limit(1),
  ])
  return !a.error && !b.error
}

/** New link for a booking, or null when the feature is off or the insert fails (messages go out without it). */
export async function issueLink(bookingId: string, date: string, tz: string): Promise<string | null> {
  if (!(await manageEnabled())) return null
  const token = newToken()
  const { error } = await supabaseAdmin.from('booking_links').insert({
    token_hash: hashToken(token), booking_id: bookingId, expires_at: new Date(endOfLocalDay(date, tz)).toISOString(),
  })
  if (error) { logger.warn({ event: 'manage_link_issue_failed', bookingId, code: error.code }); return null }
  return manageUrl(token)
}

/** The booking a token points to, or null (bad shape, unknown, expired, or feature off). */
export async function bookingIdForToken(token: string, nowMs = Date.now()): Promise<string | null> {
  if (!TOKEN_RE.test(token)) return null
  const { data, error } = await supabaseAdmin.from('booking_links')
    .select('booking_id, expires_at').eq('token_hash', hashToken(token)).maybeSingle()
  if (error || !data) return null
  if (new Date(data.expires_at).getTime() < nowMs) return null
  return data.booking_id
}

/** After a reschedule, every link of the booking stays valid until the end of the new visit day. */
export async function extendLinks(bookingId: string, date: string, tz: string): Promise<void> {
  const { error } = await supabaseAdmin.from('booking_links')
    .update({ expires_at: new Date(endOfLocalDay(date, tz)).toISOString() }).eq('booking_id', bookingId)
  if (error && error.code !== '42P01') logger.warn({ event: 'manage_link_extend_failed', bookingId, code: error.code })
}
