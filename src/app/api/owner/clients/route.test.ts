import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { owner: null as unknown, filters: [] as unknown[][], rows: [] as unknown[] }
vi.mock('@/lib/owner/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireOwner: async () => st.owner, H: {}, ownerFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => {
  const q: Record<string, unknown> = {}
  Object.assign(q, { select: () => q, eq: (c: string, v: unknown) => { st.filters.push([c, v]); return q }, order: () => q, limit: async () => ({ data: st.rows, error: null }) })
  return q
} } }))

import { GET } from './route'

beforeEach(() => { st.owner = { ok: true, owner: { user: { id: 'u1' }, salon: { id: 'o1', timezone: 'America/Chicago' } } }; st.filters = []; st.rows = [] })

describe('GET /api/owner/clients', () => {
  it('only the owner\'s salon', async () => {
    st.rows = [{ client_name: 'Riley', client_phone: '+13035550123', client_email: null, date: '2026-01-01', status: 'completed' }]
    const r = await GET(new Request('http://x') as never)
    expect(st.filters).toEqual([['org_id', 'o1']])
    expect((await r.json()).clients).toHaveLength(1)
  })
  it('no salon 409; auth refusal passes through', async () => {
    st.owner = { ok: true, owner: { user: { id: 'u1' }, salon: null } }
    expect((await GET(new Request('http://x') as never)).status).toBe(409)
    const { NextResponse } = await import('next/server')
    st.owner = { ok: false, response: NextResponse.json({}, { status: 401 }) }
    expect((await GET(new Request('http://x') as never)).status).toBe(401)
  })
})
