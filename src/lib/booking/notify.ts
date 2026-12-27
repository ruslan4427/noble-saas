import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { sendBookingConfirmation, sendBookingNotification } from '@/lib/email'
import { sendSMS, smsConfirmation, SMS_ENABLED } from '@/lib/sms'
import { logger } from '@/lib/logger'
import { visitDate } from '@/lib/email-templates'
import { issueLink } from '@/lib/booking/manage-token'
import { pushOrSms } from '@/lib/client/push'
import { pushOwner } from '@/lib/owner/push'
import { toAmPm } from '@/lib/time'

// Messages about a new booking. All content comes from the database row.
// Best effort: failures are logged, never surfaced to the client.
/** `fromOwner`: the salon made this booking itself (spec 007): the client hears as usual, the owner gets no copy. */
export async function notifyNewBooking(bookingId: string, smsConsent: boolean, opts: { fromOwner?: boolean } = {}): Promise<void> {
  try {
    const { data: booking } = await supabase
      .from('bookings')
      .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot')
      .eq('id', bookingId)
      .maybeSingle()
    if (!booking) return

    const [{ data: org }, { data: master }] = await Promise.all([
      supabase.from('organizations').select('name, owner_id, timezone, address').eq('id', booking.org_id).single(),
      supabase.from('staff').select('name').eq('id', booking.master_id).maybeSingle(),
    ])
    if (!org) return

    const price      = Math.round((booking.price_cents || 0) / 100)
    const masterName = master?.name ?? ''
    const dateLabel  = visitDate(booking.date)
    // Spec 005: one manage link for this message set (null while the SQL is not run).
    const manageUrl  = await issueLink(booking.id, booking.date, org.timezone || 'America/New_York')

    if (booking.client_email) {
      await sendBookingConfirmation({
        to: booking.client_email, clientName: booking.client_name, salonName: org.name,
        masterName, serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
        address: org.address, manageUrl,
      }).catch(err => logger.error({ event: 'booking_email_client_failed', bookingId, err }))
    }

    const { data: userData } = opts.fromOwner ? { data: null } : await supabase.auth.admin.getUserById(org.owner_id)
    const ownerEmail = userData?.user?.email
    if (ownerEmail) {
      await sendBookingNotification({
        to: ownerEmail, salonName: org.name, clientName: booking.client_name,
        clientPhone: booking.client_phone || '—', masterName,
        serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, price,
      }).catch(err => logger.error({ event: 'booking_email_owner_failed', bookingId, err }))
    }
    // Spec 007: push to the owner's Noble Booking Business app (nothing until a phone is registered).
    if (!opts.fromOwner) await pushOwner('new', { bookingId: booking.id, orgId: booking.org_id, clientName: booking.client_name, serviceName: booking.service_name, date: dateLabel, time: booking.time_slot, masterName })

    if (SMS_ENABLED && booking.client_phone && smsConsent) {
      await supabase.from('sms_consent').upsert(
        { org_id: booking.org_id, phone: booking.client_phone, consented: true },
        { onConflict: 'org_id,phone' },
      )
    }
    // Spec 006: push to the Noble app first; the SMS is the fallback (no change while the app is dark).
    const sms = async () => {
      if (!SMS_ENABLED || !booking.client_phone) return
      const { data: consent } = await supabase
        .from('sms_consent').select('consented')
        .eq('org_id', booking.org_id).eq('phone', booking.client_phone).maybeSingle()
      if (consent?.consented) {
        await sendSMS(booking.client_phone, smsConfirmation({
          clientName: booking.client_name, salonName: org.name, masterName,
          serviceName: booking.service_name, date: booking.date, time: booking.time_slot,
          timezone: org.timezone || 'America/New_York', manageUrl,
        })).catch(err => logger.warn({ event: 'booking_sms_failed', bookingId, err: String(err) }))
      }
    }
    await pushOrSms(booking.client_phone, {
      title: org.name,
      body: `Booked: ${booking.service_name}${masterName ? ` with ${masterName}` : ''}, ${dateLabel} at ${toAmPm(String(booking.time_slot).slice(0, 5))}.`,
      data: { kind: 'booking_confirmed', booking_id: booking.id },
    }, sms)
  } catch (err) {
    logger.error({ event: 'booking_notify_failed', bookingId, err })
  }
}
