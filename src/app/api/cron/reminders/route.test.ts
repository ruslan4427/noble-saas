import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── a tiny in-memory "bookings" table with the two query shapes the route uses ──
type Row = Record<string, unknown>
const db: { bookings: Row[] } = { bookings: [] }

function bookingsTable() {
  const eqs: [string, unknown][] = []
  let patch: Row | null = null
  const q: Record<string, unknown> = {}
  const match = (r: Row) => eqs.every(([k, v]) => r[k] === v)
  Object.assign(q, {
    select: () => q,
    eq: (k: string, v: unknown) => { eqs.push([k, v]); return q },
    not: () => q, lte: () => q, gt: () => q,
    update: (p: Row) => { patch = p; return q },
    // awaiting the chain: SELECT returns matching rows; UPDATE applies the patch atomically to matching rows
    then: (res: (v: unknown) => void) => {
      const hit = db.bookings.filter(match)
      if (patch) { for (const r of hit) Object.assign(r, patch); return res({ data: hit.map((r) => ({ id: r.id })), error: null }) }
      return res({ data: hit.map((r) => ({ ...r })), error: null })
    },
  })
  return q
}
const single = (data: Row) => { const q: Record<string, unknown> = {}; Object.assign(q, { select: () => q, eq: () => q, single: async () => ({ data, error: null }), maybeSingle: async () => ({ data: null, error: null }) }); return q }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) =>
  t === 'bookings' ? bookingsTable() : t === 'organizations' ? single({ name: 'Oakline', timezone: 'America/Chicago', address: null }) : single({ name: 'Jordan' }) } }))
const email = vi.fn(async () => undefined)
vi.mock('@/lib/email', () => ({ sendBookingReminder: (...a: unknown[]) => email(...(a as [])) }))
vi.mock('@/lib/sms', () => ({ sendSMS: vi.fn(), smsReminder: () => '', SMS_ENABLED: false }))
vi.mock('@/lib/booking/manage-token', () => ({ issueLink: async () => 'https://x/b/t' }))
vi.mock('@/lib/client/push', () => ({ pushOrSms: async (_p: unknown, _m: unknown, sms: () => Promise<unknown>) => { await sms(); return 'sms' } }))

import { GET } from './route'

process.env.CRON_SECRET = 'test-secret'
const run = () => GET(new Request('http://x/api/cron/reminders', { headers: { authorization: 'Bearer test-secret' } }))
const due = (id: string): Row => ({ id, client_name: 'Casey', client_email: 'c@example.com', client_phone: null, service_name: 'Haircut',
  date: '2027-01-05', time_slot: '10:30', org_id: 'o1', master_id: 'm1', status: 'confirmed', reminder_sent: false })

beforeEach(() => { db.bookings = [due('b1')]; email.mockReset().mockResolvedValue(undefined) })

describe('GET /api/cron/reminders (called every minute by pg_cron, hourly by GitHub as a backup)', () => {
  it('rejects calls without the secret', async () => {
    expect((await GET(new Request('http://x/api/cron/reminders'))).status).toBe(401)
  })
  it('one booking, one reminder: overlapping and repeated runs never send it twice', async () => {
    const [a, b] = await Promise.all([run(), run()])
    const third = await run()
    expect(email).toHaveBeenCalledTimes(1)
    expect((await a.json()).emailSent + (await b.json()).emailSent).toBe(1)
    expect(await third.json()).toMatchObject({ ok: true, sent: 0 })
    expect(db.bookings[0]).toMatchObject({ reminder_sent: true })
  })
  it('a failed send releases the claim, so the next run retries it once', async () => {
    email.mockRejectedValueOnce(new Error('resend down'))
    expect(await (await run()).json()).toMatchObject({ failed: 1 })
    expect(db.bookings[0]).toMatchObject({ reminder_sent: false })
    expect(await (await run()).json()).toMatchObject({ emailSent: 1, failed: 0 })
    await run()
    expect(email).toHaveBeenCalledTimes(2)
  })
})
