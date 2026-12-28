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

const noColumn = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /salon_code/.test(e.message ?? ''))

async function byCode(code: string): Promise<ResolvedSalon | null> {
  const { data, error } = await db.from('organizations').select(`${COLS}, salon_code`).eq('salon_code', code).maybeSingle()
  if (error) {
    if (!noColumn(error)) logger.error({ event: 'salon_resolve_failed', code: error.code })
    return null
  }
  return data ? { slug: data.slug, name: data.name, address: data.address ?? null, salon_code: data.salon_code ?? null } : null
}

async function bySlug(slug: string): Promise<ResolvedSalon | null> {
  let { data, error } = await db.from('organizations').select(`${COLS}, salon_code`).eq('slug', slug).maybeSingle()
  // Before the SQL there is no salon_code column: the salon is still found, without a code.
  if (noColumn(error)) ({ data, error } = await db.from('organizations').select(COLS).eq('slug', slug).maybeSingle())
  if (error || !data) return null
  return { slug: data.slug, name: data.name, address: data.address ?? null, salon_code: data.salon_code ?? null }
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
    const salon = ref.kind === 'code' ? await byCode(ref.code) : await bySlug(ref.slug)
    if (salon) return NextResponse.json(salon, { headers: H })
  }
  return clientFail(404, 'NOT_FOUND', 'No salon with this code or link. Check it with your barbershop.')
}
