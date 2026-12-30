'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { captureAttribution, readAttribution } from '@/lib/attribution'
import { clientEventForPath } from '@/lib/marketing-events-client'

// Spec 008: remembers utm_* / ref from the landing URL on ANY page (landing, /pricing, /salon/<slug> …),
// so a release card's cta_url can point anywhere. localStorage only, no cookies.
// A2: one funnel event per page view on /, /pricing (landing_view) and /signup (signup_start); nothing elsewhere.
export function AttributionCapture() {
  const pathname = usePathname()
  useEffect(() => { captureAttribution() }, [])
  useEffect(() => {
    const name = pathname ? clientEventForPath(pathname) : null
    if (!name) return
    try {
      const body = JSON.stringify({ name, path: pathname, attribution: readAttribution() })
      if (!navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) {
        void fetch('/api/events', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {})
      }
    } catch { /* best effort */ }
  }, [pathname])
  return null
}
