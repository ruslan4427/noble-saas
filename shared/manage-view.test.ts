import { describe, expect, it } from 'vitest'
import { MANAGE_TOKEN_RE, closedAt, closedLines, manageOverline, serviceLine } from './manage-view'

const salon = { name: 'Demo Barber Co', slug: 'demo-barber-co', phone: '+13125550100', address: null }

describe('manage-view', () => {
  it('overline follows status and active', () => {
    expect(manageOverline({ status: 'cancelled', active: false })).toBe('Cancelled')
    expect(manageOverline({ status: 'confirmed', active: true })).toBe('Your booking')
    expect(manageOverline({ status: 'completed', active: false })).toBe('Past booking')
  })

  it('closedAt shows the time in the salon zone, with the day when it is not the visit day', () => {
    // 15:00 UTC = 9:00 AM in Chicago (winter)
    expect(closedAt({ changes_close_at: '2026-12-28T15:00:00Z', tz: 'America/Chicago', date: '2026-12-28' })).toBe('9:00 AM')
    expect(closedAt({ changes_close_at: '2026-12-28T03:00:00Z', tz: 'America/Chicago', date: '2026-12-28' })).toBe('9:00 PM on Sun, Dec 27')
    expect(closedAt({ changes_close_at: undefined, date: '2026-12-28' })).toBeNull()
    expect(closedAt({ changes_close_at: 'nope', date: '2026-12-28' })).toBeNull()
  })

  it('closed card copy matches the web', () => {
    expect(closedLines({ started: true, window_hours: 2, date: '2026-12-28', salon })).toEqual({ title: 'This visit has started or passed, so it can’t be changed online.', contact: 'To cancel or move it, call the salon.' })
    const l = closedLines({ started: false, window_hours: 1, date: '2026-12-28', tz: 'America/Chicago', changes_close_at: '2026-12-28T15:00:00Z', salon: { ...salon, phone: null } })
    expect(l).toEqual({ title: 'Online changes closed at 9:00 AM.', sub: 'This salon closes them 1 hour before the visit.', contact: 'To cancel or move it, contact the salon.' })
    expect(closedLines({ window_hours: 3, date: '2026-12-28', salon }).title).toBe('Online changes are closed.')
  })

  it('service line adds the whole-dollar price only when there is one', () => {
    expect(serviceLine({ service: 'Haircut', price_cents: 3500 })).toBe('Haircut · $35')
    expect(serviceLine({ service: 'Consult', price_cents: 0 })).toBe('Consult')
  })

  it('token pattern is the web one (43 url-safe characters)', () => {
    expect(MANAGE_TOKEN_RE.test('a'.repeat(43))).toBe(true)
    expect(MANAGE_TOKEN_RE.test('a'.repeat(42))).toBe(false)
    expect(MANAGE_TOKEN_RE.test('a'.repeat(42) + '/')).toBe(false)
  })
})
