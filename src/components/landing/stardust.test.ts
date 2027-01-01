import { describe, expect, it } from 'vitest'
import { weightFn } from './Stardust'

describe('stardust density', () => {
  it('hero: densest around the phone, thin far away', () => {
    const w = weightFn('hero', 1440, 900, { x: 1060, y: 450 })
    expect(w(1060, 450)).toBeGreaterThan(1)
    expect(w(120, 450)).toBeLessThan(0.2)
  })
  it('cta: a diagonal band from bottom-left to top-right', () => {
    const w = weightFn('cta', 1440, 400, { x: 720, y: 200 })
    expect(w(720, 200)).toBeGreaterThan(0.9)
    expect(w(100, 40)).toBeLessThan(0.1)
    expect(w(1340, 360)).toBeLessThan(0.1)
  })
})
