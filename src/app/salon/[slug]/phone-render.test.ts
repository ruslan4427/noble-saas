import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { displayPhone, telHref } from '@/lib/phone-display'

// The salon page shows the salon's phone in the mobile footer and the desktop header. It must go
// through displayPhone / telHref (the same formatter as the app), never as the raw stored digits.
const src = readFileSync(join(__dirname, 'SalonClient.tsx'), 'utf8')

describe('salon page phone', () => {
  it('renders the salon phone only through displayPhone and dials through telHref', () => {
    expect(src).not.toMatch(/href=\{`tel:\$\{/)
    expect(src).not.toMatch(/\{phone\}\s*<\/a>/)
    expect(src).not.toMatch(/\{org\.phone\.trim\(\)\}/)
    expect(src.match(/displayPhone\((?:phone|org\.phone)\)/g)).toHaveLength(2)
    expect(src.match(/telHref\((?:phone|org\.phone)\)/g)).toHaveLength(2)
  })
  it('a stored US number reads as +1 (303) 210-1850 and dials +13032101850', () => {
    expect(displayPhone(' 13032101850 ')).toBe('+1 (303) 210-1850')
    expect(telHref(' 13032101850 ')).toBe('tel:+13032101850')
  })
})
