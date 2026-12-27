// Spec 007 · who is calling /api/owner/*: a signed-in salon owner (Bearer token from the business app, or the
// web cookies). Client-app accounts (role 'client', spec 006) are refused. The salon may not exist yet.
import { NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import type { OwnerErrorCode } from '@shared/owner-api'
import { getSessionUser } from '@/lib/auth'
import { allow } from '@/lib/rate-limit'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const H = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
export const ownerFail = (status: number, code: OwnerErrorCode, error = '') =>
  NextResponse.json({ code, error: error || code }, { status, headers: H })

export interface OwnerSalon { id: string; name: string; slug: string; timezone: string | null; sub_status: string | null; trial_ends_at: string | null }
export interface OwnerCtx { user: User; salon: OwnerSalon | null }
export type OwnerCheck = { ok: true; owner: OwnerCtx } | { ok: false; response: NextResponse }

export const isClientAccount = (u: User) => (u.app_metadata as { role?: string } | undefined)?.role === 'client'

export async function requireOwner(req: Request): Promise<OwnerCheck> {
  const user = await getSessionUser(req)
  if (!user) return { ok: false, response: ownerFail(401, 'UNAUTHORIZED', 'Please sign in again.') }
  if (isClientAccount(user) || !user.email || !user.email_confirmed_at) return { ok: false, response: ownerFail(403, 'FORBIDDEN') }
  if (!(await allow([{ scope: 'owner:user', value: user.id, limit: 120, windowSeconds: 60 }]))) {
    return { ok: false, response: ownerFail(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment.') }
  }
  const { data: salon, error } = await db.from('organizations')
    .select('id, name, slug, timezone, sub_status, trial_ends_at').eq('owner_id', user.id).maybeSingle()
  if (error) return { ok: false, response: ownerFail(503, 'SERVER_ERROR', 'Please try again.') }
  return { ok: true, owner: { user, salon: (salon as OwnerSalon | null) ?? null } }
}

/** Postgres "relation does not exist": the spec 007 SQL has not run yet. */
export const missingTable = (e: { code?: string } | null | undefined) => e?.code === '42P01' || e?.code === 'PGRST205'
