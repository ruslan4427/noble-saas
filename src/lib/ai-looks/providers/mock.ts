// Spec 003 · MockProvider: no network, no cost. Used by default (no key) for UI work and tests.
// generate(): returns the client's own photo unchanged after a short delay; the UI labels it "Demo".
// interpret(): a small keyword mapping, so path B can be tried end to end.
import type { ImageProvider, GenerateInput, GenerateOutput, InterpretInput } from '../provider'
import type { CutCard } from '../types'
import { womenCardFromInterp } from '../prompts'
import type { HairAnalysis, HairCompare, LengthColour } from '../hair-analysis'

export class MockProvider implements ImageProvider {
  readonly name = 'mock' as const
  constructor(private delayMs = 1500, private hair: string = 'normal') {}

  async generate(input: GenerateInput): Promise<GenerateOutput> {
    const t0 = Date.now()
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs))
    return { image: input.photo, mime: 'image/jpeg', ms: Date.now() - t0, mock: true }
  }

  async interpret(input: InterpretInput): Promise<CutCard> {
    if (input.hair?.catalog === 'women') return mockInterpretWomen(input.text, input.references.length > 0)
    return mockInterpret(input.text, input.references.length > 0)
  }

  /** AI_MOCK_HAIR=bald|receding|thin|normal simulates the photo, for UI work without a key. */
  async analyzeHair(): Promise<HairAnalysis> {
    return mockAnalysis(this.hair)
  }

  /** The mock returns the photo unchanged, so nothing is ever added. */
  async compareHair(): Promise<HairCompare> {
    return { added_hair: false, zones: [], hairline_lowered: false, beard_added: false }
  }

  /** The mock returns the photo unchanged: same length, same colour. */
  async compareLengthColour(): Promise<LengthColour> {
    return { longer: false, colour_changed: false }
  }
}

export function mockInterpret(text: string, hasReference: boolean): CutCard {
  const t = text.toLowerCase()
  const card: CutCard = {
    name: 'Low taper, textured top', top_in: 2, min_top_in: 1,
    sides: { type: 'taper', height: 'low', from_guard: '#3', to: '#1' },
    back: 'tapered', fringe: 'forward', sideburns: 'faded', finish: 'matte, natural texture', confidence: 0.7,
  }
  if (/\b(30s|1930|classic|clásic|clasico|side part)\b/.test(t)) {
    Object.assign(card, { name: 'Classic side part', top_in: 2.5, min_top_in: 1.5, sides: { type: 'scissor', from_guard: '#4' },
      back: 'rounded', fringe: 'side', part: 'left', finish: 'neat, combed, light natural shine' })
  }
  if (/\b(fade|degradado)\b/.test(t)) card.sides = { type: 'fade', height: /\bhigh|alto\b/.test(t) ? 'high' : /\blow|bajo\b/.test(t) ? 'low' : 'mid', from_guard: '#2', to: 'skin' }
  if (/\b(buzz|rapado)\b/.test(t)) Object.assign(card, { name: 'Buzz cut', top_in: 0.25, min_top_in: 0.2, sides: { type: 'clipper', from_guard: '#2', to: '#1' }, fringe: 'none', finish: 'even all over' })
  const sb = t.match(/sideburns?\s*(?:to\s*)?(short|mid|long)|patillas?\s*(cortas|medias|largas)/)
  if (sb) card.sideburns = /short|cortas/.test(sb[0]) ? 'short' : /long|largas/.test(sb[0]) ? 'long' : 'mid-ear'
  if (/shorter|más corto|mas corto/.test(t)) card.top_in = Math.max(0.5, card.top_in - 0.5)
  if (!t.trim() && !hasReference) { card.confidence = 0.2; card.notes = 'What would you like to change: the top, the sides, or both?' }
  return card
}

/** Women's catalogue: a few keywords → a stylist's card (same shape as the Gemini interpreter's output). */
export function mockInterpretWomen(text: string, hasReference: boolean): CutCard {
  const t = text.toLowerCase()
  const level = /pixie|very short|muy corto/.test(t) ? 0 : /\bbob\b|chin|barbilla/.test(t) ? 2 : /lob|collarbone|clavícula/.test(t) ? 3
    : /shoulder|hombro/.test(t) ? 4 : /long|largo/.test(t) ? 5 : 4
  return womenCardFromInterp({
    name: /trim|ends|puntas/.test(t) ? 'Fresh ends' : level <= 2 ? 'Short cut' : 'Layered cut',
    length_level: level, min_length_level: level, keep_length: /trim|ends|keep my length|puntas/.test(t),
    layers: /layer|capas/.test(t) ? 'long' : 'none', bangs: /curtain|cortina/.test(t) ? 'curtain' : /bang|flequillo/.test(t) ? 'blunt' : 'none',
    shape: 'rounded', styling: /curl|rizo/.test(t) ? 'defined-curls' : /wave|onda/.test(t) ? 'soft-waves' : 'natural',
    finish: 'soft natural finish', confidence: !t.trim() && !hasReference ? 0.2 : 0.7,
    notes: !t.trim() && !hasReference ? 'What would you like: length, layers or bangs?' : undefined,
  })
}

export function mockAnalysis(kind: string): HairAnalysis {
  const a: HairAnalysis = { usable: true, zones: { top: 'normal', crown: 'normal', temples: 'normal', sides: 'normal', back: 'not_visible' },
    hairline: 'normal', top_len_in: 2, sides_len_in: 0.75, texture: 'straight', beard: { present: false, length_in: 0 } }
  if (kind === 'bald') Object.assign(a, { zones: { top: 'none', crown: 'none', temples: 'none', sides: 'thin', back: 'not_visible' }, hairline: 'bald', top_len_in: 0, sides_len_in: 0.25 })
  if (kind === 'receding') Object.assign(a, { zones: { ...a.zones, temples: 'thin' }, hairline: 'receding' })
  if (kind === 'thin') Object.assign(a, { zones: { ...a.zones, top: 'thin', crown: 'thin' } })
  return a
}
