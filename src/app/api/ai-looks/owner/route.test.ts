import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { AI_OWNER_TERMS_VERSION } from '@/lib/ai-looks/config'

const ORG = '00000000-0000-4000-8000-0000000000aa'
const db = vi.hoisted(() => ({ org: { ai_looks_enabled: false, ai_terms_version: null as string | null, ai_terms_accepted_at: null as string | null }, updates: [] as Record<string, unknown>[] }))
vi.mock('@/lib/auth', () => ({ requireOrgOwner: async (_r: unknown, id: string) => ({ ok: true, user: {}, orgId: id }) }))
vi.mock('@/lib/supabase-server', () => {
  const builder = (table: string) => {
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: () => b, eq: () => b, order: () => b, limit: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: async () => ({ data: table === 'organizations' ? db.org : null, error: null }),
      update: (patch: Record<string, unknown>) => { db.updates.push(patch); Object.assign(db.org, patch); return { eq: async () => ({ error: null }) } },
    })
    return b
  }
  return { supabaseAdmin: { from: builder } }
})
import { POST } from './route'

const post = (body: unknown) => new NextRequest('http://x', { method: 'POST', body: JSON.stringify(body) })
beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; db.org = { ai_looks_enabled: false, ai_terms_version: null, ai_terms_accepted_at: null }; db.updates = [] })

describe('POST /api/ai-looks/owner', () => {
  it('turning on without accepting the current terms → 409', async () => {
    const r = await post({ org_id: ORG, enabled: true })
    const res = await POST(r)
    expect(res.status).toBe(409)
    expect(db.updates).toHaveLength(0)
  })
  it('turning on with the current terms records version and time', async () => {
    const res = await POST(post({ org_id: ORG, enabled: true, accept_terms_version: AI_OWNER_TERMS_VERSION }))
    expect(res.status).toBe(200)
    expect(db.updates[0]).toMatchObject({ ai_looks_enabled: true, ai_terms_version: AI_OWNER_TERMS_VERSION })
    expect(typeof db.updates[0].ai_terms_accepted_at).toBe('string')
  })
  it('turning off needs no terms', async () => {
    db.org = { ai_looks_enabled: true, ai_terms_version: AI_OWNER_TERMS_VERSION, ai_terms_accepted_at: '2026-12-25T00:00:00Z' }
    const res = await POST(post({ org_id: ORG, enabled: false }))
    expect(res.status).toBe(200)
    expect(db.updates[0]).toEqual({ ai_looks_enabled: false })
  })
  it('an old terms version must be accepted again', async () => {
    db.org = { ai_looks_enabled: false, ai_terms_version: 'old', ai_terms_accepted_at: '2026-01-01T00:00:00Z' }
    expect((await POST(post({ org_id: ORG, enabled: true }))).status).toBe(409)
  })
})
