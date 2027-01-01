import Link from 'next/link'

// /b/<token> with a bad, unknown or expired token: HTTP 404 with a plain explanation.
export default function ManageLinkNotFound() {
  return (
    <div className="nb-salon min-h-dvh bg-bg">
      <main className="mx-auto max-w-lg px-4 py-10">
        <section className="rounded-card border border-border bg-surface p-6">
          <h1 className="text-lg font-semibold text-ink">This link is not valid</h1>
          <p className="text-sm text-ink-muted mt-1">
            It may have expired: booking links work until the end of the visit day. To change your booking, contact the salon.
          </p>
        </section>
        <p className="mt-8 text-center text-xs text-ink-muted">Powered by <Link href="/" className="font-semibold text-ink-secondary">noblelink</Link></p>
      </main>
    </div>
  )
}
