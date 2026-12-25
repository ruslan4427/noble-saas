import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { requireOrgOwner } from '@/lib/auth'
import { readJsonObject } from '@/lib/read-json'
import { getStripe, subscriptionPeriodEnd } from '@/lib/stripe'


export async function POST(req: NextRequest) {
  // Session is checked inside requireOrgOwner before org_id is looked at: no body → 401, not 500.
  const { org_id } = await readJsonObject(req)
  const auth = await requireOrgOwner(req, org_id)
  if (!auth.ok) return auth.response

  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('stripe_subscription_id')
    .eq('id', org_id)
    .single()

  if (!org?.stripe_subscription_id) {
    return NextResponse.json({ error: 'No active subscription' }, { status: 404 })
  }

  // Cancel at period end so the user keeps access until billing cycle ends
  const sub = await getStripe().subscriptions.update(org.stripe_subscription_id, {
    cancel_at_period_end: true,
  })

  // Store period end as trial_ends_at so middleware knows when access truly expires.
  // (The webhook for this update writes the same value.)
  const periodEnd = subscriptionPeriodEnd(sub)
  const accessUntil = (periodEnd ?? new Date(Date.now() + 24 * 3600 * 1000)).toISOString()

  await supabaseAdmin
    .from('organizations')
    .update({ sub_status: 'canceled', cancel_at_period_end: true, trial_ends_at: accessUntil })
    .eq('id', org_id)

  return NextResponse.json({ ok: true })
}
