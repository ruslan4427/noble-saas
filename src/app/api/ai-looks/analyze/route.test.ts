import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ session: true as boolean, allowed: true }))
vi.mock('@/lib/ai-looks/service', () => ({
  DEVICE_COOKIE: 'nb_ai_dev',
  getSession: async () => (m.session ? { id: 's1', org_id: 'o1' } : null),
  availability: async () => ({ ok: true, org: { id: 'o1', name: 'S', tries: 3, cards: null } }),
}))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => m.allowed, clientIp: () => 'ip', tooMany: () => new Response(null, { status: 429 }) }))
vi.mock('@/lib/ai-looks/provider', async () => {
  const { mockAnalysis } = await import('@/lib/ai-looks/providers/mock')
  return { ProviderError: class extends Error {}, getProvider: () => ({ analyzeHair: async () => ({ ...mockAnalysis('bald'), sides_len_in: 0.4 }) }) }
})

import { POST } from './route'

function req(photo = true) {
  const fd = new FormData()
  fd.set('fields', JSON.stringify({ session_id: '00000000-0000-4000-8000-000000000001' }))
  if (photo) fd.set('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'p.jpg')
  return new NextRequest('http://x/api/ai-looks/analyze', { method: 'POST', body: fd, headers: { cookie: 'nb_ai_dev=d' } })
}
beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; m.session = true; m.allowed = true })

describe('POST /api/ai-looks/analyze', () => {
  it('returns the reduced, hair-only analysis', async () => {
    const res = await POST(req())
    expect(res.status).toBe(200)
    const { analysis } = await res.json()
    expect(analysis.zones.top).toBe('none')
    expect(Object.keys(analysis).sort()).toEqual(['beard', 'hairline', 'texture', 'top_len_in', 'usable', 'zones'])
  })
  it('needs a photo, a session and stays inside the rate limit', async () => {
    expect((await POST(req(false))).status).toBe(413)
    m.session = false
    expect((await POST(req())).status).toBe(401)
    m.session = true; m.allowed = false
    expect((await POST(req())).status).toBe(429)
  })
})
