import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { user: null as Record<string, unknown> | null, org: { id: 'o1' } as unknown }
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: st.user }, error: st.user ? null : new Error('x') }) } }) }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  auth: { getUser: async () => ({ data: { user: st.user }, error: st.user ? null : new Error('x') }) },
  from: () => { const b: Record<string, unknown> = {}; Object.assign(b, { select: () => b, eq: () => b, maybeSingle: async () => ({ data: st.org }) }); return b },
} }))

import { requireOrgOwner } from './auth'

const req = () => new Request('http://x', { headers: { authorization: 'Bearer t' } })
beforeEach(() => { st.user = { id: 'u1', email_confirmed_at: '2026-01-01', app_metadata: {} }; st.org = { id: 'o1' } })

describe('requireOrgOwner', () => {
  it('owner of the org passes', async () => {
    expect((await requireOrgOwner(req(), 'o1')).ok).toBe(true)
  })
  it('spec 007: a client-app account (role client) is refused even if a row matched', async () => {
    st.user = { ...st.user, app_metadata: { role: 'client' } }
    const r = await requireOrgOwner(req(), 'o1')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(403)
  })
  it('email not confirmed (sign-up not finished): 403', async () => {
    st.user = { id: 'u1', email_confirmed_at: null, app_metadata: {} }
    const r = await requireOrgOwner(req(), 'o1'); expect(!r.ok && r.response.status).toBe(403)
  })
  it('not signed in 401; not the owner 403', async () => {
    st.user = null; let r = await requireOrgOwner(req(), 'o1'); expect(!r.ok && r.response.status).toBe(401)
    st.user = { id: 'u1', email_confirmed_at: '2026-01-01', app_metadata: {} }; st.org = null
    r = await requireOrgOwner(req(), 'o1'); expect(!r.ok && r.response.status).toBe(403)
  })
})
