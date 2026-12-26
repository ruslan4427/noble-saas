import { NextRequest, NextResponse } from 'next/server'
import { requireBookingOwner } from '@/lib/auth'
import { moveBooking } from '@/lib/booking/move'

// Owner drag-and-drop reschedule. The move itself lives in src/lib/booking/move.ts (shared with the
// client's manage page, spec 005).
export async function POST(req: NextRequest) {
  const { bookingId, newDate, newTime, newMasterId } = await req.json()

  if (!bookingId || !newDate || !newTime) {
    return NextResponse.json({ error: 'Missing params' }, { status: 400 })
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newTime)) {
    return NextResponse.json({ error: 'Invalid date or time' }, { status: 400 })
  }
  const auth = await requireBookingOwner(req, bookingId)
  if (!auth.ok) return auth.response

  const r = await moveBooking({ bookingId, newDate, newTime, newMasterId })
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
  return NextResponse.json({ ok: true })
}
