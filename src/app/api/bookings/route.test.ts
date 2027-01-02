import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── fakes ────────────────────────────────────────────────────────────────────
type Row = Record<string, unknown> | null
const db: { rows: Record<string, Row>; insertError: { code: string } | null; inserted: Record<string, unknown>[] } =
  { rows: {}, insertError: null, inserted: [] }

function builder(table: string) {
  const b = {
    select: () => b, eq: () => b, in: () => b,
    maybeSingle: async () => ({ data: db.rows[table] ?? null, error: null }),
    single: async () => ({ data: db.rows[table] ?? null, error: null }),
    insert: async (row: Record<string, unknown>) => { db.inserted.push(row); return { error: db.insertError } },
  }
  return b
}
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) => builder(t) } }))
const validate = vi.fn()
vi.mock('@/lib/booking-validation', () => ({ validateBookingSlot: (...a: unknown[]) => validate(...a) }))
const notify = vi.fn()
vi.mock('@/lib/booking/notify', () => ({ notifyNewBooking: (...a: unknown[]) => notify(...a) }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => void) => fn() }))

const allowMock = vi.fn(async () => true)
vi.mock('@/lib/rate-limit', () => ({
  allow: () => allowMock(), clientIp: () => '203.0.113.5',
  tooMany: () => Response.json({ code: 'RATE_LIMITED' }, { status: 429 }),
}))

const clientCheck = vi.fn()
vi.mock('@/lib/client/auth', () => ({ clientAppOn: () => process.env.CLIENT_APP_ENABLED === 'true', requireClient: () => clientCheck() }))

import { POST } from './route'

const body = {
  org_id: '11111111-1111-4111-8111-111111111111',
  master_id: '22222222-2222-4222-8222-222222222222',
  service_id: '33333333-3333-4333-8333-333333333333',
  date: '', time: '10:00', client_name: 'Test Client', client_phone: '+12125550001',
  price_cents: 1, status: 'cancelled', duration_min: 5, // must be ignored
}
const futureDate = () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
const call = (b: unknown) =>
  POST(new Request('http://x/api/bookings', { method: 'POST', body: JSON.stringify(b) }) as never)

beforeEach(() => {
  db.rows = {
    organizations: { id: body.org_id, timezone: 'America/New_York' },
    staff: { id: body.master_id },
    services: { name: 'Haircut', price_cents: 3500, duration_min: 45 },
  }
  db.insertError = null; db.inserted = []
  validate.mockReset().mockResolvedValue(null); notify.mockReset()
})

describe('POST /api/bookings', () => {
  it('creates a booking with price/duration from the service and salon-timezone times', async () => {
    const date = futureDate()
    const res = await call({ ...body, date })
    expect(res.status).toBe(200)
    expect(db.inserted).toHaveLength(1)
    const row = db.inserted[0]
    expect(row).toMatchObject({ price_cents: 3500, duration_min: 45, service_name: 'Haircut', status: 'confirmed', time_slot: '10:00' })
    const start = new Date(row.start_time as string), end = new Date(row.end_time as string)
    expect(end.getTime() - start.getTime()).toBe(45 * 60_000)
    // 10:00 New York is 14:00 or 15:00 UTC depending on DST, never 10:00Z
    expect([14, 15]).toContain(start.getUTCHours())
    expect(notify).toHaveBeenCalledWith(row.id, false)
  })

  it('schedules the reminder 2 h before; a visit less than 2 h away gets none (confirmation only)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2027-01-05T14:00:00Z')) // 9:00 AM in New York
    try {
      await call({ ...body, date: '2027-01-05', time: '13:00' })
      expect(db.inserted[0]).toMatchObject({ reminder_at: '2027-01-05T16:00:00.000Z', reminder_sent: false })
      await call({ ...body, date: '2027-01-05', time: '10:30' })
      expect(db.inserted[1]).toMatchObject({ reminder_at: '2027-01-05T13:30:00.000Z', reminder_sent: true })
    } finally { vi.useRealTimers() }
  })

  it('rejects a master or service from another salon (lookup finds nothing)', async () => {
    db.rows.services = null
    const res = await call({ ...body, date: futureDate() })
    expect(res.status).toBe(404)
    expect(db.inserted).toHaveLength(0)
  })

  it('returns 409 when validation finds a conflict (vacation, block, overlap)', async () => {
    validate.mockResolvedValue({ code: 'booking_overlap', message: 'taken', status: 409 })
    const res = await call({ ...body, date: futureDate() })
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('SLOT_OCCUPIED')
    expect(db.inserted).toHaveLength(0)
  })

  it('maps a database race (exclusion constraint) to 409', async () => {
    db.insertError = { code: '23P01' }
    const res = await call({ ...body, date: futureDate() })
    expect(res.status).toBe(409)
    expect(notify).not.toHaveBeenCalled()
  })

  it('returns 429 when rate limited, without touching the database', async () => {
    allowMock.mockResolvedValueOnce(false)
    expect((await call({ ...body, date: futureDate() })).status).toBe(429)
    expect(db.inserted).toHaveLength(0)
  })

  it('rejects past slots and invalid input', async () => {
    expect((await call({ ...body, date: '2020-01-01' })).status).toBe(400)
    expect((await call({ ...body, date: futureDate(), client_phone: '123' })).status).toBe(400)
    expect(db.inserted).toHaveLength(0)
  })

  it('spec 006: a signed-in app client with the same verified phone is linked; web bookings are not', async () => {
    const date = futureDate()
    const withBearer = (b: unknown) => POST(new Request('http://x/api/bookings', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(b) }) as never)
    process.env.CLIENT_APP_ENABLED = 'true'
    clientCheck.mockResolvedValue({ ok: true, client: { id: 'acc1', phone: '+12125550001' } })
    await withBearer({ ...body, date }); expect(db.inserted.at(-1)).toMatchObject({ client_account_id: 'acc1' })
    await call({ ...body, date }); expect(db.inserted.at(-1)).not.toHaveProperty('client_account_id')
    clientCheck.mockResolvedValue({ ok: true, client: { id: 'acc1', phone: '+12125559999' } })
    await withBearer({ ...body, date }); expect(db.inserted.at(-1)).not.toHaveProperty('client_account_id')
    process.env.CLIENT_APP_ENABLED = ''
    clientCheck.mockClear(); await withBearer({ ...body, date })
    expect(clientCheck).not.toHaveBeenCalled(); expect(db.inserted.at(-1)).not.toHaveProperty('client_account_id')
  })
})
