'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { captureAttribution } from '@/lib/attribution'
import { clientEventForPath } from '@/lib/marketing-events-client'
import { sendFunnelEvent } from '@/lib/funnel'

// Spec 008: remembers utm_* / ref from the landing URL on ANY page (landing, /pricing, /salon/<slug> …),
// so a release card's cta_url can point anywhere. localStorage only, no cookies.
// A2: one funnel event per page view on /, /pricing (landing_view) and /signup (signup_start); nothing elsewhere.
// Spec 009: the sign-up and onboarding steps are sent by those pages (src/lib/funnel.ts).
export function AttributionCapture() {
  const pathname = usePathname()
  useEffect(() => { captureAttribution() }, [])
  useEffect(() => {
    const name = pathname ? clientEventForPath(pathname) : null
    if (name) sendFunnelEvent(name)
  }, [pathname])
  return null
}
