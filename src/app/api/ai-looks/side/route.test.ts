import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({
  state: 'none' as 'none' | 'this' | 'other',
  saved: [] as string[], usage: [] as number[], prompt: '' as string, refs: 0, added: false,
}))
vi.mock('@/lib/ai-looks/service', () => ({
  DEVICE_COOKIE: 'nb_ai_dev',
  getSession: async () => ({ id: 's1', org_id: 'o1' }),
  availability: async () => ({ ok: true, org: { id: 'o1', name: 'S' } }),
  sideDraftState: async () => m.state,
  draftImage: async () => Buffer.from('front'),
  saveSideDraft: async (_s: string, d: string) => { m.saved.push(d) },
  recordUsage: async (_o: string, usd: number) => { m.usage.push(usd) },
}))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => 'ip', tooMany: () => new Response(null, { status: 429 }) }))
vi.mock('@/lib/ai-looks/provider', () => ({
  ProviderError: class extends Error {},
  getProvider: () => ({
    generate: async (i: { prompt: string; references: Buffer[] }) => { m.prompt = i.prompt; m.refs = i.references.length; return { image: Buffer.from('side'), mime: 'image/jpeg', ms: 5, mock: false } },
    analyzeHair: async () => ({ usable: true, zones: { top: 'normal', crown: 'normal', temples: 'normal', sides: 'normal', back: 'not_visible' }, hairline: 'normal', top_len_in: 2, sides_len_in: 1, texture: 'straight', beard: { present: false, length_in: 0 } }),
    compareHair: async () => ({ added_hair: m.added, zones: [], hairline_lowered: false, beard_added: false }),
  }),
}))

import { POST } from './route'

const ids = { session_id: '00000000-0000-4000-8000-000000000001', draft_id: '00000000-0000-4000-8000-000000000002' }
function req(fields: unknown = ids) {
  const fd = new FormData()
  fd.set('fields', JSON.stringify(fields))
  fd.set('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'p.jpg')
  return new NextRequest('http://x/api/ai-looks/side', { method: 'POST', body: fd, headers: { cookie: 'nb_ai_dev=d' } })
}

beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; m.state = 'none'; m.saved = []; m.usage = []; m.added = false })

describe('POST /api/ai-looks/side', () => {
  it('makes one side view from the photo + front preview, counts one image', async () => {
    const res = await POST(req())
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.approximate).toBe(true)
    expect(j.image).toMatch(/^data:image\/jpeg;base64,/)
    expect(m.saved).toEqual([ids.draft_id])
    expect(m.usage).toHaveLength(1)
    expect(m.refs).toBe(1)
    expect(m.prompt).toContain('side profile')
  })
  it('only one per client: second request is refused without a provider call', async () => {
    m.state = 'other'
    expect((await POST(req())).status).toBe(429)
    m.state = 'this'
    expect((await POST(req())).status).toBe(429)
    expect(m.usage).toHaveLength(0)
  })
  it('bad fields → 400', async () => {
    expect((await POST(req({ session_id: 'x' }))).status).toBe(400)
  })
  it('a side view that adds hair is not saved or shown (still counted as one image)', async () => {
    m.added = true
    const res = await POST(req())
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('LOOK_ADDED_HAIR')
    expect(m.saved).toHaveLength(0)
    expect(m.usage).toEqual([0.06])
  })
})
