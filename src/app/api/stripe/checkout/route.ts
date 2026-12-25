import { NextRequest, NextResponse } from 'next/server'
import { getStripe } from '@/lib/stripe'
import { supabaseAdmin as supabase } from '@/lib/supabase-server'
import { requireOrgOwner } from '@/lib/auth'
import { readJsonObject } from '@/lib/read-json'

const PRICE_IDS: Record<string, string> = {
  starter:  process.env.STRIPE_STARTER_PRICE_ID!,
  pro:      process.env.STRIPE_PRO_PRICE_ID!,
  business: process.env.STRIPE_BUSINESS_PRICE_ID!,
}

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://www.noblelink.app'

export async function POST(req: NextRequest) {
  const body = await readJsonObject(req)
  const org_id = typeof body.org_id === 'string' ? body.org_id : ''
  const plan = typeof body.plan === 'string' ? body.plan : ''

  if (!org_id || !plan || !PRICE_IDS[plan]) {
    return NextResponse.json({ error: 'Invalid params' }, { status: 400 })
  }
  const auth = await requireOrgOwner(req, org_id)
  if (!auth.ok) return auth.response
  const stripe = getStripe()

  const { data: org } = await supabase
    .from('organizations')
    .select('stripe_customer_id, name, owner_id, sub_status')
    .eq('id', org_id)
    .single()

  if (!org) return NextResponse.json({ error: 'Org not found' }, { status: 404 })

  const { data: userData } = await supabase.auth.admin.getUserById(org.owner_id)
  const email = userData?.user?.email ?? ''

  // Always create new customer or verify existing one
  let customerId = org.stripe_customer_id
  if (customerId) {
    try {
      await stripe.customers.retrieve(customerId)
    } catch {
      customerId = null
      await supabase.from('organizations').update({ stripe_customer_id: null }).eq('id', org_id)
    }
  }

  if (!customerId) {
    const customer = await stripe.customers.create({
      email,
      name: org.name,
      metadata: { org_id },
    })
    customerId = customer.id
    await supabase.from('organizations').update({ stripe_customer_id: customerId }).eq('id', org_id)
  }

  // Returning customers (previously had a subscription) don't get a trial
  const isReturning = !!org.stripe_customer_id && org.sub_status !== 'trialing'

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: PRICE_IDS[plan], quantity: 1 }],
    subscription_data: {
      ...(isReturning ? {} : { trial_period_days: 14 }),
      metadata: { org_id, plan_id: plan },
    },
    success_url: `${APP_URL}/billing?success=1`,
    cancel_url:  `${APP_URL}/billing?canceled=1`,
    metadata: { org_id, plan_id: plan },
  })

  return NextResponse.json({ url: session.url })
}
