import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ calls: [] as { draft: string; booking: string; original?: Buffer }[] }))
vi.mock('@/lib/ai-looks/service', () => ({
  DEVICE_COOKIE: 'nb_ai_dev',
  getSession: async () => ({ id: 's1', org_id: 'o1' }),
  attachDraft: async (_s: unknown, draft: string, booking: string, original?: Buffer) => { m.calls.push({ draft, booking, original }); return 'ok' },
}))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => 'ip', tooMany: () => new Response(null, { status: 429 }) }))

import { POST } from './route'

const fields = { session_id: '00000000-0000-4000-8000-000000000001', draft_id: '00000000-0000-4000-8000-000000000002', booking_id: '00000000-0000-4000-8000-000000000003', share_consent: true }
const exifJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02, 0x11, 0xff, 0xd9])

beforeEach(() => { process.env.AI_LOOKS_ENABLED = 'true'; m.calls = [] })

describe('POST /api/ai-looks/attach', () => {
  it('JSON: attaches the look without any photo', async () => {
    const res = await POST(new NextRequest('http://x', { method: 'POST', body: JSON.stringify(fields), headers: { 'content-type': 'application/json' } }))
    expect(res.status).toBe(200)
    expect(m.calls[0].original).toBeUndefined()
  })
  it('multipart: stores the current photo with metadata removed', async () => {
    const fd = new FormData(); fd.set('fields', JSON.stringify(fields)); fd.set('original', new Blob([exifJpeg], { type: 'image/jpeg' }), 'o.jpg')
    const res = await POST(new NextRequest('http://x', { method: 'POST', body: fd }))
    expect(res.status).toBe(200)
    const o = m.calls[0].original!
    expect(o.includes(Buffer.from('Exif'))).toBe(false)
    expect(o.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]))
  })
  it('multipart: rejects a non-JPEG photo and needs share consent', async () => {
    const fd = new FormData(); fd.set('fields', JSON.stringify(fields)); fd.set('original', new Blob([Buffer.from('png?')], { type: 'image/png' }), 'o.png')
    expect((await POST(new NextRequest('http://x', { method: 'POST', body: fd }))).status).toBe(413)
    const fd2 = new FormData(); fd2.set('fields', JSON.stringify({ ...fields, share_consent: false }))
    expect((await POST(new NextRequest('http://x', { method: 'POST', body: fd2 }))).status).toBe(400)
    expect(m.calls).toHaveLength(0)
  })
})
