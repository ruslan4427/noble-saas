import { describe, it, expect, vi, beforeEach } from 'vitest'

const NOW = Date.parse('2026-12-26T18:00:00Z')
const rows: Record<string, { id: string; client_phone: string; created_at: string }> = {
  a: { id: 'a', client_phone: '+13035550123', created_at: '2026-12-20T00:00:00Z' },
  b: { id: 'b', client_phone: '+13035550123', created_at: '2026-06-01T00:00:00Z' },
  old: { id: 'old', client_phone: '+13035550123', created_at: '2025-11-01T00:00:00Z' },
  other: { id: 'other', client_phone: '+13039999999', created_at: '2026-12-20T00:00:00Z' },
}
const q = { filters: [] as [string, string, string][] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => {
  const b: Record<string, unknown> = {}
  const f: [string, string, string][] = []
  Object.assign(b, {
    select: () => b,
    eq: (k: string, v: string) => { f.push(['eq', k, v]); q.filters.push(['eq', k, v]); return b },
    gte: (k: string, v: string) => { f.push(['gte', k, v]); q.filters.push(['gte', k, v]); return b },
    order: () => b,
    limit: async () => ({ error: null, data: Object.values(rows).filter((r) => f.every(([op, k, v]) => op === 'eq' ? (r as Record<string, string>)[k] === v : (r as Record<string, string>)[k] >= v)).map((r) => ({ id: r.id })) }),
    maybeSingle: async () => ({ data: rows[f.find(([, k]) => k === 'id')![2]] ?? null }),
  })
  return b
} } }))
const view = (id: string, extra: object) => ({ row: { client_phone: rows[id].client_phone }, view: { salon: { name: 'S', slug: 's', phone: null, address: null }, barber: 'B', service: 'Cut', date: '2026-12-27', time: '10:00', duration_min: 30, price_cents: 3000, status: 'confirmed', active: true, can_change: true, started: false, window_hours: 0, changes_close_at: '', tz: 'America/Chicago', org_id: 'o', master_id: 'm', ...extra } })
vi.mock('@/lib/booking/manage', () => ({ loadManagedById: async (id: string) => id === 'a' ? view('a', {}) : view(id, { date: '2026-06-02', active: false, status: 'completed', started: true }) }))

import { listClientBookings, loadOwnBooking, historyStart } from './bookings'

beforeEach(() => { q.filters = [] })

describe('client bookings', () => {
  it('only the verified phone, only the last 12 months; split upcoming/past', async () => {
    const r = (await listClientBookings('+13035550123', NOW))!
    expect(q.filters).toEqual(expect.arrayContaining([['eq', 'client_phone', '+13035550123'], ['gte', 'created_at', historyStart(NOW)]]))
    expect(historyStart(NOW)).toBe('2025-12-26T18:00:00.000Z')
    expect(r.upcoming.map((b) => b.id)).toEqual(['a'])
    expect(r.past.map((b) => b.id)).toEqual(['b'])
    expect(JSON.stringify(r)).not.toMatch(/client_phone|client_email|client_name/)
  })
  it('another phone, or older than 12 months, is not found', async () => {
    expect(await loadOwnBooking('other', '+13035550123', NOW)).toBeNull()
    expect(await loadOwnBooking('old', '+13035550123', NOW)).toBeNull()
    expect(await loadOwnBooking('nope', '+13035550123', NOW)).toBeNull()
    expect(await loadOwnBooking('a', '+13035550123', NOW)).not.toBeNull()
  })
})
