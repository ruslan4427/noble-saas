import { describe, it, expect, vi, beforeEach } from 'vitest'

type Res = { data: unknown; error: { code: string; message?: string } | null }
const db: { booking: Record<string, unknown> | null; update: Res; updates: Record<string, unknown>[]; filters: string[] } =
  { booking: null, update: { data: [{ id: 'b1' }], error: null }, updates: [], filters: [] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (table: string) => {
  const b: Record<string, unknown> = {}
  Object.assign(b, {
    select: () => b, eq: () => b, maybeSingle: async () => ({ data: { id: 'm' }, error: null }),
    single: async () => ({ data: table === 'bookings' ? db.booking : { timezone: 'America/Chicago' }, error: null }),
    update: (row: Record<string, unknown>) => { db.updates.push(row); const u: Record<string, unknown> = {}
      Object.assign(u, { eq: () => u, in: (c: string) => { db.filters.push(c); return u }, select: async () => db.update }); return u },
  })
  return b
} } }))
const validate = vi.fn()
vi.mock('@/lib/booking-validation', () => ({ validateBookingSlot: (...a: unknown[]) => validate(...a) }))

import { moveBooking } from './move'

const future = () => new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10)
beforeEach(() => {
  db.booking = { org_id: 'o1', master_id: 'm1', duration_min: 45, date: '2026-12-27', time_slot: '16:00:00', status: 'confirmed' }
  db.update = { data: [{ id: 'b1' }], error: null }; db.updates = []; db.filters = []
  validate.mockReset().mockResolvedValue(null)
})

describe('moveBooking (shared by owner and client)', () => {
  it('client move: same checks as booking, old time returned, reminder recalculated, only while active', async () => {
    const r = await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', asClient: true })
    expect(r).toMatchObject({ ok: true, old: { date: '2026-12-27', time: '16:00' }, masterId: 'm1' })
    expect(validate).toHaveBeenCalledWith(expect.objectContaining({ masterId: 'm1', durationMin: 45, excludeBookingId: 'b1' }))
    expect(db.updates[0]).toMatchObject({ time_slot: '11:00', reminder_sent: false })
    expect(db.filters).toContain('status')
  })
  it('moved to less than 2 h away: no reminder right after the reschedule message', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-05T15:00:00Z')) // 9:00 AM in Chicago
    try {
      await moveBooking({ bookingId: 'b1', newDate: '2027-01-05', newTime: '10:00', asClient: true })
      expect(db.updates[0]).toMatchObject({ reminder_at: '2027-01-05T14:00:00.000Z', reminder_sent: true })
      await moveBooking({ bookingId: 'b1', newDate: '2027-01-05', newTime: '12:00', asClient: true })
      expect(db.updates[1]).toMatchObject({ reminder_at: '2027-01-05T16:00:00.000Z', reminder_sent: false })
    } finally { vi.useRealTimers() }
  })
  it('slot taken (validation) → 409 SLOT_OCCUPIED', async () => {
    validate.mockResolvedValue({ code: 'booking_overlap', message: 'taken', status: 409 })
    expect(await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', asClient: true })).toMatchObject({ ok: false, status: 409, code: 'SLOT_OCCUPIED' })
    expect(db.updates).toHaveLength(0)
  })
  it('race lost at the database (exclusion constraint) → 409 SLOT_OCCUPIED', async () => {
    db.update = { data: null, error: { code: '23P01' } }
    expect(await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', asClient: true })).toMatchObject({ ok: false, status: 409, code: 'SLOT_OCCUPIED' })
  })
  it('client cannot move a cancelled booking, or one cancelled in the meantime', async () => {
    db.booking = { ...db.booking, status: 'cancelled' }
    expect(await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', asClient: true })).toMatchObject({ ok: false, code: 'NOT_ACTIVE' })
    db.booking = { ...db.booking, status: 'confirmed' }; db.update = { data: [], error: null }
    expect(await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', asClient: true })).toMatchObject({ ok: false, code: 'NOT_ACTIVE' })
  })
  it('client cannot move into the past', async () => {
    expect(await moveBooking({ bookingId: 'b1', newDate: '2020-01-01', newTime: '11:00', asClient: true })).toMatchObject({ ok: false, code: 'past_slot' })
  })
  it('owner move keeps the old behaviour (no active filter, may change barber)', async () => {
    const r = await moveBooking({ bookingId: 'b1', newDate: future(), newTime: '11:00', newMasterId: 'm2' })
    expect(r).toMatchObject({ ok: true, masterId: 'm2' })
    expect(db.filters).toHaveLength(0)
  })
})
