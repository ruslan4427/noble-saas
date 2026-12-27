/* eslint-disable @typescript-eslint/no-unused-vars -- typed vi.fn mocks */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// A small fake of the supabase query builder: records every call, answers per table.
type Q = { table: string; op: string; filters: [string, string, unknown][]; payload?: unknown }
const st = {
  queries: [] as Q[],
  rows: {} as Record<string, unknown>,        // maybeSingle answers by table
  updateResult: [{ id: 'b1' }] as unknown[] | null,
  insertError: null as unknown,
  consent: true,
}
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: (table: string) => {
    const q: Q = { table, op: 'select', filters: [] }
    st.queries.push(q)
    const b: Record<string, unknown> = {}
    const f = (k: string) => (col: string, v: unknown) => { q.filters.push([k, col, v]); return b }
    Object.assign(b, {
      select: () => b, eq: f('eq'), neq: f('neq'), in: f('in'),
      update: (p: unknown) => { q.op = 'update'; q.payload = p; return b },
      insert: async (p: unknown) => { q.op = 'insert'; q.payload = p; return { error: st.insertError } },
      maybeSingle: async () => ({ data: table === 'sms_consent' ? { consented: st.consent } : st.rows[table] ?? null }),
      then: (res: (x: unknown) => unknown) => res({ data: q.op === 'update' ? st.updateResult : null, error: null }),
    })
    return b
  },
  auth: { admin: { getUserById: async () => ({ data: { user: { email: 'owner@x.co' } } }) } },
} }))
const validate = vi.fn(async (_p?: unknown) => null as unknown)
vi.mock('@/lib/booking-validation', () => ({ validateBookingSlot: (p: unknown) => validate(p) }))
const move = vi.fn(async (_p?: unknown) => ({ ok: true, orgId: 'o1', masterId: 'm1', old: { date: '2027-01-05', time: '10:00' }, tz: 'America/Chicago' }) as unknown)
vi.mock('@/lib/booking/move', () => ({ moveBooking: (p: unknown) => move(p) }))
const notifyNew = vi.fn(async (..._a: unknown[]) => {})
vi.mock('@/lib/booking/notify', () => ({ notifyNewBooking: (...a: unknown[]) => notifyNew(...a) }))
vi.mock('@/lib/booking/manage-token', () => ({ extendLinks: vi.fn(async () => {}), issueLink: vi.fn(async () => 'https://www.noblelink.app/b/tok') }))
const lookDel = vi.fn(async (_id?: string) => true)
vi.mock('@/lib/ai-looks/service', () => ({ deleteLookForBooking: (id: string) => lookDel(id) }))
const push = vi.fn(async (_p: unknown, _m: unknown, sms: () => Promise<unknown>) => { await sms(); return 'sms' })
vi.mock('@/lib/client/push', () => ({ pushOrSms: (p: unknown, m: unknown, s: () => Promise<unknown>) => push(p, m, s) }))
const mail = { cancelled: vi.fn(async (_p?: unknown) => ({})), moved: vi.fn(async (_p?: unknown) => ({})), ownerMoved: vi.fn(async (_p?: unknown) => ({})) }
vi.mock('@/lib/email', () => ({
  sendClientCancelled: (p: unknown) => mail.cancelled(p), sendClientRescheduled: (p: unknown) => mail.moved(p), sendOwnerRescheduled: (p: unknown) => mail.ownerMoved(p),
}))
const sms = vi.fn(async (_to?: string, _b?: string) => ({ sid: 's' }))
vi.mock('@/lib/sms', () => ({ SMS_ENABLED: true, sendSMS: (to: string, b: string) => sms(to, b), smsCancellation: () => 'cancel-text', smsReschedule: () => 'move-text' }))

import { createByOwner, moveByOwner, cancelByOwner, setStatusByOwner } from './owner'

const M = '11111111-1111-4111-8111-111111111111', S = '22222222-2222-4222-8222-222222222222'
const NOW = Date.parse('2027-01-05T15:00:00Z') // 9:00 AM in Chicago
const input = { master_id: M, service_id: S, date: '2027-01-05', time: '15:00', client_name: 'Walk In', client_phone: '+13035550123', client_email: 'w@x.co', notify_client: true }
const BOOKING = { id: 'b1', org_id: 'o1', master_id: 'm1', client_name: 'Riley', client_phone: '+13035550123', client_email: 'r@x.co', service_name: 'Haircut', date: '2027-01-06', time_slot: '11:00', status: 'confirmed' }

beforeEach(() => {
  st.queries = []; st.updateResult = [{ id: 'b1' }]; st.insertError = null; st.consent = true
  st.rows = {
    organizations: { id: 'o1', timezone: 'America/Chicago', name: 'Chop Chop', slug: 'chop-chop', owner_id: 'u1', address: null },
    staff: { id: M, name: 'Marco' },
    services: { name: 'Haircut', price_cents: 3500, duration_min: 45 },
    bookings: { ...BOOKING },
  }
  for (const f of [validate, move, notifyNew, lookDel, push, sms, mail.cancelled, mail.moved, mail.ownerMoved]) f.mockClear()
})
const inserted = () => st.queries.find((q) => q.op === 'insert')?.payload as Record<string, unknown>

describe('createByOwner (walk-in / phone booking)', () => {
  it('same checks as online, price and duration from the service, client told, owner not', async () => {
    const r = await createByOwner('o1', input, NOW)
    expect(r.ok).toBe(true)
    expect(validate).toHaveBeenCalledWith(expect.objectContaining({ orgId: 'o1', masterId: M, date: '2027-01-05', durationMin: 45 }))
    expect(inserted()).toMatchObject({ org_id: 'o1', master_id: M, time_slot: '15:00', duration_min: 45, price_cents: 3500, service_name: 'Haircut', status: 'confirmed', client_phone: '+13035550123', reminder_sent: false })
    expect(inserted().start_time).toBe('2027-01-05T21:00:00.000Z')
    if (r.ok) await r.notify()
    expect(notifyNew).toHaveBeenCalledWith(r.ok && r.id, false, { fromOwner: true })
  })
  it('a visit in under 2 hours gets no reminder; a walk-in a bit in the past is allowed; long past is not', async () => {
    await createByOwner('o1', { ...input, time: '09:30' }, NOW)
    expect(inserted().reminder_sent).toBe(true)
    st.queries = []
    expect((await createByOwner('o1', { ...input, time: '08:30' }, NOW)).ok).toBe(true)
    const old = await createByOwner('o1', { ...input, date: '2027-01-03' }, NOW)
    expect(old).toMatchObject({ ok: false, status: 400, code: 'past_slot' })
  })
  it('barber or service of another salon: 404; taken slot: 409; notify off: no message', async () => {
    st.rows.services = null
    expect(await createByOwner('o1', input, NOW)).toMatchObject({ ok: false, status: 404 })
    st.rows.services = { name: 'Haircut', price_cents: 3500, duration_min: 45 }
    validate.mockResolvedValueOnce({ code: 'booking_overlap', message: 'Taken', status: 409 })
    expect(await createByOwner('o1', input, NOW)).toMatchObject({ ok: false, status: 409, code: 'SLOT_OCCUPIED' })
    st.insertError = { code: '23P01' }
    expect(await createByOwner('o1', input, NOW)).toMatchObject({ ok: false, status: 409, code: 'SLOT_OCCUPIED' })
    st.insertError = null
    const r = await createByOwner('o1', { ...input, notify_client: false }, NOW)
    if (r.ok) await r.notify()
    expect(notifyNew).not.toHaveBeenCalled()
  })
  it('walk-in without phone or email is stored with an empty phone', async () => {
    await createByOwner('o1', { ...input, client_phone: '', client_email: '' }, NOW)
    expect(inserted()).toMatchObject({ client_phone: '', client_email: null })
  })
})

describe('moveByOwner', () => {
  it('only the owner\'s org; cancelled bookings stay put', async () => {
    st.rows.bookings = null
    expect(await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00' })).toMatchObject({ ok: false, status: 404 })
    expect(st.queries.find((q) => q.table === 'bookings')?.filters).toContainEqual(['eq', 'org_id', 'o1'])
    st.rows.bookings = { ...BOOKING, status: 'cancelled' }
    expect(await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00' })).toMatchObject({ ok: false, status: 409 })
    expect(move).not.toHaveBeenCalled()
  })
  it('moves through the shared move (owner mode) and tells the client by email, SMS (consent) and owner copy', async () => {
    const r = await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00', master_id: M })
    expect(move).toHaveBeenCalledWith({ bookingId: 'b1', newDate: '2027-01-07', newTime: '12:00', newMasterId: M })
    if (r.ok) await r.notify()
    expect(mail.moved).toHaveBeenCalledWith(expect.objectContaining({ to: 'r@x.co', by: 'salon', was: 'Tue, Jan 5 at 10:00 AM', manageUrl: 'https://www.noblelink.app/b/tok' }))
    expect(mail.ownerMoved).toHaveBeenCalledWith(expect.objectContaining({ to: 'owner@x.co', by: 'owner' }))
    expect(sms).toHaveBeenCalledWith('+13035550123', 'move-text')
  })
  it('notify_client false: owner copy only; no SMS without consent', async () => {
    const r = await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00' }, false)
    if (r.ok) await r.notify()
    expect(mail.moved).not.toHaveBeenCalled(); expect(sms).not.toHaveBeenCalled(); expect(mail.ownerMoved).toHaveBeenCalled()
    st.consent = false
    const r2 = await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00' })
    if (r2.ok) await r2.notify()
    expect(mail.moved).toHaveBeenCalled(); expect(sms).not.toHaveBeenCalled()
  })
  it('a failed move is passed through (e.g. slot taken)', async () => {
    move.mockResolvedValueOnce({ ok: false, status: 409, code: 'SLOT_OCCUPIED', error: 'Taken' })
    expect(await moveByOwner('o1', 'b1', { date: '2027-01-07', time: '12:00' })).toMatchObject({ ok: false, code: 'SLOT_OCCUPIED' })
  })
})

describe('cancelByOwner', () => {
  it('active booking of this org: cancelled, AI look removed, client told (email, SMS with consent)', async () => {
    const r = await cancelByOwner('o1', 'b1')
    const up = st.queries.find((q) => q.op === 'update')!
    expect(up.payload).toEqual({ status: 'cancelled' })
    expect(up.filters).toEqual(expect.arrayContaining([['eq', 'org_id', 'o1'], ['in', 'status', ['confirmed', 'pending']]]))
    expect(lookDel).toHaveBeenCalledWith('b1')
    if (r.ok) await r.notify()
    expect(mail.cancelled).toHaveBeenCalledWith(expect.objectContaining({ to: 'r@x.co', by: 'salon', bookUrl: 'https://www.noblelink.app/salon/chop-chop' }))
    expect(sms).toHaveBeenCalledWith('+13035550123', 'cancel-text')
  })
  it('already cancelled 409; another salon\'s booking 404; notify off: silent', async () => {
    st.updateResult = []
    expect(await cancelByOwner('o1', 'b1')).toMatchObject({ ok: false, status: 409 })
    st.rows.bookings = null
    expect(await cancelByOwner('o1', 'b1')).toMatchObject({ ok: false, status: 404 })
    st.updateResult = [{ id: 'b1' }]; st.rows.bookings = { ...BOOKING }
    const r = await cancelByOwner('o1', 'b1', false)
    if (r.ok) await r.notify()
    expect(mail.cancelled).not.toHaveBeenCalled(); expect(sms).not.toHaveBeenCalled()
  })
})

describe('setStatusByOwner', () => {
  it('done / no-show on a booking of this org that is not cancelled; no messages', async () => {
    const r = await setStatusByOwner('o1', 'b1', 'completed')
    expect(r.ok).toBe(true)
    const up = st.queries.find((q) => q.op === 'update')!
    expect(up.payload).toEqual({ status: 'completed' })
    expect(up.filters).toEqual(expect.arrayContaining([['eq', 'org_id', 'o1'], ['neq', 'status', 'cancelled']]))
    st.updateResult = []
    expect(await setStatusByOwner('o1', 'b1', 'no_show')).toMatchObject({ ok: false, status: 409 })
  })
})
