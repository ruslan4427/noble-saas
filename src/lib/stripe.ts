import Stripe from 'stripe'

// Pinned so code and webhook payloads agree on field shapes. The webhook endpoint in
// the Stripe dashboard is on the same version (checked 2026-12-24).
export const STRIPE_API_VERSION = '2026-03-25.dahlia' as const

let client: Stripe | null = null

// Lazy: `next build` imports every route; no secret key at build time must not break it.
export function getStripe(): Stripe {
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: STRIPE_API_VERSION })
  return client
}

// Since API 2025-03-31 (basil) the billing period lives on subscription items,
// not on the subscription. Use the latest end across items.
export function subscriptionPeriodEnd(sub: Stripe.Subscription): Date | null {
  const ends = (sub.items?.data ?? [])
    .map(i => (i as unknown as { current_period_end?: number }).current_period_end)
    .filter((n): n is number => typeof n === 'number' && n > 0)
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end
  if (typeof legacy === 'number' && legacy > 0) ends.push(legacy)
  return ends.length ? new Date(Math.max(...ends) * 1000) : null
}

// Since basil, Invoice.subscription moved to invoice.parent.subscription_details.subscription.
export function invoiceSubscriptionId(inv: Stripe.Invoice): string | null {
  const parent = (inv as unknown as {
    parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null
  }).parent
  const fromParent = parent?.subscription_details?.subscription
  const legacy = (inv as unknown as { subscription?: string | { id: string } | null }).subscription
  const v = fromParent ?? legacy ?? null
  if (!v) return null
  return typeof v === 'string' ? v : v.id
}

// Plan from the subscription's price, falling back to metadata (plan changes made
// in the customer portal do not update metadata).
export function planFromSubscription(sub: Stripe.Subscription, env = process.env): string {
  const priceToPlan: Record<string, string> = {}
  if (env.STRIPE_STARTER_PRICE_ID)  priceToPlan[env.STRIPE_STARTER_PRICE_ID]  = 'starter'
  if (env.STRIPE_PRO_PRICE_ID)      priceToPlan[env.STRIPE_PRO_PRICE_ID]      = 'pro'
  if (env.STRIPE_BUSINESS_PRICE_ID) priceToPlan[env.STRIPE_BUSINESS_PRICE_ID] = 'business'
  for (const item of sub.items?.data ?? []) {
    const plan = item.price?.id ? priceToPlan[item.price.id] : undefined
    if (plan) return plan
  }
  return sub.metadata?.plan_id ?? 'starter'
}
