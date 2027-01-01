// Spec 003 · the barber's cut card as text. Pure: the web (prompts.ts re-exports it) and the client app show the
// same card. Moved out of src/lib/ai-looks/prompts.ts (spec 006).
import type { Guard, PathKind, StoredCutCard } from './types'
import { womenCutCardText } from './women'

export const GUARD_MM: Record<Guard, string> = {
  '#0': 'no guard', '#1': '3 mm', '#2': '6 mm', '#3': '10 mm', '#4': '13 mm',
  '#5': '16 mm', '#6': '19 mm', '#7': '22 mm', '#8': '25 mm',
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function cutCardText(stored: StoredCutCard): string {
  if (stored.card.catalog === 'women') return womenCutCardText(stored, PATH_LABEL[stored.path])
  const { card, answers } = stored
  const s = card.sides
  const g = (x?: Guard | 'skin' | null) => (!x ? '' : x === 'skin' ? 'skin' : `${x} (${GUARD_MM[x]})`)
  const sides = s.type === 'fade' ? `${s.height ?? 'mid'} ${s.to === 'skin' ? 'skin ' : ''}fade · ${g(s.from_guard)} → ${g(s.to) || 'skin'}`
    : s.type === 'taper' ? `${s.height ?? 'low'} taper · ${g(s.from_guard)} → ${g(s.to)}`
    : s.type === 'scissor' ? 'scissor-over-comb sides' : `clipper ${g(s.from_guard)}`
  const top = stored.achievable ? card.top_in : Math.min(card.top_in, answers.current_top_in)
  return [
    card.name,
    `${sides} · ${round1(top)}" on top, ${card.finish}`,
    `${card.back} neckline · ${card.lineup ? 'line-up' : 'no line-up'}${card.sideburns ? ` · sideburns: ${card.sideburns}` : ''} · beard: ${answers.beard ?? card.beard ?? 'keep'}`,
    `Client says: ${answers.texture} · ${answers.density} · now ~${answers.current_top_in}" on top · ${answers.styling_min} min styling`,
    card.notes ? `Note: "${card.notes}"` : '',
    stored.achievable ? '' : `Not achievable today: grow about ${stored.weeks_to_grow} weeks for the full look.`,
    `From: ${PATH_LABEL[stored.path]}. Check in person: cowlicks/crown, hairline, density. Guard sizes vary by clipper.`,
  ].filter(Boolean).join('\n')
}

export const PATH_LABEL: Record<PathKind, string> = { reference: 'a reference photo', words: 'a description', examples: 'example cards' }
