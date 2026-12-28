import { NextRequest, NextResponse } from 'next/server'
import { parseSalonInput, type ResolvedSalon } from '@shared/salon-code'
import { clientAppOn, clientFail, H } from '@/lib/client/auth'
import { allow, clientIp } from '@/lib/rate-limit'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

// Spec 006 stage A · "Is this your barbershop?": a salon link, salon code (CHOP-48) or slug → the salon's public
// card. No sign-in needed (the first launch links a salon before the phone OTP). Only public fields, never
// select('*'). Rate-limited per IP so codes cannot be walked cheaply.
// Works before the SQL (specs/006-client-app/sql/salon_code.sql): codes then find nothing, links and slugs work.
const COLS = 'name, slug, address'

const missing = (e: { code?: string; message?: string } | null, col: string) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204') && new RegExp(col).test(e.message ?? '')

type Row = { name: string; slug: string; address: string | null; salon_code?: string | null }

/** One salon by a column, skipping deleted salons (deleted_at, #84). Columns that do not exist yet are dropped:
 *  no deleted_at (owner_deletion SQL not run) → no filter; no salon_code (salon_code SQL not run) → the slug path
 *  still finds the salon without a code, the code path finds nothing. */
async function lookup(col: 'slug' | 'salon_code', value: string): Promise<ResolvedSalon | null> {
  let withCode = true
  let notDeleted = true
  for (let attempt = 0; attempt < 3; attempt++) {
    let q = db.from('organizations').select(withCode ? `${COLS}, salon_code` : COLS).eq(col, value)
    if (notDeleted) q = q.is('deleted_at', null)
    const { data, error } = await q.maybeSingle<Row>()
    if (!error) return data ? { slug: data.slug, name: data.name, address: data.address ?? null, salon_code: data.salon_code ?? null } : null
    if (notDeleted && missing(error, 'deleted_at')) { notDeleted = false; continue }
    if (missing(error, 'salon_code')) {
      if (col === 'salon_code') return null
      if (withCode) { withCode = false; continue }
    }
    logger.error({ event: 'salon_resolve_failed', code: error.code })
    return null
  }
  return null
}

export async function GET(req: NextRequest) {
  if (!clientAppOn()) return clientFail(404, 'UNAVAILABLE')
  const ip = clientIp(req)
  if (!(await allow([
    { scope: 'client:resolve:min', value: ip, limit: 20, windowSeconds: 60 },
    { scope: 'client:resolve:hour', value: ip, limit: 100, windowSeconds: 3600 },
  ]))) return clientFail(429, 'TOO_MANY', 'Too many tries. Please wait a few minutes.')

  const refs = parseSalonInput(req.nextUrl.searchParams.get('q') ?? '')
  if (!refs.length) return clientFail(400, 'INVALID_DATA', 'Scan the QR code, paste the salon link or type the salon code.')
  for (const ref of refs) {
    const salon = ref.kind === 'code' ? await lookup('salon_code', ref.code) : await lookup('slug', ref.slug)
    if (salon) return NextResponse.json(salon, { headers: H })
  }
  return clientFail(404, 'NOT_FOUND', 'No salon with this code or link. Check it with your barbershop.')
}
