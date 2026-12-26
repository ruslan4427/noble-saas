import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { FavoriteBody, type ClientFavorite } from '@shared/client-api'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'
const MAX = 50

async function list(clientId: string): Promise<ClientFavorite[] | null> {
  const { data, error } = await db.from('client_favorites').select('org_id, staff_id, created_at').eq('client_id', clientId).order('created_at', { ascending: false }).limit(MAX)
  if (error) return null
  const rows = data ?? []
  const orgIds = [...new Set(rows.map((r: { org_id: string }) => r.org_id))]
  const staffIds = rows.map((r: { staff_id: string | null }) => r.staff_id).filter((x): x is string => !!x)
  const [orgs, staff] = await Promise.all([
    orgIds.length ? db.from('organizations').select('id, name, slug').in('id', orgIds) : Promise.resolve({ data: [] }),
    staffIds.length ? db.from('staff').select('id, name').in('id', staffIds) : Promise.resolve({ data: [] }),
  ])
  const o = new Map((orgs.data ?? []).map((x: { id: string; name: string; slug: string }) => [x.id, x]))
  const s = new Map((staff.data ?? []).map((x: { id: string; name: string }) => [x.id, x.name]))
  return rows.filter((r: { org_id: string }) => o.has(r.org_id)).map((r: { org_id: string; staff_id: string | null }) => ({
    org_id: r.org_id, salon: { name: o.get(r.org_id)!.name, slug: o.get(r.org_id)!.slug },
    staff_id: r.staff_id, barber: r.staff_id ? s.get(r.staff_id) ?? null : null,
  }))
}

// Spec 006 · starred salons and barbers.
export async function GET(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const favs = await list(c.client.id)
  return favs ? NextResponse.json({ favorites: favs }, { headers: H }) : clientFail(503, 'SERVER_ERROR', 'Please try again.')
}

export async function POST(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  let body: unknown
  try { body = await req.json() } catch { return clientFail(400, 'INVALID_DATA') }
  const p = FavoriteBody.safeParse(body)
  if (!p.success) return clientFail(400, 'INVALID_DATA')
  const { org_id, staff_id = null } = p.data
  // The salon must exist; a barber must belong to that salon.
  const { data: org } = await db.from('organizations').select('id').eq('id', org_id).maybeSingle()
  if (!org) return clientFail(404, 'NOT_FOUND')
  if (staff_id) {
    const { data: st } = await db.from('staff').select('id').eq('id', staff_id).eq('org_id', org_id).maybeSingle()
    if (!st) return clientFail(404, 'NOT_FOUND')
  }
  const { count } = await db.from('client_favorites').select('client_id', { count: 'exact', head: true }).eq('client_id', c.client.id)
  if ((count ?? 0) >= MAX) return clientFail(409, 'INVALID_DATA', 'Too many favorites.')
  const { error } = await db.from('client_favorites').upsert({ client_id: c.client.id, org_id, staff_id }, { onConflict: 'client_id,org_id,staff_id', ignoreDuplicates: true })
  if (error) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ favorites: await list(c.client.id) ?? [] }, { headers: H })
}

export async function DELETE(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const org = req.nextUrl.searchParams.get('org_id') ?? ''
  const staff = req.nextUrl.searchParams.get('staff_id')
  if (!z.string().uuid().safeParse(org).success || (staff !== null && !z.string().uuid().safeParse(staff).success)) return clientFail(400, 'INVALID_DATA')
  let q = db.from('client_favorites').delete().eq('client_id', c.client.id).eq('org_id', org)
  q = staff ? q.eq('staff_id', staff) : q.is('staff_id', null)
  const { error } = await q
  if (error) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json({ favorites: await list(c.client.id) ?? [] }, { headers: H })
}
