import { describe, expect, it } from 'vitest'
import { CUES, DONE_CUE, LOOP_MS } from './phone-flow-cues'

describe('landing phone flow script', () => {
  it('loops in 10–14 s', () => { expect(LOOP_MS).toBeGreaterThanOrEqual(10000); expect(LOOP_MS).toBeLessThanOrEqual(14000) })
  it('goes service → staff → time → done, in order', () => {
    const order = ['service', 'staff', 'time', 'done']
    const seen = CUES.map(c => c.screen).filter((s, i, a) => s !== a[i - 1])
    expect(seen).toEqual(order)
  })
  it('the server / reduced-motion frame is the booked screen, held longest, without a finger', () => {
    expect(DONE_CUE.screen).toBe('done')
    expect(DONE_CUE.tap).toBeNull()
    expect(DONE_CUE.hold).toBe(Math.max(...CUES.map(c => c.hold)))
  })
  it('every press follows the finger arriving at the same target', () => {
    CUES.forEach((c, i) => { if (c.press) { expect(c.tap).not.toBeNull(); expect(CUES[i - 1].tap).toBe(c.tap); expect(CUES[i - 1].press).toBe(false) } })
  })
})
