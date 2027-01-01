import { describe, expect, it } from 'vitest'
import { RADIUS, density, edgeDistance, push, radialSpread, springStep } from './Stardust'

describe('stardust radial spread', () => {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  it('density: 1 at the centre, ~5% at the edge, falling smoothly', () => {
    expect(density(0)).toBeCloseTo(1)
    expect(density(1)).toBeCloseTo(0.05)
    for (let u = 0; u < 1; u += 0.05) expect(density(u + 0.05)).toBeLessThanOrEqual(density(u))
  })
  it('edge distance reaches 1 at every edge, also with the centre off to one side', () => {
    expect(edgeDistance(1440, 450, 1440, 900, 1060, 450)).toBeCloseTo(1)
    expect(edgeDistance(0, 450, 1440, 900, 1060, 450)).toBeCloseTo(1)
    expect(edgeDistance(1060, 0, 1440, 900, 1060, 450)).toBeCloseTo(1)
  })
  it('exactly n points; many more near the phone than at the edges', () => {
    const w = 1440, h = 900, cx = 1060, cy = 450
    const pts = radialSpread(w, h, 1600, cx, cy, rnd)
    expect(pts.length).toBe(1600)
    const inner = pts.filter(p => p.u < 0.3).length / 0.09, outer = pts.filter(p => p.u > 0.85).length / (1 - 0.85 ** 2)
    expect(inner / outer).toBeGreaterThan(6)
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
