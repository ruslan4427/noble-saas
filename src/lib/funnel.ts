// Spec 008 A2 + spec 009: sends one funnel event from the browser to POST /api/events. Best effort, never throws,
// never blocks the page. Carries only the event name, the page path, an error type from a fixed list and the
// utm_* / ref kept by AttributionCapture. No names, emails or typed text.
import { readAttribution } from '@/lib/attribution'
import type { ClientEvent, ErrorType } from '@/lib/marketing-events-client'

export function sendFunnelEvent(name: ClientEvent, detail?: ErrorType): void {
  try {
    const body = JSON.stringify({ name, path: window.location.pathname, attribution: readAttribution(), ...(detail ? { detail } : {}) })
    if (!navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) {
      void fetch('/api/events', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {})
    }
  } catch { /* best effort */ }
}
