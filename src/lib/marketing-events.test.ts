import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {} }))
import { clientEventForPath, eventRow, parseEventBody, visitorHash } from './marketing-events'

describe('marketing events (spec 008 A2)', () => {
  it('maps only landing, pricing and signup pages', () => {
    expect(clientEventForPath('/')).toBe('landing_view')
    expect(clientEventForPath('/pricing')).toBe('landing_view')
    expect(clientEventForPath('/signup')).toBe('signup_start')
    expect(clientEventForPath('/salon/chop-chop')).toBeNull()
    expect(clientEventForPath('/dashboard')).toBeNull()
  })
  it('accepts allow-listed events on their own pages only', () => {
    expect(parseEventBody({ name: 'landing_view', path: '/?x=1', attribution: { utm_source: 'instagram', email: 'a@b.c' } }))
      .toEqual({ name: 'landing_view', path: '/', attribution: { utm_source: 'instagram' } })
    expect(parseEventBody({ name: 'signup_start', path: '/' })).toBeNull()
    expect(parseEventBody({ name: 'signup_finish', path: '/signup' })).toBeNull() // server-only
    expect(parseEventBody({ name: 'trial_start', path: '/' })).toBeNull()
    expect(parseEventBody('landing_view')).toBeNull()
    expect(parseEventBody(null)).toBeNull()
  })
  it('visitor hash is per day and holds no raw ip', () => {
    const d1 = new Date('2026-12-30T10:00:00Z'), d2 = new Date('2026-12-31T10:00:00Z')
    const h = visitorHash('203.0.113.7', 'UA', d1)
    expect(h).toMatch(/^[0-9a-f]{32}$/)
    expect(h).toBe(visitorHash('203.0.113.7', 'UA', new Date('2026-12-30T23:00:00Z')))
    expect(h).not.toBe(visitorHash('203.0.113.7', 'UA', d2))
    expect(h).not.toContain('203')
  })
  it('row carries utm and no personal fields', () => {
    const row = eventRow('signup_finish', '/signup', { utm_source: 'instagram', utm_campaign: 'test' }, 'v')
    expect(Object.keys(row).sort()).toEqual(['name', 'path', 'ref', 'utm_campaign', 'utm_content', 'utm_medium', 'utm_source', 'utm_term', 'visitor'])
    expect(row.utm_campaign).toBe('test')
  })
})
