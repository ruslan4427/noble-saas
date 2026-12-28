import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { client: { ok: true, client: { id: 'c1' } } as unknown, org: { id: 'o1', name: 'Chop Chop', slug: 'chop-chop', phone: '+13035550100', address: 'A', timezone: 'America/Chicago' } as unknown, selects: [] as string[], brandErr: false }
vi.mock('@/lib/client/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireClient: async () => st.client, H: {}, clientFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) => {
  const b: Record<string, unknown> = {}
  let cols0 = ''
  Object.assign(b, {
    select: (cols: string) => { cols0 = cols; st.selects.push(`${t}:${cols}`); return b },
    eq: () => b,
    maybeSingle: async () => (cols0 === 'brand_color' && st.brandErr ? { data: null, error: { message: 'column does not exist' } } : { data: st.org, error: null }),
    then: (f: (x: unknown) => unknown) => f({ data: t === 'staff' ? [{ id: 's1', name: 'Marco', role: 'Barber', avatar_url: null }] : t === 'services' ? [{ id: 'v1', name: 'Haircut', price_cents: 3500, duration_min: null }] : [{ staff_id: null }, { staff_id: 's1' }] }),
  })
  return b
} } }))

import { GET } from './route'
const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) })

beforeEach(() => { st.selects = []; st.brandErr = false; st.client = { ok: true, client: { id: 'c1' } } })

describe('/api/client/salons/[slug]', () => {
  it('public salon fields + services + staff + this client\'s stars', async () => {
    const r = await GET(new Request('http://x') as never, ctx('chop-chop'))
    const j = await r.json()
    expect(j).toMatchObject({ id: 'o1', name: 'Chop Chop', timezone: 'America/Chicago', favorite: true, favorite_staff: ['s1'] })
    expect(j.services[0]).toEqual({ id: 'v1', name: 'Haircut', price_cents: 3500, duration_min: 30 })
    expect(st.selects.find((x) => x.startsWith('organizations'))).toBe('organizations:id, name, slug, phone, address, timezone')
  })
  it('brand_color as the salon page reads it: normalised, null when missing or the column is not there', async () => {
    const org = st.org as Record<string, unknown>
    st.org = { ...org, brand_color: 'FF5500' }
    expect((await (await GET(new Request('http://x') as never, ctx('chop-chop'))).json()).brand_color).toBe('#ff5500')
    st.org = { ...org, brand_color: 'red' }
    expect((await (await GET(new Request('http://x') as never, ctx('chop-chop'))).json()).brand_color).toBeNull()
    st.org = org; st.brandErr = true
    const j = await (await GET(new Request('http://x') as never, ctx('chop-chop'))).json()
    expect(j.brand_color).toBeNull()
    expect(j.name).toBe('Chop Chop')
  })
  it('bad slug or unknown salon → 404', async () => {
    expect((await GET(new Request('http://x') as never, ctx('Bad Slug!'))).status).toBe(404)
    st.org = null
    expect((await GET(new Request('http://x') as never, ctx('nope'))).status).toBe(404)
  })
})
