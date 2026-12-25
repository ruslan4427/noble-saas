import { describe, expect, it } from 'vitest'
import { achievable, buildImagePrompt, cleanNote, cutCardText, stripNames, sidesText } from './prompts'
import { cardById, cardsFor, EXAMPLE_CARDS } from './cards'
import { mockInterpret } from './providers/mock'
import { getProvider } from './provider'
import type { HairAnswers } from './types'

const answers: HairAnswers = { texture: 'straight', density: 'medium', current_top_in: 2.5, styling_min: 1 }

describe('achievable length', () => {
  it('never adds length', () => {
    expect(achievable({ top_in: 3, min_top_in: 2 }, { current_top_in: 2.5 })).toEqual({ ok: true, top_in: 2.5, weeks: 0 })
    expect(achievable({ top_in: 1.5, min_top_in: 1 }, { current_top_in: 4 })).toEqual({ ok: true, top_in: 1.5, weeks: 0 })
  })
  it('says how long to grow when too short', () => {
    const a = achievable({ top_in: 3, min_top_in: 2 }, { current_top_in: 1 })
    expect(a.ok).toBe(false)
    expect(a.top_in).toBe(1)
    expect(a.weeks).toBe(9) // 1" short at ~½" a month ≈ 2 months
  })
})

describe('client text', () => {
  it('drops attempts to change more than hair', () => {
    expect(cleanNote('make me look younger')).toBe('')
    expect(cleanNote('change my face')).toBe('')
    expect(cleanNote('nude')).toBe('')
  })
  it('removes links, control characters and names; caps length', () => {
    expect(cleanNote('like http://x.y shorter')).toBe('like shorter')
    expect(cleanNote('like David Beckham 2002')).toBe('like [name] 2002')
    expect(cleanNote('a'.repeat(500)).length).toBe(200)
    expect(cleanNote(42)).toBe('')
  })
  it('stripNames handles accents', () => {
    expect(stripNames('como Lionel Messí')).toBe('como [name]')
  })
})

describe('prompt', () => {
  it('describes the cut in barber terms and protects the face', () => {
    const { prompt } = buildImagePrompt({ card: cardById('textured-crop-mid-fade')!, answers, trustedName: true })
    expect(prompt).toContain('Haircut: Textured crop + mid fade.')
    expect(prompt).toContain('mid skin fade, from a #2 (6 mm) down to skin')
    expect(prompt).toContain('Keep exactly the same: face')
    expect(prompt).toContain('Do not: change facial features')
    expect(prompt).not.toMatch(/Image 2/)
  })
  it('uses no free-form name for interpreted cards and adds reference rules', () => {
    const card = { ...cardById('classic-side-part')!, name: 'Ronaldo Style' }
    const { prompt } = buildImagePrompt({ card, answers, withReference: true })
    expect(prompt).not.toContain('Ronaldo')
    expect(prompt).toContain('Image 2 is a HAIRCUT REFERENCE ONLY')
  })
  it('keeps hairline and density for thin hair', () => {
    const { prompt } = buildImagePrompt({ card: cardById('buzz-lineup')!, answers: { ...answers, density: 'thin' } })
    expect(prompt).toContain('Keep the hairline and hair density exactly as in the photo.')
  })
  it('sides text for each type', () => {
    expect(sidesText({ type: 'taper', height: 'low', from_guard: '#3', to: '#1' })).toBe('low taper at the sideburns and nape, from a #3 (10 mm) down to #1 (3 mm)')
    expect(sidesText({ type: 'scissor', from_guard: '#4' })).toContain('scissor-over-comb')
  })
  it('cut card text for the barber', () => {
    const card = cardById('curly-top-taper')!
    const t = cutCardText({ card, answers: { ...answers, texture: 'curly', current_top_in: 1 }, path: 'examples', achievable: false, weeks_to_grow: 9 })
    expect(t).toContain('low taper · #2 (6 mm) → #0 (no guard)')
    expect(t).toContain('grow about 9 weeks')
    expect(t).toContain('From: example cards')
  })
})

describe('example cards', () => {
  it('offers 10 cards for every texture, fitting ones first', () => {
    for (const texture of ['straight', 'wavy', 'curly', 'coily'] as const) {
      const list = cardsFor({ texture, current_top_in: 1, styling_min: 1 })
      expect(list.length).toBe(10)
      expect(list.every((c) => c.textures.includes(texture))).toBe(true)
      const firstMiss = list.findIndex((c) => !c.fits)
      if (firstMiss >= 0) expect(list.slice(firstMiss).every((c) => !c.fits)).toBe(true)
    }
  })
  it('ids are unique', () => {
    expect(new Set(EXAMPLE_CARDS.map((c) => c.id)).size).toBe(EXAMPLE_CARDS.length)
  })
})

describe('provider', () => {
  it('is the mock unless gemini is chosen AND a key exists', () => {
    expect(getProvider({}).name).toBe('mock')
    expect(getProvider({ AI_PROVIDER: 'gemini' }).name).toBe('mock')
    expect(getProvider({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'x' }).name).toBe('gemini')
  })
  it('mock returns the photo and a usable card', async () => {
    const p = getProvider({ AI_MOCK_DELAY_MS: '0' })
    const out = await p.generate({ photo: Buffer.from('jpeg'), references: [], prompt: 'x' })
    expect(out.mock).toBe(true)
    expect(out.image.toString()).toBe('jpeg')
    expect(mockInterpret('something classic, 1930s vibe, sideburns to mid', false)).toMatchObject({ name: 'Classic side part', sideburns: 'mid-ear' })
    expect(mockInterpret('', false).confidence).toBeLessThan(0.5)
  })
})
