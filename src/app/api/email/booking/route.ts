import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendBookingConfirmation, sendBookingNotification } from '@/lib/email'
import { sendSMS, smsConfirmation, SMS_ENABLED } from '@/lib/sms'
import { logger } from '@/lib/logger'

// Called by the public booking page right after it inserted a booking.
// Everything that goes into the messages (recipients included) is read from the
// booking row in the database, never from the request body, and only for a booking
// created in the last few minutes. The body only carries ids and the SMS opt-in tick.
const FRESH_BOOKING_MS = 15 * 60 * 1000

export async function POST(req: NextRequest) {
  try {
    const { org_id, booking_id, sms_consent } = await req.json()
    if (typeof org_id !== 'string' || typeof booking_id !== 'string') {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot, created_at')
      .eq('id', booking_id)
      .eq('org_id', org_id)
      .maybeSingle()

    if (!booking || Date.now() - new Date(booking.created_at).getTime() > FRESH_BOOKING_MS) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
    }

    const [{ data: org }, { data: master }] = await Promise.all([
      supabase.from('organizations').select('name, owner_id, timezone').eq('id', org_id).single(),
      supabase.from('staff').select('name').eq('id', booking.master_id).maybeSingle(),
    ])
    if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 })

    const { data: userData } = await supabase.auth.admin.getUserById(org.owner_id)
    const ownerEmail = userData?.user?.email
    const price      = Math.round((booking.price_cents || 0) / 100)
    const timezone   = org.timezone || 'America/New_York'
    const masterName = master?.name ?? ''
    const dateLabel  = new Date(booking.date + 'T12:00:00Z').toLocaleDateString('en-US', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    })
    const results: Record<string, string> = {}

    if (booking.client_email) {
      const res = await sendBookingConfirmation({
        to: booking.client_email, clientName: booking.client_name, salonName: org.name,
        masterName, serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
      })
      results.clientEmail = res.data?.id ? 'sent' : 'failed'
    }

    if (ownerEmail) {
      const res = await sendBookingNotification({
        to: ownerEmail, salonName: org.name, clientName: booking.client_name,
        clientPhone: booking.client_phone || '—', masterName,
        serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
      })
      results.ownerEmail = res.data?.id ? 'sent' : 'failed'
    }

    if (SMS_ENABLED && booking.client_phone) {
      if (sms_consent === true) {
        await supabase.from('sms_consent').upsert(
          { org_id, phone: booking.client_phone, consented: true },
          { onConflict: 'org_id,phone' },
        )
      }
      const { data: consent } = await supabase
        .from('sms_consent').select('consented')
        .eq('org_id', org_id).eq('phone', booking.client_phone).maybeSingle()

      if (consent?.consented) {
        const message = smsConfirmation({
          clientName: booking.client_name, salonName: org.name, masterName,
          serviceName: booking.service_name, date: booking.date, time: booking.time_slot, timezone,
        })
        try {
          const smsResult = await sendSMS(booking.client_phone, message)
          results.clientSMS = smsResult?.sid ? 'sent' : 'skipped'
        } catch (smsErr) {
          logger.warn({ event: 'booking_sms_failed', bookingId: booking.id, err: String(smsErr) })
          results.clientSMS = 'failed'
        }
      } else {
        results.clientSMS = 'no_consent'
      }
    }

    return NextResponse.json({ ok: true, results })
  } catch (err) {
    logger.error({ event: 'booking_email_route_failed', err })
    return NextResponse.json({ error: 'Failed to send notifications' }, { status: 500 })
  }
}
