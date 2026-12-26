import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { upserts: [] as unknown[], deletes: [] as [string, string][] }
vi.mock('@/lib/client/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireClient: async () => ({ ok: true, client: { id: 'c1' } }), H: {}, clientFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => ({
  upsert: async (r: unknown) => { st.upserts.push(r); return { error: null } },
  delete: () => { const f: [string, string][] = []; const b = { eq: (k: string, v: string) => { f.push([k, v]); st.deletes = f; return f.length === 2 ? Promise.resolve({ error: null }) : b } }; return b },
}) } }))

import { POST, DELETE } from './route'

const TOKEN = 'ExponentPushToken[abcdefghijklmnopqrst]'
beforeEach(() => { st.upserts = []; st.deletes = [] })

describe('/api/client/devices', () => {
  it('registers a valid Expo token for the signed-in client', async () => {
    const r = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: TOKEN, platform: 'ios' }) }) as never)
    expect(r.status).toBe(200)
    expect(st.upserts[0]).toMatchObject({ client_id: 'c1', expo_push_token: TOKEN, platform: 'ios', push_enabled: true })
  })
  it('rejects junk tokens and extra fields', async () => {
    expect((await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: 'abc', platform: 'ios' }) }) as never)).status).toBe(400)
    expect((await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: TOKEN, platform: 'ios', client_id: 'x' }) }) as never)).status).toBe(400)
  })
  it('delete only removes the token of this client', async () => {
    const req = new Request(`http://x/api/client/devices?token=${encodeURIComponent(TOKEN)}`, { method: 'DELETE' }) as Request & { nextUrl: URL }
    req.nextUrl = new URL(req.url)
    expect((await DELETE(req as never)).status).toBe(200)
    expect(st.deletes).toEqual([['expo_push_token', TOKEN], ['client_id', 'c1']])
  })
})
