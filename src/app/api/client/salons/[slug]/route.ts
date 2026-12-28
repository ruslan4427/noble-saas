import { NextRequest, NextResponse } from 'next/server'
import type { ClientSalon } from '@shared/client-api'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { normalizeHex } from '@/lib/salon-accent'

export const dynamic = 'force-dynamic'

// Spec 006 · one salon for the app: the same public fields the salon page shows (never select('*')), plus
// whether this client starred it or its barbers.
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const { slug } = await ctx.params
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return clientFail(404, 'NOT_FOUND')
  const { data: org } = await db.from('organizations').select('id, name, slug, phone, address, timezone').eq('slug', slug).maybeSingle()
  if (!org) return clientFail(404, 'NOT_FOUND')
  // brand_color is read on its own, as the salon page does: the column may be missing (Noble default then).
  const [staff, services, favs, brand] = await Promise.all([
    db.from('staff').select('id, name, role, avatar_url').eq('org_id', org.id).eq('is_active', true),
    db.from('services').select('id, name, price_cents, duration_min').eq('org_id', org.id).eq('is_active', true),
    db.from('client_favorites').select('staff_id').eq('client_id', c.client.id).eq('org_id', org.id),
    db.from('organizations').select('brand_color').eq('id', org.id).maybeSingle(),
  ])
  const favRows = (favs.data ?? []) as { staff_id: string | null }[]
  const body: ClientSalon = {
    id: org.id, name: org.name, slug: org.slug, phone: org.phone, address: org.address, timezone: org.timezone || 'America/New_York',
    services: (services.data ?? []).map((s: { id: string; name: string; price_cents: number | null; duration_min: number | null }) => ({ id: s.id, name: s.name, price_cents: s.price_cents ?? 0, duration_min: s.duration_min && s.duration_min > 0 ? s.duration_min : 30 })),
    staff: staff.data ?? [],
    favorite: favRows.some((f) => f.staff_id === null),
    favorite_staff: favRows.map((f) => f.staff_id).filter((x): x is string => !!x),
    brand_color: brand.error ? null : normalizeHex((brand.data as { brand_color?: unknown } | null)?.brand_color),
  }
  return NextResponse.json(body, { headers: H })
}
