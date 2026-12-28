import { describe, it, expect, vi, beforeEach } from 'vitest'

type Org = { name: string; slug: string; address: string | null; salon_code?: string; deleted_at?: string | null }
const st = {
  on: true, allowed: true, noColumn: false, noDeleted: false,
  orgs: [] as Org[],
  calls: [] as string[],
}
vi.mock('@/lib/client/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { clientAppOn: () => st.on, H: {}, clientFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/rate-limit', () => ({ clientIp: () => '1.2.3.4', allow: async () => st.allowed }))
vi.mock('@/lib/logger', () => ({ logger: { error: () => {}, warn: () => {} } }))
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => {
  let cols = ''; let col = ''; let val = ''; let live = false
  const b = {
    is: (c: string, v: null) => { if (c === 'deleted_at' && v === null) live = true; return b },
    select: (c: string) => { cols = c; return b },
    eq: (c: string, v: string) => { col = c; val = v; return b },
    maybeSingle: async () => {
      st.calls.push(`${col}=${val} [${cols}]`)
      if (st.noDeleted && live) return { data: null, error: { code: '42703', message: 'column organizations.deleted_at does not exist' } }
      if (st.noColumn && (cols.includes('salon_code') || col === 'salon_code')) return { data: null, error: { code: '42703', message: 'column organizations.salon_code does not exist' } }
      const o = st.orgs.find((x) => (x as Record<string, unknown>)[col] === val && (!live || !x.deleted_at))
      if (!o) return { data: null, error: null }
      const pick: Record<string, unknown> = {}
      for (const k of cols.split(',').map((s) => s.trim())) pick[k] = (o as Record<string, unknown>)[k]
      return { data: pick, error: null }
    },
  }
  return b
} } }))

import { GET } from './route'
import { NextRequest } from 'next/server'
const req = (q: string) => new NextRequest(`http://x/api/client/resolve?q=${encodeURIComponent(q)}`)

beforeEach(() => {
  st.on = true; st.allowed = true; st.noColumn = false; st.noDeleted = false; st.calls = []
  st.orgs = [
    { name: 'Demo Barber Co', slug: 'demo-barber-co', address: '1 Main St', salon_code: 'DEMO-48' },
    { name: 'Fade Lab', slug: 'demo-48', address: null, salon_code: 'FADE-23' },
    { name: 'Gone Cuts', slug: 'gone-cuts', address: null, salon_code: 'GONE-77', deleted_at: '2026-12-20T00:00:00Z' },
  ]
})

describe('/api/client/resolve', () => {
  it('a salon code → the public card', async () => {
    const r = await GET(req('demo48'))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ slug: 'demo-barber-co', name: 'Demo Barber Co', address: '1 Main St', salon_code: 'DEMO-48' })
  })
  it('a code wins over a slug with the same spelling', async () => {
    expect((await (await GET(req('demo-48'))).json()).slug).toBe('demo-barber-co')
  })
  it('a salon link or a slug', async () => {
    expect((await (await GET(req('https://www.noblelink.app/salon/demo-barber-co?utm_source=qr'))).json()).name).toBe('Demo Barber Co')
    expect((await (await GET(req('fade-lab-nope'))).json()).code).toBe('NOT_FOUND')
    expect((await (await GET(req('demo-48'))).json()).slug).toBe('demo-barber-co')
  })
  it('selects only public columns', async () => {
    await GET(req('demo48'))
    expect(st.calls.every((c) => /\[name, slug, address(, salon_code)?\]$/.test(c))).toBe(true)
  })
  it('before the SQL: codes find nothing, slugs still work (without a code)', async () => {
    st.noColumn = true
    expect((await GET(req('DEMO48'))).status).toBe(404)
    const r = await GET(req('demo-barber-co'))
    expect(await r.json()).toEqual({ slug: 'demo-barber-co', name: 'Demo Barber Co', address: '1 Main St', salon_code: null })
  })
  it('junk, foreign links → 400; unknown → 404', async () => {
    expect((await GET(req(''))).status).toBe(400)
    expect((await GET(req('https://evil.example/salon/demo-barber-co'))).status).toBe(400)
    expect((await GET(req('ZZZZ-99'))).status).toBe(404)
  })
  it('a deleted salon is not found, by code or by slug', async () => {
    expect((await GET(req('GONE-77'))).status).toBe(404)
    expect((await GET(req('gone-cuts'))).status).toBe(404)
    expect((await GET(req('https://www.noblelink.app/salon/gone-cuts'))).status).toBe(404)
  })
  it('before the owner_deletion SQL (no deleted_at): no filter, salons still found', async () => {
    st.noDeleted = true
    expect((await (await GET(req('FADE23'))).json()).slug).toBe('demo-48')
    expect((await (await GET(req('demo-barber-co'))).json()).salon_code).toBe('DEMO-48')
  })
  it('neither column yet: slug works without a code', async () => {
    st.noDeleted = true; st.noColumn = true
    expect(await (await GET(req('demo-barber-co'))).json()).toEqual({ slug: 'demo-barber-co', name: 'Demo Barber Co', address: '1 Main St', salon_code: null })
    expect((await GET(req('FADE23'))).status).toBe(404)
  })
  it('rate limited → 429; feature off → 404', async () => {
    st.allowed = false
    expect((await GET(req('demo48'))).status).toBe(429)
    st.allowed = true; st.on = false
    expect((await GET(req('demo48'))).status).toBe(404)
  })
})
