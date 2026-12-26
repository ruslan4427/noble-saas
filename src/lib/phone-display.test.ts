import { describe, it, expect } from 'vitest'
import { displayPhone, telHref } from './phone-display'

describe('phone display', () => {
  it('US numbers show as +1 (xxx) xxx-xxxx and dial as E.164', () => {
    for (const raw of ['13032101850', '+13032101850', '3032101850', '(303) 210-1850', '+1 303-210-1850']) {
      expect(displayPhone(raw)).toBe('+1 (303) 210-1850')
      expect(telHref(raw)).toBe('tel:+13032101850')
    }
  })
  it('other numbers are left as stored', () => {
    expect(displayPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958')
    expect(telHref('+44 20 7946 0958')).toBe('tel:+442079460958')
  })
})
