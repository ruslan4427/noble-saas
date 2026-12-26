import { describe, it, expect } from 'vitest'
import { feasibility, cardSuits, postCheckFails, hairLimitsText, dropReference, HAIR_JSON_SCHEMA, HairAnalysisSchema, type HairAnalysis } from './hair-analysis'
import { mockAnalysis } from './providers/mock'
import { cardById, cardsFor } from './cards'

const card = (id: string) => cardById(id)!
const NONE = { added_hair: false, zones: [], hairline_lowered: false, beard_added: false }
const fullyBald: HairAnalysis = { ...mockAnalysis('bald'), zones: { top: 'none', crown: 'none', temples: 'none', sides: 'none', back: 'not_visible' } }

describe('hair analysis: schema stays hair-only', () => {
  it('has no face, age, skin or identity fields', () => {
    const keys = JSON.stringify(HAIR_JSON_SCHEMA)
    for (const k of ['face', 'age', 'skin', 'ethnic', 'gender', 'eye', 'identity', 'name']) expect(keys.toLowerCase()).not.toContain(k)
    expect(HairAnalysisSchema.safeParse({ ...mockAnalysis('normal'), age: 40 }).success).toBe(true) // extra keys are dropped by zod
    expect(Object.keys(HairAnalysisSchema.parse({ ...mockAnalysis('normal'), age: 40 }))).not.toContain('age')
  })
})

describe('feasibility', () => {
  it('bald top: a cut that needs hair on top is not feasible; a buzz is partial', () => {
    expect(feasibility(mockAnalysis('bald'), card('curtains-middle-part')).verdict).toBe('not_feasible')
    expect(feasibility(mockAnalysis('bald'), card('caesar-crop')).verdict).toBe('not_feasible')
    const buzz = feasibility(mockAnalysis('bald'), card('buzz-lineup'))
    expect(buzz.verdict).toBe('partial')
    expect(buzz.reasons).toEqual(['bald_top'])
    expect(buzz.bare).toEqual(['top', 'crown', 'temples'])
  })
  it('fully bald: only a shaved look is partial', () => {
    expect(feasibility(fullyBald, card('buzz-lineup')).verdict).toBe('not_feasible')
    expect(feasibility(fullyBald, card('shaved-head-clean')).verdict).toBe('partial')
  })
  it('thin or receding: partial, never blocked', () => {
    expect(feasibility(mockAnalysis('thin'), card('low-taper-textured'))).toMatchObject({ verdict: 'partial', reasons: ['thin_top'] })
    expect(feasibility(mockAnalysis('receding'), card('classic-side-part'))).toMatchObject({ verdict: 'partial', reasons: ['receding'] })
  })
  it('normal hair: feasible; a beard wish without a beard is partial', () => {
    expect(feasibility(mockAnalysis('normal'), card('curtains-middle-part')).verdict).toBe('feasible')
    expect(feasibility(mockAnalysis('normal'), card('buzz-lineup'), 'lineup')).toMatchObject({ verdict: 'partial', reasons: ['no_beard'] })
  })
  it('the reference image is left out on thin, receding or bare tops', () => {
    expect(dropReference(feasibility(mockAnalysis('receding'), card('caesar-crop')))).toBe(true)
    expect(dropReference(feasibility(mockAnalysis('normal'), card('caesar-crop')))).toBe(false)
  })
})

describe('example cards follow the photo', () => {
  const answers = { texture: 'straight' as const, current_top_in: 2.5, styling_min: 5 }
  it('bald top: no curtains or mullet; shaved styles appear; beard style only with a beard', () => {
    const ids = cardsFor(answers, 20, null, mockAnalysis('bald')).map((c) => c.id)
    expect(ids).not.toContain('curtains-middle-part')
    expect(ids).not.toContain('modern-mullet')
    expect(ids).toContain('buzz-lineup')
    expect(ids).toContain('shaved-head-clean')
    expect(ids).not.toContain('shaved-head-beard')
    const withBeard = cardsFor(answers, 20, null, { ...mockAnalysis('bald'), beard: { present: true, length_in: 1 } }).map((c) => c.id)
    expect(withBeard).toContain('shaved-head-beard')
  })
  it('thin top: no volume styles', () => {
    const ids = cardsFor(answers, 20, null, mockAnalysis('thin')).map((c) => c.id)
    expect(ids).not.toContain('curtains-middle-part')
    expect(ids).not.toContain('textured-quiff-low-fade')
    expect(ids).toContain('classic-side-part')
  })
  it('normal hair or no analysis: no shaved-head cards pushed in', () => {
    expect(cardsFor(answers, 20, null, mockAnalysis('normal')).map((c) => c.id)).not.toContain('shaved-head-clean')
    expect(cardsFor(answers, 20).map((c) => c.id)).not.toContain('shaved-head-clean')
    expect(cardSuits(null, card('curtains-middle-part'))).toBe(true)
  })
})

describe('post-check', () => {
  it('rejects when the comparison finds added hair, a lower hairline or a new beard', () => {
    const a = mockAnalysis('normal')
    expect(postCheckFails(a, a, NONE)).toBe(false)
    expect(postCheckFails(a, a, { ...NONE, added_hair: true })).toBe(true)
    expect(postCheckFails(a, a, { ...NONE, hairline_lowered: true })).toBe(true)
    expect(postCheckFails(a, a, { ...NONE, beard_added: true })).toBe(true)
  })
  it('also rejects a bare top or crown that gained hair in the separate analysis, but not borderline temples', () => {
    const bald = mockAnalysis('bald')
    expect(postCheckFails(bald, { ...bald, zones: { ...bald.zones, top: 'thin' } }, NONE)).toBe(true)
    expect(postCheckFails(bald, { ...bald, hairline: 'receding' }, NONE)).toBe(true)
    const thin = { ...mockAnalysis('thin'), zones: { ...mockAnalysis('thin').zones, temples: 'none' as const } }
    expect(postCheckFails(thin, { ...thin, zones: { ...thin.zones, temples: 'thin' } }, NONE)).toBe(false)
  })
  it('prompt limits name the bare and thin zones and forbid new facial hair', () => {
    const a = mockAnalysis('bald')
    const t = hairLimitsText(a, feasibility(a, card('buzz-lineup')), true)
    expect(t).toContain('Bare scalp (no hair) on: top of the head, crown, temples')
    expect(t).toContain('Thin hair on: sides')
    expect(t).toContain('do not add facial hair')
    expect(t).toContain('a previous attempt added hair')
  })
})
