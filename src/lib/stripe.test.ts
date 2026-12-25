import { describe, it, expect } from 'vitest'
import type Stripe from 'stripe'
import { subscriptionPeriodEnd, invoiceSubscriptionId, planFromSubscription } from './stripe'

const sub = (o: Record<string, unknown>) => o as unknown as Stripe.Subscription
const inv = (o: Record<string, unknown>) => o as unknown as Stripe.Invoice

describe('subscriptionPeriodEnd', () => {
  it('reads current_period_end from items (dahlia shape)', () => {
    const s = sub({ items: { data: [{ current_period_end: 1_800_000_000 }, { current_period_end: 1_700_000_000 }] } })
    expect(subscriptionPeriodEnd(s)?.toISOString()).toBe(new Date(1_800_000_000 * 1000).toISOString())
  })
  it('falls back to the legacy top-level field, else null', () => {
    expect(subscriptionPeriodEnd(sub({ current_period_end: 1_700_000_000, items: { data: [] } }))).not.toBeNull()
    expect(subscriptionPeriodEnd(sub({ items: { data: [{}] } }))).toBeNull()
  })
})

describe('invoiceSubscriptionId', () => {
  it('reads parent.subscription_details.subscription (dahlia)', () => {
    expect(invoiceSubscriptionId(inv({ parent: { subscription_details: { subscription: 'sub_1' } } }))).toBe('sub_1')
    expect(invoiceSubscriptionId(inv({ parent: { subscription_details: { subscription: { id: 'sub_2' } } } }))).toBe('sub_2')
  })
  it('legacy field and none', () => {
    expect(invoiceSubscriptionId(inv({ subscription: 'sub_3' }))).toBe('sub_3')
    expect(invoiceSubscriptionId(inv({ parent: null }))).toBeNull()
  })
})

describe('planFromSubscription', () => {
  const env = { STRIPE_STARTER_PRICE_ID: 'price_s', STRIPE_PRO_PRICE_ID: 'price_p', STRIPE_BUSINESS_PRICE_ID: 'price_b' } as unknown as NodeJS.ProcessEnv
  it('prefers the price id over metadata', () => {
    expect(planFromSubscription(sub({ items: { data: [{ price: { id: 'price_p' } }] }, metadata: { plan_id: 'starter' } }), env)).toBe('pro')
  })
  it('falls back to metadata, then starter', () => {
    expect(planFromSubscription(sub({ items: { data: [{ price: { id: 'price_x' } }] }, metadata: { plan_id: 'business' } }), env)).toBe('business')
    expect(planFromSubscription(sub({ items: { data: [] }, metadata: {} }), env)).toBe('starter')
  })
})
