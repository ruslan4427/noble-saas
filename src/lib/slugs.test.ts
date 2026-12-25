import { describe, it, expect } from 'vitest'
import { readdirSync } from 'node:fs'
import { isReservedSlug } from './slugs'

describe('reserved slugs', () => {
  it('covers every top-level app route', () => {
    const routes = readdirSync('src/app', { withFileTypes: true })
      .filter(d => d.isDirectory() && !d.name.startsWith('[') && !d.name.startsWith('('))
      .map(d => d.name)
    for (const r of routes) expect(isReservedSlug(r), r).toBe(true)
  })
  it('normal salon slugs are free', () => {
    expect(isReservedSlug('chop-chop')).toBe(false)
    expect(isReservedSlug(' Dashboard ')).toBe(true)
  })
})
