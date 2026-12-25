import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { findUserIdByEmail, registerOtpFailure } from '@/lib/auth-users'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'

export async function POST(req: NextRequest) {
  const { email, code } = await req.json()
  if (typeof email !== 'string' || typeof code !== 'string' || !email || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: 'Invalid code' }, { status: 400 })
  }
  if (!(await allow([{ scope: 'verify:ip', value: clientIp(req), limit: 30, windowSeconds: 3600 }]))) return tooMany()

  // Use maybeSingle + order so stale duplicate rows don't cause a failure.
  const { data, error } = await supabaseAdmin
    .from('email_otps')
    .select('*')
    .eq('email', email)
    .order('expires_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !data) return NextResponse.json({ error: 'Invalid code' }, { status: 400 })
  if (new Date(data.expires_at) < new Date()) {
    await supabaseAdmin.from('email_otps').delete().eq('email', email)
    return NextResponse.json({ error: 'Code expired. Request a new one.' }, { status: 400 })
  }
  if (data.code !== code) {
    // Limited guesses per code (5); after that the code is gone and a new one is needed.
    const left = await registerOtpFailure(email)
    return NextResponse.json(
      { error: left > 0 ? `Invalid code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Invalid code. Request a new one.' },
      { status: 400 },
    )
  }

  // Find the real user ID by email — avoids all user_id storage/retrieval issues.
  const uid: string | undefined = (await findUserIdByEmail(email)) || data.user_id
  if (!uid) return NextResponse.json({ error: 'User not found. Please sign up again.' }, { status: 400 })

  const { error: adminError } = await supabaseAdmin.auth.admin.updateUserById(uid, {
    email_confirm: true,
  })
  if (adminError) {
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 })
  }

  await supabaseAdmin.from('email_otps').delete().eq('email', email)

  return NextResponse.json({ success: true })
}
