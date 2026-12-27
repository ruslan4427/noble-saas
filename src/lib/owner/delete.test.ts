/* eslint-disable @typescript-eslint/no-unused-vars -- typed vi.fn mocks */
import { describe, it, expect, vi, beforeEach } from 'vitest'

type Q = { table: string; op: string; filters: unknown[][]; payload?: unknown }
const st = {
  q: [] as Q[], org: null as Record<string, unknown> | null, orgError: null as unknown,
  future: [] as { id: string }[], purgeOrgs: [] as unknown[], tableError: {} as Record<string, unknown>,
  removed: [] as unknown[], deletedUsers: [] as string[], banned: [] as unknown[],
}
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: (table: string) => {
    const q: Q = { table, op: 'select', filters: [] }; st.q.push(q)
    const b: Record<string, unknown> = {}
    const f = (k: string) => (...a: unknown[]) => { q.filters.push([k, ...a]); return b }
    Object.assign(b, {
      select: () => b, eq: f('eq'), gte: f('gte'), in: f('in'), not: f('not'), lt: f('lt'), limit: f('limit'),
      update: (p: unknown) => { q.op = 'update'; q.payload = p; return b },
      delete: () => { q.op = 'delete'; return b },
      maybeSingle: async () => ({ data: table === 'organizations' ? st.org : null, error: table === 'organizations' ? st.orgError : null }),
      then: (res: (x: unknown) => unknown) => res(
        q.op === 'select' && table === 'bookings' ? { data: st.future, error: null }
        : q.op === 'select' && table === 'organizations' ? { data: st.purgeOrgs, error: null }
        : { data: [], error: st.tableError[`${q.op}:${table}`] ?? null }),
    })
    return b
  },
  storage: { from: (bucket: string) => ({ list: async () => ({ data: [] }), remove: async (p: string[]) => { st.removed.push([bucket, p]); return {} } }) },
  auth: { admin: {
    deleteUser: async (id: string) => { st.deletedUsers.push(id); return { error: null } },
    updateUserById: async (id: string, a: unknown) => { st.banned.push([id, a]); return { error: null } },
  } },
} }))
const stripeCancel = vi.fn(async (_id?: string) => ({}))
vi.mock('@/lib/stripe', () => ({ getStripe: () => ({ subscriptions: { cancel: (id: string) => stripeCancel(id) } }) }))
const cancel = vi.fn(async (_o?: string, _b?: string, _n?: boolean) => ({ ok: true, notify: notifyOne }))
const notifyOne = vi.fn(async () => {})
vi.mock('@/lib/booking/owner', () => ({ ACTIVE: ['confirmed', 'pending'], cancelByOwner: (o: string, b: string, n: boolean) => cancel(o, b, n) }))
vi.mock('@/lib/ai-looks/service', () => ({ deleteLookForBooking: vi.fn(async () => true) }))

import { requestOwnerDeletion, purgeDeletedSalons, sameName, PURGE_TABLES } from './delete'

const user = { id: 'u1' } as never
const NOW = Date.parse('2027-01-05T15:00:00Z')
beforeEach(() => {
  st.q = []; st.orgError = null; st.future = [{ id: 'b1' }, { id: 'b2' }]; st.purgeOrgs = []; st.tableError = {}; st.removed = []; st.deletedUsers = []; st.banned = []
  st.org = { id: 'abcdef12-0000-4000-8000-000000000000', name: 'Chop  Chop', slug: 'chop-chop', timezone: 'America/Chicago', stripe_subscription_id: 'sub_1', deleted_at: null }
  stripeCancel.mockReset(); cancel.mockClear(); notifyOne.mockClear()
  delete process.env.OWNER_PURGE_ENABLED
})
const ORG = 'abcdef12-0000-4000-8000-000000000000'

describe('requestOwnerDeletion', () => {
  it('name must match (case and spaces ignored)', async () => {
    expect(sameName(' chop chop ', 'Chop  Chop')).toBe(true)
    expect(await requestOwnerDeletion(user, ORG, 'Chop', NOW)).toMatchObject({ ok: false, code: 'CONFIRM_MISMATCH' })
    expect(stripeCancel).not.toHaveBeenCalled()
  })
  it('switches the salon off at once and schedules the purge in 30 days', async () => {
    const r = await requestOwnerDeletion(user, ORG, 'chop chop', NOW)
    expect(r).toMatchObject({ ok: true, purge_after: '2027-02-04T15:00:00.000Z' })
    expect(stripeCancel).toHaveBeenCalledWith('sub_1')
    const mark = st.q.find((q) => q.table === 'organizations' && q.op === 'update')!
    expect(mark.payload).toMatchObject({ deleted_at: '2027-01-05T15:00:00.000Z', deleted_slug: 'chop-chop', sub_status: 'canceled', slug: expect.stringMatching(/^deleted-abcdef12-/) })
    for (const t of ['staff', 'services']) expect(st.q.find((q) => q.table === t && q.op === 'update')?.payload).toEqual({ is_active: false })
    expect(st.q.find((q) => q.table === 'bookings')!.filters).toContainEqual(['gte', 'date', '2027-01-05'])
    expect(cancel.mock.calls.map((c) => [c[1], c[2]])).toEqual([['b1', true], ['b2', true]])
    expect(st.q.find((q) => q.table === 'owner_devices')?.op).toBe('delete')
    expect(st.banned).toEqual([['u1', { ban_duration: '876000h' }]])
    expect(st.deletedUsers).toEqual([]) // the login goes with the data, after 30 days
    if (r.ok) await r.notify()
    expect(notifyOne).toHaveBeenCalledTimes(2)
  })
  it('Stripe failure: nothing changes; an already cancelled subscription is fine', async () => {
    stripeCancel.mockRejectedValueOnce(Object.assign(new Error('boom'), { code: 'api_error' }))
    expect(await requestOwnerDeletion(user, ORG, 'Chop Chop', NOW)).toMatchObject({ ok: false, code: 'TRY_AGAIN' })
    expect(st.q.some((q) => q.op === 'update')).toBe(false)
    stripeCancel.mockRejectedValueOnce(Object.assign(new Error('No such subscription'), { code: 'resource_missing' }))
    expect((await requestOwnerDeletion(user, ORG, 'Chop Chop', NOW)).ok).toBe(true)
  })
  it('before the SQL: 503 UNAVAILABLE; already deleted: 409; no salon: login deleted now', async () => {
    st.orgError = { code: '42703' }
    expect(await requestOwnerDeletion(user, ORG, 'Chop Chop', NOW)).toMatchObject({ ok: false, status: 503, code: 'UNAVAILABLE' })
    st.orgError = null; st.org = { ...st.org!, deleted_at: '2027-01-01' }
    expect(await requestOwnerDeletion(user, ORG, 'Chop Chop', NOW)).toMatchObject({ ok: false, status: 409 })
    expect(await requestOwnerDeletion(user, null, '', NOW)).toMatchObject({ ok: true, purge_after: null })
    expect(st.deletedUsers).toEqual(['u1'])
  })
})

describe('purgeDeletedSalons', () => {
  it('off unless OWNER_PURGE_ENABLED=true', async () => {
    st.purgeOrgs = [{ id: 'o1', owner_id: 'u9' }]
    expect(await purgeDeletedSalons(NOW)).toEqual({ skipped: 'disabled' })
    expect(st.q).toHaveLength(0)
  })
  it('deletes due salons: every table by org, then the salon, then the login', async () => {
    process.env.OWNER_PURGE_ENABLED = 'true'
    st.purgeOrgs = [{ id: 'o1', owner_id: 'u9' }]
    expect(await purgeDeletedSalons(NOW)).toEqual({ purged: 1, failed: 0 })
    const sel = st.q[0]
    expect(sel.filters).toEqual(expect.arrayContaining([['not', 'deleted_at', 'is', null], ['lt', 'purge_after', '2027-01-05T15:00:00.000Z']]))
    const deletes = st.q.filter((q) => q.op === 'delete').map((q) => q.table)
    for (const t of PURGE_TABLES) expect(deletes).toContain(t)
    expect(deletes.indexOf('bookings')).toBeLessThan(deletes.indexOf('staff'))
    expect(deletes.at(-1)).toBe('organizations')
    expect(st.deletedUsers).toEqual(['u9'])
  })
  it('a failing table stops that salon (kept for the next run), login untouched', async () => {
    process.env.OWNER_PURGE_ENABLED = 'true'
    st.purgeOrgs = [{ id: 'o1', owner_id: 'u9' }]
    st.tableError = { 'delete:bookings': { code: '23503', message: 'fk' } }
    expect(await purgeDeletedSalons(NOW)).toEqual({ purged: 0, failed: 1 })
    expect(st.q.some((q) => q.table === 'organizations' && q.op === 'delete')).toBe(false)
    expect(st.deletedUsers).toEqual([])
  })
})
