import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { showsAiEntry } from './AiLook'

// Prod bug 2026-12-26: after a reload the AI entry card was missing (the page opens on the hero, the card
// was only on the service step). It must show on first load.
describe('AI consultant entry card', () => {
  it('shows on the step the page opens on (hero) and on the service step', () => {
    expect(showsAiEntry('hero')).toBe(true)
    expect(showsAiEntry('service')).toBe(true)
    expect(showsAiEntry('time')).toBe(false)
  })
  it('SalonClient renders it inside the hero block', () => {
    const src = fs.readFileSync(path.join(__dirname, 'SalonClient.tsx'), 'utf8')
    const hero = src.slice(src.indexOf('Hero cards'), src.indexOf('Services preview'))
    expect(hero).toContain('<AiLookEntry')
  })
})
