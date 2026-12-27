import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { devs: [] as { expo_push_token: string }[], err: null as unknown, eqs: [] as [string, unknown][], deleted: [] as string[] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => {
  const b: Record<string, unknown> = {}
  Object.assign(b, {
    select: () => b,
    eq: (k: string, v: unknown) => { st.eqs.push([k, v]); return st.eqs.length >= 2 ? Promise.resolve({ data: st.devs, error: st.err }) : b },
    delete: () => ({ in: async (_k: string, v: string[]) => { st.deleted.push(...v); return {} } }),
  })
  return b
} } }))

import { pushOwner, ownerPushBody } from './push'

const T1 = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]', T2 = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbb]'
const v = { bookingId: 'b1', orgId: 'o1', clientName: 'Riley', serviceName: 'Haircut', date: 'Sat, Dec 27', time: '16:00', masterName: 'Marco' }
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  st.devs = [{ expo_push_token: T1 }]; st.err = null; st.eqs = []; st.deleted = []
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [{ status: 'ok' }] }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})

describe('owner push (spec 007)', () => {
  it('body reads like the owner email', () => {
    expect(ownerPushBody(v)).toBe('Riley · Haircut · Sat, Dec 27 at 4:00 PM · Marco')
  })
  it('new booking: devices of this salon with push_new on, opens the booking', async () => {
    expect(await pushOwner('new', v)).toBe(1)
    expect(st.eqs).toEqual([['org_id', 'o1'], ['push_new', true]])
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(sent).toEqual([expect.objectContaining({ to: T1, title: 'New booking', data: { kind: 'owner_booking_new', booking_id: 'b1', org_id: 'o1' } })])
  })
  it('cancel / move use their own switch', async () => {
    await pushOwner('cancel', v); expect(st.eqs[1]).toEqual(['push_cancel', true])
    st.eqs = []; await pushOwner('move', v); expect(st.eqs[1]).toEqual(['push_move', true])
  })
  it('table missing or no devices: no call, no throw', async () => {
    st.err = { code: '42P01' }; st.devs = []
    expect(await pushOwner('new', v)).toBe(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('dead tokens are removed', async () => {
    st.devs = [{ expo_push_token: T1 }, { expo_push_token: T2 }]
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'ok' }] }), { status: 200 }))
    expect(await pushOwner('new', v)).toBe(1)
    expect(st.deleted).toEqual([T1])
  })
})
