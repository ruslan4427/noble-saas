// A link (https://www.noblelink.app/salon/<slug> or /b/<token>) opened while signed out: remember it, sign in,
// then go there instead of My bookings. Cleared once the app lands on it.
let pending: string | null = null

const ALLOWED = /^\/(salon\/[a-z0-9-]{1,80}|b\/[A-Za-z0-9_-]{16,128})$/

export function rememberLink(path: string) { if (ALLOWED.test(path)) pending = path }
export function afterSignIn(): string { return pending ?? '/' }
export function landed(path: string) { if (path === pending) pending = null }
