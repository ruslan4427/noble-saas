import { describe, it, expect } from 'vitest'
import { normalizeHex, contrast, deriveSalonAccent, WHITE, CLOUD_100 } from './salon-accent'

describe('normalizeHex', () => {
  it('accepts 6-digit hex in any case, with or without #', () => {
    expect(normalizeHex('#C9A84C')).toBe('#c9a84c')
    expect(normalizeHex('1f4e8c')).toBe('#1f4e8c')
    expect(normalizeHex('  #abcdef ')).toBe('#abcdef')
  })
  it.each([null, undefined, '', '#fff', '#12345', '#1234567', 'red', '#gggggg', 42, 'url(x)', '#c9a84c;color:red'])(
    'rejects %s', v => expect(normalizeHex(v)).toBeNull())
})

describe('contrast', () => {
  it('matches WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5)
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 1)
  })
})

describe('deriveSalonAccent', () => {
  it('returns null (Noble default) for missing or invalid colours', () => {
    expect(deriveSalonAccent(null)).toBeNull()
    expect(deriveSalonAccent('not-a-colour')).toBeNull()
  })

  it('picks dark text on gold and white text on blue', () => {
    expect(deriveSalonAccent('#c9a84c')!['--nb-salon-on-accent']).toBe('#16181b')
    expect(deriveSalonAccent('#1f4e8c')!['--nb-salon-on-accent']).toBe('#ffffff')
  })

  it('matches the design system reference salons (artifact ScreenSalonMobile)', () => {
    expect(deriveSalonAccent('#c9a84c')).toEqual({ '--nb-salon-accent': '#c9a84c', '--nb-salon-on-accent': '#16181b', '--nb-salon-accent-ink': '#8c6c00', '--nb-salon-accent-soft': '#f9f5ea' })
    expect(deriveSalonAccent('#d7263d')).toEqual({ '--nb-salon-accent': '#d7263d', '--nb-salon-on-accent': '#ffffff', '--nb-salon-accent-ink': '#ce1836', '--nb-salon-accent-soft': '#fae5e8' })
    expect(deriveSalonAccent('#2b59c3')).toEqual({ '--nb-salon-accent': '#2b59c3', '--nb-salon-on-accent': '#ffffff', '--nb-salon-accent-ink': '#2b59c3', '--nb-salon-accent-soft': '#e6ebf8' })
  })

  it('keeps a colour that already passes unchanged', () => {
    expect(deriveSalonAccent('#1f4e8c')!['--nb-salon-accent']).toBe('#1f4e8c')
  })

  // A spread of hues and lightnesses, including the hard mid-tones where neither text colour reaches 4.5.
  const samples = ['#c9a84c', '#d7263d', '#2b59c3', '#1f4e8c', '#c8f04a', '#ff6600', '#00b3a4', '#808080',
    '#7a7a7a', '#e91e63', '#ffeb3b', '#000000', '#ffffff', '#6b5b95', '#3cb371', '#ff00ff', '#00ffff']
  it.each(samples)('%s: every pair is at least 4.5:1', hex => {
    const v = deriveSalonAccent(hex)!
    const accent = v['--nb-salon-accent'], on = v['--nb-salon-on-accent']
    const ink = v['--nb-salon-accent-ink'], soft = v['--nb-salon-accent-soft']
    for (const s of [accent, on, ink, soft]) expect(s).toMatch(/^#[0-9a-f]{6}$/)
    expect(contrast(accent, on)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink, WHITE)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink, CLOUD_100)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(ink, soft)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('Noble default (lime) salon tokens', () => {
  // must match --nb-salon-* defaults in globals.css (used when brand_color is NULL)
  const DEFAULT = { accent: '#c8f04a', onAccent: '#16181b', ink: '#4b6200', soft: '#eef7d2' }
  it('lime fill with graphite text is at least 7:1', () => {
    expect(contrast(DEFAULT.accent, DEFAULT.onAccent)).toBeGreaterThanOrEqual(7)
  })
  it('olive accent-ink reads at 4.5:1 on white, cloud-100 and the soft tint', () => {
    for (const bg of [WHITE, CLOUD_100, DEFAULT.soft]) expect(contrast(DEFAULT.ink, bg)).toBeGreaterThanOrEqual(4.5)
  })
  it('a barber who picks the same lime gets the same text colour', () => {
    expect(deriveSalonAccent(DEFAULT.accent)!['--nb-salon-on-accent']).toBe(DEFAULT.onAccent)
  })
})
