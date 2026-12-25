import { describe, it, expect, vi, beforeEach } from 'vitest'

// A bad or missing body must give 401/400, never 500 (the route used to call req.json() first).
const sessionUser = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: sessionUser() }, error: null }) } }),
}))
vi.mock('@/lib/supabase-server', () => ({
  supabaseAdmin: {
    auth: { getUser: async () => ({ data: { user: sessionUser() }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }),
  },
}))
vi.mock('@/lib/stripe', () => ({ getStripe: () => ({}), subscriptionPeriodEnd: () => null }))

import { POST } from './route'

const call = (init: RequestInit = {}) =>
  POST(new Request('http://localhost/api/stripe/cancel', { method: 'POST', ...init }) as never)

describe('POST /api/stripe/cancel', () => {
  beforeEach(() => { sessionUser.mockReset() })

  it('401 without a session and without a body', async () => {
    sessionUser.mockReturnValue(null)
    expect((await call()).status).toBe(401)
  })

  it('401 without a session and with a malformed body', async () => {
    sessionUser.mockReturnValue(null)
    expect((await call({ body: '{not json', headers: { 'Content-Type': 'application/json' } })).status).toBe(401)
  })

  it('400 with a session but no org_id', async () => {
    sessionUser.mockReturnValue({ id: 'u1', email_confirmed_at: '2026-01-01T00:00:00Z' })
    expect((await call()).status).toBe(400)
  })

  it('403 with a session and an org that is not yours', async () => {
    sessionUser.mockReturnValue({ id: 'u1', email_confirmed_at: '2026-01-01T00:00:00Z' })
    const res = await call({ body: JSON.stringify({ org_id: 'org-x' }), headers: { 'Content-Type': 'application/json' } })
    expect(res.status).toBe(403)
  })
})
