import { describe, it, expect, vi, beforeEach } from 'vitest'

const T = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]'
const st = {
  user: null as Record<string, unknown> | null,
  org: null as Record<string, unknown> | null,
  allow: true,
  upsertErr: null as unknown, deleteErr: null as unknown, probeErr: null as unknown,
  upserts: [] as Record<string, unknown>[], deletes: [] as [string, unknown][],
}
vi.mock('@/lib/auth', () => ({ getSessionUser: async () => st.user }))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => st.allow }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) => {
  const b: Record<string, unknown> = {}
  Object.assign(b, {
    select: () => b,
    eq: (k: string, v: unknown) => { if (t === 'owner_devices') { st.deletes.push([k, v]); return Object.assign(Promise.resolve({ error: st.probeErr ?? st.deleteErr }), b) } return b },
    maybeSingle: async () => ({ data: st.org, error: null }),
    upsert: async (row: Record<string, unknown>) => { st.upserts.push(row); return { error: st.upsertErr } },
    delete: () => b,
  })
  return b
} } }))

import { GET as me } from './me/route'
import { POST as add, DELETE as remove } from './devices/route'

const OWNER = { id: 'u1', email: 'o@x.co', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: { full_name: 'Ruslan' } }
const SALON = { id: 'o1', name: 'Chop Chop', slug: 'chop-chop', timezone: null, sub_status: 'trialing', trial_ends_at: null }
const req = (method = 'GET', body?: unknown, q = '') =>
  new Request(`http://x/api/owner/devices${q}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }) as never
const reqUrl = (q: string) => { const r = new Request(`http://x/api/owner/devices${q}`, { method: 'DELETE' }); return Object.assign(r, { nextUrl: new URL(r.url) }) as never }

beforeEach(() => {
  st.user = { ...OWNER }; st.org = { ...SALON }; st.allow = true
  st.upsertErr = null; st.deleteErr = null; st.probeErr = null; st.upserts = []; st.deletes = []
  delete process.env.OWNER_BILLING_LINK
})

describe('/api/owner/me', () => {
  it('owner with a salon', async () => {
    const j = await (await me(req())).json()
    expect(j).toEqual({ user: { id: 'u1', email: 'o@x.co', name: 'Ruslan' }, salon: { ...SALON, timezone: 'America/New_York' }, billing_link: false, push_available: true })
  })
  it('no salon yet; push unavailable while the SQL has not run; billing switch', async () => {
    st.org = null; st.probeErr = { code: '42P01' }; process.env.OWNER_BILLING_LINK = 'true'
    const j = await (await me(req())).json()
    expect(j).toMatchObject({ salon: null, push_available: false, billing_link: true })
  })
  it('signed out 401; client-app account and unconfirmed email 403; rate limit 429', async () => {
    st.user = null; expect((await me(req())).status).toBe(401)
    st.user = { ...OWNER, app_metadata: { role: 'client' } }; expect((await me(req())).status).toBe(403)
    st.user = { ...OWNER, email_confirmed_at: null }; expect((await me(req())).status).toBe(403)
    st.user = { ...OWNER }; st.allow = false; expect((await me(req())).status).toBe(429)
  })
})

describe('/api/owner/devices', () => {
  it('registers the token for the owner\'s salon (switches optional)', async () => {
    const r = await add(req('POST', { token: T, platform: 'ios', push_move: false }))
    expect(r.status).toBe(200)
    expect(st.upserts[0]).toMatchObject({ user_id: 'u1', org_id: 'o1', expo_push_token: T, platform: 'ios', push_move: false })
    expect(st.upserts[0]).not.toHaveProperty('push_new')
  })
  it('no salon 409; bad body 400; table missing 404', async () => {
    st.org = null; expect((await add(req('POST', { token: T, platform: 'ios' }))).status).toBe(409)
    st.org = { ...SALON }
    expect((await add(req('POST', { token: 'nope', platform: 'ios' }))).status).toBe(400)
    expect((await add(req('POST', { token: T, platform: 'ios', org_id: 'other' }))).status).toBe(400)
    st.upsertErr = { code: '42P01' }; expect((await add(req('POST', { token: T, platform: 'ios' }))).status).toBe(404)
  })
  it('removes only this user\'s token', async () => {
    const r = await remove(reqUrl(`?token=${encodeURIComponent(T)}`))
    expect(r.status).toBe(200)
    expect(st.deletes).toEqual(expect.arrayContaining([['expo_push_token', T], ['user_id', 'u1']]))
    expect((await remove(reqUrl('?token=x'))).status).toBe(400)
  })
})
