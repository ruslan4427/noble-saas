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
const ai = vi.hoisted(() => ({ analyze: vi.fn(), compare: vi.fn(), interpret: vi.fn(), lc: vi.fn() }))
vi.mock('@/lib/ai-looks/provider', async (orig) => {
  const real = await orig<typeof import('@/lib/ai-looks/provider')>()
  return { ...real, getProvider: () => ({ name: 'mock', generate: gen, interpret: ai.interpret, analyzeHair: ai.analyze, compareHair: ai.compare, compareLengthColour: ai.lc }) }
})
import { mockAnalysis } from '@/lib/ai-looks/providers/mock'
const NOT_ADDED = { added_hair: false, zones: [], hairline_lowered: false, beard_added: false }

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

beforeEach(() => {
  process.env.AI_LOOKS_ENABLED = 'true'; vi.clearAllMocks()
  gen.mockResolvedValue({ image: Buffer.from('img'), mime: 'image/jpeg', ms: 5, mock: true })
  ai.analyze.mockResolvedValue(mockAnalysis('normal')); ai.compare.mockResolvedValue(NOT_ADDED); ai.lc.mockResolvedValue({ longer: false, colour_changed: false })
})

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
    expect(svc.reserveTry).toHaveBeenLastCalledWith(expect.anything(), 1, false, 3)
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

  describe('hair guard (prod bug 2026-12-26: hair added on a bald client)', () => {
    it('bald top + a cut that needs hair on top: no generation, try refunded, honest code', async () => {
      ai.analyze.mockResolvedValue(mockAnalysis('bald'))
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'caesar-crop' }))
      expect(r.status).toBe(422)
      const j = await r.json()
      expect(j.code).toBe('NOT_FEASIBLE')
      expect(j.reasons).toContain('bald_top')
      expect(j.analysis.zones.top).toBe('none')
      expect(gen).not.toHaveBeenCalled()
      expect(svc.refundTry).toHaveBeenCalledWith('s1', 1)
    })
    it('bald top + buzz: partial, the prompt keeps the bare scalp as a hard limit', async () => {
      ai.analyze.mockResolvedValue(mockAnalysis('bald'))
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect(r.status).toBe(200)
      expect((await r.json()).verdict).toBe('partial')
      const prompt = gen.mock.calls[0][0].prompt as string
      expect(prompt).toContain('Bare scalp (no hair) on: top of the head, crown, temples')
      expect(prompt).toContain('Do not add hair coverage anywhere')
      expect(prompt).not.toMatch(/Top: about/)
    })
    it('a result that adds hair is not shown: one stricter retry, then it passes', async () => {
      ai.compare.mockResolvedValueOnce({ ...NOT_ADDED, added_hair: true, zones: ['top'] })
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect(r.status).toBe(200)
      expect(gen).toHaveBeenCalledTimes(2)
      expect(gen.mock.calls[1][0].prompt).toContain('a previous attempt added hair')
      expect(svc.saveDraft).toHaveBeenCalledTimes(1)
    })
    it('added hair twice: nothing shown, try refunded, real cost still counted', async () => {
      gen.mockResolvedValue({ image: Buffer.from('img'), mime: 'image/jpeg', ms: 5, mock: false })
      ai.compare.mockResolvedValue({ ...NOT_ADDED, hairline_lowered: true })
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect(r.status).toBe(422)
      expect((await r.json()).code).toBe('LOOK_ADDED_HAIR')
      expect(svc.saveDraft).not.toHaveBeenCalled()
      expect(svc.refundTry).toHaveBeenCalledWith('s1', 1)
      expect(svc.recordUsage).toHaveBeenCalledWith('org1', 0.12)
    })
    it('the separate analysis catches stubble drawn on a bald top even when the comparison misses it', async () => {
      const bald = mockAnalysis('bald')
      ai.analyze.mockResolvedValueOnce(bald).mockResolvedValueOnce({ ...bald, zones: { ...bald.zones, top: 'thin' } }).mockResolvedValue(bald)
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect(r.status).toBe(200)
      expect(gen).toHaveBeenCalledTimes(2)
    })
    it('a photo without visible hair (hat) is not usable and costs no try', async () => {
      ai.analyze.mockResolvedValue({ ...mockAnalysis('normal'), usable: false })
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect((await r.json()).code).toBe('PHOTO_NOT_USABLE')
      expect(gen).not.toHaveBeenCalled()
    })
    it('path A on a receding hairline: the thick-hair reference is left out, the card describes the cut', async () => {
      ai.analyze.mockResolvedValue(mockAnalysis('receding'))
      ai.interpret.mockResolvedValue({ name: 'Textured crop', top_in: 1.5, min_top_in: 1, sides: { type: 'fade', height: 'mid', from_guard: '#2', to: 'skin' }, back: 'tapered', finish: 'matte', confidence: 0.9 })
      const fd = req({ path: 'reference', session_id: SID, answers })
      const body = await fd.formData()
      body.append('reference', new Blob([new Uint8Array(10)], { type: 'image/jpeg' }), 'r.jpg')
      const r2 = new NextRequest('http://x/api/ai-looks/generate', { method: 'POST', body })
      r2.cookies.set('nb_ai_dev', '00000000-0000-4000-8000-0000000000dd')
      const r = await POST(r2)
      expect(r.status).toBe(200)
      expect(gen.mock.calls[0][0].references).toHaveLength(0)
      expect(gen.mock.calls[0][0].prompt).toContain('keep the hairline exactly where it is')
    })
    it('a 402 from the provider (credits used up) refunds the try', async () => {
      gen.mockRejectedValueOnce(new ProviderError('billing'))
      const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
      expect(r.status).toBe(503)
      expect(svc.refundTry).toHaveBeenCalledWith('s1', 1)
    })
  })

  it('test salon (AI_UNLIMITED_SLUGS): no daily or per-client limit, UI told it is unlimited', async () => {
    svc.availability.mockResolvedValueOnce({ ok: true, org: { id: 'org1', name: 'S', tries: 3, cards: null, unlimited: true } } as never)
    svc.triesToday.mockResolvedValueOnce({ device: 50, ip: 50 })
    const r = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(r.status).toBe(200)
    const j = await r.json()
    expect(j.unlimited).toBe(true)
    expect(j.tries_left).toBe(99)
    expect(svc.reserveTry).toHaveBeenLastCalledWith(expect.anything(), 3, true, 3)
  })

  // addendum-women
  const resetLimits = () => { svc.triesToday.mockReset(); svc.triesToday.mockResolvedValue({ device: 0, ip: 0 }); svc.reserveTry.mockResolvedValue(1)
    svc.availability.mockResolvedValue({ ok: true, org: { id: 'org1', name: 'S', tries: 3, cards: null } }) }
  const wAnswers = { texture: 'wavy', density: 'medium', current_top_in: 4, styling_min: 5, catalog: 'women', length_level: 5, cut_tolerance: 'some' }
  it('women: a card from the women catalogue with a landmark length prompt and colour kept', async () => {
    resetLimits()
    const res = await POST(req({ path: 'examples', session_id: SID, answers: wAnswers, card_id: 'w-lob' }))
    expect(res.status).toBe(200)
    const prompt = gen.mock.calls[0][0].prompt as string
    expect(prompt).toContain('collarbone length')
    expect(prompt).toContain('must not be longer than in the photo')
    expect(prompt).toContain('keep exactly the same hair colour')
    expect(prompt).not.toMatch(/Beard:|Sides and back/)
    expect((await res.json()).cut_card_text).toContain('Long bob')
  })
  it('women: a card of the other catalogue is rejected and refunded', async () => {
    const res = await POST(req({ path: 'examples', session_id: SID, answers: wAnswers, card_id: 'buzz-lineup' }))
    expect(res.status).toBe(400)
    expect(svc.refundTry).toHaveBeenCalled()
  })
  it('women: tied-up hair is refunded with HAIR_TIED', async () => {
    ai.analyze.mockResolvedValueOnce({ ...mockAnalysis('normal'), tied_up: true })
    const res = await POST(req({ path: 'examples', session_id: SID, answers: wAnswers, card_id: 'w-lob' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('HAIR_TIED')
    expect(gen).not.toHaveBeenCalled()
  })
  it('longer hair or a new colour is never shown: LOOK_CHANGED, try refunded', async () => {
    resetLimits()
    ai.lc.mockResolvedValue({ longer: true, colour_changed: false })
    const res = await POST(req({ path: 'examples', session_id: SID, answers: wAnswers, card_id: 'w-lob' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('LOOK_CHANGED')
    expect(svc.refundTry).toHaveBeenCalled()
    ai.lc.mockResolvedValue({ longer: false, colour_changed: true })
    const res2 = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect((await res2.json()).code).toBe('LOOK_CHANGED')
  })
  it('friends test salon: 5 tries per device instead of 3', async () => {
    svc.availability.mockResolvedValueOnce({ ok: true, org: { id: 'org1', name: 'S', tries: 5, cards: null, test: true } } as never)
    svc.triesToday.mockResolvedValueOnce({ device: 4, ip: 4 })
    const res = await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))
    expect(res.status).toBe(200)
    expect(svc.reserveTry).toHaveBeenLastCalledWith(expect.anything(), 5, false, 5)
    svc.availability.mockResolvedValueOnce({ ok: true, org: { id: 'org1', name: 'S', tries: 5, cards: null, test: true } } as never)
    svc.triesToday.mockResolvedValueOnce({ device: 5, ip: 5 })
    expect((await POST(req({ path: 'examples', session_id: SID, answers, card_id: 'buzz-lineup' }))).status).toBe(429)
  })
})
