import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Service-role client: bypasses RLS. Server code only (API routes, server components).
//
// Created lazily on first use, not at import time: `next build` imports every route to
// collect page data, and an environment without SUPABASE_SERVICE_ROLE_KEY (e.g. Vercel
// Preview) used to fail the whole build with "supabaseKey is required".
//
// cache:'no-store' on every fetch so the Next.js Data Cache never serves a stale snapshot.
let client: SupabaseClient | null = null

function getAdmin(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: (url: RequestInfo | URL, options: RequestInit = {}) =>
            fetch(url, { ...options, cache: 'no-store' }),
        },
      },
    )
  }
  return client
}

export const supabaseAdmin: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const c = getAdmin() as unknown as Record<PropertyKey, unknown>
    const value = c[prop]
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(c) : value
  },
})
