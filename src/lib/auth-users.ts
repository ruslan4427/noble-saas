import { supabaseAdmin } from '@/lib/supabase-server'

// User id for an email. Uses the server-only RPC auth_user_id_by_email (one indexed lookup);
// falls back to paging through admin.listUsers while the RPC is not deployed.
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc('auth_user_id_by_email', { p_email: email })
  if (!error) return (data as string | null) ?? null

  const target = email.toLowerCase()
  for (let page = 1; page <= 50; page++) {
    const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })
    if (listErr || !list?.users?.length) return null
    const found = list.users.find(u => u.email?.toLowerCase() === target)
    if (found) return found.id
    if (list.users.length < 1000) return null
  }
  return null
}

// Wrong OTP: count it; the code is deleted after `max` failures. Returns attempts left.
// Without the RPC (SQL not applied yet) one failure burns the code, as before.
export async function registerOtpFailure(email: string, max = 5): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc('otp_register_failure', { p_email: email, p_max: max })
  if (!error && typeof data === 'number') return data
  await supabaseAdmin.from('email_otps').delete().eq('email', email)
  return 0
}
