import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { owner: { ok: true, owner: { user: { id: 'u1' }, salon: { id: 'o1' } } } as unknown, calls: [] as unknown[][] }
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => void) => fn() }))
vi.mock('@/lib/owner/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireOwner: async () => st.owner, H: {}, ownerFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
const notify = vi.fn(async () => {})
const ok = { ok: true, notify }
vi.mock('@/lib/booking/owner', () => ({
  createByOwner: async (...a: unknown[]) => { st.calls.push(['create', ...a]); return { ...ok, id: 'b9', duration_min: 30, price_cents: 3500 } },
  moveByOwner: async (...a: unknown[]) => { st.calls.push(['move', ...a]); return ok },
  setStatusByOwner: async (...a: unknown[]) => { st.calls.push(['status', ...a]); return ok },
  cancelByOwner: async (...a: unknown[]) => { st.calls.push(['cancel', ...a]); return { ok: false, status: 409, code: 'NOT_ACTIVE', error: 'x' } },
}))

import { POST as create } from './route'
import { PATCH } from './[id]/route'
import { POST as cancel } from './[id]/cancel/route'

const ID = '33333333-3333-4333-8333-333333333333', M = '11111111-1111-4111-8111-111111111111', S = '22222222-2222-4222-8222-222222222222'
const req = (body?: unknown) => new Request('http://x', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }) as never
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) })
const good = { master_id: M, service_id: S, date: '2027-01-05', time: '15:00', client_name: 'Walk In' }

beforeEach(() => { st.owner = { ok: true, owner: { user: { id: 'u1' }, salon: { id: 'o1' } } }; st.calls = []; notify.mockClear() })

describe('/api/owner/bookings*', () => {
  it('create: owner\'s org only (no org_id in the body), defaults notify_client, messages after the answer', async () => {
    const r = await create(req(good))
    expect(await r.json()).toEqual({ id: 'b9', duration_min: 30, price_cents: 3500 })
    expect(st.calls[0]).toEqual(['create', 'o1', { ...good, notify_client: true }])
    expect(notify).toHaveBeenCalled()
    expect((await create(req({ ...good, org_id: 'x' }))).status).toBe(400)
    expect((await create(req({ ...good, time: '25:00' }))).status).toBe(400)
  })
  it('no salon 409; signed out passes the auth answer through', async () => {
    st.owner = { ok: true, owner: { user: { id: 'u1' }, salon: null } }
    expect((await create(req(good))).status).toBe(409)
    const { NextResponse } = await import('next/server')
    st.owner = { ok: false, response: NextResponse.json({}, { status: 401 }) }
    expect((await create(req(good))).status).toBe(401)
    expect((await PATCH(req({ status: 'completed' }), ctx())).status).toBe(401)
    expect((await cancel(req(), ctx())).status).toBe(401)
  })
  it('patch: move or status, never both; bad id 404', async () => {
    expect((await PATCH(req({ date: '2027-01-07', time: '12:00' }), ctx())).status).toBe(200)
    expect(st.calls[0]).toEqual(['move', 'o1', ID, { date: '2027-01-07', time: '12:00', master_id: undefined }, true])
    expect((await PATCH(req({ status: 'no_show' }), ctx())).status).toBe(200)
    expect(st.calls[1]).toEqual(['status', 'o1', ID, 'no_show'])
    expect((await PATCH(req({ status: 'cancelled' }), ctx())).status).toBe(400)
    expect((await PATCH(req({ status: 'completed', date: '2027-01-07', time: '12:00' }), ctx())).status).toBe(400)
    expect((await PATCH(req({ status: 'completed' }), ctx('nope'))).status).toBe(404)
  })
  it('cancel: empty body allowed (client told by default); errors passed through', async () => {
    const r = await cancel(req(), ctx())
    expect(r.status).toBe(409)
    expect(st.calls[0]).toEqual(['cancel', 'o1', ID, true])
    await cancel(req({ notify_client: false }), ctx())
    expect(st.calls[1]).toEqual(['cancel', 'o1', ID, false])
    expect((await cancel(req({ foo: 1 }), ctx())).status).toBe(400)
  })
})
