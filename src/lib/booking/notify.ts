import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendBookingConfirmation, sendBookingNotification } from '@/lib/email'
import { sendSMS, smsConfirmation, SMS_ENABLED } from '@/lib/sms'
import { logger } from '@/lib/logger'

// Messages about a new booking. All content comes from the database row.
// Best effort: failures are logged, never surfaced to the client.
export async function notifyNewBooking(bookingId: string, smsConsent: boolean): Promise<void> {
  try {
    const { data: booking } = await supabase
      .from('bookings')
      .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot')
      .eq('id', bookingId)
      .maybeSingle()
    if (!booking) return

    const [{ data: org }, { data: master }] = await Promise.all([
      supabase.from('organizations').select('name, owner_id, timezone').eq('id', booking.org_id).single(),
      supabase.from('staff').select('name').eq('id', booking.master_id).maybeSingle(),
    ])
    if (!org) return

    const price      = Math.round((booking.price_cents || 0) / 100)
    const masterName = master?.name ?? ''
    const dateLabel  = new Date(booking.date + 'T12:00:00Z').toLocaleDateString('en-US', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    })

    if (booking.client_email) {
      await sendBookingConfirmation({
        to: booking.client_email, clientName: booking.client_name, salonName: org.name,
        masterName, serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
      }).catch(err => logger.error({ event: 'booking_email_client_failed', bookingId, err }))
    }

    const { data: userData } = await supabase.auth.admin.getUserById(org.owner_id)
    const ownerEmail = userData?.user?.email
    if (ownerEmail) {
      await sendBookingNotification({
        to: ownerEmail, salonName: org.name, clientName: booking.client_name,
        clientPhone: booking.client_phone || '—', masterName,
        serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
      }).catch(err => logger.error({ event: 'booking_email_owner_failed', bookingId, err }))
    }

    if (SMS_ENABLED && booking.client_phone) {
      if (smsConsent) {
        await supabase.from('sms_consent').upsert(
          { org_id: booking.org_id, phone: booking.client_phone, consented: true },
          { onConflict: 'org_id,phone' },
        )
      }
      const { data: consent } = await supabase
        .from('sms_consent').select('consented')
        .eq('org_id', booking.org_id).eq('phone', booking.client_phone).maybeSingle()
      if (consent?.consented) {
        await sendSMS(booking.client_phone, smsConfirmation({
          clientName: booking.client_name, salonName: org.name, masterName,
          serviceName: booking.service_name, date: booking.date, time: booking.time_slot,
          timezone: org.timezone || 'America/New_York',
        })).catch(err => logger.warn({ event: 'booking_sms_failed', bookingId, err: String(err) }))
      }
    }
  } catch (err) {
    logger.error({ event: 'booking_notify_failed', bookingId, err })
  }
}
