import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { findUserIdByEmail } from '@/lib/auth-users'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { sanitizeAttribution } from '@/lib/attribution'
import { recordEvent } from '@/lib/marketing-events'

// Owner sign-up (web and the business app). The account is created UNCONFIRMED: the email counts as verified only
// after the 6-digit code from /api/auth/send-otp is accepted by /api/auth/verify-otp. Until then Supabase refuses
// password sign-in ("Email not confirmed"), so an address the person does not own cannot reach the dashboard.
// admin.createUser sends no email of its own; our code goes through Resend.
export async function POST(req: NextRequest) {
  const { email, password, name, attribution: rawAttribution } = await req.json()
  const attribution = sanitizeAttribution(rawAttribution) // spec 008, best effort
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }
  if (!(await allow([{ scope: 'signup:ip', value: clientIp(req), limit: 10, windowSeconds: 3600 }]))) return tooMany()

  const existingId = await findUserIdByEmail(email)
  if (existingId) {
    const { data: org } = await supabaseAdmin
      .from('organizations').select('id').eq('owner_id', existingId).maybeSingle()
    if (org) return NextResponse.json({ error: 'already_registered' }, { status: 409 })
    // A sign-up that was never finished (email not confirmed): take the new password and name, so signing in after
    // the new code works. Safe: the account stays unusable until the code sent to this email is entered.
    // A confirmed account is left as it is (its owner signs in with their own password after the code).
    const { data: existing } = await supabaseAdmin.auth.admin.getUserById(existingId)
    if (existing?.user && !existing.user.email_confirmed_at) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(existingId, {
        password, user_metadata: { full_name: name, ...(attribution ? { attribution } : {}) },
      })
      if (error) return NextResponse.json({ error: error.message || 'Signup failed' }, { status: 500 })
    }
    return NextResponse.json({ userId: existingId })
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    user_metadata: { full_name: name, ...(attribution ? { attribution } : {}) },
    email_confirm: false,
  })

  if (error || !data.user?.id) {
    return NextResponse.json({ error: error?.message || 'Signup failed' }, { status: 500 })
  }

  // Spec 008 A2: funnel event, best effort (never fails the sign-up). New accounts only.
  await recordEvent('signup_finish', '/signup', attribution, clientIp(req), req.headers.get('user-agent') ?? '')
  return NextResponse.json({ userId: data.user.id })
}
