// Spec 003 addendum A1 · visual examples for path B ("I'll describe it") and barber-term explainers.
// Every image is a fictional person (stage 0 set, specs/003-ai-hairstyle/spike/card-art.json). Never real clients.
// Tapping an example puts its `text` into the description; the interpreter turns it into a cut card.

type L10n = { en: string; es: string }

export interface StyleExample {
  id: string
  /** Path under /public, without extension. */
  image: string
  label: L10n
  /** Plain words in barber terms that go into the description field. */
  text: L10n
}

const card = (id: string) => `/ai-looks/cards/${id}`
const style = (id: string) => `/ai-looks/styles/${id}`

export const STYLE_EXAMPLES: StyleExample[] = [
  { id: 'classic', image: card('classic-side-part'), label: { en: 'Classic', es: 'Clásico' },
    text: { en: 'classic side part, short tidy sides, neat', es: 'raya al lado clásica, lados cortos y prolijos' } },
  { id: '1930s', image: style('thirties-slick'), label: { en: '1930s', es: 'Años 30' },
    text: { en: '1930s vibe: short tapered sides, longer slicked side-parted top, clean neckline', es: 'estilo años 30: lados cortos degradados, arriba más largo peinado hacia atrás con raya, nuca limpia' } },
  { id: 'crop', image: card('textured-crop-mid-fade'), label: { en: 'Textured crop', es: 'Crop texturizado' },
    text: { en: 'textured crop with a short fringe forward and a mid fade', es: 'crop texturizado con flequillo corto hacia adelante y degradado medio' } },
  { id: 'clean', image: card('high-and-tight'), label: { en: 'Clean and short', es: 'Limpio y corto' },
    text: { en: 'clean and short: high fade, very short top', es: 'limpio y corto: degradado alto, muy corto arriba' } },
  { id: 'curtains', image: card('curtains-middle-part'), label: { en: 'Curtains', es: 'Cortinas' },
    text: { en: 'curtains: middle part, soft fringe to both sides', es: 'cortinas: raya al medio, flequillo suave a los lados' } },
  { id: 'flow', image: card('scissor-medium-flow'), label: { en: 'Grown-out', es: 'Más largo' },
    text: { en: 'grown-out medium length, scissor cut, swept back', es: 'largo medio, corte a tijera, peinado hacia atrás' } },
  { id: 'mullet', image: card('modern-mullet'), label: { en: 'Modern mullet', es: 'Mullet moderno' },
    text: { en: 'modern mullet: tapered sides, longer at the back', es: 'mullet moderno: lados degradados, más largo atrás' } },
  { id: 'curls', image: card('curly-top-taper'), label: { en: 'Curly top', es: 'Rizos arriba' },
    text: { en: 'curly top with a low taper, keep my curls', es: 'rizos arriba con degradado bajo, mantener mis rizos' } },
  { id: 'waves', image: card('waves-taper'), label: { en: 'Waves', es: 'Waves' },
    text: { en: '360 waves with a low taper and line-up', es: 'waves 360 con degradado bajo y perfilado' } },
  { id: 'buzz', image: card('buzz-lineup'), label: { en: 'Buzz cut', es: 'Rapado' },
    text: { en: 'even buzz cut with a sharp line-up', es: 'rapado parejo con perfilado marcado' } },
]

/** Small visual explainers for barber terms: what low / mid / high fade means. */
export const FADE_EXPLAINERS: StyleExample[] = [
  { id: 'fade-low', image: style('fade-low'), label: { en: 'Low fade', es: 'Degradado bajo' },
    text: { en: 'low fade', es: 'degradado bajo' } },
  { id: 'fade-mid', image: style('fade-mid'), label: { en: 'Mid fade', es: 'Degradado medio' },
    text: { en: 'mid fade', es: 'degradado medio' } },
  { id: 'fade-high', image: style('fade-high'), label: { en: 'High fade', es: 'Degradado alto' },
    text: { en: 'high fade', es: 'degradado alto' } },
]

export const styleById = (id: string | null | undefined) => [...STYLE_EXAMPLES, ...FADE_EXPLAINERS].find((s) => s.id === id)

/** Adds an example's words to the description: replaces an empty field, otherwise appends (300-char cap). */
export function addStyleText(current: string, add: string): string {
  const c = current.trim()
  if (!c) return add.slice(0, 300)
  if (c.toLowerCase().includes(add.toLowerCase())) return c
  return `${c}, ${add}`.slice(0, 300)
}
