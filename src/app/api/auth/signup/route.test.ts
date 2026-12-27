import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = {
  existingId: null as string | null,
  org: null as unknown,
  existingUser: null as Record<string, unknown> | null,
  created: [] as Record<string, unknown>[],
  updated: [] as [string, Record<string, unknown>][],
  allow: true,
}
vi.mock('@/lib/auth-users', () => ({ findUserIdByEmail: async () => st.existingId }))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => st.allow, clientIp: () => '1.2.3.4', tooMany: () => new Response('', { status: 429 }) }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: () => { const b: Record<string, unknown> = {}; Object.assign(b, { select: () => b, eq: () => b, maybeSingle: async () => ({ data: st.org }) }); return b },
  auth: { admin: {
    createUser: async (a: Record<string, unknown>) => { st.created.push(a); return { data: { user: { id: 'new1' } }, error: null } },
    getUserById: async () => ({ data: { user: st.existingUser } }),
    updateUserById: async (id: string, a: Record<string, unknown>) => { st.updated.push([id, a]); return { error: null } },
  } },
} }))

import { POST } from './route'
const req = (b: unknown) => new Request('http://x/api/auth/signup', { method: 'POST', body: JSON.stringify(b) }) as never
const body = { email: 'a@b.co', password: 'secret12', name: 'Ann' }

beforeEach(() => { st.existingId = null; st.org = null; st.existingUser = null; st.created = []; st.updated = []; st.allow = true })

describe('POST /api/auth/signup', () => {
  it('new account is created UNCONFIRMED (the code confirms it later)', async () => {
    const r = await POST(req(body))
    expect(await r.json()).toEqual({ userId: 'new1' })
    expect(st.created[0]).toMatchObject({ email: 'a@b.co', password: 'secret12', email_confirm: false })
  })
  it('unfinished sign-up (unconfirmed, no salon): new password and name taken, same user, code can be sent again', async () => {
    st.existingId = 'u1'; st.existingUser = { id: 'u1', email_confirmed_at: null }
    const r = await POST(req(body))
    expect(await r.json()).toEqual({ userId: 'u1' })
    expect(st.updated).toEqual([['u1', { password: 'secret12', user_metadata: { full_name: 'Ann' } }]])
    expect(st.created).toEqual([])
  })
  it('confirmed account without a salon: left as it is (no password change)', async () => {
    st.existingId = 'u1'; st.existingUser = { id: 'u1', email_confirmed_at: '2026-01-01' }
    expect(await (await POST(req(body))).json()).toEqual({ userId: 'u1' })
    expect(st.updated).toEqual([])
  })
  it('account with a salon: 409, nothing changed', async () => {
    st.existingId = 'u1'; st.org = { id: 'o1' }; st.existingUser = { id: 'u1', email_confirmed_at: null }
    expect((await POST(req(body))).status).toBe(409)
    expect(st.updated).toEqual([]); expect(st.created).toEqual([])
  })
  it('missing fields 400; rate limit 429', async () => {
    expect((await POST(req({ email: 'a@b.co' }))).status).toBe(400)
    st.allow = false; expect((await POST(req(body))).status).toBe(429)
  })
})
