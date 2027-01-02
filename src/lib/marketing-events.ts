import { createHash } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'
import { sanitizeAttribution, type Attribution } from '@/lib/attribution'
import {
  CLIENT_EVENTS, ERROR_TYPES, PAGE_EVENTS, clientEventForPath, stepEventAllowed,
  type ClientEvent, type ErrorType, type PageEvent, type StepEvent,
} from '@/lib/marketing-events-client'

// Spec 008 A2 (option 2): our own funnel events in Postgres (table marketing_events,
// supabase/migrations/202612301300_marketing_events.sql). No cookies, no stored visitor id:
// `visitor` is a hash of IP + user agent + UTC day + salt, so it groups one person's events within a day only.
// Never stores names, emails, phones, raw IPs or user agents.

export { CLIENT_EVENTS, clientEventForPath, type ClientEvent } from '@/lib/marketing-events-client'
export const SERVER_EVENTS = ['signup_finish'] as const // trial_start is written by a DB trigger
export type MarketingEvent = ClientEvent | (typeof SERVER_EVENTS)[number]

export type EventInput = { name: ClientEvent; path: string; attribution: Attribution | null; detail?: ErrorType }

/** Validates an untrusted POST /api/events body. Only allow-listed names and site paths. */
export function parseEventBody(input: unknown): EventInput | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Record<string, unknown>
  const name = src.name
  if (typeof name !== 'string' || !(CLIENT_EVENTS as readonly string[]).includes(name)) return null
  const path = typeof src.path === 'string' ? src.path.split('?')[0].slice(0, 200) : ''
  const attribution = sanitizeAttribution(src.attribution)
  if ((PAGE_EVENTS as readonly string[]).includes(name)) {
    return clientEventForPath(path) === name ? { name: name as PageEvent, path, attribution } : null
  }
  if (!stepEventAllowed(name as StepEvent, path)) return null
  // Spec 009: only signup_error carries a detail, and only an error type from the fixed list.
  if (name === 'signup_error') {
    const detail = src.detail
    if (typeof detail !== 'string' || !(ERROR_TYPES as readonly string[]).includes(detail)) return null
    return { name, path, attribution, detail: detail as ErrorType }
  }
  return { name: name as StepEvent, path, attribution }
}

export function visitorHash(ip: string, userAgent: string, now = new Date()): string {
  const day = now.toISOString().slice(0, 10)
  const salt = process.env.RATE_LIMIT_SALT ?? ''
  return createHash('sha256').update(`events:${salt}:${day}:${ip}:${userAgent}`).digest('hex').slice(0, 32)
}

export function eventRow(name: MarketingEvent, path: string, attribution: Attribution | null, visitor: string, detail?: ErrorType) {
  const a = attribution ?? {}
  return {
    name, path, visitor,
    // Spec 009: the column exists after 202701011200_funnel_steps.sql; left out otherwise, so old rows keep working.
    ...(detail ? { detail } : {}),
    utm_source: a.utm_source ?? null, utm_medium: a.utm_medium ?? null, utm_campaign: a.utm_campaign ?? null,
    utm_content: a.utm_content ?? null, utm_term: a.utm_term ?? null, ref: a.ref ?? null,
  }
}

/** Best effort: a missing table or any error is logged and ignored, never thrown. */
export async function recordEvent(
  name: MarketingEvent, path: string, attribution: Attribution | null, ip: string, userAgent: string, detail?: ErrorType,
): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from('marketing_events').insert(eventRow(name, path, attribution, visitorHash(ip, userAgent), detail))
    if (error) logger.warn({ event: 'marketing_event_failed', code: error.code })
  } catch {
    logger.warn({ event: 'marketing_event_failed' })
  }
}
