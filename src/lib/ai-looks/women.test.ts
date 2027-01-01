import { describe, it, expect } from 'vitest'
import { WOMEN_CARDS, WOMEN_STYLES, lengthAchievable, womenCardsFor, womenCardSuits } from '@shared/ai-looks/women'
import { cardById } from '@/lib/ai-looks/cards'
import { buildImagePrompt, cutCardText, womenCardFromInterp } from '@/lib/ai-looks/prompts'
import { CutCardSchema, HairAnswersSchema } from '@/lib/ai-looks/schema'
import { mockAnalysis } from '@/lib/ai-looks/providers/mock'
import type { HairAnswers } from '@/lib/ai-looks/types'
import fs from 'node:fs'

const A: HairAnswers = { texture: 'straight', density: 'medium', current_top_in: 4, styling_min: 5, catalog: 'women', length_level: 4, cut_tolerance: 'some' }

describe('women catalogue (addendum-women)', () => {
  it('12 cards, unique w- ids, every card and vibe has an illustration', () => {
    expect(WOMEN_CARDS).toHaveLength(12)
    expect(new Set(WOMEN_CARDS.map((c) => c.id)).size).toBe(12)
    for (const c of WOMEN_CARDS) {
      expect(c.id.startsWith('w-')).toBe(true)
      expect(CutCardSchema.safeParse(c).success).toBe(true)
      expect(fs.existsSync(`public/ai-looks/women/${c.image}.webp`)).toBe(true)
      expect(cardById(c.id)?.catalog).toBe('women')
    }
    for (const s of WOMEN_STYLES) expect(fs.existsSync(`public${s.image}.webp`)).toBe(true)
  })
  it('never longer than now: a longer card is not achievable and shows the current length + months', () => {
    const long = WOMEN_CARDS.find((c) => c.id === 'w-one-length-long')!
    const a = lengthAchievable(long, { length_level: 2 })
    expect(a.ok).toBe(false)
    expect(a.level).toBe(2)
    expect(a.weeks).toBeGreaterThan(40)
    expect(lengthAchievable(WOMEN_CARDS.find((c) => c.id === 'w-lob')!, { length_level: 6 })).toMatchObject({ ok: true, level: 3 })
  })
  it('fresh ends keeps her own length, minus about an inch', () => {
    const a = lengthAchievable(WOMEN_CARDS[0], { length_level: 6 })
    expect(a).toMatchObject({ ok: true, level: 6, length_in: 19 })
  })
  it('"just the ends" puts fresh ends first; curly gets curly cards, no straight-only cards', () => {
    expect(womenCardsFor({ ...A, cut_tolerance: 'ends' })[0].id).toBe('w-fresh-ends')
    const curly = womenCardsFor({ ...A, texture: 'coily' })
    expect(curly.map((c) => c.id)).toContain('w-curly-round')
    expect(curly.map((c) => c.id)).not.toContain('w-butterfly')
    expect(curly.length).toBeLessThanOrEqual(10)
  })
  it('a bare top gets no women cards (a haircut cannot add hair)', () => {
    expect(womenCardSuits(mockAnalysis('bald'), WOMEN_CARDS[1])).toBe(false)
    expect(womenCardsFor(A, 10, mockAnalysis('bald'))).toHaveLength(0)
  })
  it('prompt: landmark length, colour kept, no beard lines, reference rules ignore colour', () => {
    const card = cardById('w-shag')!
    const { prompt, achievable } = buildImagePrompt({ card, answers: A, trustedName: true, withReference: true, analysis: mockAnalysis('normal') })
    expect(prompt).toContain('keep the current length (shoulder length)')
    expect(prompt).toContain('Do NOT copy the hair colour')
    expect(prompt).toContain('do not add facial hair')
    expect(prompt).not.toContain('Beard:')
    expect(achievable.ok).toBe(true)
  })
  it('curly + blow-dry is labelled styling only', () => {
    const { prompt } = buildImagePrompt({ card: cardById('w-butterfly')!, answers: { ...A, texture: 'curly', length_level: 6 } })
    expect(prompt).toContain('the curls are still there')
  })
  it('interpreter output maps to a valid card; names are stripped; min never above target', () => {
    const c = womenCardFromInterp({ name: 'Like Jane Doe', length_level: 3, min_length_level: 6, layers: 'shag', bangs: 'curtain', shape: 'x', styling: 'sleek', finish: 'soft', notes: 'like Jane Doe', confidence: 0.9 })
    expect(CutCardSchema.safeParse(c).success).toBe(true)
    expect(c.min_length_level).toBe(3)
    expect(c.shape).toBe('rounded')
    expect(c.notes).toBe('like [name]')
  })
  it('stylist card text and answers schema', () => {
    const txt = cutCardText({ card: cardById('w-lob')!, answers: A, path: 'examples', achievable: true, weeks_to_grow: 0 })
    expect(txt).toContain('collarbone')
    expect(txt).toContain('Colour kept as is')
    expect(HairAnswersSchema.safeParse(A).success).toBe(true)
    expect(HairAnswersSchema.safeParse({ ...A, length_level: undefined }).success).toBe(false)
  })
})
