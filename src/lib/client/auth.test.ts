import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { user: null as Record<string, unknown> | null, row: null as Record<string, unknown> | null, selErr: null as { code: string } | null, upserts: [] as unknown[], roleSet: [] as unknown[], allow: true }
vi.mock('@/lib/auth', () => ({ getSessionUser: async () => st.user }))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => st.allow }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: st.row, error: st.selErr }) }) }),
    upsert: (r: Record<string, unknown>) => { st.upserts.push(r); return { select: () => ({ single: async () => ({ data: { ...r, name: null, email: null }, error: null }) }) } },
  }),
  auth: { admin: { updateUserById: async (id: string, a: unknown) => { st.roleSet.push([id, a]); return {} } } },
} }))

import { requireClient, e164 } from './auth'

const verified = { id: 'u1', phone: '13035550123', phone_confirmed_at: '2026-12-26T00:00:00Z', app_metadata: {} }
const call = async () => { const r = await requireClient(new Request('http://x')); return r.ok ? { ok: true, client: r.client } : { ok: false, status: r.response.status, code: (await r.response.json()).code } }

beforeEach(() => { process.env.CLIENT_APP_ENABLED = 'true'; st.user = null; st.row = null; st.selErr = null; st.upserts = []; st.roleSet = []; st.allow = true })

describe('client auth', () => {
  it('is dark unless CLIENT_APP_ENABLED=true', async () => {
    process.env.CLIENT_APP_ENABLED = ''; st.user = verified
    expect(await call()).toMatchObject({ ok: false, status: 404, code: 'UNAVAILABLE' })
  })
  it('needs a session with an OTP-confirmed US/CA phone', async () => {
    expect(await call()).toMatchObject({ status: 401 })
    st.user = { ...verified, phone_confirmed_at: null }; expect(await call()).toMatchObject({ status: 403, code: 'PHONE_NOT_VERIFIED' })
    st.user = { ...verified, phone: '' }; expect(await call()).toMatchObject({ status: 403, code: 'PHONE_NOT_VERIFIED' })
    st.user = { ...verified, phone: '447700900123' }; expect(await call()).toMatchObject({ status: 403, code: 'PHONE_NOT_SUPPORTED' })
  })
  it('an account with another role (owner) is refused', async () => {
    st.user = { ...verified, app_metadata: { role: 'owner' } }
    expect(await call()).toMatchObject({ status: 403 })
  })
  it('without the SQL the feature stays dark', async () => {
    st.user = verified; st.selErr = { code: '42P01' }
    expect(await call()).toMatchObject({ status: 404, code: 'UNAVAILABLE' })
  })
  it('first sign-in creates the account with the verified number and marks the role', async () => {
    st.user = verified
    const r = await call()
    expect(r).toMatchObject({ ok: true, client: { id: 'u1', phone: '+13035550123' } })
    expect(st.upserts).toEqual([{ id: 'u1', phone: '+13035550123' }])
    expect(st.roleSet[0]).toEqual(['u1', { app_metadata: { role: 'client' } }])
  })
  it('an existing account with the same number is used as is; rate limit applies', async () => {
    st.user = { ...verified, app_metadata: { role: 'client' } }; st.row = { id: 'u1', phone: '+13035550123', name: 'Sam', email: null }
    expect(await call()).toMatchObject({ ok: true, client: { name: 'Sam' } }); expect(st.upserts).toHaveLength(0)
    st.allow = false; expect(await call()).toMatchObject({ status: 429 })
  })
  it('e164 adds the plus and rejects junk', () => {
    expect(e164('13035550123')).toBe('+13035550123'); expect(e164('+13035550123')).toBe('+13035550123'); expect(e164('abc')).toBeNull(); expect(e164(null)).toBeNull()
  })
})
