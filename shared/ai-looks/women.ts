// Spec 003 · addendum-women: the women's style catalogue. Pure data + functions, shared by the web and the apps.
// Length is a landmark scale (chin, collarbone, shoulders…), the way stylists and clients talk about it.
// A haircut only removes length: nothing here ever shows the client longer hair than she has now (no extensions).
import type { CutCard, ExampleCard, HairAnswers, HairTexture, StoredCutCard } from './types'
import type { HairAnalysis } from './hair-analysis'

type L10n = { en: string; es: string }

/** Landmark scale 0–7 with an approximate length in inches (from the crown), used for growth estimates. */
export const LENGTH_LEVELS: { level: number; in: number; label: L10n; prompt: string }[] = [
  { level: 0, in: 1, label: { en: 'Very short', es: 'Muy corto' }, prompt: 'very short, cropped close to the head' },
  { level: 1, in: 4, label: { en: 'Ear', es: 'A la oreja' }, prompt: 'ear length' },
  { level: 2, in: 9, label: { en: 'Chin', es: 'Barbilla' }, prompt: 'chin length' },
  { level: 3, in: 11, label: { en: 'Collarbone', es: 'Clavícula' }, prompt: 'collarbone length' },
  { level: 4, in: 13, label: { en: 'Shoulders', es: 'Hombros' }, prompt: 'shoulder length' },
  { level: 5, in: 16, label: { en: 'Below shoulders', es: 'Bajo los hombros' }, prompt: 'a few inches below the shoulders' },
  { level: 6, in: 20, label: { en: 'Mid-back', es: 'Media espalda' }, prompt: 'mid-back length' },
  { level: 7, in: 26, label: { en: 'Waist', es: 'Cintura' }, prompt: 'waist length' },
]
export const levelIn = (level: number) => LENGTH_LEVELS[clampLevel(level)].in
export const clampLevel = (n: number) => Math.max(0, Math.min(7, Math.round(Number(n) || 0)))
/** Growth, same common figure as the men's flow (prompts.ts GROWTH_IN_PER_MONTH). */
const GROWTH_IN_PER_MONTH = 0.5

const ALL: HairTexture[] = ['straight', 'wavy', 'curly', 'coily']

function w(c: { id: string; name: string; level: number; min: number; textures: HairTexture[]; layers: CutCard['layers']; bangs: CutCard['bangs']
  shape: CutCard['shape']; styling: CutCard['styling']; finish: string; styling_min: number; upkeep: [number, number]; keep?: boolean; services?: ExampleCard['services'] }): ExampleCard {
  return {
    id: c.id, name: c.name, catalog: 'women', textures: c.textures, image: c.id,
    length_level: c.level, min_length_level: c.min, keep_length: c.keep,
    top_in: levelIn(c.level), target_top_in: levelIn(c.level), min_top_in: levelIn(c.min),
    sides: { type: 'scissor' }, back: 'rounded', fringe: c.bangs && c.bangs !== 'none' ? 'forward' : 'none',
    layers: c.layers, bangs: c.bangs, shape: c.shape, styling: c.styling, finish: c.finish,
    styling_min: c.styling_min, upkeep_weeks: c.upkeep, services: c.services ?? (c.bangs && c.bangs !== 'none' ? ['cut', 'bangs'] : ['cut']),
  }
}

/** 12 cards (addendum-women §2.7). Illustrations: fictional people in public/ai-looks/women/<id>.webp. */
export const WOMEN_CARDS: ExampleCard[] = [
  w({ id: 'w-fresh-ends', name: 'Fresh ends, keep my length', level: 4, min: 0, keep: true, textures: ALL, layers: 'none', bangs: 'none', shape: 'blunt', styling: 'natural',
    finish: 'same length and shape, about 1 inch trimmed off the ends, healthy neat ends', styling_min: 5, upkeep: [8, 12] }),
  w({ id: 'w-pixie-textured', name: 'Textured pixie', level: 0, min: 0, textures: ['straight', 'wavy', 'curly'], layers: 'heavy', bangs: 'side', shape: 'graduated', styling: 'natural',
    finish: 'short choppy layers, soft side-swept fringe, tapered neckline', styling_min: 3, upkeep: [4, 6] }),
  w({ id: 'w-bixie', name: 'Bixie (bob + pixie)', level: 1, min: 1, textures: ['straight', 'wavy'], layers: 'heavy', bangs: 'wispy', shape: 'graduated', styling: 'blowout',
    finish: 'ear-length soft shaggy layers, airy fringe, a little volume at the crown', styling_min: 5, upkeep: [5, 7] }),
  w({ id: 'w-french-bob', name: 'French bob + bangs', level: 2, min: 2, textures: ['straight', 'wavy'], layers: 'none', bangs: 'blunt', shape: 'blunt', styling: 'natural',
    finish: 'jaw-to-chin length blunt bob, straight-across bangs at the brows, slightly undone texture', styling_min: 5, upkeep: [6, 8] }),
  w({ id: 'w-blunt-bob', name: 'Blunt bob', level: 2, min: 2, textures: ['straight', 'wavy', 'coily'], layers: 'none', bangs: 'none', shape: 'blunt', styling: 'sleek',
    finish: 'one-length chin bob with a crisp blunt line, middle or side part, smooth', styling_min: 5, upkeep: [6, 8] }),
  w({ id: 'w-lob', name: 'Long bob (lob)', level: 3, min: 3, textures: ALL, layers: 'long', bangs: 'none', shape: 'a-line', styling: 'soft-waves',
    finish: 'collarbone-length lob, slightly longer at the front, light long layers, soft bend', styling_min: 5, upkeep: [8, 10] }),
  w({ id: 'w-shag', name: 'Shag / wolf cut', level: 4, min: 3, textures: ['straight', 'wavy', 'curly'], layers: 'shag', bangs: 'curtain', shape: 'rounded', styling: 'natural',
    finish: 'lots of choppy layers, volume at the crown, thinner ends, curtain bangs', styling_min: 5, upkeep: [6, 8] }),
  w({ id: 'w-butterfly', name: 'Butterfly cut', level: 5, min: 4, textures: ['straight', 'wavy'], layers: 'face-framing', bangs: 'curtain', shape: 'rounded', styling: 'blowout',
    finish: 'short face-framing layers from the cheekbones, long layers below, bouncy blow-dry', styling_min: 10, upkeep: [8, 10], services: ['cut', 'styling'] }),
  w({ id: 'w-long-layers-curtain', name: 'Long layers + curtain bangs', level: 5, min: 5, textures: ['straight', 'wavy', 'curly'], layers: 'long', bangs: 'curtain', shape: 'rounded', styling: 'soft-waves',
    finish: 'long soft layers, curtain bangs parted in the middle and swept to both sides', styling_min: 5, upkeep: [8, 12] }),
  w({ id: 'w-one-length-long', name: 'One-length long', level: 6, min: 6, textures: ['straight', 'wavy'], layers: 'none', bangs: 'none', shape: 'blunt', styling: 'sleek',
    finish: 'long hair cut to one clean blunt line, no layers, smooth and glossy', styling_min: 5, upkeep: [10, 14] }),
  w({ id: 'w-curly-round', name: 'Rounded curly cut', level: 4, min: 3, textures: ['curly', 'coily'], layers: 'long', bangs: 'none', shape: 'rounded', styling: 'defined-curls',
    finish: 'rounded shape cut curl by curl, defined curls, volume on the sides and top, no straightening', styling_min: 5, upkeep: [8, 12] }),
  w({ id: 'w-tapered-natural', name: 'Tapered natural cut', level: 0, min: 0, textures: ['coily', 'curly'], layers: 'heavy', bangs: 'none', shape: 'graduated', styling: 'defined-curls',
    finish: 'short natural curls on top, tapered close at the sides and nape', styling_min: 3, upkeep: [4, 6] }),
]

/** Path B photo examples for the women's catalogue (addendum-women §2.7). */
export const WOMEN_STYLES: { id: string; image: string; label: L10n; text: L10n }[] = [
  { id: 'w-soft', image: '/ai-looks/women/w-vibe-soft', label: { en: 'Soft & natural', es: 'Suave y natural' },
    text: { en: 'soft natural layers, keep most of my length', es: 'capas suaves y naturales, mantener casi todo el largo' } },
  { id: 'w-sleek', image: '/ai-looks/women/w-vibe-sleek', label: { en: 'Sleek', es: 'Liso pulido' },
    text: { en: 'sleek and smooth, one clean line, no layers', es: 'liso y pulido, una línea limpia, sin capas' } },
  { id: 'w-90s', image: '/ai-looks/women/w-vibe-90s', label: { en: '90s blowout', es: 'Brushing años 90' },
    text: { en: '90s blowout: face-framing layers, big bouncy volume', es: 'brushing años 90: capas que enmarcan la cara, mucho volumen' } },
  { id: 'w-waves', image: '/ai-looks/women/w-vibe-waves', label: { en: 'Effortless waves', es: 'Ondas naturales' },
    text: { en: 'effortless beachy waves, long layers', es: 'ondas naturales tipo playa, capas largas' } },
  { id: 'w-bold', image: '/ai-looks/women/w-vibe-bold', label: { en: 'Bold short', es: 'Corto atrevido' },
    text: { en: 'bold short cut, chin length or shorter', es: 'corte corto atrevido, a la barbilla o más corto' } },
  { id: 'w-curls', image: '/ai-looks/women/w-vibe-curls', label: { en: 'Curly volume', es: 'Rizos con volumen' },
    text: { en: 'defined curls with a rounded shape and volume, keep my curls', es: 'rizos definidos con forma redondeada y volumen, mantener mis rizos' } },
]
export const womenStyleById = (id: string | null | undefined) => WOMEN_STYLES.find((s) => s.id === id)

/** The client's own length now (W3), in inches. */
export const currentLengthIn = (answers: Pick<HairAnswers, 'length_level'>) => levelIn(answers.length_level ?? 4)

export interface LengthAchievable { ok: boolean; level: number; length_in: number; weeks: number }
/** Never longer than now: the target is min(card, current). "Fresh ends" keeps the client's own length. */
export function lengthAchievable(card: Pick<CutCard, 'length_level' | 'min_length_level' | 'keep_length'>, answers: Pick<HairAnswers, 'length_level'>): LengthAchievable {
  const now = clampLevel(answers.length_level ?? 4)
  if (card.keep_length) return { ok: true, level: now, length_in: Math.max(levelIn(now) - 1, 0.5), weeks: 0 }
  const want = clampLevel(card.length_level ?? now)
  const need = clampLevel(card.min_length_level ?? want)
  const level = Math.min(want, now)
  if (now >= need) return { ok: true, level, length_in: levelIn(level), weeks: 0 }
  const weeks = Math.ceil(((levelIn(need) - levelIn(now)) / GROWTH_IN_PER_MONTH) * 4.3)
  return { ok: false, level: now, length_in: levelIn(now), weeks }
}

/** A women's card makes sense for this head: a haircut can't add hair, so a bare top gets only the shortest styles. */
export function womenCardSuits(a: HairAnalysis | null | undefined, card: Pick<CutCard, 'length_level'>): boolean {
  if (!a) return true
  const seen = (['top', 'crown', 'temples', 'sides', 'back'] as const).map((z) => a.zones[z]).filter((c) => c !== 'not_visible')
  if (seen.length && seen.every((c) => c === 'none')) return false
  // Every women's style needs hair on top; the honest answer on a bare top is "none of these" (the UI says so).
  if (a.zones.top === 'none' || a.hairline === 'bald') return false
  void card
  return true
}

/** Up to 10 women's cards for the texture, sorted by fit: length she has, the change she's OK with, styling time. */
export function womenCardsFor(answers: Pick<HairAnswers, 'texture' | 'styling_min' | 'length_level' | 'cut_tolerance'>, limit = 10, analysis?: HairAnalysis | null): (ExampleCard & { fits: boolean; big_change: boolean; needs_length: boolean })[] {
  const now = clampLevel(answers.length_level ?? 4)
  const tol = answers.cut_tolerance ?? 'some'
  return WOMEN_CARDS
    .filter((c) => c.textures.includes(answers.texture))
    .filter((c) => womenCardSuits(analysis, c))
    .map((c) => {
      const target = c.keep_length ? now : clampLevel(c.length_level ?? now)
      const lengthOk = c.keep_length || now >= clampLevel(c.min_length_level ?? target)
      const drop = Math.max(0, now - target)
      const big = drop >= 2
      const tolOk = tol === 'big' || (tol === 'some' ? drop <= 2 : drop === 0 || !!c.keep_length)
      const timeOk = c.styling_min <= Math.max(answers.styling_min, 1) + 1
      const score = (lengthOk ? 4 : 0) + (tolOk ? 2 : 0) + (timeOk ? 1 : 0) + (c.keep_length && tol === 'ends' ? 3 : 0)
      return { ...c, fits: lengthOk && tolOk && timeOk, big_change: big, needs_length: !lengthOk, score }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((c) => { const { score, ...card } = c; void score; return card })
}

const LAYERS: Record<NonNullable<CutCard['layers']>, string> = { none: 'no layers', long: 'long layers', 'face-framing': 'face-framing layers', heavy: 'short choppy layers', shag: 'shag layers' }
const BANGS: Record<NonNullable<CutCard['bangs']>, string> = { none: 'no bangs', curtain: 'curtain bangs', blunt: 'blunt bangs', side: 'side-swept bangs', wispy: 'wispy bangs' }
const STYLING: Record<NonNullable<CutCard['styling']>, string> = { natural: 'natural, as it dries', blowout: 'blow-dry', 'soft-waves': 'soft waves', sleek: 'sleek straight', 'defined-curls': 'defined curls' }
export const layersText = (l?: CutCard['layers']) => LAYERS[l ?? 'none']
export const bangsText = (b?: CutCard['bangs']) => BANGS[b ?? 'none']
export const stylingText = (s?: CutCard['styling']) => STYLING[s ?? 'natural']

/** The stylist's card as text (addendum-women §2.8). */
export function womenCutCardText(stored: StoredCutCard, pathLabel: string): string {
  const { card, answers } = stored
  const a = lengthAchievable(card, answers)
  const len = LENGTH_LEVELS[a.level]
  const now = LENGTH_LEVELS[clampLevel(answers.length_level ?? 4)]
  const tol = { ends: 'just the ends', some: 'OK to cut a few inches', big: 'open to a big change' }[answers.cut_tolerance ?? 'some']
  return [
    card.name,
    `${card.keep_length ? `keep length (${now.label.en.toLowerCase()}), trim ~1"` : `${len.label.en.toLowerCase()} (≈${len.in}")`} · ${layersText(card.layers)} · ${bangsText(card.bangs)}${card.shape ? ` · ${card.shape} shape` : ''} · ${stylingText(card.styling)}`,
    card.finish ? `Finish: ${card.finish}` : '',
    `Client says: ${answers.texture} · ${answers.density} · now ${now.label.en.toLowerCase()} · ${tol} · ${answers.styling_min} min styling${answers.bangs_now && answers.bangs_now !== 'none' ? ` · bangs: ${answers.bangs_now}` : ''}`,
    card.notes ? `Note: "${card.notes}"` : '',
    stored.achievable ? '' : `Needs more length: grow about ${Math.max(1, Math.round(stored.weeks_to_grow / 4.3))} months for the full look.`,
    `From: ${pathLabel}. Colour kept as is. Check in person: cowlicks at the hairline, curl shrinkage, previous colour or chemical work.`,
  ].filter(Boolean).join('\n')
}
