import { NextRequest, NextResponse, after } from 'next/server'
import { OwnerBookingCancel } from '@shared/owner-api'
import { requireOwner, ownerFail, H } from '@/lib/owner/auth'
import { cancelByOwner } from '@/lib/booking/owner'

export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Spec 007 · the owner cancels a booking; the client is told unless the owner chose not to.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const o = await requireOwner(req)
  if (!o.ok) return o.response
  if (!o.owner.salon) return ownerFail(409, 'NO_SALON', 'Create your salon first.')
  const { id } = await ctx.params
  if (!UUID.test(id)) return ownerFail(404, 'NOT_FOUND', 'Booking not found.')
  let body: unknown = {}
  const text = await req.text()
  if (text) { try { body = JSON.parse(text) } catch { return ownerFail(400, 'INVALID_DATA') } }
  const p = OwnerBookingCancel.safeParse(body)
  if (!p.success) return ownerFail(400, 'INVALID_DATA')
  const r = await cancelByOwner(o.owner.salon.id, id, p.data.notify_client)
  if (!r.ok) return NextResponse.json({ code: r.code, error: r.error }, { status: r.status, headers: H })
  after(r.notify)
  return NextResponse.json({ ok: true }, { headers: H })
}
