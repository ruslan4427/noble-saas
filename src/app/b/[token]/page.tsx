import type { Metadata } from 'next'
import ManageClient from './ManageClient'

// Spec 005: the client's "Manage booking" page. The token is the only key; the page never shows the
// client's phone or email. Not indexed, and no Referer leaves this page (the token is in the URL).
export const metadata: Metadata = {
  title: 'Your booking',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}
export const dynamic = 'force-dynamic'

export default async function ManageBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <div className="nb-salon min-h-dvh bg-bg">
      <ManageClient token={token} />
    </div>
  )
}
