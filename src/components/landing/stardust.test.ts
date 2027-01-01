import { describe, expect, it } from 'vitest'
import { RADIUS, push, springStep, weightFn } from './Stardust'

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

describe('stardust cursor reaction', () => {
  it('pushes only within the radius, strongest at the cursor', () => {
    expect(push(RADIUS)).toBe(0)
    expect(push(RADIUS + 50)).toBe(0)
    expect(push(10)).toBeGreaterThan(push(80))
  })
  it('a pushed point springs back to its place after the cursor leaves', () => {
    const s = { dx: 0, dy: 0, vx: 0, vy: 0 }
    for (let i = 0; i < 20; i++) springStep(s, push(30), 0, 1 / 60)
    expect(s.dx).toBeGreaterThan(5)
    let overshoot = false
    for (let i = 0; i < 240; i++) { springStep(s, 0, 0, 1 / 60); if (s.dx < 0) overshoot = true }
    expect(overshoot).toBe(true)
    expect(Math.abs(s.dx)).toBeLessThan(0.05)
  })
})
