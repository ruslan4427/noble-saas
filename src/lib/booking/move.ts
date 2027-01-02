import { supabaseAdmin } from '@/lib/supabase-server'
import { localToUtcMs, toMinutes } from '@/lib/slots'
import { logger } from '@/lib/logger'
import { validateBookingSlot } from '@/lib/booking-validation'
import { slotTimes, isSlotConflict } from '@/lib/booking/request'

// One place that moves a booking to another slot (spec 005). Used by the owner (/api/owner/bookings/:id,
// web dashboard and business app) and by the client's manage page (/api/manage/[token]). Same checks as booking:
// validateBookingSlot (schedule, breaks, vacation, blocks, overlap) and the DB exclusion constraint.

export interface MoveInput {
  bookingId: string
  newDate: string
  newTime: string
  /** owner only; the client always keeps the same barber */
  newMasterId?: string | null
  /** client: the new time must be in the future and within the booking horizon; the booking must still be active */
  asClient?: boolean
}
export type MoveResult =
  | { ok: true; orgId: string; masterId: string; old: { date: string; time: string }; tz: string }
  | { ok: false; status: number; code: string; error: string }

const fail = (status: number, code: string, error: string): MoveResult => ({ ok: false, status, code, error })

export async function moveBooking(p: MoveInput): Promise<MoveResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.newDate) || !/^\d{2}:\d{2}$/.test(p.newTime)) return fail(400, 'INVALID_DATA', 'Invalid date or time')

  const { data: booking } = await supabaseAdmin
    .from('bookings').select('org_id, master_id, duration_min, date, time_slot, status').eq('id', p.bookingId).single()
  if (!booking) return fail(404, 'NOT_FOUND', 'Booking not found')
  if (p.asClient && !['confirmed', 'pending'].includes(booking.status)) return fail(409, 'NOT_ACTIVE', 'This booking is no longer active.')

  const masterId    = p.newMasterId || booking.master_id
  const durationMin = booking.duration_min ?? 30

  if (p.newMasterId && p.newMasterId !== booking.master_id) {
    const { data: master } = await supabaseAdmin
      .from('staff').select('id').eq('id', p.newMasterId).eq('org_id', booking.org_id).maybeSingle()
    if (!master) return fail(400, 'UNKNOWN_STAFF', 'Unknown staff member')
  }

  const { data: org } = await supabaseAdmin.from('organizations').select('timezone').eq('id', booking.org_id).single()
  const tz = org?.timezone || 'UTC'

  let startUtcMs: number
  if (p.asClient) {
    const t = slotTimes(p.newDate, p.newTime, durationMin, tz)
    if (!t.ok) return fail(t.status, t.code, t.message)
    startUtcMs = t.startMs
  } else {
    startUtcMs = localToUtcMs(p.newDate, toMinutes(p.newTime), tz)
  }
  const endUtcMs     = startUtcMs + durationMin * 60 * 1000
  const slotStartUtc = new Date(startUtcMs).toISOString()
  const slotEndUtc   = new Date(endUtcMs).toISOString()

  const invalid = await validateBookingSlot({
    orgId: booking.org_id, masterId, date: p.newDate, durationMin, slotStartUtc, slotEndUtc, excludeBookingId: p.bookingId,
  })
  if (invalid) return fail(invalid.status, invalid.code === 'booking_overlap' ? 'SLOT_OCCUPIED' : invalid.code, invalid.message)

  let q = supabaseAdmin.from('bookings').update({
    date: p.newDate, time_slot: p.newTime, master_id: masterId,
    start_time: slotStartUtc, end_time: slotEndUtc,
    // Moved to less than 2 h away: the reschedule message is enough, no reminder right after it.
    reminder_at: new Date(startUtcMs - 2 * 60 * 60 * 1000).toISOString(), reminder_sent: startUtcMs - 2 * 60 * 60 * 1000 <= Date.now(),
  }).eq('id', p.bookingId)
  if (p.asClient) q = q.in('status', ['confirmed', 'pending'])
  const { data: updated, error } = await q.select('id')

  if (error) {
    logger.error({ event: 'booking_reschedule_failed', bookingId: p.bookingId, newDate: p.newDate, newTime: p.newTime, err: error })
    return isSlotConflict(error) ? fail(409, 'SLOT_OCCUPIED', 'This time slot is already booked.') : fail(500, 'SERVER_ERROR', error.message)
  }
  if (p.asClient && (!updated || updated.length === 0)) return fail(409, 'NOT_ACTIVE', 'This booking is no longer active.')

  logger.info({ event: 'booking_rescheduled', bookingId: p.bookingId, orgId: booking.org_id, masterId, newDate: p.newDate, newTime: p.newTime, durationMin, by: p.asClient ? 'client' : 'owner' })
  return { ok: true, orgId: booking.org_id, masterId, old: { date: booking.date, time: String(booking.time_slot).slice(0, 5) }, tz }
}
