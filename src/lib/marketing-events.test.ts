import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {} }))
import { clientEventForPath, eventRow, parseEventBody, visitorHash } from './marketing-events'
import { codeErrorType, signupErrorType } from './marketing-events-client'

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

  // Spec 009
  it('accepts sign-up and onboarding steps on their own pages only', () => {
    expect(parseEventBody({ name: 'signup_submit', path: '/signup', attribution: { utm_source: 'instagram' } }))
      .toEqual({ name: 'signup_submit', path: '/signup', attribution: { utm_source: 'instagram' } })
    expect(parseEventBody({ name: 'code_sent', path: '/signup' })?.name).toBe('code_sent')
    expect(parseEventBody({ name: 'code_verified', path: '/' })).toBeNull()
    expect(parseEventBody({ name: 'onboarding_step_2', path: '/onboarding' })?.name).toBe('onboarding_step_2')
    expect(parseEventBody({ name: 'onboarding_step_2', path: '/signup' })).toBeNull()
    expect(parseEventBody({ name: 'onboarding_step_4', path: '/onboarding' })).toBeNull()
  })
  it('signup_error needs an error type from the fixed list, and nothing else carries one', () => {
    expect(parseEventBody({ name: 'signup_error', path: '/signup', detail: 'weak_password' }))
      .toEqual({ name: 'signup_error', path: '/signup', attribution: null, detail: 'weak_password' })
    expect(parseEventBody({ name: 'signup_error', path: '/onboarding', detail: 'slug_taken' })?.detail).toBe('slug_taken')
    expect(parseEventBody({ name: 'signup_error', path: '/signup', detail: 'a@b.c' })).toBeNull()
    expect(parseEventBody({ name: 'signup_error', path: '/signup' })).toBeNull()
    expect(parseEventBody({ name: 'signup_submit', path: '/signup', detail: 'server' })).not.toHaveProperty('detail')
  })
  it('row gets detail only when given', () => {
    expect(eventRow('signup_error', '/signup', null, 'v', 'network')).toMatchObject({ name: 'signup_error', detail: 'network' })
    expect(eventRow('signup_submit', '/signup', null, 'v')).not.toHaveProperty('detail')
  })
  it('maps API answers to error types without using typed text', () => {
    expect(signupErrorType(429, 'Too many')).toBe('rate_limited')
    expect(signupErrorType(400, 'Missing fields')).toBe('missing_fields')
    expect(signupErrorType(500, 'Password should be at least 6 characters.')).toBe('weak_password')
    expect(signupErrorType(500, 'Unable to validate email address: invalid format')).toBe('invalid_email')
    expect(signupErrorType(500, undefined)).toBe('server')
    expect(codeErrorType('Code expired. Request a new one.')).toBe('code_expired')
    expect(codeErrorType('Invalid code. 2 attempts left.')).toBe('code_invalid')
  })
})
