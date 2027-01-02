import { NextRequest, NextResponse, after } from 'next/server'
import { randomUUID } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-server'
import { validateBookingSlot } from '@/lib/booking-validation'
import { BookingRequest, slotTimes, isSlotConflict } from '@/lib/booking/request'
import { notifyNewBooking } from '@/lib/booking/notify'
import { logger } from '@/lib/logger'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { clientAppOn, requireClient } from '@/lib/client/auth'

// The only way to create a booking from the public page (spec 001).
// Everything except the visitor's own details is taken from the database:
// master and service must belong to the salon; price and duration come from the service;
// time is interpreted in the salon's timezone.
export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ code: 'INVALID_DATA', error: 'Invalid JSON' }, { status: 400 })
  }
  const parsed = BookingRequest.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ code: 'INVALID_DATA', error: 'Please check your details.' }, { status: 400 })
  }
  const d = parsed.data

  if (!(await allow([
    { scope: 'book:ip',    value: clientIp(req),  limit: 10, windowSeconds: 600 },
    { scope: 'book:phone', value: d.client_phone, limit: 5,  windowSeconds: 86400 },
  ]))) return tooMany()

  const [orgRes, masterRes, serviceRes] = await Promise.all([
    supabaseAdmin.from('organizations').select('id, timezone').eq('id', d.org_id).maybeSingle(),
    supabaseAdmin.from('staff').select('id')
      .eq('id', d.master_id).eq('org_id', d.org_id).eq('is_active', true).maybeSingle(),
    supabaseAdmin.from('services').select('name, price_cents, duration_min')
      .eq('id', d.service_id).eq('org_id', d.org_id).eq('is_active', true).maybeSingle(),
  ])
  if (!orgRes.data || !masterRes.data || !serviceRes.data) {
    return NextResponse.json({ code: 'NOT_FOUND', error: 'This service or master is not available.' }, { status: 404 })
  }

  const service  = serviceRes.data
  const duration = service.duration_min && service.duration_min > 0 ? service.duration_min : 30
  const tz       = orgRes.data.timezone || 'UTC'
  const times    = slotTimes(d.date, d.time, duration, tz)
  if (!times.ok) return NextResponse.json({ code: times.code, error: times.message }, { status: times.status })

  const slotStartUtc = new Date(times.startMs).toISOString()
  const slotEndUtc   = new Date(times.endMs).toISOString()

  const invalid = await validateBookingSlot({
    orgId: d.org_id, masterId: d.master_id, date: d.date,
    durationMin: duration, slotStartUtc, slotEndUtc,
  })
  if (invalid) {
    const code = invalid.code === 'booking_overlap' ? 'SLOT_OCCUPIED' : invalid.code
    return NextResponse.json({ code, error: invalid.message }, { status: invalid.status })
  }

  // Spec 006: a booking from the Noble app (Bearer session of a client whose verified phone is the booking phone)
  // remembers the account. Web bookings never send a Bearer token and are unchanged.
  let clientAccountId: string | null = null
  if (clientAppOn() && (req.headers.get('authorization') ?? '').toLowerCase().startsWith('bearer ')) {
    const c = await requireClient(req)
    if (c.ok && c.client.phone === d.client_phone) clientAccountId = c.client.id
  }

  const id = randomUUID()
  const { error } = await supabaseAdmin.from('bookings').insert({
    ...(clientAccountId ? { client_account_id: clientAccountId } : {}),
    id,
    org_id:        d.org_id,
    master_id:     d.master_id,
    date:          d.date,
    time_slot:     d.time,
    start_time:    slotStartUtc,
    end_time:      slotEndUtc,
    duration_min:  duration,
    reminder_at:   new Date(times.reminderMs).toISOString(),
    // A visit less than 2 h away gets the confirmation only, not a reminder right after it (same as owner.ts).
    reminder_sent: times.reminderMs <= Date.now(),
    client_name:   d.client_name,
    client_phone:  d.client_phone,
    client_email:  d.client_email || null,
    service_name:  service.name,
    price_cents:   service.price_cents ?? 0,
    status:        'confirmed',
  })

  if (error) {
    // The exclusion constraint / unique index catch two visitors racing for one slot.
    if (isSlotConflict(error)) {
      return NextResponse.json({ code: 'SLOT_OCCUPIED', error: 'This time slot is already booked.' }, { status: 409 })
    }
    logger.error({ event: 'booking_insert_failed', orgId: d.org_id, err: error })
    return NextResponse.json({ code: 'SERVER_ERROR', error: 'Booking could not be created. Please try again.' }, { status: 500 })
  }

  logger.info({ event: 'booking_created', bookingId: id, orgId: d.org_id, masterId: d.master_id, date: d.date })
  after(() => notifyNewBooking(id, d.sms_consent))

  return NextResponse.json({ id, time: d.time, duration_min: duration, price_cents: service.price_cents ?? 0 })
}
