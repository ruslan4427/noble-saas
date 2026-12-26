import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ unlimited: false }))
vi.mock('@/lib/ai-looks/service', () => ({
  DEVICE_COOKIE: 'nb_ai_dev',
  availability: async () => ({ ok: true, org: { id: 'o1', name: 'S', tries: 3, cards: null, unlimited: m.unlimited } }),
  createSession: async () => ({ id: 's1' }),
  triesToday: async () => ({ device: 3, ip: 3 }),
}))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => 'ip', tooMany: () => new Response(null, { status: 429 }) }))
import { POST } from './route'

const req = () => new NextRequest('http://x', { method: 'POST', body: JSON.stringify({ slug: 'chop-chop', consent: { adult: true, own_photo: true, processing: true } }) })
beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; m.unlimited = false })

describe('POST /api/ai-looks/session', () => {
  it('a device that used today\'s tries gets 0 left', async () => {
    expect((await (await POST(req())).json()).tries_left).toBe(0)
  })
  it('a test salon (AI_UNLIMITED_SLUGS) ignores the daily device limit', async () => {
    m.unlimited = true
    const j = await (await POST(req())).json()
    expect(j.tries_left).toBe(99)
    expect(j.unlimited).toBe(true)
  })
})
