import { NextRequest, NextResponse } from 'next/server'
import { requireClient, clientFail, H } from '@/lib/client/auth'
import { listClientBookings } from '@/lib/client/bookings'

export const dynamic = 'force-dynamic'

// Spec 006 · upcoming and past bookings (last 12 months) in every Noble salon, for the verified phone.
export async function GET(req: NextRequest) {
  const c = await requireClient(req)
  if (!c.ok) return c.response
  const list = await listClientBookings(c.client.phone)
  if (!list) return clientFail(503, 'SERVER_ERROR', 'Please try again.')
  return NextResponse.json(list, { headers: H })
}
