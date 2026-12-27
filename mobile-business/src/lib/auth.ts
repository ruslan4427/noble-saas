// Owner sign-up and sign-in: the same account and the same routes as noblelink.app (email + password, our email
// code). Nothing here talks to the database directly except Supabase Auth.
import { call } from '@core/http'
import { supabase } from '@core/supabase'
import { isEmailNotConfirmed } from '@shared/auth-errors'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MIN_PASSWORD = 6 // same as the web sign-up form

// The password is kept in memory between "create account" and "enter code" (never in route params or storage),
// so the app can sign in right after the code is accepted.
let pending: { email: string; password: string; userId: string } | null = null

export async function startSignUp(name: string, email: string, password: string): Promise<'code_sent' | 'already_registered'> {
  type R = { userId?: string; error?: string }
  const r: R = await call<R>('/api/auth/signup', { method: 'POST', body: JSON.stringify({ name, email, password }) })
    .catch((e: { status?: number }) => { if (e.status === 409) return { error: 'already_registered' }; throw e })
  if (r.error === 'already_registered' || !r.userId) return 'already_registered'
  pending = { email, password, userId: r.userId }
  await sendCode()
  return 'code_sent'
}

export async function sendCode(): Promise<void> {
  if (!pending) throw new Error('Please start again.')
  await call('/api/auth/send-otp', { method: 'POST', body: JSON.stringify({ email: pending.email, userId: pending.userId }) })
}

export const pendingEmail = () => pending?.email ?? null

export async function confirmCode(code: string): Promise<void> {
  if (!pending) throw new Error('Please start again.')
  await call('/api/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email: pending.email, code }) })
  const { error } = await supabase.auth.signInWithPassword({ email: pending.email, password: pending.password })
  pending = null
  if (error) throw new Error('Your account is ready. Please sign in.')
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) {
    if (isEmailNotConfirmed(error)) throw new Error('This email is not confirmed yet. Tap "Create an account" with the same email to get a new code.')
    throw new Error(/invalid/i.test(error.message) ? 'Wrong email or password.' : 'Could not sign in. Please try again.')
  }
}

/** Sends the web's reset email; the new password is set on noblelink.app. Always "sent" (no account probing). */
export async function sendReset(email: string): Promise<void> {
  await call('/api/auth/send-reset', { method: 'POST', body: JSON.stringify({ email: email.trim() }) }).catch(() => {})
}
