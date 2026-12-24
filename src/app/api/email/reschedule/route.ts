import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendBookingReminder } from '@/lib/email'
import { requireBookingOwner } from '@/lib/auth'
import { logger } from '@/lib/logger'

// Owner moved a booking in the dashboard: tell the client and the owner.
// Caller must own the booking's org; client contact details come from the database.
export async function POST(req: NextRequest) {
  try {
    const { booking_id, old_date, old_time } = await req.json()
    const auth = await requireBookingOwner(req, booking_id)
    if (!auth.ok) return auth.response

    const { data: booking } = await supabase
      .from('bookings')
      .select('org_id, master_id, client_name, client_email, service_name, date, time_slot')
      .eq('id', booking_id)
      .single()
    if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })

    const [{ data: org }, { data: master }] = await Promise.all([
      supabase.from('organizations').select('name, owner_id').eq('id', booking.org_id).single(),
      supabase.from('staff').select('name').eq('id', booking.master_id).maybeSingle(),
    ])
    if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 })

    const { data: userData } = await supabase.auth.admin.getUserById(org.owner_id)
    const ownerEmail = userData?.user?.email

    const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
    const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
    })
    const oldTime = typeof old_time === 'string' && /^\d{2}:\d{2}/.test(old_time) ? old_time.slice(0, 5) : ''
    const was = isDate(old_date) ? `${fmt(old_date)}${oldTime ? ` at ${oldTime}` : ''}` : ''
    const newLabel = fmt(booking.date)
    const masterName = master?.name ?? ''
    const results: Record<string, string> = {}

    if (booking.client_email) {
      const res = await sendBookingReminder({
        to: booking.client_email,
        clientName: booking.client_name,
        salonName: org.name,
        masterName,
        serviceName: booking.service_name,
        date: was ? `${newLabel} (rescheduled from ${was})` : newLabel,
        time: booking.time_slot,
      })
      results.clientEmail = res.data?.id ? 'sent' : 'failed'
    }

    if (ownerEmail) {
      const res = await sendBookingReminder({
        to: ownerEmail,
        clientName: `[RESCHEDULED] ${booking.client_name}`,
        salonName: org.name,
        masterName,
        serviceName: booking.service_name,
        date: was ? `${newLabel} (was: ${was})` : newLabel,
        time: booking.time_slot,
      })
      results.ownerEmail = res.data?.id ? 'sent' : 'failed'
    }

    return NextResponse.json({ ok: true, results })
  } catch (err) {
    logger.error({ event: 'reschedule_email_failed', err })
    return NextResponse.json({ error: 'Failed to send notifications' }, { status: 500 })
  }
}
