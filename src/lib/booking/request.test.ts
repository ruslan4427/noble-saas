import { describe, it, expect } from 'vitest'
import { BookingRequest, slotTimes, isSlotConflict, MAX_DAYS_AHEAD } from './request'

const base = {
  org_id: '11111111-1111-4111-8111-111111111111',
  master_id: '22222222-2222-4222-8222-222222222222',
  service_id: '33333333-3333-4333-8333-333333333333',
  date: '2027-01-15', time: '10:00',
  client_name: 'Test Client', client_phone: '+12125550001',
}

describe('BookingRequest', () => {
  it('accepts a minimal valid request and defaults sms_consent', () => {
    const r = BookingRequest.safeParse(base)
    expect(r.success && r.data.sms_consent).toBe(false)
  })
  it('ignores client-sent price/status (not part of the schema)', () => {
    const r = BookingRequest.safeParse({ ...base, price_cents: 1, status: 'cancelled' })
    expect(r.success && !('price_cents' in r.data) && !('status' in r.data)).toBe(true)
  })
  it.each([
    ['bad time', { time: '25:00' }], ['AM/PM time', { time: '10:00 AM' }],
    ['bad date', { date: '15/01/2027' }], ['short name', { client_name: 'A' }],
    ['not E.164', { client_phone: '2125550001' }], ['bad email', { client_email: 'nope' }],
    ['non-uuid service', { service_id: 'x' }],
  ])('rejects %s', (_n, patch) => {
    expect(BookingRequest.safeParse({ ...base, ...patch }).success).toBe(false)
  })
})

describe('slotTimes', () => {
  const now = Date.parse('2027-01-10T12:00:00Z')
  it('uses the salon timezone, not the server/browser one', () => {
    const t = slotTimes('2027-01-15', '10:00', 45, 'America/New_York', now)
    expect(t.ok && new Date(t.startMs).toISOString()).toBe('2027-01-15T15:00:00.000Z')
    expect(t.ok && new Date(t.endMs).toISOString()).toBe('2027-01-15T15:45:00.000Z')
    expect(t.ok && new Date(t.reminderMs).toISOString()).toBe('2027-01-15T13:00:00.000Z')
  })
  it('rejects past and far-future slots', () => {
    expect(slotTimes('2027-01-10', '06:00', 30, 'America/New_York', now)).toMatchObject({ ok: false, code: 'past_slot' })
    const far = new Date(now + (MAX_DAYS_AHEAD + 2) * 86400_000).toISOString().slice(0, 10)
    expect(slotTimes(far, '10:00', 30, 'UTC', now)).toMatchObject({ ok: false, code: 'too_far' })
  })
})

describe('isSlotConflict', () => {
  it('exclusion and unique violations are conflicts', () => {
    expect(isSlotConflict({ code: '23P01' })).toBe(true)
    expect(isSlotConflict({ code: '23505' })).toBe(true)
    expect(isSlotConflict({ code: '42501' })).toBe(false)
    expect(isSlotConflict(null)).toBe(false)
  })
})
