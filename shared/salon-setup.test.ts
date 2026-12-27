import { describe, it, expect } from 'vitest'
import { slugify, slugError, priceToCents, weekError, defaultWeek, defaultTimezone } from './salon-setup'

describe('salon setup rules', () => {
  it('slug from the name, and its checks', () => {
    expect(slugify('  Noble Barber Shop!! ')).toBe('noble-barber-shop')
    expect(slugify('Chop & Chop Barbershop of Downtown Austin', 24)).toBe('chop-chop-barbershop-of')
    expect(slugError('chop-chop')).toBeNull()
    expect(slugError('a')).toMatch(/at least/)
    expect(slugError('Chop')).toMatch(/lowercase/)
    expect(slugError('dashboard')).toMatch(/not available/)
  })
  it('prices', () => {
    expect(priceToCents('$35')).toBe(3500); expect(priceToCents('35.5')).toBe(3550); expect(priceToCents('0')).toBe(0)
    expect(priceToCents('abc')).toBeNull(); expect(priceToCents('-5')).toBeNull(); expect(priceToCents('')).toBeNull()
  })
  it('hours: close after open, break inside', () => {
    const w = defaultWeek()
    expect(weekError(w)).toBeNull()
    w[1] = { ...w[1], work_end: '08:00' }
    expect(weekError(w)).toMatch(/^Monday: closing/)
    const w2 = defaultWeek(); w2[2] = { ...w2[2], break_start: '08:00', break_end: '08:30' }
    expect(weekError(w2)).toMatch(/^Tuesday: the break/)
    const w3 = defaultWeek(); w3[3] = { ...w3[3], work_end: '08:00', is_day_off: true }
    expect(weekError(w3)).toBeNull()
  })
  it('timezone default', () => {
    expect(defaultTimezone('America/Chicago')).toBe('America/Chicago')
    expect(defaultTimezone('Europe/Kyiv')).toBe('America/New_York')
  })
})
