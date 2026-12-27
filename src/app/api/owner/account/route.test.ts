import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { owner: null as unknown, calls: [] as unknown[][], result: { ok: true, purge_after: '2027-02-04T15:00:00.000Z', notify: vi.fn(async () => {}) } as unknown }
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => void) => fn() }))
vi.mock('@/lib/owner/auth', async () => {
  const { NextResponse } = await import('next/server')
  return { requireOwner: async () => st.owner, H: {}, ownerFail: (s: number, code: string) => NextResponse.json({ code }, { status: s }) }
})
vi.mock('@/lib/owner/delete', () => ({ requestOwnerDeletion: async (...a: unknown[]) => { st.calls.push(a); return st.result } }))
import { DELETE } from './route'
import { GET as purge } from '../../cron/owner-purge/route'

const req = (b: unknown) => new Request('http://x', { method: 'DELETE', body: JSON.stringify(b) }) as never
beforeEach(() => { st.owner = { ok: true, owner: { user: { id: 'u1' }, salon: { id: 'o1' } } }; st.calls = [] })

describe('DELETE /api/owner/account', () => {
  it('owner + typed name → deletion of their own salon', async () => {
    const r = await DELETE(req({ confirm_name: 'Chop Chop' }))
    expect(await r.json()).toEqual({ ok: true, purge_after: '2027-02-04T15:00:00.000Z' })
    expect(st.calls[0]).toEqual([{ id: 'u1' }, 'o1', 'Chop Chop'])
  })
  it('bad body 400; signed out passes the auth answer', async () => {
    expect((await DELETE(req({ confirm_name: 'x', org_id: 'other' }))).status).toBe(400)
    const { NextResponse } = await import('next/server')
    st.owner = { ok: false, response: NextResponse.json({}, { status: 401 }) }
    expect((await DELETE(req({ confirm_name: 'x' }))).status).toBe(401)
    expect(st.calls).toHaveLength(0)
  })
  it('purge cron needs the cron secret', async () => {
    expect((await purge(new Request('http://x'))).status).toBe(401)
  })
})
