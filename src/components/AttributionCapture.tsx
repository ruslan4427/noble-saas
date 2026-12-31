'use client'
import { useEffect } from 'react'
import { captureAttribution } from '@/lib/attribution'

// Spec 008: remembers utm_* / ref from the landing URL on ANY page (landing, /pricing, /salon/<slug> …),
// so a release card's cta_url can point anywhere. localStorage only, no cookies, nothing sent until sign-up.
export function AttributionCapture() {
  useEffect(() => { captureAttribution() }, [])
  return null
}
