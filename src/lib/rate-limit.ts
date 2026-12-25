import { createHash } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

// Fixed-window rate limiting in Postgres (table rate_limits + RPC rate_limit_hit, see
// supabase/migrations/202612242000_rate_limits.sql). No paid service needed.
// Keys are hashed: no raw IPs, emails or phones are stored.
// Fails OPEN when the RPC is missing or errors: a limiter outage must not block bookings or sign-in.

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  return (fwd?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim()
}

export function limitKey(scope: string, value: string): string {
  const digest = createHash('sha256').update(`${process.env.RATE_LIMIT_SALT ?? ''}:${value.toLowerCase()}`).digest('hex')
  return `${scope}:${digest.slice(0, 32)}`
}

export async function hit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc('rate_limit_hit', {
    p_key: key, p_limit: limit, p_window_seconds: windowSeconds,
  })
  if (error) {
    logger.warn({ event: 'rate_limit_unavailable', code: error.code })
    return true
  }
  return data !== false
}

export type Rule = { scope: string; value: string; limit: number; windowSeconds: number }

// True when every rule allows the request. All rules are counted.
export async function allow(rules: Rule[]): Promise<boolean> {
  const results = await Promise.all(rules.map(r => hit(limitKey(r.scope, r.value), r.limit, r.windowSeconds)))
  return results.every(Boolean)
}

export const tooMany = () =>
  Response.json({ code: 'RATE_LIMITED', error: 'Too many attempts. Please try again later.' }, { status: 429 })
