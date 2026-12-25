import { z } from 'zod'
import { localToUtcMs, toMinutes } from '@/lib/slots'

// Public booking request. Price, duration, status and timestamps never come from the client.
export const BookingRequest = z.object({
  org_id:       z.string().uuid(),
  master_id:    z.string().uuid(),
  service_id:   z.string().uuid(),
  date:         z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time:         z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  client_name:  z.string().trim().min(2).max(100),
  client_phone: z.string().regex(/^\+[1-9]\d{6,14}$/),
  client_email: z.string().trim().email().max(254).optional().or(z.literal('')).or(z.null()),
  sms_consent:  z.boolean().optional().default(false),
})
export type BookingRequest = z.infer<typeof BookingRequest>

export const MAX_DAYS_AHEAD = 90

export type SlotTimes =
  | { ok: true; startMs: number; endMs: number; reminderMs: number }
  | { ok: false; code: 'past_slot' | 'too_far' | 'invalid_time'; status: number; message: string }

// Wall-clock date+time in the salon's timezone -> UTC instants.
export function slotTimes(date: string, time: string, durationMin: number, tz: string, nowMs = Date.now()): SlotTimes {
  const startMs = localToUtcMs(date, toMinutes(time), tz)
  if (!Number.isFinite(startMs) || durationMin <= 0) {
    return { ok: false, code: 'invalid_time', status: 400, message: 'Invalid time.' }
  }
  if (startMs <= nowMs) {
    return { ok: false, code: 'past_slot', status: 400, message: 'This time has already passed.' }
  }
  if (startMs - nowMs > MAX_DAYS_AHEAD * 86400_000) {
    return { ok: false, code: 'too_far', status: 400, message: 'This date is too far ahead.' }
  }
  const endMs = startMs + durationMin * 60_000
  return { ok: true, startMs, endMs, reminderMs: startMs - 2 * 3600_000 }
}

// Postgres errors that mean "someone took this slot first".
export function isSlotConflict(err: { code?: string } | null | undefined): boolean {
  return err?.code === '23P01' || err?.code === '23505'
}
