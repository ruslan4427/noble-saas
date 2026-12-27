import { NextRequest, NextResponse, after } from 'next/server'
import { OwnerBookingCreate } from '@shared/owner-api'
import { requireOwner, ownerFail, H } from '@/lib/owner/auth'
import { createByOwner } from '@/lib/booking/owner'

export const dynamic = 'force-dynamic'

// Spec 007 · the owner adds a booking (walk-in or phone call) for their own salon.
export async function POST(req: NextRequest) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  if (!o.owner.salon) return ownerFail(409, 'NO_SALON', 'Create your salon first.')
  let body: unknown
  try { body = await req.json() } catch { return ownerFail(400, 'INVALID_DATA') }
  const p = OwnerBookingCreate.safeParse(body)
  if (!p.success) return ownerFail(400, 'INVALID_DATA', 'Please check the details.')
  const r = await createByOwner(o.owner.salon.id, p.data)
  if (!r.ok) return NextResponse.json({ code: r.code, error: r.error }, { status: r.status, headers: H })
  after(r.notify)
  return NextResponse.json({ id: r.id, duration_min: r.duration_min, price_cents: r.price_cents }, { headers: H })
}
