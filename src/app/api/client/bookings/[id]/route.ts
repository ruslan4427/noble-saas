import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { BookingAction } from '@shared/client-api'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { loadOwnBooking, toClientBooking } from '@/lib/client/bookings'
import { cancelByClient, rescheduleByClient } from '@/lib/booking/manage'
import { allow } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
const Id = z.string().uuid()

// Spec 006 · one booking of the signed-in client: view, cancel, reschedule (spec 005 rules and server logic).
// Another phone's booking, a bad id and a booking older than the history window all answer the same 404.
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const { id } = await ctx.params
  if (!Id.safeParse(id).success) return clientFail(404, 'NOT_FOUND')
  const m = await loadOwnBooking(id, c.client.phone)
  if (!m) return clientFail(404, 'NOT_FOUND')
  return NextResponse.json(toClientBooking(id, m), { headers: H })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  if (!(await allow([{ scope: 'client:act', value: c.client.id, limit: 10, windowSeconds: 600 }]))) return clientFail(429, 'TOO_MANY')
  const { id } = await ctx.params
  if (!Id.safeParse(id).success) return clientFail(404, 'NOT_FOUND')
  let body: unknown
  try { body = await req.json() } catch { return clientFail(400, 'INVALID_DATA') }
  const p = BookingAction.safeParse(body)
  if (!p.success) return clientFail(400, 'INVALID_DATA')

  const m = await loadOwnBooking(id, c.client.phone)
  if (!m) return clientFail(404, 'NOT_FOUND')
  if (!m.view.active) return clientFail(409, 'NOT_ACTIVE', 'This booking is no longer active.')
  if (!m.view.can_change) return clientFail(403, 'TOO_LATE', 'It is too late to change this booking online. Please call the salon.')

  const r = p.data.action === 'cancel' ? await cancelByClient(m) : await rescheduleByClient(m, null, p.data.date, p.data.time)
  if (!r.ok) return clientFail(r.status, r.code as 'SLOT_OCCUPIED', r.error)
  after(r.notify)
  const fresh = await loadOwnBooking(id, c.client.phone)
  return NextResponse.json(fresh ? toClientBooking(id, fresh) : { ok: true }, { headers: H })
}
