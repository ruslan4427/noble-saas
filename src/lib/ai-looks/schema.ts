// Spec 003 · request validation (zod). Strings from clients are length-limited here and cleaned
// again before they reach a prompt (prompts.ts cleanNote/stripNames).
import { z } from 'zod'

const guard = z.enum(['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8'])

export const HairAnswersSchema = z.object({
  texture: z.enum(['straight', 'wavy', 'curly', 'coily']),
  density: z.enum(['thin', 'medium', 'thick']),
  current_top_in: z.union([z.literal(0.3), z.literal(1), z.literal(2.5), z.literal(4)]),
  styling_min: z.union([z.literal(1), z.literal(5), z.literal(10)]),
  constraints: z.array(z.enum(['dress_code', 'sport', 'thinning'])).max(3).optional(),
  beard: z.enum(['none', 'keep', 'trim', 'lineup']).optional(),
  // Women's catalogue (addendum-women §2.3). length_level is required there (checked below).
  catalog: z.enum(['men', 'women']).optional(),
  length_level: z.number().int().min(0).max(7).optional(),
  cut_tolerance: z.enum(['ends', 'some', 'big']).optional(),
  bangs_now: z.enum(['none', 'have', 'growing']).optional(),
}).refine((a) => a.catalog !== 'women' || a.length_level !== undefined, { message: 'length_level required' })

export const CutCardSchema = z.object({
  name: z.string().min(1).max(60),
  // Women's cards keep the overall length here (up to waist length ≈ 26").
  top_in: z.number().min(0).max(30),
  min_top_in: z.number().min(0).max(30),
  sides: z.object({
    type: z.enum(['taper', 'fade', 'scissor', 'clipper']),
    height: z.enum(['low', 'mid', 'high']).nullable().optional(),
    from_guard: guard.optional(),
    to: z.union([guard, z.literal('skin')]).nullable().optional(),
  }),
  back: z.enum(['tapered', 'block', 'rounded']),
  fringe: z.enum(['forward', 'up', 'side', 'none']).optional(),
  part: z.enum(['left', 'right', 'middle', 'none']).optional(),
  sideburns: z.enum(['short', 'mid-ear', 'long', 'faded']).optional(),
  lineup: z.boolean().optional(),
  finish: z.string().max(120),
  beard: z.enum(['none', 'keep', 'trim', 'lineup']).optional(),
  notes: z.string().max(200).optional(),
  confidence: z.number().min(0).max(1).optional(),
  catalog: z.enum(['men', 'women']).optional(),
  length_level: z.number().int().min(0).max(7).optional(),
  min_length_level: z.number().int().min(0).max(7).optional(),
  keep_length: z.boolean().optional(),
  layers: z.enum(['none', 'long', 'face-framing', 'heavy', 'shag']).optional(),
  bangs: z.enum(['none', 'curtain', 'blunt', 'side', 'wispy']).optional(),
  shape: z.enum(['blunt', 'rounded', 'a-line', 'graduated']).optional(),
  styling: z.enum(['natural', 'blowout', 'soft-waves', 'sleek', 'defined-curls']).optional(),
})

export const SessionRequest = z.object({
  slug: z.string().min(1).max(80),
  consent: z.object({ adult: z.literal(true), own_photo: z.literal(true), processing: z.literal(true) }),
  lang: z.enum(['en', 'es']).optional(),
})

export const InterpretRequest = z.object({
  session_id: z.string().uuid(),
  text: z.string().max(300),
  answers: HairAnswersSchema.optional(),
})

/** Fields of the multipart generate request (files are checked separately). */
export const GenerateFields = z.discriminatedUnion('path', [
  z.object({ path: z.literal('examples'), session_id: z.string().uuid(), answers: HairAnswersSchema, card_id: z.string().max(60), note: z.string().max(200).optional() }),
  z.object({ path: z.literal('words'), session_id: z.string().uuid(), answers: HairAnswersSchema, card: CutCardSchema }),
  z.object({ path: z.literal('reference'), session_id: z.string().uuid(), answers: HairAnswersSchema, note: z.string().max(200).optional() }),
])
export type GenerateFields = z.infer<typeof GenerateFields>

export const AttachRequest = z.object({
  session_id: z.string().uuid(),
  draft_id: z.string().uuid(),
  booking_id: z.string().uuid(),
  share_consent: z.literal(true),
})
