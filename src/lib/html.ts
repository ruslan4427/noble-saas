// Escape user-supplied text before putting it into an HTML email body.
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Only same-site relative paths: "/dashboard" yes, "//evil.example" or "https://…" no.
export function safeNextPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  return next
}

// Comma-separated BILLING_EXEMPT_EMAILS: accounts that skip the paywall (support/testing).
export function isBillingExempt(email: string | undefined | null, list = process.env.BILLING_EXEMPT_EMAILS): boolean {
  if (!email) return false
  return (list ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase())
}
