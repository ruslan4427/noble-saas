import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { getStripe, subscriptionPeriodEnd, invoiceSubscriptionId, planFromSubscription } from '@/lib/stripe'
import { sendPaymentSuccess, sendTrialEnding } from '@/lib/email'
import { logger } from '@/lib/logger'

export const runtime = 'nodejs'

// Idempotency: billing_events keeps one row per Stripe event.
//   processed  -> already done, answer 200
//   processing -> another delivery is working on it right now (or crashed); a recent
//                 one gets 409 so Stripe retries later, a stale one is taken over
//   failed     -> retried
// A failure answers 500 so Stripe redelivers; the event is never marked done unless
// the handler succeeded.
const STALE_PROCESSING_MS = 5 * 60 * 1000

export async function POST(req: NextRequest) {
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')
  if (!sig) return NextResponse.json({ error: 'Bad signature' }, { status: 400 })
  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch {
    return NextResponse.json({ error: 'Bad signature' }, { status: 400 })
  }

  const claim = await claimEvent(event)
  if (claim === 'done') return NextResponse.json({ ok: true, duplicate: true })
  if (claim === 'busy') return NextResponse.json({ error: 'In progress' }, { status: 409 })

  try {
    await handle(event)
    await supabase.from('billing_events').update({ status: 'processed' }).eq('stripe_event_id', event.id)
    return NextResponse.json({ ok: true })
  } catch (err) {
    await supabase.from('billing_events').update({ status: 'failed' }).eq('stripe_event_id', event.id)
    logger.error({ event: 'stripe_webhook_failed', stripeEventId: event.id, type: event.type, err })
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
  }
}

type Claim = 'go' | 'done' | 'busy'

async function claimEvent(event: Pick<Stripe.Event, 'id' | 'type'>): Promise<Claim> {
  const { data: seen, error: readErr } = await supabase
    .from('billing_events').select('status, created_at').eq('stripe_event_id', event.id).maybeSingle()
  if (readErr) throw readErr

  if (!seen) {
    const { error } = await supabase.from('billing_events').insert({
      stripe_event_id: event.id, event_type: event.type, status: 'processing', org_id: null, metadata: {},
    })
    if (!error) return 'go'
    if (error.code === '23505') return 'busy' // a parallel delivery inserted first
    throw error
  }

  if (seen.status === 'processed') return 'done'
  if (seen.status === 'processing' && Date.now() - new Date(seen.created_at).getTime() < STALE_PROCESSING_MS) {
    return 'busy'
  }
  await supabase.from('billing_events').update({ status: 'processing' }).eq('stripe_event_id', event.id)
  return 'go'
}

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object as Stripe.Checkout.Session
      const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id
      if (subId) await sync(subId)
      break
    }
    case 'invoice.paid': {
      const inv = event.data.object as Stripe.Invoice
      const subId = invoiceSubscriptionId(inv)
      if (subId) {
        await sync(subId)
        await notifyPaymentSuccess(subId, inv.amount_paid)
      }
      break
    }
    case 'invoice.payment_failed': {
      const subId = invoiceSubscriptionId(event.data.object as Stripe.Invoice)
      if (subId) await sync(subId)
      break
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      // Re-read the subscription instead of trusting the payload: events can arrive out of order.
      await sync((event.data.object as Stripe.Subscription).id)
      break
    case 'customer.subscription.trial_will_end':
      await notifyTrialEnding(event.data.object as Stripe.Subscription)
      break
    default:
      logger.info({ event: 'stripe_webhook_unhandled', type: event.type })
  }
}

async function sync(subId: string) {
  const sub = await getStripe().subscriptions.retrieve(subId)
  const orgId = sub.metadata?.org_id
  if (!orgId) { logger.warn({ event: 'stripe_sub_without_org', subId }); return }
  const periodEnd = subscriptionPeriodEnd(sub)
  const { error } = await supabase.from('organizations').update({
    plan_id: planFromSubscription(sub),
    stripe_subscription_id: sub.id,
    sub_status: sub.status,
    current_period_end: periodEnd ? periodEnd.toISOString() : null,
    cancel_at_period_end: sub.cancel_at_period_end,
    // Middleware treats trial_ends_at as "access until" for trialing and for canceled-but-paid.
    trial_ends_at: sub.trial_end
      ? new Date(sub.trial_end * 1000).toISOString()
      : (sub.cancel_at_period_end && periodEnd ? periodEnd.toISOString() : null),
  }).eq('id', orgId)
  if (error) throw error
}

async function ownerContact(orgId: string) {
  const { data: org } = await supabase.from('organizations').select('name, owner_id').eq('id', orgId).single()
  if (!org) return null
  const { data: ud } = await supabase.auth.admin.getUserById(org.owner_id)
  const email = ud?.user?.email
  if (!email) return null
  return { email, salonName: org.name as string, ownerName: (ud?.user?.user_metadata?.full_name as string) ?? 'there' }
}

// Emails are best effort: a failed email must not make Stripe redeliver the event.
async function notifyPaymentSuccess(subId: string, amountPaid: number) {
  try {
    const sub = await getStripe().subscriptions.retrieve(subId)
    const orgId = sub.metadata?.org_id
    if (!orgId) return
    const c = await ownerContact(orgId)
    if (!c) return
    const plans: Record<string, string> = { starter: 'Starter', pro: 'Pro', business: 'Business' }
    await sendPaymentSuccess({
      to: c.email, ownerName: c.ownerName, salonName: c.salonName,
      planName: plans[planFromSubscription(sub)] ?? 'Starter', amount: Math.round(amountPaid / 100),
    })
  } catch (err) { logger.error({ event: 'stripe_payment_email_failed', subId, err }) }
}

async function notifyTrialEnding(sub: Stripe.Subscription) {
  try {
    const orgId = sub.metadata?.org_id
    if (!orgId) return
    const c = await ownerContact(orgId)
    if (!c) return
    const trialEnd = sub.trial_end ? new Date(sub.trial_end * 1000) : null
    const daysLeft = trialEnd ? Math.max(1, Math.ceil((trialEnd.getTime() - Date.now()) / 86400000)) : 3
    await sendTrialEnding({ to: c.email, ownerName: c.ownerName, salonName: c.salonName, daysLeft })
  } catch (err) { logger.error({ event: 'stripe_trial_email_failed', subId: sub.id, err }) }
}
