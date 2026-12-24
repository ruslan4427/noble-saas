import { describe, it, expect } from 'vitest'
import twilio from 'twilio'
import { twilioSignature, safeEqual } from './twilio'

describe('twilioSignature', () => {
  const token = 'test_auth_token_12345'
  const url = 'https://www.noblelink.app/api/sms/optout'
  const params = new URLSearchParams({ From: '+12125550001', Body: 'STOP', To: '+18005551212', MessageSid: 'SM123' })

  it('matches the official Twilio validator', () => {
    const sig = twilioSignature(token, url, params)
    expect(twilio.validateRequest(token, sig, url, Object.fromEntries(params))).toBe(true)
  })
  it('changes when a param or the URL changes', () => {
    const sig = twilioSignature(token, url, params)
    const tampered = new URLSearchParams(params); tampered.set('Body', 'START')
    expect(twilioSignature(token, url, tampered)).not.toBe(sig)
    expect(twilioSignature(token, url + '?x=1', params)).not.toBe(sig)
  })
  it('safeEqual', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
  })
})
