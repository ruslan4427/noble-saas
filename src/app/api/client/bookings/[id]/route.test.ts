import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = { client: vi.fn(), own: vi.fn(), cancel: vi.fn(), move: vi.fn(), allow: vi.fn() }
vi.mock('next/server', async (orig) => ({ ...(await orig<object>()), after: (f: () => unknown) => { void f() } }))
vi.mock('@/lib/client/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireClient: () => m.client(), H: {}, clientFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/client/bookings', () => ({ loadOwnBooking: (...a: unknown[]) => m.own(...a), toClientBooking: (id: string) => ({ id }) }))
vi.mock('@/lib/booking/manage', () => ({ cancelByClient: (...a: unknown[]) => m.cancel(...a), rescheduleByClient: (...a: unknown[]) => m.move(...a) }))
vi.mock('@/lib/rate-limit', () => ({ allow: () => m.allow() }))

import { GET, POST } from './route'

const ID = '11111111-1111-4111-8111-111111111111'
const ctx = { params: Promise.resolve({ id: ID }) }
const post = (b: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(b) }) as never, ctx)
const managed = (v: object) => ({ view: { active: true, can_change: true, ...v } })

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.client.mockResolvedValue({ ok: true, client: { id: 'u1', phone: '+13035550123' } })
  m.allow.mockResolvedValue(true); m.own.mockResolvedValue(managed({}))
  m.cancel.mockResolvedValue({ ok: true, notify: async () => {} }); m.move.mockResolvedValue({ ok: true, notify: async () => {} })
})

describe('/api/client/bookings/[id]', () => {
  it('looks up by id AND the verified phone; someone else\'s booking is 404', async () => {
    m.own.mockResolvedValueOnce(null)
    expect((await GET(new Request('http://x') as never, ctx)).status).toBe(404)
    expect(m.own).toHaveBeenCalledWith(ID, '+13035550123')
  })
  it('not signed in → the auth response', async () => {
    const { NextResponse } = await import('next/server')
    m.client.mockResolvedValueOnce({ ok: false, response: NextResponse.json({}, { status: 401 }) })
    expect((await post({ action: 'cancel' })).status).toBe(401)
    expect(m.cancel).not.toHaveBeenCalled()
  })
  it('cancel and reschedule use the spec 005 functions (no token from the app)', async () => {
    expect((await post({ action: 'cancel' })).status).toBe(200)
    expect(m.cancel).toHaveBeenCalledTimes(1)
    expect((await post({ action: 'reschedule', date: '2026-12-30', time: '14:30' })).status).toBe(200)
    expect(m.move.mock.calls[0].slice(1)).toEqual([null, '2026-12-30', '14:30'])
  })
  it('same rules as the manage page: not active → 409, window closed or started → 403, bad body → 400', async () => {
    m.own.mockResolvedValueOnce(managed({ active: false }))
    expect((await post({ action: 'cancel' })).status).toBe(409)
    m.own.mockResolvedValueOnce(managed({ can_change: false }))
    expect((await post({ action: 'cancel' })).status).toBe(403)
    expect((await post({ action: 'reschedule', date: 'tomorrow' })).status).toBe(400)
    expect(m.cancel).not.toHaveBeenCalled()
  })
  it('slot taken passes through as 409 SLOT_OCCUPIED', async () => {
    m.move.mockResolvedValueOnce({ ok: false, status: 409, code: 'SLOT_OCCUPIED', error: 'taken' })
    const r = await post({ action: 'reschedule', date: '2026-12-30', time: '14:30' })
    expect(r.status).toBe(409); expect((await r.json()).code).toBe('SLOT_OCCUPIED')
  })
})
