// Spec 003 · hair analysis of the client's photo (prod bug 2026-12-26: a bald client got hair added).
// A haircut can only remove hair. Before a generation the server reads WHERE hair grows on the original
// (hair, scalp and beard only: no face, age, ethnicity or identity), turns it into hard limits for the
// image prompt, and checks the result the same way. The analysis lives in memory for one request: it is
// never stored or logged (only the verdict and whether a result was rejected are logged).
import { z } from 'zod'
import type { CutCard, HairTexture } from './types'

export const ZONES = ['top', 'crown', 'temples', 'sides', 'back'] as const
export type Zone = (typeof ZONES)[number]
export type Coverage = 'none' | 'thin' | 'normal' | 'not_visible'
export type Hairline = 'normal' | 'receding' | 'bald' | 'not_visible'

const coverage = z.enum(['none', 'thin', 'normal', 'not_visible'])
export const HairAnalysisSchema = z.object({
  usable: z.boolean(),
  zones: z.object({ top: coverage, crown: coverage, temples: coverage, sides: coverage, back: coverage }),
  hairline: z.enum(['normal', 'receding', 'bald', 'not_visible']),
  top_len_in: z.number().min(0).max(30),
  sides_len_in: z.number().min(0).max(30),
  texture: z.enum(['straight', 'wavy', 'curly', 'coily', 'none']),
  beard: z.object({ present: z.boolean(), length_in: z.number().min(0).max(30) }),
  /** Hair tied up (ponytail, bun): its length can't be seen (addendum-women §3). Optional: older replies lack it. */
  tied_up: z.boolean().optional(),
})
export type HairAnalysis = z.infer<typeof HairAnalysisSchema>

const COV = ['none', 'thin', 'normal', 'not_visible']
/** JSON schema for the vision model. Only hair, scalp and beard fields exist, so nothing else can come back. */
export const HAIR_JSON_SCHEMA = {
  type: 'object',
  properties: {
    usable: { type: 'boolean' },
    zones: { type: 'object', properties: Object.fromEntries(ZONES.map((z) => [z, { type: 'string', enum: COV }])), required: [...ZONES] },
    hairline: { type: 'string', enum: ['normal', 'receding', 'bald', 'not_visible'] },
    top_len_in: { type: 'number' }, sides_len_in: { type: 'number' },
    texture: { type: 'string', enum: ['straight', 'wavy', 'curly', 'coily', 'none'] },
    beard: { type: 'object', properties: { present: { type: 'boolean' }, length_in: { type: 'number' } }, required: ['present', 'length_in'] },
    tied_up: { type: 'boolean' },
  },
  required: ['usable', 'zones', 'hairline', 'top_len_in', 'sides_len_in', 'texture', 'beard', 'tied_up'],
}

export const HAIR_ANALYSIS_PROMPT = `You look at ONE photo for a barbershop and report ONLY hair, scalp and beard, as JSON (schema given).
Do not describe or judge the face, skin, age, ethnicity, body, expression or identity. Never identify anyone.
For each scalp zone say how much hair GROWS there now:
- "none" = bare or shaved-to-skin scalp, or hair so sparse that the scalp is clearly the main thing you see;
- "thin" = hair present but the scalp shows through clearly;
- "normal" = the scalp is mostly covered;
- "not_visible" = the zone cannot be seen in this photo (for example the back of the head in a front photo).
Zones: top (front and middle of the top), crown (the back of the top), temples (the corners of the front hairline),
sides (above and around the ears), back (the back of the head and nape).
hairline: "normal", "receding" (temple corners or the front line clearly pushed back), "bald" (no front hairline:
the top is bare), or "not_visible" (covered).
top_len_in / sides_len_in: the current hair length in inches (0 when bare). texture of the hair that is there, or "none".
beard: present (true/false) and length in inches (stubble ≈ 0.1).
tied_up = true if the hair is pulled back into a ponytail, bun or clip so its length can't be seen.
usable = false if the head is covered (hat, hood, head scarf), the hair is not visible, or there is not exactly one person.
Be honest and literal: a shaved or bald area is "none" even if the haircut style around it is neat.`

const RANK: Record<Coverage, number> = { none: 0, thin: 1, normal: 2, not_visible: -1 }
const HAIRLINE_RANK: Record<Hairline, number> = { bald: 0, receding: 1, normal: 2, not_visible: -1 }

export type Verdict = 'feasible' | 'partial' | 'not_feasible'
export type Reason = 'fully_bald' | 'bald_top' | 'thin_top' | 'receding' | 'no_beard'
export interface Feasibility { verdict: Verdict; reasons: Reason[]; bare: Zone[]; thin: Zone[] }

/** The top has no hair to cut into a style (bald on top or no front hairline). */
export const bareTop = (a: HairAnalysis) => a.zones.top === 'none' || a.hairline === 'bald'
/** Every zone we can see is bare: there is no haircut to make. */
export const fullyBald = (a: HairAnalysis) => {
  const seen = ZONES.map((z) => a.zones[z]).filter((c) => c !== 'not_visible')
  return seen.length > 0 && seen.every((c) => c === 'none')
}
const thinTop = (a: HairAnalysis) => a.zones.top === 'thin' || a.zones.crown === 'thin'

/** Cuts that need a full head of hair on top to look like themselves (volume, fringe or length). */
export function needsDensity(card: Pick<CutCard, 'min_top_in' | 'fringe' | 'part'>): boolean {
  return card.min_top_in >= 2.5 || card.fringe === 'up' || card.part === 'middle'
}

/** Analysis + wished cut → can we show it honestly? Pure, so the client and server agree. */
export function feasibility(a: HairAnalysis, card: Pick<CutCard, 'min_top_in' | 'top_in' | 'fringe' | 'part' | 'beard'>, beardWish?: string): Feasibility {
  const bare = ZONES.filter((z) => a.zones[z] === 'none')
  const thin = ZONES.filter((z) => a.zones[z] === 'thin')
  const reasons: Reason[] = []
  let verdict: Verdict = 'feasible'
  const worse = (v: Verdict) => { if (v === 'not_feasible' || (v === 'partial' && verdict === 'feasible')) verdict = v }
  const needsTopHair = card.min_top_in > 0.5
  if (fullyBald(a)) {
    reasons.push('fully_bald')
    worse(card.top_in <= 0.1 ? 'partial' : 'not_feasible')
  } else if (bareTop(a)) {
    reasons.push('bald_top')
    worse(needsTopHair ? 'not_feasible' : 'partial')
  } else {
    if (thinTop(a)) { reasons.push('thin_top'); worse('partial') }
    if (a.hairline === 'receding') { reasons.push('receding'); worse('partial') }
  }
  const wantsBeard = beardWish === 'trim' || beardWish === 'lineup' || card.beard === 'trim' || card.beard === 'lineup'
  if (wantsBeard && !a.beard.present) { reasons.push('no_beard'); worse('partial') }
  return { verdict, reasons, bare, thin }
}

/** Example cards that make sense for this head: no full styles on a bare top, no volume styles on thin hair. */
export function cardSuits(a: HairAnalysis | null | undefined, card: Pick<CutCard, 'min_top_in' | 'top_in' | 'fringe' | 'part' | 'beard'> & { needs_beard?: boolean }): boolean {
  if (!a) return true
  if (card.needs_beard && !a.beard.present) return false
  if (fullyBald(a)) return card.top_in <= 0.1
  if (bareTop(a)) return card.min_top_in <= 0.5
  if (thinTop(a) || a.hairline === 'receding') return !needsDensity(card)
  return true
}

/** Hard limits for the image prompt, from the original photo. */
export function hairLimitsText(a: HairAnalysis, f: Feasibility, strict = false): string {
  const label: Record<Zone, string> = { top: 'top of the head', crown: 'crown', temples: 'temples', sides: 'sides', back: 'back of the head' }
  const list = (zs: Zone[]) => zs.map((z) => label[z]).join(', ')
  return [
    'HARD LIMITS FROM THE CLIENT\'S PHOTO. A haircut can only shorten or remove hair; it can never add hair.',
    f.bare.length ? `- Bare scalp (no hair) on: ${list(f.bare)}. Keep these areas exactly as bare as in the photo: no new hair, no stubble, no shadow of hair.` : '',
    f.thin.length ? `- Thin hair on: ${list(f.thin)}. Keep the same thin coverage with the scalp showing through; do not add density.` : '',
    a.hairline === 'receding' ? '- The hairline is receding: keep the hairline exactly where it is; do not move it forward or lower, do not fill the temple corners.' : '',
    a.hairline === 'bald' ? '- There is no front hairline: the top stays bare.' : '',
    !a.beard.present ? '- No beard or moustache in the photo: do not add facial hair.' : '',
    '- Do not add hair coverage anywhere. If the haircut would need hair in a bare or thin area, apply it only where hair already grows.',
    strict ? '- IMPORTANT: a previous attempt added hair where this person has none. That is wrong and will be rejected. Match the scalp of image 1 exactly; only change the hair that already exists.' : '',
  ].filter(Boolean).join('\n')
}

/** Post-check, done as ONE comparison of the original and the result (spike 2026-12-26: two separate
 *  analyses disagree on borderline none/thin and gave false rejections, and missed a thin top made thick). */
export const HairCompareSchema = z.object({
  added_hair: z.boolean(),
  zones: z.array(z.enum(ZONES)).max(5),
  hairline_lowered: z.boolean(),
  beard_added: z.boolean(),
  /** addendum-women §3: hair longer anywhere than on the original (a haircut can't add length). */
  longer: z.boolean().default(false),
  /** addendum-women §3: hair colour changed (colour is out of v1, always kept). */
  colour_changed: z.boolean().default(false),
})
// Input type: longer / colour_changed may be absent in older fixtures (the schema defaults them to false).
export type HairCompare = z.input<typeof HairCompareSchema>
export const HAIR_COMPARE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    added_hair: { type: 'boolean' },
    zones: { type: 'array', items: { type: 'string', enum: [...ZONES] } },
    hairline_lowered: { type: 'boolean' }, beard_added: { type: 'boolean' },
  },
  required: ['added_hair', 'zones', 'hairline_lowered', 'beard_added'],
}
export const HAIR_COMPARE_PROMPT = `Image 1 is a person's original photo. Image 2 is an AI edit that should show only a new haircut.
A real haircut can only shorten or remove hair. Compare ONLY hair COVERAGE (how much of the scalp hair grows on),
not the style or the length. Do not describe or judge the face, age, skin or identity.
added_hair = true if image 2 shows ANY of these compared with image 1:
- hair on scalp areas that are bare in image 1 (top, crown, temples, sides, back), including stubble or a shadow
  of short hair on a scalp that is bald or smooth in image 1;
- clearly denser coverage where image 1 is thin (less scalp showing through on the top, crown or temples);
- the front hairline lower or further forward, or the temple corners filled in.
Shorter hair, a fade, a shaved area or a different direction of the same hair is NOT added hair.
zones = the zones where coverage was added (top, crown, temples, sides, back); hairline_lowered as described;
beard_added = true if image 2 has a beard or moustache where image 1 has none (stubble that is already there does not count).
If unsure, look again at the scalp in both images: when image 2 clearly shows less scalp than image 1 in the same area, it is added.`

/** addendum-women §3: length and colour are judged in a SEPARATE call. Adding them to the coverage prompt above made
 *  it miss added hair on a thin top (calibration pair thin-words-1, 2026-12-31), so that prompt stays as calibrated. */
export const LengthColourSchema = z.object({ longer: z.boolean(), colour_changed: z.boolean() })
export type LengthColour = z.infer<typeof LengthColourSchema>
export const LENGTH_COLOUR_JSON_SCHEMA = {
  type: 'object',
  properties: { longer: { type: 'boolean' }, colour_changed: { type: 'boolean' } },
  required: ['longer', 'colour_changed'],
}
export const LENGTH_COLOUR_PROMPT = `Image 1 is a person's original photo. Image 2 is an AI edit that should show only a new haircut.
A real haircut can only make hair shorter, and this preview must keep the person's own hair colour.
Compare only the hair. Do not describe or judge the face, age, skin or identity.
longer = true if the hair in image 2 reaches clearly further down than in image 1 anywhere (for example it now falls past
the chin, the collarbone or the shoulders where it ended higher in image 1, or hair that was tied back now hangs long).
The same length styled differently (curled, straightened, tucked behind the ear, combed forward into a fringe) is NOT longer.
Curly hair that is straightened looks longer: only count it when the ends clearly reach a lower point than before.
colour_changed = true if the hair colour in image 2 is clearly different from image 1: a different base colour, new
highlights, balayage, lighter or darker ends or roots, or grey hair coloured over. Small differences from light, shine
or shadow are NOT a colour change.`

/** The result is not shown when the comparison finds any added hair, a lower hairline, a new beard,
 *  longer hair or a changed hair colour (addendum-women §3, both catalogues). */
export const rejects = (c: HairCompare) => c.added_hair || c.zones.length > 0 || c.hairline_lowered || c.beard_added || !!c.longer || !!c.colour_changed

/** Final post-check = the comparison OR a bare top/crown that gained hair in the separate analysis.
 *  Spike 2026-12-26: the comparison missed stubble drawn on a bald top that the zone analysis caught,
 *  while the zone analysis is noisy on borderline temples (so it only counts for top, crown and a bald hairline). */
export function postCheckFails(before: HairAnalysis, after: HairAnalysis | null, c: HairCompare): boolean {
  if (rejects(c)) return true
  if (!after) return false
  const topGrew = (['top', 'crown'] as const).some((z) => before.zones[z] === 'none' && (after.zones[z] === 'thin' || after.zones[z] === 'normal'))
  const hairlineGrew = before.hairline === 'bald' && (after.hairline === 'receding' || after.hairline === 'normal')
  return topGrew || hairlineGrew
}

/** On a thin, receding or bare top a reference photo of thick hair pulls the model towards adding density
 *  (spike 2026-12-26): the cut card describes the shape, so the reference image is left out. */
export const dropReference = (f: Feasibility) => f.reasons.some((r) => r === 'bald_top' || r === 'fully_bald' || r === 'thin_top' || r === 'receding')

/** Independent before/after analyses compared zone by zone (kept for tests and the spike baseline). */
export function addedHair(before: HairAnalysis, after: HairAnalysis): { added: boolean; zones: Zone[]; hairline: boolean } {
  const zones = ZONES.filter((z) => {
    const b = before.zones[z], a = after.zones[z]
    return b === 'none' && RANK[a] > RANK[b]
  })
  const hb = HAIRLINE_RANK[before.hairline], ha = HAIRLINE_RANK[after.hairline]
  const hairline = hb >= 0 && ha >= 0 && ha > hb
  const beard = !before.beard.present && after.beard.present && after.beard.length_in > 0.2
  return { added: zones.length > 0 || hairline || beard, zones, hairline }
}

/** Texture from the photo, for prefilling the hair step (the client can change it). */
export const photoTexture = (a: HairAnalysis): HairTexture | null => (a.texture === 'none' ? null : a.texture)

/** What the client UI gets back: no lengths or beard data it doesn't need. */
export function publicAnalysis(a: HairAnalysis) {
  return { usable: a.usable, zones: a.zones, hairline: a.hairline, texture: a.texture, top_len_in: a.top_len_in, beard: a.beard.present }
}
export type PublicAnalysis = ReturnType<typeof publicAnalysis>

/** Rebuild a full analysis from the public one (client side, for card filtering only). */
export function fromPublic(p: PublicAnalysis): HairAnalysis {
  return { usable: p.usable, zones: p.zones, hairline: p.hairline, texture: p.texture, top_len_in: p.top_len_in, sides_len_in: 0, beard: { present: p.beard, length_in: p.beard ? 0.5 : 0 } }
}
