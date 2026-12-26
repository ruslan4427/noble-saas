// Spec 003 · cut card → generation prompt and barber text (prompt.md §b, §b2, §c, §d).
// Pure functions, no I/O. Mirrors specs/003-ai-hairstyle/spike/spike.mjs.
import type { CutCard, HairAnswers, Guard, StoredCutCard, PathKind } from './types'
import { AI_LIMITS } from './config'
import { bareTop, feasibility, hairLimitsText, type HairAnalysis } from './hair-analysis'

/** Common figure, to confirm with a dermatology source (research.md §4). */
export const GROWTH_IN_PER_MONTH = 0.5

export const GUARD_MM: Record<Guard, string> = {
  '#0': 'no guard', '#1': '3 mm', '#2': '6 mm', '#3': '10 mm', '#4': '13 mm',
  '#5': '16 mm', '#6': '19 mm', '#7': '22 mm', '#8': '25 mm',
}

export interface Achievable { ok: boolean; top_in: number; weeks: number }

/** A haircut only removes length: the top can't be longer than it is now. */
export function achievable(card: Pick<CutCard, 'top_in' | 'min_top_in'>, answers: Pick<HairAnswers, 'current_top_in'>): Achievable {
  const current = Math.max(Number(answers.current_top_in) || 0, 0.1)
  const top = round1(Math.min(card.top_in, current))
  if (current >= card.min_top_in) return { ok: true, top_in: top, weeks: 0 }
  const weeks = Math.ceil(((card.min_top_in - current) / GROWTH_IN_PER_MONTH) * 4.3)
  return { ok: false, top_in: round1(current), weeks }
}

const round1 = (n: number) => Math.round(n * 10) / 10
const guard = (g?: Guard | 'skin' | null) => (!g ? '' : g === 'skin' ? 'skin' : `${g} (${GUARD_MM[g]})`)

export function sidesText(s: CutCard['sides']): string {
  const to = guard(s.to ?? null)
  switch (s.type) {
    case 'fade': return `${s.height ?? 'mid'} ${s.to === 'skin' ? 'skin ' : ''}fade, from a ${guard(s.from_guard)} down to ${to || 'skin'}`
    case 'taper': return `${s.height ?? 'low'} taper at the sideburns and nape, from a ${guard(s.from_guard)} down to ${to || '#1 (3 mm)'}`
    case 'scissor': return `scissor-over-comb sides, soft and natural${s.from_guard ? `, about the length of a ${guard(s.from_guard)}` : ''}`
    default: return `clipper cut, ${guard(s.from_guard) || '#2 (6 mm)'} on the sides${to ? `, tapering to ${to} at the neckline` : ''}`
  }
}

// Words that try to change more than hair, or anything unsafe. The note is dropped, not edited.
const BLOCKED = /\b(nude|naked|nsfw|sex\w*|kill|blood|gore|younger|older|thinner|fatter|skin|face|eyes?|lips|nose|makeup|race|white|black|asian|latino|child|kid|teen)\b/i

/** Client free text → safe, short, hair-only note, or '' when it must be dropped. */
export function cleanNote(text: unknown): string {
  if (typeof text !== 'string') return ''
  const t = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+/g, ' ').trim()
    .slice(0, AI_LIMITS.maxNoteChars)
  if (!t || BLOCKED.test(t)) return ''
  return stripNames(t).replace(/["“”]/g, "'")
}

/** Remove "First Last" capitalised pairs: names of real people never reach the image prompt. */
export function stripNames(t: string): string {
  return t.replace(/(?<!\p{L})\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)+(?!\p{L})/gu, '[name]')
}

export const NEGATIVE = `Do not: change facial features or face shape; smooth or retouch skin; make the person younger,
older, thinner or more muscular; change skin tone, ethnicity or eye colour; add makeup, beauty
filter, glow or bokeh; add or remove glasses, piercings, tattoos or facial hair (unless the beard
line above says so); add hair density or lower the hairline; change the background, clothing,
pose or crop; add text, logos, watermarks or extra people; produce a cartoon, illustration or
studio-model look.`

const KEEP = `Keep exactly the same: face, facial features, expression, age, skin tone and texture, ethnicity,
eye colour, ears, glasses, clothing, background, lighting, camera angle, framing and image size.
Photorealistic, like a phone photo taken right after the haircut. Natural hair, real strands,
believable for this person's hair type and density.`

const REFERENCE_RULES = `Image 1 is the client. Image 2 is a HAIRCUT REFERENCE ONLY.
Use image 2 ONLY for the haircut shape and length. Do NOT copy any face, skin, age, beard, expression,
clothing or background from image 2. The person must remain exactly the person in image 1.`

// The card name goes into the prompt only for our own example cards: names from the interpreter
// could carry a person's name, so for paths A/B the structured fields describe the cut.
export function buildImagePrompt(input: { card: CutCard; answers: HairAnswers; note?: string; withReference?: boolean; trustedName?: boolean
  /** Where hair grows on the original (server-side analysis). Without it, only the self-description is used. */
  analysis?: HairAnalysis; strict?: boolean }) {
  const { card, analysis } = input
  const answers = input.answers
  // A bare top can't be grown into a style by waiting a few weeks: the top simply stays as it is.
  const bare = !!analysis && bareTop(analysis)
  const a: Achievable = bare ? { ok: true, top_in: 0, weeks: 0 } : achievable(card, answers)
  const feas = analysis ? feasibility(analysis, card, answers.beard) : null
  // No beard in the photo → no beard line: the model must not grow one.
  const beard = analysis && !analysis.beard.present ? undefined : answers.beard ?? card.beard
  const beardLine = beard === 'trim' ? '- Beard: short neat trim, clean cheek and neck lines.'
    : beard === 'lineup' ? '- Beard: keep the length, sharp line-up on cheeks and neck.' : ''
  const thin = answers.density === 'thin' || (answers.constraints ?? []).includes('thinning')
  const note = cleanNote(input.note ?? '')
  const lines = [
    input.withReference ? REFERENCE_RULES + (a.ok ? '' : "\nThe client's hair is shorter than in the reference: show the closest version possible with the current length.") + '\n' : '',
    `Edit this photo. Change ONLY the hairstyle${beardLine ? ' and the beard' : ''}. This is a realistic barbershop preview.`,
    '',
    `Haircut: ${input.trustedName ? card.name : 'as described below'}${a.ok ? '' : ' (closest version possible with the current length)'}.`,
    bare ? '- Top: the top of the head stays exactly as it is in the photo (no hair there to style).'
      : `- Top: about ${a.top_in} inches long, ${cleanNote(card.finish) || 'natural finish'}.`,
    `- Sides and back: ${sidesText(card.sides)}.`,
    `- Neckline: ${card.back}.${card.lineup ? ' Sharp natural line-up at the front hairline.' : ''}`,
    card.part && card.part !== 'none' ? `- Part: ${card.part}.` : '',
    card.fringe && card.fringe !== 'none' ? `- Fringe: ${card.fringe}.` : '',
    card.sideburns ? `- Sideburns: ${card.sideburns}.` : '',
    `- Hair texture: keep the person's own ${answers.texture} ${answers.density} hair. Do not change curl pattern or colour.`,
    beardLine,
    thin || feas ? '- Keep the hairline and hair density exactly as in the photo.' : '',
    analysis && feas ? '\n' + hairLimitsText(analysis, feas, input.strict) : '',
    note ? `Client note (hair only): "${note}"` : '',
    '',
    KEEP,
    '',
    NEGATIVE,
  ]
  const prompt = lines.filter((l, i) => l !== '' || (i > 0 && lines[i - 1] !== '')).join('\n').trim()
  return { prompt, achievable: a, feasibility: feas }
}

/** The text the barber reads next to the image (prompt.md §d). */
export function cutCardText(stored: StoredCutCard): string {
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

/** System text for the interpreter (paths A and B, prompt.md §b2). Never sees the client's own photo. */
export const INTERPRETER_PROMPT = `You convert a client's haircut wish into a barber's cut card (JSON, schema given).
Use US barber terms. Guards: #1=3mm(1/8"), #2=6mm(1/4"), #3≈10mm(3/8"), #4=13mm(1/2") … #8=25mm(1").
Describe HAIR ONLY: length on top in inches, sides/back, fade or taper and height, neckline, fringe,
part, sideburns, texture/finish. Never describe or mention a face, skin, age, ethnicity,
body or identity. Never identify anyone in an image, and never output a person's name.
If the text names a person, describe the haircut in barber terms only if it is a widely known style;
otherwise return confidence < 0.5 and ask for a reference photo in "notes".
Vibes: "classic" → side part or taper with scissor-over-comb; "1930s" → short tapered sides, longer
slicked or side-parted top, clean neckline; "clean" → low taper or mid fade, short top.
min_top_in = the shortest top length at which this cut still works.
Guards: write from_guard and to as "#0"…"#8" or "skin"; from_guard is the LONGER length (higher on the head),
"to" the shorter one at the bottom.
If the client's current hair is given: a relative wish ("a bit shorter at the back", "same on top") is clear,
so apply it to the current length and keep confidence >= 0.7. A wish for MORE length than the client has now is
also clear, NEVER a question: return the wished cut with confidence >= 0.7 and min_top_in = the length it
really needs (e.g. shoulder length ≈ 10). The app compares it with the current length, explains the wait and
shows the closest version possible today.
Do not ask about layering, finish or other details the barber decides in the chair.
Use confidence < 0.5 ONLY if the wish is not about hair, or names a person whose haircut is not a widely known style.`

/** One line for the interpreter about the client's hair now (stage 0: without it, clear wishes got ask-backs). */
export function hairNowLine(hair?: { texture: string; density: string; current_top_in: number }): string {
  if (!hair) return ''
  return `Client's hair now: ${hair.texture}, ${hair.density}, about ${hair.current_top_in} inches on top.\n`
}

/** Side view from one front photo (addendum A5). Image 1 = client's photo, image 2 = the chosen front
 *  preview. Approximate by nature (the side of the head is not in the photo): the UI labels it so.
 *  Stage 0 check: 3/3 synthetic cases kept the person and the cut, ~$0.05 and 12–19 s each. */
export const SIDE_PROMPT = `Image 1 is the client's original photo. Image 2 is the SAME client after the new haircut, front view.
Create a photorealistic side profile view (the client's left side, head turned 90 degrees) of exactly this
person with exactly the haircut from image 2: same length on top, same fade or taper height, same
neckline, same sideburns, same hair colour and texture. Show the side of the head, the ear and the back
of the neck clearly, so a barber can see the fade and the neckline.
Keep exactly the same person: face shape, nose, skin tone and texture, age, ethnicity, facial hair,
clothing and the same lighting as image 2. Plain background similar to the original. Head and shoulders.
Do not: change identity, make the person younger or older, smooth skin, add makeup, glasses, earrings,
tattoos, text, logos or other people; do not change the haircut from image 2.
Do not add hair anywhere: where image 1 shows bare or thin scalp (top, crown, temples), keep it bare or thin;
keep the hairline exactly as in image 1.`
