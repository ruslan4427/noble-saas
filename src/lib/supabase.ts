'use client'
import { createBrowserClient } from '@supabase/ssr'

// Trimmed: the production anon key carried a trailing newline. REST still worked (fetch trims header values), but
// Realtime puts the key in the WebSocket URL ("apikey=...%0A"), the socket was refused, and the live dashboard fell
// back to its 45 s poll (2027-01-02).
export function createClient() {
  return createBrowserClient(
    (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim(),
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim(),
    {
      global: {
        // Prevent Instagram/Telegram WebView from caching Supabase responses
        fetch: (url: RequestInfo | URL, options: RequestInit = {}) =>
          fetch(url, { ...options, cache: 'no-store' }),
      },
    }
  )
}
