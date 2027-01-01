import { describe, expect, it } from 'vitest'
import { RADIUS, push, springStep, weightFn } from './Stardust'

describe('stardust density', () => {
  it('hero: even, no empty patches — anywhere ≥70% of the density at the phone', () => {
    const w = weightFn('hero', 1440, 900, { x: 1060, y: 450 })
    const top = w(1060, 450)
    for (const [x, y] of [[120, 450], [700, 450], [800, 200], [700, 800], [1400, 100]]) expect(w(x, y) / top).toBeGreaterThanOrEqual(0.7)
  })
  it('cta: a diagonal band from bottom-left to top-right', () => {
    const w = weightFn('cta', 1440, 400, { x: 720, y: 200 })
    expect(w(720, 200)).toBeGreaterThan(0.9)
    expect(w(100, 40)).toBeLessThan(0.25)
    expect(w(1340, 360)).toBeLessThan(0.25)
    expect(w(100, 40)).toBeGreaterThan(0.15) // thinner at the sides, never empty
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
