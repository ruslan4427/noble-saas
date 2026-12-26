import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const svc = vi.hoisted(() => ({
  availability: vi.fn(async () => ({ ok: true, org: { id: 'org1', name: 'S', tries: 3, cards: null as string[] | null } })),
  getSession: vi.fn(async () => ({ id: 's1', org_id: 'org1', device_hash: 'd', ip_hash: 'i', tries_used: 0, created_at: '', expires_at: '' })),
  triesToday: vi.fn(async () => ({ device: 0, ip: 0 })),
  reserveTry: vi.fn(async () => 1 as number | null),
  refundTry: vi.fn(async () => {}),
  recordUsage: vi.fn(async () => {}),
  saveDraft: vi.fn(async () => '00000000-0000-4000-8000-000000000001'),
  IP_TRIES_PER_DAY: 9,
  DEVICE_COOKIE: 'nb_ai_dev',
}))
vi.mock('@/lib/ai-looks/service', () => svc)
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => '203.0.113.5', tooMany: () => Response.json({}, { status: 429 }) }))
const gen = vi.hoisted(() => vi.fn())
vi.mock('@/lib/ai-looks/provider', async (orig) => {
  const real = await orig<typeof import('@/lib/ai-looks/provider')>()
  return { ...real, getProvider: () => ({ name: 'mock', generate: gen, interpret: vi.fn() }) }
})

import { POST } from './route'
import { ProviderError } from '@/lib/ai-looks/provider'

const SID = '00000000-0000-4000-8000-0000000000aa'
const answers = { texture: 'straight', density: 'medium', current_top_in: 2.5, styling_min: 1 }
function req(fields: unknown, photo: Blob | null = new Blob([new Uint8Array(10)], { type: 'image/jpeg' })) {
  const fd = new FormData()
  fd.set('fields', JSON.stringify(fields))
  if (photo) fd.set('photo', photo)
  const r = new NextRequest('http://x/api/ai-looks/generate', { method: 'POST', body: fd })
  r.cookies.set('nb_ai_dev', '00000000-0000-4000-8000-0000000000dd')
  return r
}

beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; vi.clearAllMocks(); gen.mockResolvedValue({ image: Buffer.from('img'), mime: 'image/jpeg', ms: 5, mock: true }) })

describe('POST /api/ai-looks/generate', () => {
  it('generates from an example card and reports tries left', async () => {
    const res = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.tries_left).toBe(2)
    expect(j.image).toMatch(/^data:image\/jpeg;base64,/)
    expect(j.cut_card_text).toContain('Buzz cut')
    expect(svc.recordUsage).toHaveBeenCalledWith('org1', 0)
    expect(gen.mock.calls[0][0].prompt).toContain('Haircut: Buzz cut + line-up')
  })
  it('barber settings: tries per client and allowed styles', async () => {
    svc.availability.mockResolvedValueOnce({ ok: true, org: { id: 'org1', name: 'S', tries: 1, cards: null } } as never)
    const res = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect((await res.json()).tries_left).toBe(0)
    expect(svc.reserveTry).toHaveBeenLastCalledWith(expect.anything(), 1)
    svc.availability.mockResolvedValueOnce({ ok: true, org: { id: 'org1', name: 'S', tries: 3, cards: ['waves-taper', 'afro-taper', 'twists-taper', 'caesar-crop'] } } as never)
    const hidden = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(hidden.status).toBe(400)
  })
  it('rejects a non-JPEG or missing photo', async () => {
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }, null))).status).toBe(413)
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }, new Blob(['x'], { type: 'image/png' })))).status).toBe(413)
  })
  it('requires a valid session bound to the device', async () => {
    svc.getSession.mockResolvedValueOnce(null as never)
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))).status).toBe(401)
  })
  it('stops after 3 tries and on the daily device limit', async () => {
    svc.reserveTry.mockResolvedValueOnce(null)
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))).status).toBe(429)
    svc.triesToday.mockResolvedValueOnce({ device: 3, ip: 3 })
    const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('DAILY_LIMIT')
  })
  it('refunds the try when the provider blocks the photo', async () => {
    gen.mockRejectedValueOnce(new ProviderError('blocked'))
    const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(r.status).toBe(422)
    expect(svc.refundTry).toHaveBeenCalledWith('s1', 1)
    expect(svc.saveDraft).not.toHaveBeenCalled()
  })
  it('path A needs a reference', async () => {
    expect((await POST(req({ path: 'reference', session_id: SID, answers }))).status).toBe(400)
  })
  it('is unavailable when the salon or feature is off', async () => {
    svc.availability.mockResolvedValueOnce({ ok: false, reason: 'feature_off' } as never)
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))).status).toBe(404)
  })
})
