import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import ManageClient from './ManageClient'
import { TOKEN_RE, bookingIdForToken } from '@/lib/booking/manage-token'
import { allow } from '@/lib/rate-limit'

// Spec 005: the client's "Manage booking" page. The token is the only key; the page never shows the
// client's phone or email. Not indexed, and no Referer leaves this page (the token is in the URL).
// An invalid, unknown or expired token answers a real 404 (not-found.tsx), not a 200 shell.
export const metadata: Metadata = {
  title: 'Your booking',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

export default async function ManageBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!TOKEN_RE.test(token)) notFound()
  const h = await headers()
  const ip = (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'unknown').trim()
  // Same budget as the API lookups: a page load counts as one view.
  if (await allow([{ scope: 'manage:view', value: ip, limit: 30, windowSeconds: 600 }])) {
    if (!(await bookingIdForToken(token))) notFound()
  }
  // Over the limit: the client page shows "Too many attempts" from the API's 429.
  return (
    <div className="nb-salon min-h-dvh bg-bg">
      <ManageClient token={token} />
    </div>
  )
}
