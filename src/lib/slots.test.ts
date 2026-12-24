import { describe, it, expect } from 'vitest'
import { toMinutes, toTimeStr, toDateStr, isValidPhone, localToUtcMs, isSlotBlocked, buildSlots } from './slots'
import type { DaySchedule } from '@/types'

// Regression guard for the frozen slot logic (BUG-05/08/12/13/15). Behaviour only.

const day = (over: Partial<DaySchedule> = {}): DaySchedule => ({
  day_of_week: 1, is_day_off: false, work_start: '09:00', work_end: '12:00',
  break_start: null, break_end: null, ...over,
} as DaySchedule)
const FUTURE = new Date(2099, 0, 5) // a Monday far from "today", so no past-time cutoff

describe('time helpers', () => {
  it('converts 24h strings and minutes both ways', () => {
    expect(toMinutes('09:30')).toBe(570)
    expect(toTimeStr(570)).toBe('09:30')
    expect(toTimeStr(toMinutes('23:59'))).toBe('23:59')
  })
  it('toDateStr uses local date parts', () => {
    expect(toDateStr(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24')
  })
  it('isValidPhone needs at least 7 digits', () => {
    expect(isValidPhone('+1 212')).toBe(false)
    expect(isValidPhone('+1 212 555 0001')).toBe(true)
  })
})

describe('localToUtcMs (DST aware)', () => {
  it('New York winter is UTC-5, summer UTC-4', () => {
    expect(new Date(localToUtcMs('2026-01-15', 600, 'America/New_York')).toISOString()).toBe('2026-01-15T15:00:00.000Z')
    expect(new Date(localToUtcMs('2026-07-15', 600, 'America/New_York')).toISOString()).toBe('2026-07-15T14:00:00.000Z')
  })
  it('New York DST start day: 10:00 is already EDT', () => {
    expect(new Date(localToUtcMs('2026-03-08', 600, 'America/New_York')).toISOString()).toBe('2026-03-08T14:00:00.000Z')
  })
  it('Kyiv is UTC+2 in winter', () => {
    expect(new Date(localToUtcMs('2026-12-24', 9 * 60, 'Europe/Kyiv')).toISOString()).toBe('2026-12-24T07:00:00.000Z')
  })
})

describe('isSlotBlocked (BUG-05: UTC parts of block timestamps)', () => {
  const block = { staff_id: null, start_time: '2099-01-05T10:00:00Z', end_time: '2099-01-05T11:00:00Z' }
  it('blocks overlapping slots for all staff when staff_id is null', () => {
    expect(isSlotBlocked('2099-01-05', 600, 630, 's1', [block])).toBe(true)
    expect(isSlotBlocked('2099-01-05', 570, 600, 's1', [block])).toBe(false)
    expect(isSlotBlocked('2099-01-06', 600, 630, 's1', [block])).toBe(false)
  })
  it('a staff-specific block does not affect others', () => {
    expect(isSlotBlocked('2099-01-05', 600, 630, 's2', [{ ...block, staff_id: 's1' }])).toBe(false)
  })
})

describe('buildSlots', () => {
  it('day off gives no slots', () => {
    expect(buildSlots(FUTURE, day({ is_day_off: true }), [], 30, [], 's1')).toEqual([])
  })
  it('30-min grid within working hours, service must fit before close', () => {
    const times = buildSlots(FUTURE, day(), [], 60, [], 's1').map(s => s.time)
    expect(times).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00'])
  })
  it('BUG-08: slots overlapping the break are removed', () => {
    const times = buildSlots(FUTURE, day({ break_start: '10:00', break_end: '10:30' }), [], 30, [], 's1').map(s => s.time)
    expect(times).not.toContain('10:00')
    expect(times).toContain('10:30')
  })
  it('booked and blocked slots are unavailable', () => {
    const blocks = [{ staff_id: null, start_time: '2099-01-05T11:00:00Z', end_time: '2099-01-05T11:30:00Z' }]
    const slots = buildSlots(FUTURE, day(), ['09:30'], 30, blocks, 's1')
    expect(slots.find(s => s.time === '09:30')?.available).toBe(false)
    expect(slots.find(s => s.time === '11:00')?.available).toBe(false)
    expect(slots.find(s => s.time === '10:00')?.available).toBe(true)
  })
  it('no schedule falls back to 09:00-19:00', () => {
    const times = buildSlots(FUTURE, null, [], 30, [], 's1').map(s => s.time)
    expect(times[0]).toBe('09:00')
    expect(times.at(-1)).toBe('18:30')
  })
})
