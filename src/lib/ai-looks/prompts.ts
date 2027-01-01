// Spec 003 · cut card → generation prompt and barber text (prompt.md §b, §b2, §c, §d).
// Pure functions, no I/O. Mirrors specs/003-ai-hairstyle/spike/spike.mjs.
import type { CutCard, HairAnswers, Guard } from './types'
import { AI_LIMITS } from './config'
import { bareTop, feasibility, hairLimitsText, type HairAnalysis } from './hair-analysis'
import { LENGTH_LEVELS, bangsText, clampLevel, layersText, lengthAchievable, levelIn, stylingText } from '@shared/ai-looks/women'

/** Common figure, to confirm with a dermatology source (research.md §4). */
export const GROWTH_IN_PER_MONTH = 0.5

export { GUARD_MM, PATH_LABEL, cutCardText } from '@shared/ai-looks/cut-card'
import { GUARD_MM } from '@shared/ai-looks/cut-card'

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
export interface PromptInput { card: CutCard; answers: HairAnswers; note?: string; withReference?: boolean; trustedName?: boolean
  /** Where hair grows on the original (server-side analysis). Without it, only the self-description is used. */
  analysis?: HairAnalysis; strict?: boolean }

export function buildImagePrompt(input: PromptInput) {
  if (input.card.catalog === 'women') return buildWomenPrompt(input)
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

// ── Women's catalogue (addendum-women §3) ────────────────────────────────────────────
const WOMEN_REFERENCE_RULES = `Image 1 is the client. Image 2 is a HAIRCUT REFERENCE ONLY.
Use image 2 ONLY for the cut: length, layers, bangs and shape. Do NOT copy the hair colour, face, skin, age, makeup,
expression, jewellery, clothing or background from image 2. The person must remain exactly the person in image 1,
with her own hair colour.`

const WOMEN_KEEP = `Keep exactly the same: face, facial features, expression, age, skin tone and texture, ethnicity,
eye colour, ears, earrings and jewellery, glasses, clothing, background, lighting, camera angle, framing and image size.
No makeup changes. Photorealistic, like a phone photo taken right after the salon visit. Natural hair, real strands,
believable for this person's hair type and density.`

const WOMEN_NEGATIVE = `Do not: make the hair longer anywhere than in the photo; change the hair colour, add highlights,
balayage, lighter or darker ends or roots; add hair extensions; add hair density or lower the hairline.`

/** Length line: never longer than now. Prompts use landmarks (chin, shoulders), which image models follow well. */
function womenLengthLine(card: CutCard, answers: HairAnswers): { line: string; ok: boolean; weeks: number } {
  const a = lengthAchievable(card, answers)
  const now = LENGTH_LEVELS[clampLevel(answers.length_level ?? 4)]
  if (card.keep_length) return { line: `- Length: keep the current length (${now.prompt}); take only about 1 inch off the ends.`, ok: true, weeks: 0 }
  const lv = LENGTH_LEVELS[a.level]
  const same = a.level >= clampLevel(answers.length_level ?? 4)
  return {
    line: `- Length: ${same ? `keep the current length (${lv.prompt}), reshape only` : `${lv.prompt}, about ${lv.in} inches`}. The hair must not be longer than in the photo anywhere.`,
    ok: a.ok, weeks: a.weeks,
  }
}

function buildWomenPrompt(input: PromptInput) {
  const { card, answers, analysis } = input
  const feas = analysis ? feasibility(analysis, card) : null
  const len = womenLengthLine(card, answers)
  const curly = answers.texture === 'curly' || answers.texture === 'coily'
  const straightened = curly && (card.styling === 'sleek' || card.styling === 'blowout')
  const note = cleanNote(input.note ?? '')
  const lines = [
    input.withReference ? WOMEN_REFERENCE_RULES + (len.ok ? '' : "\nThe client's hair is shorter than in the reference: show the closest version possible with the current length.") + '\n' : '',
    'Edit this photo. Change ONLY the haircut and how the hair is styled. This is a realistic hair salon preview.',
    '',
    `Haircut: ${input.trustedName ? card.name : 'as described below'}${len.ok ? '' : ' (closest version possible with the current length)'}.`,
    len.line,
    `- Layers: ${layersText(card.layers)}.`,
    card.bangs && card.bangs !== 'none' ? `- Bangs: ${bangsText(card.bangs)}, cut from the hair that is already there.` : '- Bangs: none added.',
    card.shape ? `- Shape: ${card.shape}.` : '',
    `- Styling: ${stylingText(card.styling)}${straightened ? ' (a blow-dry for this preview only; the curls are still there)' : ''}.`,
    card.finish ? `- Finish: ${cleanNote(card.finish) || 'natural'}.` : '',
    `- Hair texture: keep the person's own ${answers.texture} ${answers.density} hair.${straightened ? '' : ' Keep the natural curl or wave pattern.'}`,
    '- Hair colour: keep exactly the same hair colour, highlights, roots and ends as in the photo. Do not dye, lighten or darken.',
    answers.density === 'thin' || (answers.constraints ?? []).includes('thinning') || feas ? '- Keep the hairline and hair density exactly as in the photo.' : '',
    analysis && feas ? '\n' + hairLimitsText(analysis, feas, input.strict) : '',
    input.strict ? '- IMPORTANT: a previous attempt made the hair longer or changed its colour. That is wrong and will be rejected. Keep the length at or above the chosen line and the colour exactly as in image 1.' : '',
    note ? `Client note (hair only): "${note}"` : '',
    '',
    WOMEN_KEEP,
    '',
    NEGATIVE,
    WOMEN_NEGATIVE,
  ]
  const prompt = lines.filter((l, i) => l !== '' || (i > 0 && lines[i - 1] !== '')).join('\n').trim()
  const achievable: Achievable = { ok: len.ok, top_in: lengthAchievable(card, answers).length_in, weeks: len.weeks }
  return { prompt, achievable, feasibility: feas }
}

/** Interpreter for the women's catalogue (paths A/B). Same privacy rules: hair only, never a face or a name. */
export const INTERPRETER_PROMPT_WOMEN = `You convert a client's hair wish into a hair stylist's cut card (JSON, schema given).
Use salon terms. Length is a landmark level: 0 very short/pixie, 1 ear, 2 chin, 3 collarbone, 4 shoulders,
5 below shoulders, 6 mid-back, 7 waist. layers: none | long | face-framing | heavy | shag. bangs: none | curtain | blunt |
side | wispy. shape: blunt | rounded | a-line | graduated. styling: natural | blowout | soft-waves | sleek | defined-curls.
keep_length = true when the wish is to keep the length ("just a trim", "fresh ends", "same length").
Describe HAIR ONLY. Never describe or mention a face, skin, makeup, age, ethnicity, body or identity. Never identify anyone
in an image, and never output a person's name. IGNORE hair colour completely (colour is not part of this preview).
If the text names a person, describe the cut only if it is a widely known style; otherwise return confidence < 0.5.
If the client's current length is given: a relative wish ("a bit shorter", "keep my length") is clear, keep confidence >= 0.7.
A wish for MORE length than she has now is also clear, never a question: return the wished length_level and
min_length_level = the level it really needs; the app explains the wait and shows the closest version possible today.
Do not ask about details the stylist decides in the chair. Use confidence < 0.5 ONLY if the wish is not about hair.`

export const WOMEN_CARD_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' }, length_level: { type: 'integer' }, min_length_level: { type: 'integer' }, keep_length: { type: 'boolean' },
    layers: { type: 'string', enum: ['none', 'long', 'face-framing', 'heavy', 'shag'] },
    bangs: { type: 'string', enum: ['none', 'curtain', 'blunt', 'side', 'wispy'] },
    shape: { type: 'string', enum: ['blunt', 'rounded', 'a-line', 'graduated'] },
    styling: { type: 'string', enum: ['natural', 'blowout', 'soft-waves', 'sleek', 'defined-curls'] },
    finish: { type: 'string' }, notes: { type: 'string' }, confidence: { type: 'number' },
  },
  required: ['name', 'length_level', 'min_length_level', 'keep_length', 'layers', 'bangs', 'shape', 'styling', 'finish', 'confidence'],
}

/** Interpreter JSON → the common cut card (top_in / min_top_in hold the overall length in inches). */
export function womenCardFromInterp(raw: Record<string, unknown>): CutCard {
  const level = clampLevel(Number(raw.length_level))
  const min = Math.min(clampLevel(Number(raw.min_length_level ?? level)), level)
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok as readonly string[]).includes(String(v)) ? (v as T) : d
  return {
    catalog: 'women', name: String(raw.name ?? 'Described cut').slice(0, 60),
    length_level: level, min_length_level: min, keep_length: raw.keep_length === true,
    top_in: levelIn(level), min_top_in: levelIn(min), sides: { type: 'scissor' }, back: 'rounded',
    layers: pick(raw.layers, ['none', 'long', 'face-framing', 'heavy', 'shag'] as const, 'long'),
    bangs: pick(raw.bangs, ['none', 'curtain', 'blunt', 'side', 'wispy'] as const, 'none'),
    shape: pick(raw.shape, ['blunt', 'rounded', 'a-line', 'graduated'] as const, 'rounded'),
    styling: pick(raw.styling, ['natural', 'blowout', 'soft-waves', 'sleek', 'defined-curls'] as const, 'natural'),
    finish: String(raw.finish ?? '').slice(0, 120),
    notes: typeof raw.notes === 'string' ? stripNames(raw.notes).slice(0, 200) : undefined,
    confidence: typeof raw.confidence === 'number' ? Math.max(0, Math.min(1, raw.confidence)) : 0.7,
  }
}

/** The text the barber reads next to the image (prompt.md §d). */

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
export function hairNowLine(hair?: { texture: string; density: string; current_top_in: number; catalog?: string; length_level?: number }): string {
  if (!hair) return ''
  if (hair.catalog === 'women') return `Client's hair now: ${hair.texture}, ${hair.density}, length level ${clampLevel(hair.length_level ?? 4)} (${LENGTH_LEVELS[clampLevel(hair.length_level ?? 4)].label.en.toLowerCase()}).\n`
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
