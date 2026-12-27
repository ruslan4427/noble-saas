import { describe, it, expect } from 'vitest'
import { billingLine } from './billing-status'

describe('billingLine', () => {
  const now = Date.parse('2027-01-05T12:00:00Z')
  it('trial days, ended trial, active, payment problem, canceled', () => {
    expect(billingLine('trialing', '2027-01-06T00:00:00Z', now).text).toBe('Free trial: 1 day left')
    expect(billingLine('trialing', '2027-01-15T00:00:00Z', now).text).toBe('Free trial: 10 days left')
    expect(billingLine('trialing', '2027-01-01T00:00:00Z', now)).toEqual({ text: 'Your free trial has ended.', tone: 'danger' })
    expect(billingLine('active', null, now).tone).toBe('ok')
    expect(billingLine('past_due', null, now).tone).toBe('danger')
    expect(billingLine('canceled', null, now).text).toBe('Subscription canceled')
    expect(billingLine(null, null, now).text).toBe('No subscription yet')
  })
})
