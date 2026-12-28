// Spec 003 · AI hairstyle consultant: shared types (server + client). No runtime code.
// See specs/003-ai-hairstyle/{spec,prompt,plan}.md.

export type HairTexture = 'straight' | 'wavy' | 'curly' | 'coily'
export type HairDensity = 'thin' | 'medium' | 'thick'
export type BeardWish = 'none' | 'keep' | 'trim' | 'lineup'
export type Constraint = 'dress_code' | 'sport' | 'thinning'
/** How the client chose: A reference photo · B words/vibe · C example cards. */
export type PathKind = 'reference' | 'words' | 'examples'

/** Self-described answers (prompt.md §a). The photo is checked separately for where hair grows (hair-analysis.ts). */
export interface HairAnswers {
  texture: HairTexture
  density: HairDensity
  /** Current length on top, inches: 0.3 | 1 | 2.5 | 4 */
  current_top_in: number
  /** Daily styling time, minutes: 1 | 5 | 10 */
  styling_min: number
  constraints?: Constraint[]
  beard?: BeardWish
}

export type SidesType = 'taper' | 'fade' | 'scissor' | 'clipper'
export type Guard = '#0' | '#1' | '#2' | '#3' | '#4' | '#5' | '#6' | '#7' | '#8'

/** Barber's cut card: the single structure every path ends in (prompt.md §b2). */
export interface CutCard {
  name: string
  top_in: number
  min_top_in: number
  sides: { type: SidesType; height?: 'low' | 'mid' | 'high' | null; from_guard?: Guard; to?: Guard | 'skin' | null }
  back: 'tapered' | 'block' | 'rounded'
  fringe?: 'forward' | 'up' | 'side' | 'none'
  part?: 'left' | 'right' | 'middle' | 'none'
  sideburns?: 'short' | 'mid-ear' | 'long' | 'faded'
  lineup?: boolean
  finish: string
  beard?: BeardWish
  /** Short, hair-only note; never names of people. */
  notes?: string
  /** Interpreter confidence 0..1 (paths A/B); < 0.5 means "ask back". */
  confidence?: number
}

/** A gallery example card (path C): config, shown as an illustration of a person who doesn't exist. */
export interface ExampleCard extends CutCard {
  id: string
  textures: HairTexture[]
  target_top_in: number
  styling_min: number
  upkeep_weeks: [number, number]
  image: string
  unisex?: boolean
  /** Only makes sense with a beard in the photo (a haircut can't grow one). */
  needs_beard?: boolean
  /** Styles for a bare or thinning top; shown only when the photo analysis finds one. */
  bald_friendly?: boolean
}

/** What the barber sees with an attached look (stored in ai_looks.cut_card). */
export interface StoredCutCard {
  card: CutCard
  answers: HairAnswers
  path: PathKind
  achievable: boolean
  weeks_to_grow: number
}

/** Row of public.ai_looks (specs/003-ai-hairstyle/sql/ai_looks.sql). */
export interface AiLookRow {
  id: string
  org_id: string
  booking_id: string
  storage_path: string
  path_kind: PathKind
  cut_card: StoredCutCard
  barber_helpful: boolean | null
  created_at: string
  delete_after: string
}

/** Columns added to public.organizations. */
export interface OrgAiFields {
  ai_looks_enabled: boolean
  ai_terms_version: string | null
  ai_terms_accepted_at: string | null
}
