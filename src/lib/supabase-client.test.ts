import { describe, it, expect, vi } from 'vitest'

const create = vi.fn<(...a: unknown[]) => object>(() => ({}))
vi.mock('@supabase/ssr', () => ({ createBrowserClient: (...a: unknown[]) => create(...a) }))

describe('browser Supabase client', () => {
  it('trims the URL and anon key (a trailing newline broke the Realtime WebSocket on production)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co\n')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key\n')
    const { createClient } = await import('./supabase')
    createClient()
    expect(create.mock.calls[0].slice(0, 2)).toEqual(['https://x.supabase.co', 'anon-key'])
    vi.unstubAllEnvs()
  })
})
