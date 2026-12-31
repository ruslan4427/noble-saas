import { describe, expect, it } from 'vitest'
import { sanitizeAttribution } from './attribution'

describe('sanitizeAttribution (spec 008)', () => {
  it('keeps known keys, trims and caps length', () => {
    const out = sanitizeAttribution({ utm_source: ' instagram ', utm_campaign: 'x'.repeat(300), evil: 'drop me' })
    expect(out).toEqual({ utm_source: 'instagram', utm_campaign: 'x'.repeat(200) })
  })
  it('returns null for junk', () => {
    expect(sanitizeAttribution(null)).toBeNull()
    expect(sanitizeAttribution('utm_source=ig')).toBeNull()
    expect(sanitizeAttribution({ utm_source: 42, ref: '' })).toBeNull()
  })
})
