// Supabase answers password sign-in for an account whose email is not confirmed yet with
// code 'email_not_confirmed' ("Email not confirmed"). Our sign-up confirms the email only after the 6-digit code,
// so this means: the sign-up was not finished.
export function isEmailNotConfirmed(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  return err.code === 'email_not_confirmed' || /email not confirmed/i.test(err.message ?? '')
}
