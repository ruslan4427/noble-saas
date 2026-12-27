// Spec 007 · 2d: the subscription line the business app shows. Billing itself stays on the web (Stripe);
// the app links there only when the server switch OWNER_BILLING_LINK is on (Apple 3.1.3), else neutral text.
export function billingLine(sub_status: string | null, trial_ends_at: string | null, nowMs = Date.now()): { text: string; tone: 'ok' | 'muted' | 'danger' } {
  if (sub_status === 'trialing' && trial_ends_at) {
    const days = Math.ceil((Date.parse(trial_ends_at) - nowMs) / 86_400_000)
    if (days > 0) return { text: `Free trial: ${days} day${days === 1 ? '' : 's'} left`, tone: 'muted' }
    return { text: 'Your free trial has ended.', tone: 'danger' }
  }
  if (sub_status === 'active') return { text: 'Subscription active', tone: 'ok' }
  if (sub_status === 'past_due' || sub_status === 'unpaid') return { text: 'Payment problem: please update your card.', tone: 'danger' }
  if (sub_status === 'canceled') return { text: 'Subscription canceled', tone: 'danger' }
  return { text: 'No subscription yet', tone: 'muted' }
}
