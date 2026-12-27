import { NextRequest, NextResponse, after } from 'next/server'
import { OwnerBookingPatch } from '@shared/owner-api'
import { requireOwner, ownerFail, H } from '@/lib/owner/auth'
import { moveByOwner, setStatusByOwner } from '@/lib/booking/owner'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Spec 007 · the owner moves a booking (date, time, barber) or sets its status (done, no-show, confirmed).
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  if (!o.owner.salon) return ownerFail(409, 'NO_SALON', 'Create your salon first.')
  const { id } = await ctx.params
  if (!UUID.test(id)) return ownerFail(404, 'NOT_FOUND', 'Booking not found.')
  let body: unknown
  try { body = await req.json() } catch { return ownerFail(400, 'INVALID_DATA') }
  const p = OwnerBookingPatch.safeParse(body)
  if (!p.success) return ownerFail(400, 'INVALID_DATA', 'Please check the details.')
  const r = 'status' in p.data
    ? await setStatusByOwner(o.owner.salon.id, id, p.data.status)
    : await moveByOwner(o.owner.salon.id, id, { date: p.data.date, time: p.data.time, master_id: p.data.master_id }, p.data.notify_client)
  if (!r.ok) return NextResponse.json({ code: r.code, error: r.error }, { status: r.status, headers: H })
  after(r.notify)
  return NextResponse.json({ ok: true }, { headers: H })
}
