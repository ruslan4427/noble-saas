import { NextResponse } from 'next/server'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendBookingReminder } from '@/lib/email'
import { sendSMS, smsReminder, SMS_ENABLED } from '@/lib/sms'
import { logger } from '@/lib/logger'
import { visitDate } from '@/lib/email-templates'
import { issueLink } from '@/lib/booking/manage-token'
import { pushOrSms } from '@/lib/client/push'
import { toAmPm } from '@/lib/time'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('id, client_name, client_email, client_phone, service_name, date, time_slot, org_id, master_id')
      .eq('reminder_sent', false)
      .eq('status', 'confirmed')
      .not('reminder_at', 'is', null)
      .lte('reminder_at', new Date().toISOString())
      // Never remind about an appointment that has already started (cron may run late).
      .gt('start_time', new Date().toISOString())

    if (error) throw error
    if (!bookings || bookings.length === 0) {
      return NextResponse.json({ ok: true, sent: 0 })
    }

    let emailSent = 0
    let smsSent = 0
    let pushSent = 0
    const errors: string[] = []

    for (const booking of bookings) {
      // Claim the booking first, so two overlapping runs never send the same reminder twice.
      const { data: claimed } = await supabase
        .from('bookings')
        .update({ reminder_sent: true, reminder_sent_at: new Date().toISOString() })
        .eq('id', booking.id)
        .eq('reminder_sent', false)
        .select('id')
      if (!claimed || claimed.length === 0) continue

      try {
        const [{ data: org }, { data: master }] = await Promise.all([
          supabase.from('organizations').select('name, timezone, address').eq('id', booking.org_id).single(),
          supabase.from('staff').select('name').eq('id', booking.master_id).single(),
        ])

        const salonName  = org?.name ?? 'Your salon'
        const masterName = master?.name ?? 'Your master'
        const timezone   = org?.timezone ?? 'America/New_York'

        const dateLabel = visitDate(booking.date)
        const manageUrl = await issueLink(booking.id, booking.date, timezone)

        // Email reminder
        if (booking.client_email) {
          await sendBookingReminder({
            to: booking.client_email,
            clientName: booking.client_name,
            salonName,
            masterName,
            serviceName: booking.service_name,
            date: dateLabel,
            time: booking.time_slot,
            address: org?.address ?? null,
            manageUrl,
          })
          emailSent++
        }

        // Spec 006: push to the Noble app first; SMS reminder only as the fallback (unchanged while the app is dark).
        const sms = async () => {
          if (!SMS_ENABLED || !booking.client_phone) return
          const { data: consent } = await supabase
            .from('sms_consent')
            .select('consented')
            .eq('org_id', booking.org_id)
            .eq('phone', booking.client_phone)
            .maybeSingle()

          if (consent?.consented) {
            const message = smsReminder({
              clientName:  booking.client_name,
              salonName,
              masterName,
              serviceName: booking.service_name,
              date:        booking.date,
              time:        booking.time_slot,
              timezone,
              manageUrl,
            })
            await sendSMS(booking.client_phone, message)
            smsSent++
          }
        }
        const via = await pushOrSms(booking.client_phone ?? null, {
          title: salonName,
          body: `Reminder: ${booking.service_name}${masterName ? ` with ${masterName}` : ''} at ${toAmPm(String(booking.time_slot).slice(0, 5))}.`,
          data: { kind: 'booking_reminder', booking_id: booking.id },
        }, sms)
        if (via !== 'sms') pushSent++

      } catch (err) {
        // Release the claim so the next run retries (only while the visit is still ahead).
        await supabase.from('bookings').update({ reminder_sent: false, reminder_sent_at: null }).eq('id', booking.id)
        errors.push(booking.id)
        logger.error({ event: 'reminder_failed', bookingId: booking.id, err })
      }
    }

    logger.info({ event: 'reminders_run', emailSent, smsSent, pushSent, total: bookings.length, failed: errors.length })
    // No details in the response: the GitHub Actions log that calls this is public.
    return NextResponse.json({ ok: true, emailSent, smsSent, pushSent, total: bookings.length, failed: errors.length })
  } catch (err) {
    logger.error({ event: 'reminders_cron_failed', err })
    return NextResponse.json({ error: 'Reminder run failed' }, { status: 500 })
  }
}
