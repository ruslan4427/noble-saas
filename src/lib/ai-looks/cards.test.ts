import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXAMPLE_CARDS, cardsFor } from './cards'

const DIR = path.join(process.cwd(), 'public/ai-looks/cards')

describe('example card illustrations', () => {
  it('every card has its WebP illustration, small enough for mobile', () => {
    for (const c of EXAMPLE_CARDS) {
      const f = path.join(DIR, `${c.image}.webp`)
      expect(fs.existsSync(f), c.image).toBe(true)
      expect(fs.statSync(f).size).toBeLessThan(40_000)
    }
  })

  it('no orphan files and unique ids', () => {
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')).sort()
    expect(files).toEqual(EXAMPLE_CARDS.map((c) => c.image).sort())
    expect(new Set(EXAMPLE_CARDS.map((c) => c.id)).size).toBe(EXAMPLE_CARDS.length)
  })

  it('each texture gets at least 6 cards', () => {
    for (const texture of ['straight', 'wavy', 'curly', 'coily'] as const)
      expect(cardsFor({ texture, current_top_in: 2.5, styling_min: 5 }).length, texture).toBeGreaterThanOrEqual(6)
  })
})
