// Spec 003 · example cards for path C ("I don't know what I want"), research.md §3, P10.
// Illustrations live in /public/ai-looks/cards/<image>.webp: fictional people made with gemini-nano-banana-3
// (spec 003 P10, prompts in specs/003-ai-hairstyle/spike/card-art.json), reviewed by a person. Never real clients.
import { WOMEN_CARDS } from './women'
import type { ExampleCard, HairAnswers, HairTexture } from './types'
import { bareTop, cardSuits, fullyBald, type HairAnalysis } from './hair-analysis'

const ALL: HairTexture[] = ['straight', 'wavy', 'curly', 'coily']

export const EXAMPLE_CARDS: ExampleCard[] = [
  { id: 'low-taper-textured', name: 'Low taper, textured top', textures: ALL, min_top_in: 1, top_in: 2, target_top_in: 2,
    sides: { type: 'taper', height: 'low', from_guard: '#3', to: '#1' }, back: 'tapered', fringe: 'forward', sideburns: 'faded',
    finish: 'matte, natural texture', styling_min: 3, upkeep_weeks: [3, 5], image: 'low-taper-textured' },
  { id: 'textured-crop-mid-fade', name: 'Textured crop + mid fade', textures: ['straight', 'wavy', 'curly'], min_top_in: 1, top_in: 1.5, target_top_in: 1.5,
    sides: { type: 'fade', height: 'mid', from_guard: '#2', to: 'skin' }, back: 'tapered', fringe: 'forward', sideburns: 'faded',
    finish: 'matte, choppy texture, short fringe pointing forward', styling_min: 2, upkeep_weeks: [2, 4], image: 'textured-crop-mid-fade' },
  { id: 'buzz-lineup', name: 'Buzz cut + line-up', textures: ALL, min_top_in: 0.2, top_in: 0.25, target_top_in: 0.25,
    sides: { type: 'clipper', from_guard: '#2', to: '#1' }, back: 'tapered', sideburns: 'short', lineup: true,
    finish: 'even all over', styling_min: 0, upkeep_weeks: [2, 3], image: 'buzz-lineup' },
  { id: 'modern-mullet', name: 'Modern mullet, soft tapered sides', textures: ['wavy', 'curly', 'straight'], min_top_in: 2.5, top_in: 3, target_top_in: 3,
    sides: { type: 'taper', height: 'mid', from_guard: '#3', to: '#1' }, back: 'tapered', fringe: 'forward', sideburns: 'faded',
    finish: 'textured, longer at the back over the collar', styling_min: 4, upkeep_weeks: [4, 6], image: 'modern-mullet' },
  { id: 'curly-top-taper', name: 'Curly top + taper', textures: ['curly', 'coily'], min_top_in: 2, top_in: 3, target_top_in: 3,
    sides: { type: 'taper', height: 'low', from_guard: '#2', to: '#0' }, back: 'tapered', fringe: 'forward', sideburns: 'faded', lineup: true,
    finish: 'defined natural curls, no frizz', styling_min: 4, upkeep_weeks: [3, 5], image: 'curly-top-taper' },
  { id: 'scissor-medium-flow', name: 'Scissor cut, medium length', textures: ['straight', 'wavy'], min_top_in: 3, top_in: 4, target_top_in: 4,
    sides: { type: 'scissor', from_guard: '#6' }, back: 'rounded', fringe: 'side', part: 'none', sideburns: 'long',
    finish: 'soft, swept back, natural movement', styling_min: 5, upkeep_weeks: [5, 8], image: 'scissor-medium-flow' },
  { id: 'classic-side-part', name: 'Classic side part', textures: ['straight', 'wavy'], min_top_in: 1.5, top_in: 2.5, target_top_in: 2.5,
    sides: { type: 'scissor', from_guard: '#4' }, back: 'rounded', fringe: 'side', part: 'left', sideburns: 'mid-ear',
    finish: 'neat, light natural shine', styling_min: 4, upkeep_weeks: [3, 5], image: 'classic-side-part' },
  { id: 'curtains-middle-part', name: 'Curtains / middle part', textures: ['straight', 'wavy'], min_top_in: 3, top_in: 3.5, target_top_in: 3.5,
    sides: { type: 'scissor', from_guard: '#5' }, back: 'rounded', fringe: 'side', part: 'middle', sideburns: 'mid-ear',
    finish: 'soft curtain fringe falling to the sides', styling_min: 5, upkeep_weeks: [4, 6], image: 'curtains-middle-part' },
  { id: 'textured-quiff-low-fade', name: 'Textured quiff + low fade', textures: ['straight', 'wavy'], min_top_in: 2, top_in: 2.5, target_top_in: 2.5,
    sides: { type: 'fade', height: 'low', from_guard: '#2', to: '#0' }, back: 'tapered', fringe: 'up', sideburns: 'faded',
    finish: 'volume at the front, matte texture', styling_min: 8, upkeep_weeks: [3, 4], image: 'textured-quiff-low-fade' },
  { id: 'high-and-tight', name: 'High skin fade, short top', textures: ALL, min_top_in: 0.5, top_in: 0.75, target_top_in: 0.75,
    sides: { type: 'fade', height: 'high', from_guard: '#1', to: 'skin' }, back: 'tapered', sideburns: 'faded',
    finish: 'short, clean and even', styling_min: 0, upkeep_weeks: [1, 3], image: 'high-and-tight' },
  { id: 'waves-taper', name: 'Waves + taper + line-up', textures: ['coily'], min_top_in: 0.3, top_in: 0.5, target_top_in: 0.5,
    sides: { type: 'taper', height: 'low', from_guard: '#1', to: 'skin' }, back: 'tapered', sideburns: 'faded', lineup: true,
    finish: 'brushed 360 waves', styling_min: 5, upkeep_weeks: [2, 3], image: 'waves-taper' },
  { id: 'twists-taper', name: 'Twists + taper', textures: ['coily', 'curly'], min_top_in: 2, top_in: 3, target_top_in: 3,
    sides: { type: 'taper', height: 'low', from_guard: '#2', to: '#0' }, back: 'tapered', sideburns: 'faded', lineup: true,
    finish: 'two-strand twists on top', styling_min: 2, upkeep_weeks: [2, 4], image: 'twists-taper' },
  { id: 'sponge-curls-fade', name: 'Short curls + mid fade', textures: ['coily', 'curly'], min_top_in: 1, top_in: 1.5, target_top_in: 1.5,
    sides: { type: 'fade', height: 'mid', from_guard: '#2', to: 'skin' }, back: 'tapered', sideburns: 'faded', lineup: true,
    finish: 'defined short curls on top', styling_min: 3, upkeep_weeks: [2, 3], image: 'sponge-curls-fade' },
  { id: 'caesar-crop', name: 'Caesar crop', textures: ALL, min_top_in: 0.75, top_in: 1, target_top_in: 1,
    sides: { type: 'fade', height: 'low', from_guard: '#2', to: '#0' }, back: 'tapered', fringe: 'forward', sideburns: 'short', lineup: true,
    finish: 'short straight fringe, even top', styling_min: 1, upkeep_weeks: [2, 4], image: 'caesar-crop' },
  { id: 'afro-taper', name: 'Rounded afro + taper', textures: ['coily', 'curly'], min_top_in: 2.5, top_in: 3, target_top_in: 3,
    sides: { type: 'taper', height: 'low', from_guard: '#3', to: '#1' }, back: 'tapered', sideburns: 'faded', lineup: true,
    finish: 'even rounded shape, natural texture', styling_min: 3, upkeep_weeks: [3, 5], image: 'afro-taper' },
  { id: 'burst-fade-curls', name: 'Burst fade + curly top', textures: ['coily', 'curly'], min_top_in: 1.5, top_in: 2, target_top_in: 2,
    sides: { type: 'fade', height: 'low', from_guard: '#2', to: 'skin' }, back: 'tapered', sideburns: 'faded', lineup: true,
    finish: 'curls on top, fade curving around the ear', styling_min: 3, upkeep_weeks: [2, 3], image: 'burst-fade-curls' },
  // For a bare or thinning top (prod bug 2026-12-26): honest options that don't need hair on top.
  { id: 'shaved-head-clean', name: 'Clean shaved head', textures: ALL, min_top_in: 0, top_in: 0, target_top_in: 0,
    sides: { type: 'clipper', from_guard: '#0', to: 'skin' }, back: 'tapered', sideburns: 'faded', bald_friendly: true,
    finish: 'smooth, evenly shaved scalp, clean neckline', styling_min: 1, upkeep_weeks: [1, 2], image: 'shaved-head-clean' },
  { id: 'shaved-head-beard', name: 'Shaved head + beard line-up', textures: ALL, min_top_in: 0, top_in: 0, target_top_in: 0,
    sides: { type: 'clipper', from_guard: '#0', to: 'skin' }, back: 'tapered', sideburns: 'faded', beard: 'lineup', bald_friendly: true, needs_beard: true,
    finish: 'smooth shaved scalp, sharp beard line on cheeks and neck', styling_min: 2, upkeep_weeks: [1, 2], image: 'shaved-head-beard' },
]

/** Show bald-friendly styles when the photo shows a bare, thinning or receding top. */
const wantsBaldOptions = (a: HairAnalysis) => bareTop(a) || fullyBald(a) || a.hairline === 'receding' || a.zones.top === 'thin' || a.zones.crown === 'thin'

/** Up to 10 cards for the client's texture, best fit first (prompt.md §a). */
export function cardsFor(answers: Pick<HairAnswers, 'texture' | 'current_top_in' | 'styling_min'>, limit = 10, allowed?: string[] | null, analysis?: HairAnalysis | null): (ExampleCard & { fits: boolean })[] {
  // Barber settings (addendum A3): only the styles the salon chose. If fewer than 3 of them suit this
  // texture, show all the chosen ones rather than an almost empty gallery.
  const pool = (allowed?.length ? EXAMPLE_CARDS.filter((c) => allowed.includes(c.id)) : EXAMPLE_CARDS)
    .filter((c) => !c.bald_friendly || (!!analysis && wantsBaldOptions(analysis)))
  const forTexture = pool.filter((c) => c.textures.includes(answers.texture))
  // Photo analysis is a hard filter: no curtains or mullet on a bare top, nothing that needs a beard without one.
  return (allowed?.length && forTexture.length < 3 ? pool : forTexture)
    .filter((c) => cardSuits(analysis, c))
    .map((c) => {
      const lengthOk = answers.current_top_in >= c.min_top_in
      const timeOk = c.styling_min <= Math.max(answers.styling_min, 1) + 1
      return { ...c, fits: lengthOk && timeOk, score: (lengthOk ? 2 : 0) + (timeOk ? 1 : 0) }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((c) => { const { score, ...card } = c; void score; return card })
}

/** Any card, men's or women's (addendum-women): the ids never overlap (women's start with "w-"). */
export const cardById = (id: string) => EXAMPLE_CARDS.find((c) => c.id === id) ?? WOMEN_CARDS.find((c) => c.id === id)
