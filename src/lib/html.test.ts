import { describe, it, expect } from 'vitest'
import { escapeHtml, safeNextPath, isBillingExempt } from './html'

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml('<a href="x">O\'Neil & co</a>')).toBe('&lt;a href=&quot;x&quot;&gt;O&#39;Neil &amp; co&lt;/a&gt;')
    expect(escapeHtml(undefined)).toBe('')
    expect(escapeHtml(25)).toBe('25')
  })
})

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/billing?x=1')).toBe('/billing?x=1')
  })
  it('rejects absolute, protocol-relative and missing values', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'dashboard', '', null, undefined]) {
      expect(safeNextPath(bad)).toBe('/dashboard')
    }
  })
})

describe('isBillingExempt', () => {
  it('matches case-insensitively from a comma list', () => {
    expect(isBillingExempt('Owner@Example.com', ' owner@example.com , other@example.com')).toBe(true)
    expect(isBillingExempt('x@example.com', 'owner@example.com')).toBe(false)
    expect(isBillingExempt('x@example.com', undefined)).toBe(false)
    expect(isBillingExempt(null, 'owner@example.com')).toBe(false)
  })
})
