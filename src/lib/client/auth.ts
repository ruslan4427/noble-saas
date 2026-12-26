// Spec 006 · who is calling /api/client/*: a Supabase session (Bearer token from the app) whose phone number
// was confirmed by OTP. The feature is dark unless CLIENT_APP_ENABLED=true AND the SQL has run
// (specs/006-client-app/sql/client_accounts.sql); otherwise every route answers 404.
import type { User } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { CLIENT_PHONE_RE, type ClientErrorCode } from '@shared/client-api'
import { getSessionUser } from '@/lib/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { allow } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

export const H = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
export const clientFail = (status: number, code: ClientErrorCode, error = '') =>
  NextResponse.json({ code, error }, { status, headers: H })

export const clientAppOn = () => process.env.CLIENT_APP_ENABLED === 'true'

/** auth.users stores phones without "+"; bookings store E.164 with "+". */
export function e164(phone: string | null | undefined): string | null {
  if (!phone) return null
  const p = phone.startsWith('+') ? phone : `+${phone}`
  return /^\+\d{8,15}$/.test(p) ? p : null
}

const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /client_accounts|does not exist|schema cache/i.test(e.message ?? ''))

export interface ClientCtx { user: User; id: string; phone: string; name: string | null; email: string | null }
export type ClientCheck = { ok: true; client: ClientCtx } | { ok: false; response: NextResponse }

export async function requireClient(req: Request): Promise<ClientCheck> {
  if (!clientAppOn()) return { ok: false, response: clientFail(404, 'UNAVAILABLE') }
  const user = await getSessionUser(req)
  if (!user) return { ok: false, response: clientFail(401, 'UNAUTHORIZED', 'Please sign in.') }
  const phone = e164(user.phone)
  if (!phone || !user.phone_confirmed_at) return { ok: false, response: clientFail(403, 'PHONE_NOT_VERIFIED', 'Please confirm your phone number.') }
  if (!CLIENT_PHONE_RE.test(phone)) return { ok: false, response: clientFail(403, 'PHONE_NOT_SUPPORTED', 'Only US and Canada numbers for now.') }
  // An owner account (email sign-in, owns a salon) is never a client account, and the reverse.
  if (user.app_metadata?.role && user.app_metadata.role !== 'client') return { ok: false, response: clientFail(403, 'UNAUTHORIZED') }
  if (!(await allow([{ scope: 'client:api', value: user.id, limit: 60, windowSeconds: 60 }]))) {
    return { ok: false, response: clientFail(429, 'TOO_MANY', 'Too many requests. Please wait a minute.') }
  }

  const { data: row, error } = await db.from('client_accounts').select('id, phone, name, email').eq('id', user.id).maybeSingle()
  if (error) {
    if (missing(error)) return { ok: false, response: clientFail(404, 'UNAVAILABLE') }
    logger.error({ event: 'client_account_lookup_failed', code: error.code })
    return { ok: false, response: clientFail(503, 'SERVER_ERROR', 'Please try again.') }
  }
  let account = row
  if (!account || account.phone !== phone) {
    // First sign-in, or the number changed (new OTP): the account follows the verified number.
    const { data: up, error: upErr } = await db.from('client_accounts')
      .upsert({ id: user.id, phone }, { onConflict: 'id' }).select('id, phone, name, email').single()
    if (upErr || !up) {
      logger.error({ event: 'client_account_upsert_failed', code: upErr?.code })
      // 23505: this number belongs to another account (an old one that was not deleted).
      return { ok: false, response: clientFail(upErr?.code === '23505' ? 409 : 503, 'SERVER_ERROR', 'Please try again.') }
    }
    account = up
    if (user.app_metadata?.role !== 'client') {
      await db.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, role: 'client' } })
        .catch((e: unknown) => logger.warn({ event: 'client_role_set_failed', err: String(e) }))
    }
  }
  return { ok: true, client: { user, id: account.id, phone, name: account.name, email: account.email } }
}
