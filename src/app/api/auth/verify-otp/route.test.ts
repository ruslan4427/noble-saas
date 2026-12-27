import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { otp: null as Record<string, unknown> | null, confirmed: [] as [string, unknown][], deleted: 0, failures: 0 }
vi.mock('@/lib/auth-users', () => ({ findUserIdByEmail: async () => 'u1', registerOtpFailure: async () => { st.failures++; return 4 } }))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => '1.2.3.4', tooMany: () => new Response('', { status: 429 }) }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: () => { const b: Record<string, unknown> = {}; Object.assign(b, {
    select: () => b, eq: () => b, order: () => b, limit: () => b,
    maybeSingle: async () => ({ data: st.otp, error: null }),
    delete: () => ({ eq: async () => { st.deleted++; return {} } }),
  }); return b },
  auth: { admin: { updateUserById: async (id: string, a: Record<string, unknown>) => { st.confirmed.push([id, a]); return { error: null } } } },
} }))

import { POST } from './route'
const req = (b: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(b) }) as never
const future = () => new Date(Date.now() + 600_000).toISOString()

beforeEach(() => { st.otp = { email: 'a@b.co', code: '123456', user_id: 'u1', expires_at: future() }; st.confirmed = []; st.deleted = 0; st.failures = 0 })

describe('POST /api/auth/verify-otp: the only place an owner email becomes confirmed', () => {
  it('right code: email confirmed, code removed', async () => {
    expect((await POST(req({ email: 'a@b.co', code: '123456' }))).status).toBe(200)
    expect(st.confirmed).toEqual([['u1', { email_confirm: true }]])
    expect(st.deleted).toBe(1)
  })
  it('wrong code: not confirmed, attempt counted', async () => {
    const r = await POST(req({ email: 'a@b.co', code: '000000' }))
    expect(r.status).toBe(400); expect(st.confirmed).toEqual([]); expect(st.failures).toBe(1)
  })
  it('expired or no code: not confirmed', async () => {
    st.otp = { ...st.otp!, expires_at: new Date(Date.now() - 1000).toISOString() }
    expect((await POST(req({ email: 'a@b.co', code: '123456' }))).status).toBe(400)
    st.otp = null
    expect((await POST(req({ email: 'a@b.co', code: '123456' }))).status).toBe(400)
    expect(st.confirmed).toEqual([])
  })
})
