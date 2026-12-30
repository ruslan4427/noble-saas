// Spec 008 A2: browser-safe part of the funnel events (no server imports).
export const CLIENT_EVENTS = ['landing_view', 'signup_start'] as const
export type ClientEvent = (typeof CLIENT_EVENTS)[number]

// Which page sends which client event. /salon/* and the dashboard send nothing.
export function clientEventForPath(pathname: string): ClientEvent | null {
  if (pathname === '/' || pathname === '/pricing') return 'landing_view'
  if (pathname === '/signup') return 'signup_start'
  return null
}
