import { describe, it, expect } from 'vitest'
import { formatPhone } from './RecentBookings'

describe('formatPhone (display only)', () => {
  it('formats US E.164 numbers', () => {
    expect(formatPhone('+13125550111')).toBe('(312) 555-0111')
    expect(formatPhone('3125550111')).toBe('(312) 555-0111')
    expect(formatPhone('+1 (312) 555-0111')).toBe('(312) 555-0111')
  })
  it('leaves other numbers as stored', () => {
    expect(formatPhone('+442071234567')).toBe('+442071234567')
    expect(formatPhone('')).toBe('')
  })
})
