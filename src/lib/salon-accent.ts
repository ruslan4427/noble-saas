// Salon accent (spec 002, stage 6): a barber's brand_color turns into the four --nb-salon-* vars
// on the salon page root. NULL or invalid input means the Noble system style (globals.css
// defaults), so this returns null and the page sets nothing.
//
// Rule (design system README → Salon accent):
// 1. on-accent = white or slate-950, whichever contrasts more; if that is still under 4.5:1,
//    the accent's OKLCH lightness moves in 0.005 steps (away from the text) until it reaches 4.5:1.
// 2. soft = 12% of the accent over white.
// 3. ink = the accent darkened (OKLCH lightness) until it is ≥4.5:1 on cloud-100, white and soft.
// "Powered by Noble" never takes the salon colour.

export const WHITE = '#ffffff'
export const SLATE_950 = '#16181b'
export const CLOUD_100 = '#f4f5f6'
const MIN = 4.5
const STEP = 0.005

export type SalonAccentVars = {
  '--nb-salon-accent': string
  '--nb-salon-on-accent': string
  '--nb-salon-accent-ink': string
  '--nb-salon-accent-soft': string
}

/** '#RRGGBB' or 'RRGGBB' (any case) → '#rrggbb'; anything else → null. No 3-digit shorthand. */
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const m = /^#?([0-9a-fA-F]{6})$/.exec(input.trim())
  return m ? `#${m[1].toLowerCase()}` : null
}

type RGB = [number, number, number] // 0..1 sRGB

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2 contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// OKLCH via OKLab (Björn Ottosson's matrices).
type LCH = [number, number, number]
function hexToOklch(hex: string): LCH {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(A, B), Math.atan2(B, A)]
}
function oklchToHex([L, C, H]: LCH): string {
  const A = C * Math.cos(H), B = C * Math.sin(H)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  return rgbToHex([toGamma(r), toGamma(g), toGamma(b)])
}

/** Move OKLCH lightness by `dir` steps until `ok(hex)` holds (or lightness runs out). */
function shiftUntil(hex: string, dir: 1 | -1, ok: (h: string) => boolean): string {
  const [L0, C, H] = hexToOklch(hex)
  let out = hex
  for (let L = L0; L >= 0 && L <= 1 && !ok(out); L += dir * STEP) out = oklchToHex([L, C, H])
  return out
}

function mixOverWhite(hex: string, amount: number): string {
  const rgb = hexToRgb(hex)
  return rgbToHex(rgb.map(c => 1 - amount + c * amount) as RGB)
}

/** brand_color → the four salon vars; null (= Noble default) when the colour is missing or invalid. */
export function deriveSalonAccent(input: unknown): SalonAccentVars | null {
  const base = normalizeHex(input)
  if (!base) return null

  const onAccent = contrast(base, WHITE) >= contrast(base, SLATE_950) ? WHITE : SLATE_950
  // White text → darken the accent; dark text → lighten it.
  const accent = shiftUntil(base, onAccent === WHITE ? -1 : 1, h => contrast(h, onAccent) >= MIN)
  const soft = mixOverWhite(accent, 0.12)
  const ink = shiftUntil(accent, -1, h =>
    contrast(h, CLOUD_100) >= MIN && contrast(h, WHITE) >= MIN && contrast(h, soft) >= MIN)

  return {
    '--nb-salon-accent': accent,
    '--nb-salon-on-accent': onAccent,
    '--nb-salon-accent-ink': ink,
    '--nb-salon-accent-soft': soft,
  }
}
