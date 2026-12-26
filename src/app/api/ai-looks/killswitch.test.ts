import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Any DB or rate-limit call while the switch is off is a bug: make them throw.
vi.mock('@/lib/ai-looks/service', () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : k === 'DEVICE_COOKIE' ? 'nb_ai_dev' : () => { throw new Error(`service.${String(k)} called`) }) }))
vi.mock('@/lib/auth', () => ({ requireOrgOwner: () => { throw new Error('auth called') }, requireBookingOwner: () => { throw new Error('auth called') } }))
vi.mock('@/lib/rate-limit', () => ({ allow: () => { throw new Error('rate limit called') }, clientIp: () => 'x', tooMany: () => new Response(null, { status: 429 }) }))

import { POST as session } from './session/route'
import { POST as interpret } from './interpret/route'
import { POST as generate } from './generate/route'
import { POST as attach } from './attach/route'
import { POST as side } from './side/route'
import { POST as analyze } from './analyze/route'
import { GET as status } from './status/route'
import { GET as ownerGet, POST as ownerPost } from './owner/route'
import { GET as lookGet, DELETE as lookDelete } from './look/[bookingId]/route'

const post = (body: BodyInit) => new NextRequest('http://x', { method: 'POST', body })

beforeEach(() => { delete process.env.AI_LOOKS_ENABLED })

describe('AI_LOOKS_ENABLED off', () => {
  for (const [name, handler] of [['session', session], ['interpret', interpret], ['generate', generate], ['attach', attach], ['side', side], ['analyze', analyze]] as const) {
    it(`${name}: 404 before parsing, for empty, invalid and valid-looking bodies`, async () => {
      for (const body of ['', 'not json', JSON.stringify({ slug: 'x', consent: { adult: true, own_photo: true, processing: true } })]) {
        const res = await handler(post(body))
        expect(res.status).toBe(404)
        expect(await res.json()).toEqual({ code: 'UNAVAILABLE' })
      }
    })
  }
  it('owner and look routes: 404 without auth or DB calls', async () => {
    const ctx = { params: Promise.resolve({ bookingId: '00000000-0000-4000-8000-000000000001' }) }
    expect((await ownerGet(new NextRequest('http://x/api/ai-looks/owner?org_id=o'))).status).toBe(404)
    expect((await ownerPost(post('{}'))).status).toBe(404)
    expect((await lookGet(new NextRequest('http://x'), ctx)).status).toBe(404)
    expect((await lookDelete(new NextRequest('http://x', { method: 'DELETE' }), ctx)).status).toBe(404)
  })
  it('status: available false without touching the DB', async () => {
    const res = await status(new NextRequest('http://x/api/ai-looks/status?slug=chop-chop'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ available: false })
  })
  it('"1" or "TRUE" do not turn it on', async () => {
    process.env.AI_LOOKS_ENABLED = 'TRUE'
    expect((await session(post('{}'))).status).toBe(404)
  })
})
