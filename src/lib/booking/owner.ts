// Spec 007 · booking changes made by the salon owner: manual booking (walk-in / call), move, status, cancel.
// Used by /api/owner/bookings* (the business app) and, after its migration, by the web dashboard, so both run
// the same checks as online booking (validateBookingSlot + the DB overlap constraint) and send the same messages.
// Every function takes the owner's org id and touches only bookings of that org.
import { randomUUID } from 'crypto'
import type { OwnerBookingCreate } from '@shared/owner-api'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { localToUtcMs, toMinutes } from '@/lib/slots'
import { validateBookingSlot } from '@/lib/booking-validation'
import { isSlotConflict, MAX_DAYS_AHEAD } from '@/lib/booking/request'
import { moveBooking } from '@/lib/booking/move'
import { notifyNewBooking } from '@/lib/booking/notify'
import { extendLinks, issueLink } from '@/lib/booking/manage-token'
import { deleteLookForBooking } from '@/lib/ai-looks/service'
import { pushOrSms } from '@/lib/client/push'
import { sendClientCancelled, sendClientRescheduled, sendOwnerRescheduled } from '@/lib/email'
import { sendSMS, smsCancellation, smsReschedule, SMS_ENABLED } from '@/lib/sms'
import { visitDate, SITE } from '@/lib/email-templates'
import { toAmPm } from '@/lib/time'
import { logger } from '@/lib/logger'

export const ACTIVE = ['confirmed', 'pending']
/** A walk-in may be logged a little after it started. */
export const OWNER_PAST_GRACE_MS = 12 * 3600_000

export type OwnerResult<T = object> =
  | ({ ok: true; notify: () => Promise<void> } & T)
  | { ok: false; status: number; code: string; error: string }
const fail = (status: number, code: string, error: string) => ({ ok: false as const, status, code, error })
const nothing = async () => {}
const safe = (event: string, id: string) => (err: unknown) => logger.error({ event, bookingId: id, err })

interface Row { id: string; org_id: string; master_id: string; client_name: string; client_phone: string | null; client_email: string | null; service_name: string; date: string; time_slot: string; status: string }

async function ownBooking(orgId: string, bookingId: string): Promise<Row | null> {
  const { data } = await db.from('bookings')
    .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, date, time_slot, status')
    .eq('id', bookingId).eq('org_id', orgId).maybeSingle()
  return (data as Row | null) ?? null
}

async function smsAllowed(orgId: string, phone: string | null): Promise<boolean> {
  if (!SMS_ENABLED || !phone) return false
  const { data } = await db.from('sms_consent').select('consented').eq('org_id', orgId).eq('phone', phone).maybeSingle()
  return !!data?.consented
}

async function salon(orgId: string) {
  const { data } = await db.from('organizations').select('name, slug, owner_id, timezone, address').eq('id', orgId).maybeSingle()
  return data as { name: string; slug: string; owner_id: string; timezone: string | null; address: string | null } | null
}
async function staffName(id: string): Promise<string> {
  const { data } = await db.from('staff').select('name').eq('id', id).maybeSingle()
  return (data as { name?: string } | null)?.name ?? ''
}

// ── Manual booking ─────────────────────────────────────────────────────────────────────────────────────
export async function createByOwner(orgId: string, d: OwnerBookingCreate, nowMs = Date.now()): Promise<OwnerResult<{ id: string; duration_min: number; price_cents: number }>> {
  const [orgRes, masterRes, serviceRes] = await Promise.all([
    db.from('organizations').select('id, timezone').eq('id', orgId).maybeSingle(),
    db.from('staff').select('id').eq('id', d.master_id).eq('org_id', orgId).eq('is_active', true).maybeSingle(),
    db.from('services').select('name, price_cents, duration_min').eq('id', d.service_id).eq('org_id', orgId).eq('is_active', true).maybeSingle(),
  ])
  if (!orgRes.data || !masterRes.data || !serviceRes.data) return fail(404, 'NOT_FOUND', 'This service or barber is not available.')
  const service = serviceRes.data as { name: string; price_cents: number | null; duration_min: number | null }
  const duration = service.duration_min && service.duration_min > 0 ? service.duration_min : 30
  const tz = (orgRes.data as { timezone: string | null }).timezone || 'UTC'

  const startMs = localToUtcMs(d.date, toMinutes(d.time), tz)
  if (!Number.isFinite(startMs)) return fail(400, 'invalid_time', 'Invalid time.')
  if (startMs < nowMs - OWNER_PAST_GRACE_MS) return fail(400, 'past_slot', 'This time has already passed.')
  if (startMs - nowMs > MAX_DAYS_AHEAD * 86400_000) return fail(400, 'too_far', 'This date is too far ahead.')
  const endMs = startMs + duration * 60_000
  const slotStartUtc = new Date(startMs).toISOString(), slotEndUtc = new Date(endMs).toISOString()

  const invalid = await validateBookingSlot({ orgId, masterId: d.master_id, date: d.date, durationMin: duration, slotStartUtc, slotEndUtc })
  if (invalid) return fail(invalid.status, invalid.code === 'booking_overlap' ? 'SLOT_OCCUPIED' : invalid.code, invalid.message)

  const reminderMs = startMs - 2 * 3600_000
  const id = randomUUID()
  const { error } = await db.from('bookings').insert({
    id, org_id: orgId, master_id: d.master_id, date: d.date, time_slot: d.time,
    start_time: slotStartUtc, end_time: slotEndUtc, duration_min: duration,
    // no reminder for a visit that starts in less than 2 hours (it would go out at once)
    reminder_at: new Date(reminderMs).toISOString(), reminder_sent: reminderMs <= nowMs,
    client_name: d.client_name, client_phone: d.client_phone || '', client_email: d.client_email || null,
    service_name: service.name, price_cents: service.price_cents ?? 0, status: 'confirmed',
  })
  if (error) {
    if (isSlotConflict(error)) return fail(409, 'SLOT_OCCUPIED', 'This time slot is already booked.')
    logger.error({ event: 'owner_booking_insert_failed', orgId, err: error })
    return fail(500, 'SERVER_ERROR', 'Booking could not be created. Please try again.')
  }
  logger.info({ event: 'booking_created_by_owner', bookingId: id, orgId, masterId: d.master_id, date: d.date })
  // The client hears about it as after an online booking (email; SMS only with earlier consent; app push).
  // The owner made it, so no owner email or push.
  return { ok: true, id, duration_min: duration, price_cents: service.price_cents ?? 0,
    notify: d.notify_client ? () => notifyNewBooking(id, false, { fromOwner: true }) : nothing }
}

// ── Move ───────────────────────────────────────────────────────────────────────────────────────────────
export async function moveByOwner(orgId: string, bookingId: string, to: { date: string; time: string; master_id?: string }, notifyClient = true): Promise<OwnerResult> {
  const row = await ownBooking(orgId, bookingId)
  if (!row) return fail(404, 'NOT_FOUND', 'Booking not found.')
  if (!ACTIVE.includes(row.status)) return fail(409, 'NOT_ACTIVE', 'This booking is no longer active.')
  const moved = await moveBooking({ bookingId, newDate: to.date, newTime: to.time, newMasterId: to.master_id })
  if (!moved.ok) return moved
  // Earlier "Manage booking" links follow the booking to its new day, whatever the owner chose about messages.
  await extendLinks(bookingId, to.date, moved.tz).catch(safe('owner_move_links_failed', bookingId))
  return { ok: true, notify: () => notifyOwnerMoved(bookingId, moved.old, notifyClient) }
}

/** Messages after the owner moved a booking: the client (if asked) and the owner's email copy, as the dashboard does. */
export async function notifyOwnerMoved(bookingId: string, old: { date: string; time: string }, notifyClient = true): Promise<void> {
  try {
    const { data: b } = await db.from('bookings')
      .select('id, org_id, master_id, client_name, client_phone, client_email, service_name, date, time_slot').eq('id', bookingId).maybeSingle()
    if (!b) return
    const org = await salon(b.org_id)
    if (!org) return
    const tz = org.timezone || 'America/New_York'
    const time = String(b.time_slot).slice(0, 5)
    const masterName = await staffName(b.master_id)
    const was = `${visitDate(old.date)} at ${toAmPm(old.time)}`
    const visit = { salonName: org.name, masterName, serviceName: b.service_name, date: visitDate(b.date), time, address: org.address }

    const { data: u } = await db.auth.admin.getUserById(org.owner_id)
    const ownerEmail = u?.user?.email
    if (ownerEmail) await sendOwnerRescheduled({ ...visit, to: ownerEmail, clientName: b.client_name, clientPhone: b.client_phone || '—', was, by: 'owner' }).catch(safe('owner_move_owner_email_failed', b.id))
    if (!notifyClient) return

    const link = await issueLink(b.id, b.date, tz).catch(() => null)
    if (b.client_email) await sendClientRescheduled({ ...visit, to: b.client_email, clientName: b.client_name, was, by: 'salon', manageUrl: link }).catch(safe('owner_move_client_email_failed', b.id))
    const sms = async () => {
      if (await smsAllowed(b.org_id, b.client_phone)) {
        await sendSMS(b.client_phone!, smsReschedule({ clientName: b.client_name, salonName: org.name, masterName, serviceName: b.service_name, date: b.date, time, timezone: tz, oldDate: old.date, oldTime: old.time, manageUrl: link }))
          .catch(safe('owner_move_sms_failed', b.id))
      }
    }
    await pushOrSms(b.client_phone, { title: org.name, body: `New time: ${visit.date} at ${toAmPm(time)} (was ${was}).`, data: { kind: 'booking_moved', booking_id: b.id } }, sms)
  } catch (err) {
    logger.error({ event: 'owner_move_notify_failed', bookingId, err })
  }
}

// ── Status (done, no-show, back to confirmed) ─────────────────────────────────────────────────────────
export async function setStatusByOwner(orgId: string, bookingId: string, status: 'confirmed' | 'completed' | 'no_show'): Promise<OwnerResult> {
  const { data, error } = await db.from('bookings').update({ status }).eq('id', bookingId).eq('org_id', orgId).neq('status', 'cancelled').select('id')
  if (error) { logger.error({ event: 'owner_status_failed', bookingId, err: error }); return fail(500, 'SERVER_ERROR', 'Could not update. Please try again.') }
  if (!data?.length) return (await ownBooking(orgId, bookingId)) ? fail(409, 'NOT_ACTIVE', 'This booking is cancelled.') : fail(404, 'NOT_FOUND', 'Booking not found.')
  return { ok: true, notify: nothing }
}

// ── Cancel ─────────────────────────────────────────────────────────────────────────────────────────────
export async function cancelByOwner(orgId: string, bookingId: string, notifyClient = true): Promise<OwnerResult> {
  const { data, error } = await db.from('bookings').update({ status: 'cancelled' })
    .eq('id', bookingId).eq('org_id', orgId).in('status', ACTIVE).select('id')
  if (error) { logger.error({ event: 'owner_cancel_failed', bookingId, err: error }); return fail(500, 'SERVER_ERROR', 'Could not cancel. Please try again.') }
  if (!data?.length) return (await ownBooking(orgId, bookingId)) ? fail(409, 'NOT_ACTIVE', 'This booking is no longer active.') : fail(404, 'NOT_FOUND', 'Booking not found.')
  logger.info({ event: 'booking_cancelled_by_owner', bookingId, orgId })
  await deleteLookForBooking(bookingId).catch(safe('owner_cancel_look_delete_failed', bookingId))
  return { ok: true, notify: notifyClient ? () => notifyOwnerCancelled(bookingId) : nothing }
}

async function notifyOwnerCancelled(bookingId: string): Promise<void> {
  try {
    const b = await db.from('bookings').select('id, org_id, master_id, client_name, client_phone, client_email, service_name, date, time_slot').eq('id', bookingId).maybeSingle()
    const row = b.data as Row | null
    if (!row) return
    const org = await salon(row.org_id)
    if (!org) return
    const tz = org.timezone || 'America/New_York'
    const time = String(row.time_slot).slice(0, 5)
    const masterName = await staffName(row.master_id)
    const visit = { salonName: org.name, masterName, serviceName: row.service_name, date: visitDate(row.date), time, address: org.address }
    if (row.client_email) await sendClientCancelled({ ...visit, to: row.client_email, clientName: row.client_name, by: 'salon', bookUrl: `${SITE}/salon/${org.slug}` }).catch(safe('owner_cancel_client_email_failed', row.id))
    const sms = async () => {
      if (await smsAllowed(row.org_id, row.client_phone)) {
        await sendSMS(row.client_phone!, smsCancellation({ clientName: row.client_name, salonName: org.name, masterName, serviceName: row.service_name, date: row.date, time, timezone: tz }))
          .catch(safe('owner_cancel_sms_failed', row.id))
      }
    }
    await pushOrSms(row.client_phone, { title: org.name, body: `Your ${visit.date} ${toAmPm(time)} booking was cancelled by the salon.`, data: { kind: 'booking_cancelled', booking_id: row.id } }, sms)
  } catch (err) {
    logger.error({ event: 'owner_cancel_notify_failed', bookingId, err })
  }
}
