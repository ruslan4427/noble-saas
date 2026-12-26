import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendClientRescheduled, sendOwnerRescheduled } from '@/lib/email'
import { requireBookingOwner } from '@/lib/auth'
import { logger } from '@/lib/logger'
import { toAmPm } from '@/lib/time'
import { visitDate } from '@/lib/email-templates'
import { issueLink, extendLinks } from '@/lib/booking/manage-token'

// Owner moved a booking in the dashboard: tell the client and the owner.
// Caller must own the booking's org; client contact details come from the database.
export async function POST(req: NextRequest) {
  try {
    const { booking_id, old_date, old_time } = await req.json()
    const auth = await requireBookingOwner(req, booking_id)
    if (!auth.ok) return auth.response

    const { data: booking } = await supabase
      .from('bookings')
      .select('org_id, master_id, client_name, client_email, client_phone, service_name, date, time_slot')
      .eq('id', booking_id)
      .single()
    if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })

    const [{ data: org }, { data: master }] = await Promise.all([
      supabase.from('organizations').select('name, owner_id, timezone, address').eq('id', booking.org_id).single(),
      supabase.from('staff').select('name').eq('id', booking.master_id).maybeSingle(),
    ])
    if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 })

    const { data: userData } = await supabase.auth.admin.getUserById(org.owner_id)
    const ownerEmail = userData?.user?.email

    const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
    const fmt = visitDate
    const oldTime = typeof old_time === 'string' && /^\d{2}:\d{2}/.test(old_time) ? old_time.slice(0, 5) : ''
    const was = isDate(old_date) ? `${fmt(old_date)}${oldTime ? ` at ${toAmPm(oldTime)}` : ''}` : ''
    const newLabel = fmt(booking.date)
    const masterName = master?.name ?? ''
    const results: Record<string, string> = {}

    const visit = { salonName: org.name, masterName, serviceName: booking.service_name, date: newLabel, time: booking.time_slot, address: org.address }
    // Spec 005: earlier links follow the booking to its new day; the email carries a fresh one.
    const tz = org.timezone || 'America/New_York'
    await extendLinks(booking_id, booking.date, tz)
    const manageUrl = booking.client_email ? await issueLink(booking_id, booking.date, tz) : null
    if (booking.client_email) {
      const res = await sendClientRescheduled({ ...visit, to: booking.client_email, clientName: booking.client_name, was, by: 'salon', manageUrl })
      results.clientEmail = res.data?.id ? 'sent' : 'failed'
    }

    if (ownerEmail) {
      const res = await sendOwnerRescheduled({ ...visit, to: ownerEmail, clientName: booking.client_name, clientPhone: booking.client_phone || '—', was, by: 'owner' })
      results.ownerEmail = res.data?.id ? 'sent' : 'failed'
    }

    return NextResponse.json({ ok: true, results })
  } catch (err) {
    logger.error({ event: 'reschedule_email_failed', err })
    return NextResponse.json({ error: 'Failed to send notifications' }, { status: 500 })
  }
}
