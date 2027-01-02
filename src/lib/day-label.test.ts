import { describe, it, expect } from 'vitest'
import { dayLabel, addDaysYmd, salonNow } from './time'

// 2027-01-02 03:24 UTC = Fri 2027-01-01 21:24 in Chicago: the UTC date is already "tomorrow" there.
const lateEveningChicago = new Date('2027-01-02T03:24:00Z')

describe('dayLabel (salon calendar day, not UTC)', () => {
  it('labels a next-day booking Tomorrow late in the evening, when UTC is already the next day', () => {
    expect(salonNow('America/Chicago', lateEveningChicago).ymd).toBe('2027-01-01')
    expect(dayLabel('2027-01-02', 'America/Chicago', lateEveningChicago)).toBe('Tomorrow')
    expect(dayLabel('2027-01-01', 'America/Chicago', lateEveningChicago)).toBe('Today')
    expect(dayLabel('2026-12-31', 'America/Chicago', lateEveningChicago)).toBe('Yesterday')
  })
  it('uses the salon zone, so the same instant is a different day in Kyiv', () => {
    expect(dayLabel('2027-01-02', 'Europe/Kyiv', lateEveningChicago)).toBe('Today')
  })
  it('falls back to a short date', () => {
    expect(dayLabel('2027-01-07', 'America/Chicago', lateEveningChicago)).toBe('Jan 7')
  })
  it('adds days across month and year ends', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysYmd('2027-03-01', -1)).toBe('2027-02-28')
  })
})
