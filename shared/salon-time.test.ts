import { describe, it, expect } from 'vitest'
import { salonToUtcMs, utcToSalon, walkInTimes, hm } from './salon-time'

describe('salon time', () => {
  it('wall clock in the salon ↔ UTC, both sides of DST', () => {
    expect(new Date(salonToUtcMs('2027-01-05', 9 * 60, 'America/Chicago')).toISOString()).toBe('2027-01-05T15:00:00.000Z')
    expect(new Date(salonToUtcMs('2027-07-05', 9 * 60, 'America/Chicago')).toISOString()).toBe('2027-07-05T14:00:00.000Z')
    expect(utcToSalon(Date.parse('2027-01-06T03:30:00Z'), 'America/Chicago')).toEqual({ date: '2027-01-05', time: '21:30' })
    expect(utcToSalon(Date.parse('2027-01-05T06:00:00Z'), 'America/Chicago')).toEqual({ date: '2027-01-05', time: '00:00' })
    expect(hm(605)).toBe('10:05')
  })
  it('walk-in times: back to 12 h ago, not before midnight, latest first', () => {
    const t = walkInTimes('America/Chicago', Date.parse('2027-01-05T16:07:00Z')) // 10:07 in Chicago
    expect(t[0]).toBe('10:00')
    expect(t.at(-1)).toBe('00:00')
    const late = walkInTimes('America/Chicago', Date.parse('2027-01-06T04:00:00Z')) // 22:00
    expect(late[0]).toBe('22:00'); expect(late.at(-1)).toBe('10:00'); expect(late).toHaveLength(49)
  })
})
