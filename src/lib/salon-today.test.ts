import { describe, it, expect, vi, afterEach } from 'vitest'
import { salonNow } from './time'
import { buildSlots } from './slots'
import type { DaySchedule } from '@/types'

// Prod bug 2026-12-26: the salon page offered yesterday's slots ("This time has already passed").
// "Today" and past times must follow the salon's clock, whatever the browser's or server's timezone.
const sched = { day_of_week: 6, is_day_off: false, work_start: '09:00', work_end: '19:00', break_start: null, break_end: null } as DaySchedule
const at = (iso: string) => vi.setSystemTime(new Date(iso))
afterEach(() => { vi.useRealTimers() })

describe('salon today', () => {
  it('salon clock, not the machine clock, near UTC midnight', () => {
    const t = new Date('2026-12-26T03:30:00Z') // 21:30 Dec 25 in Chicago, 05:30 Dec 26 in Kyiv
    expect(salonNow('America/Chicago', t)).toEqual({ ymd: '2026-12-25', minutes: 21 * 60 + 30 })
    expect(salonNow('Europe/Kyiv', t)).toEqual({ ymd: '2026-12-26', minutes: 5 * 60 + 30 })
    expect(salonNow('America/Los_Angeles', new Date('2026-12-26T17:33:00Z'))).toEqual({ ymd: '2026-12-26', minutes: 9 * 60 + 33 })
  })
  it('an unknown timezone falls back instead of throwing', () => {
    expect(salonNow('Not/AZone', new Date('2026-12-26T12:00:00Z')).ymd).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
  it('the reported case: 11:33 in Chicago on Dec 26 → Dec 25 has no slots, Dec 26 starts after 11:33', () => {
    vi.useFakeTimers(); at('2026-12-26T17:33:00Z')
    expect(buildSlots(new Date('2026-12-25T12:00:00Z'), sched, [], 30, [], 's1', 'America/Chicago')).toEqual([])
    const today = buildSlots(new Date('2026-12-26T12:00:00Z'), sched, [], 30, [], 's1', 'America/Chicago').map(s => s.time)
    expect(today[0]).toBe('12:00')
    expect(today).not.toContain('11:30')
  })
  it('server in UTC just after midnight: the salon (Chicago) is still on the evening before', () => {
    vi.useFakeTimers(); at('2026-12-26T02:00:00Z') // 20:00 Dec 25 in Chicago
    // Dec 26 is tomorrow for the salon: the whole day is open (the old code cut it at 02:00 UTC)
    expect(buildSlots(new Date('2026-12-26T12:00:00Z'), sched, [], 30, [], 's1', 'America/Chicago')[0].time).toBe('09:00')
    // Dec 25 after 20:00 in Chicago: nothing left between 9 and 19
    expect(buildSlots(new Date('2026-12-25T12:00:00Z'), sched, [], 30, [], 's1', 'America/Chicago')).toEqual([])
  })
})
