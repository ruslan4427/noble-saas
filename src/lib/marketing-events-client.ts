// Spec 008 A2 + spec 009: browser-safe part of the funnel events (no server imports).
export const PAGE_EVENTS = ['landing_view', 'signup_start'] as const
// Spec 009: steps inside sign-up and onboarding, sent by the page itself (not on page view).
export const STEP_EVENTS = [
  'signup_submit', 'signup_error', 'code_sent', 'code_verified',
  'onboarding_step_1', 'onboarding_step_2', 'onboarding_step_3',
] as const
export const CLIENT_EVENTS = [...PAGE_EVENTS, ...STEP_EVENTS] as const
export type PageEvent = (typeof PAGE_EVENTS)[number]
export type StepEvent = (typeof STEP_EVENTS)[number]
export type ClientEvent = PageEvent | StepEvent

// Error types for signup_error (spec 009 §2). A fixed list: never text typed by the person or returned by a server.
export const ERROR_TYPES = [
  'missing_fields', 'invalid_email', 'weak_password', 'rate_limited', 'server', 'network',
  'code_send_failed', 'code_invalid', 'code_expired', 'signin_failed', 'slug_taken', 'onboarding_failed',
] as const
export type ErrorType = (typeof ERROR_TYPES)[number]

// Which page sends which page-view event. /salon/* and the dashboard send nothing.
export function clientEventForPath(pathname: string): PageEvent | null {
  if (pathname === '/' || pathname === '/pricing') return 'landing_view'
  if (pathname === '/signup') return 'signup_start'
  return null
}

// Which pages may send each step event.
export function stepEventAllowed(name: StepEvent, pathname: string): boolean {
  if (name.startsWith('onboarding_step_')) return pathname === '/onboarding'
  if (name === 'signup_error') return pathname === '/signup' || pathname === '/onboarding'
  return pathname === '/signup'
}

/** Sign-up API answer → error type. Only the status code and known server wording are looked at. */
export function signupErrorType(status: number, message: unknown): ErrorType {
  const m = typeof message === 'string' ? message.toLowerCase() : ''
  if (status === 429) return 'rate_limited'
  if (m.includes('missing')) return 'missing_fields'
  if (m.includes('password')) return 'weak_password'
  if (m.includes('email')) return 'invalid_email'
  return status >= 500 ? 'server' : 'missing_fields'
}

/** verify-otp answer → error type. */
export function codeErrorType(message: unknown): ErrorType {
  const m = typeof message === 'string' ? message.toLowerCase() : ''
  return m.includes('expired') || m.includes('request a new') ? 'code_expired' : 'code_invalid'
}
