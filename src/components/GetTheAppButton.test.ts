import { describe, it, expect } from 'vitest'
import { platformOf } from './GetTheAppButton'

describe('platformOf', () => {
  it('iPhone, iPad (also iPadOS posing as a Mac), Android, desktop', () => {
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios')
    expect(platformOf('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('ios')
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios')
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('other')
    expect(platformOf('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android')
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('other')
  })
})
