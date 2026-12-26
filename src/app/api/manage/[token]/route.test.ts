import { describe, it, expect, vi, beforeEach } from 'vitest'

const view = { active: true, can_change: true, salon: { name: 'S' } }
const m = { load: vi.fn(), cancel: vi.fn(), move: vi.fn(), notify: vi.fn() }
vi.mock('@/lib/booking/manage', () => ({
  loadManaged: (...a: unknown[]) => m.load(...a), cancelByClient: (...a: unknown[]) => m.cancel(...a), rescheduleByClient: (...a: unknown[]) => m.move(...a),
}))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => void) => fn() }))
const allowMock = vi.fn(async () => true)
vi.mock('@/lib/rate-limit', () => ({ allow: () => allowMock(), clientIp: () => '203.0.113.5', tooMany: () => Response.json({ code: 'RATE_LIMITED' }, { status: 429 }) }))

import { GET, POST } from './route'

const T = 'A'.repeat(43)
const ctx = { params: Promise.resolve({ token: T }) }
const get = () => GET(new Request(`http://x/api/manage/${T}`) as never, ctx)
const post = (b: unknown) => POST(new Request(`http://x/api/manage/${T}`, { method: 'POST', body: JSON.stringify(b) }) as never, ctx)

beforeEach(() => {
  m.load.mockReset().mockResolvedValue({ view })
  m.notify.mockReset().mockResolvedValue(undefined)
  m.cancel.mockReset().mockResolvedValue({ ok: true, notify: m.notify })
  m.move.mockReset().mockResolvedValue({ ok: true, notify: m.notify })
  allowMock.mockReset().mockResolvedValue(true)
})

describe('/api/manage/[token]', () => {
  it('unknown or expired token → 404, noindex, no-store', async () => {
    m.load.mockResolvedValue(null)
    const r = await get()
    expect(r.status).toBe(404)
    expect(r.headers.get('x-robots-tag')).toBe('noindex'); expect(r.headers.get('cache-control')).toBe('no-store')
    expect((await post({ action: 'cancel' })).status).toBe(404)
    expect(m.cancel).not.toHaveBeenCalled()
  })
  it('brute force is rate limited before any lookup', async () => {
    allowMock.mockResolvedValue(false)
    expect((await get()).status).toBe(429)
    expect((await post({ action: 'cancel' })).status).toBe(429)
    expect(m.load).not.toHaveBeenCalled()
  })
  it('outside the cancel window → 403 TOO_LATE, nothing changes', async () => {
    m.load.mockResolvedValue({ view: { ...view, can_change: false } })
    const r = await post({ action: 'cancel' })
    expect(r.status).toBe(403); expect((await r.json()).code).toBe('TOO_LATE')
    expect(m.cancel).not.toHaveBeenCalled()
  })
  it('already cancelled → 409 NOT_ACTIVE', async () => {
    m.load.mockResolvedValue({ view: { ...view, active: false } })
    expect((await post({ action: 'reschedule', date: '2027-01-05', time: '11:00' })).status).toBe(409)
    expect(m.move).not.toHaveBeenCalled()
  })
  it('cancel: done and notifications sent after the response', async () => {
    const r = await post({ action: 'cancel' })
    expect(r.status).toBe(200); expect(m.cancel).toHaveBeenCalledTimes(1); expect(m.notify).toHaveBeenCalledTimes(1)
  })
  it('reschedule: slot conflict passes through as 409 SLOT_OCCUPIED, no notifications', async () => {
    m.move.mockResolvedValue({ ok: false, status: 409, code: 'SLOT_OCCUPIED', error: 'taken' })
    const r = await post({ action: 'reschedule', date: '2027-01-05', time: '11:00' })
    expect(r.status).toBe(409); expect((await r.json()).code).toBe('SLOT_OCCUPIED')
    expect(m.notify).not.toHaveBeenCalled()
  })
  it('bad body → 400 (no booking id is ever accepted)', async () => {
    expect((await post({ action: 'delete' })).status).toBe(400)
    expect((await post({ action: 'reschedule', date: 'tomorrow', time: '11:00' })).status).toBe(400)
  })
})
