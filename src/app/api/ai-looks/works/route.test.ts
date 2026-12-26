import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = { list: vi.fn(), add: vi.fn(), del: vi.fn(), avail: vi.fn(), owner: vi.fn(), on: vi.fn(() => true) }
vi.mock('@/lib/ai-looks/config', () => ({ aiFeatureOn: () => m.on() }))
vi.mock('@/lib/ai-looks/service', () => ({ availability: (...a: unknown[]) => m.avail(...a) }))
vi.mock('@/lib/ai-looks/works', () => ({
  listWorks: (...a: unknown[]) => m.list(...a), addWork: (...a: unknown[]) => m.add(...a), deleteWork: (...a: unknown[]) => m.del(...a),
  MAX_WORK_BYTES: 1_000_000, WORKS_RIGHTS_VERSION: '2026-12-26.1',
}))
vi.mock('@/lib/auth', () => ({ requireOrgOwner: (...a: unknown[]) => m.owner(...a) }))
vi.mock('@/lib/rate-limit', () => ({ allow: async () => true, clientIp: () => '203.0.113.5', tooMany: () => Response.json({}, { status: 429 }) }))

import { GET, POST, DELETE } from './route'

const ORG = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'
const req = (url: string, init?: RequestInit) => { const r = new Request(`http://x${url}`, init) as Request & { nextUrl: URL }; r.nextUrl = new URL(`http://x${url}`); return r as never }
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
const form = (fields: unknown, photo: Blob | null = jpeg()) => { const f = new FormData(); f.set('fields', JSON.stringify(fields)); if (photo) f.set('photo', photo, 'w.jpg'); return f }
const good = { org_id: ORG, caption: 'Mid fade', rights_confirmed: true, rights_version: '2026-12-26.1' }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.on.mockReturnValue(true)
  m.list.mockResolvedValue({ ready: true, works: [{ id: ID, url: 'https://cdn/x.jpg', caption: 'Mid fade' }] })
  m.add.mockResolvedValue('ok'); m.del.mockResolvedValue('ok')
  m.avail.mockResolvedValue({ ok: true, org: { id: ORG } })
  m.owner.mockResolvedValue({ ok: true, orgId: ORG })
})

describe('/api/ai-looks/works', () => {
  it('public list only while the consultant is available for that salon', async () => {
    expect(await (await GET(req('/api/ai-looks/works?slug=chop-chop'))).json()).toEqual({ works: [{ id: ID, url: 'https://cdn/x.jpg', caption: 'Mid fade' }] })
    m.avail.mockResolvedValue({ ok: false, reason: 'salon_off' })
    expect(await (await GET(req('/api/ai-looks/works?slug=chop-chop'))).json()).toEqual({ works: [] })
    m.on.mockReturnValue(false)
    expect((await GET(req('/api/ai-looks/works?slug=chop-chop'))).status).toBe(404)
  })
  it('upload needs the rights confirmation of the current version', async () => {
    expect((await POST(req('/api/ai-looks/works', { method: 'POST', body: form({ ...good, rights_confirmed: false }) }))).status).toBe(400)
    expect((await POST(req('/api/ai-looks/works', { method: 'POST', body: form({ ...good, rights_version: 'old' }) }))).status).toBe(400)
    expect(m.add).not.toHaveBeenCalled()
  })
  it('upload is owner-only, JPEG only, and strips links from the caption', async () => {
    m.owner.mockResolvedValueOnce({ ok: false, response: Response.json({}, { status: 403 }) })
    expect((await POST(req('/api/ai-looks/works', { method: 'POST', body: form(good) }))).status).toBe(403)
    expect((await POST(req('/api/ai-looks/works', { method: 'POST', body: form(good, new Blob(['x'], { type: 'image/png' })) }))).status).toBe(413)
    const r = await POST(req('/api/ai-looks/works', { method: 'POST', body: form({ ...good, caption: 'Fade https://spam.example now' }) }))
    expect(r.status).toBe(200)
    expect(m.add.mock.calls.at(-1)?.[2]).toBe('Fade now')
  })
  it('without the SQL, uploads say so; full gallery is refused', async () => {
    m.add.mockResolvedValueOnce('no_sql')
    expect((await (await POST(req('/api/ai-looks/works', { method: 'POST', body: form(good) }))).json()).code).toBe('WORKS_NEED_SQL')
    m.add.mockResolvedValueOnce('full')
    expect((await (await POST(req('/api/ai-looks/works', { method: 'POST', body: form(good) }))).json()).code).toBe('WORKS_FULL')
  })
  it('delete is owner-scoped', async () => {
    m.del.mockResolvedValueOnce('not_found')
    expect((await DELETE(req(`/api/ai-looks/works?org_id=${ORG}&id=${ID}`, { method: 'DELETE' }))).status).toBe(404)
    expect(m.del).toHaveBeenCalledWith(ORG, ID)
    expect((await DELETE(req(`/api/ai-looks/works?org_id=${ORG}&id=not-a-uuid`, { method: 'DELETE' }))).status).toBe(400)
  })
})
