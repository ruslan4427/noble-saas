import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { FADE_EXPLAINERS, STYLE_EXAMPLES, addStyleText, styleById } from './styles'

describe('style examples (path B)', () => {
  it('every example and explainer has its image and EN/ES words', () => {
    for (const s of [...STYLE_EXAMPLES, ...FADE_EXPLAINERS]) {
      expect(fs.existsSync(path.join(process.cwd(), 'public', `${s.image}.webp`)), s.id).toBe(true)
      expect(s.text.en.length).toBeGreaterThan(3); expect(s.text.es.length).toBeGreaterThan(3)
      expect(s.text.en.length).toBeLessThanOrEqual(120)
    }
    expect(new Set([...STYLE_EXAMPLES, ...FADE_EXPLAINERS].map((s) => s.id)).size).toBe(STYLE_EXAMPLES.length + FADE_EXPLAINERS.length)
    expect(styleById('1930s')?.label.en).toBe('1930s')
  })

  it('addStyleText fills, appends, skips duplicates and caps at 300', () => {
    expect(addStyleText('', 'low fade')).toBe('low fade')
    expect(addStyleText('classic', 'low fade')).toBe('classic, low fade')
    expect(addStyleText('classic, low fade', 'Low fade')).toBe('classic, low fade')
    expect(addStyleText('x'.repeat(295), 'mid fade').length).toBe(300)
  })
})
