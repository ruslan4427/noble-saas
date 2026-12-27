import { describe, it, expect } from 'vitest'
import { BookingAction, CLIENT_PHONE_RE, MePatch } from './client-api'

describe('client API contract', () => {
  it('phones: +1 and 10 digits only', () => {
    expect(CLIENT_PHONE_RE.test('+13035550123')).toBe(true)
    expect(CLIENT_PHONE_RE.test('+447700900123')).toBe(false)
    expect(CLIENT_PHONE_RE.test('3035550123')).toBe(false)
  })
  it('profile patch is strict (no phone or id changes through it)', () => {
    expect(MePatch.safeParse({ name: 'Sam' }).success).toBe(true)
    expect(MePatch.safeParse({ phone: '+13035550000' }).success).toBe(false)
  })
  it('actions', () => {
    expect(BookingAction.safeParse({ action: 'reschedule', date: '2026-12-30', time: '09:30' }).success).toBe(true)
    expect(BookingAction.safeParse({ action: 'reschedule', date: '2026-12-30', time: '9:30' }).success).toBe(false)
  })
})

import { readFileSync } from 'node:fs'
import { SMS_CONSENT_TEXT } from './client-api'

describe('SMS consent text', () => {
  it('is word for word the one on the salon page', () => {
    const page = readFileSync(new URL('../src/app/salon/[slug]/SalonClient.tsx', import.meta.url), 'utf8')
    expect(page).toContain(`smsConsent: '${SMS_CONSENT_TEXT}'`)
  })
})

import { isEmailNotConfirmed } from './auth-errors'
describe('isEmailNotConfirmed', () => {
  it('matches Supabase\'s unconfirmed-email answer only', () => {
    expect(isEmailNotConfirmed({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe(true)
    expect(isEmailNotConfirmed({ message: 'Email not confirmed' })).toBe(true)
    expect(isEmailNotConfirmed({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(false)
    expect(isEmailNotConfirmed(null)).toBe(false)
  })
})
