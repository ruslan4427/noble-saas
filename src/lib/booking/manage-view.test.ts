import { describe, it, expect, vi } from 'vitest'

const START = Date.parse('2026-12-26T19:00:00Z') // 1:00 PM in Chicago
const db: { window: number | null } = { window: 0 }
const row = { id: 'b1', org_id: 'o1', master_id: 'm1', client_name: 'Test Client', client_phone: null, client_email: null, service_name: 'Cut', price_cents: 3000, date: '2026-12-26', time_slot: '13:00', start_time: new Date(START).toISOString(), duration_min: 30, status: 'confirmed' }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: (t: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ error: null, data:
  t === 'bookings' ? row : t === 'staff' ? { name: 'Alex' } : { name: 'Chop Chop', slug: 'chop-chop', phone: null, address: null, timezone: 'America/Chicago', owner_id: 'u1', cancel_window_hours: db.window } }) }) }) }) } }))
vi.mock('@/lib/booking/manage-token', async (orig) => ({ ...(await orig<object>()), bookingIdForToken: async () => 'b1' }))
vi.mock('@/lib/email', () => ({}))
vi.mock('@/lib/sms', () => ({ SMS_ENABLED: false }))
vi.mock('@/lib/ai-looks/service', () => ({}))
vi.mock('@/lib/booking/move', () => ({}))

import { loadManaged } from './manage'

const min = 60_000
describe('manage view: when the client can change the booking', () => {
  it('window 0 (default): changes allowed right up to the start', async () => {
    db.window = 0
    const v = (await loadManaged('t', START - min))!.view
    expect(v).toMatchObject({ can_change: true, started: false, window_hours: 0 })
  })
  it('NULL window (column default not set) behaves like 0', async () => {
    db.window = null
    expect((await loadManaged('t', START - 5 * min))!.view).toMatchObject({ can_change: true, window_hours: 0 })
  })
  it('after the start: no changes, marked as started', async () => {
    db.window = 0
    expect((await loadManaged('t', START + min))!.view).toMatchObject({ can_change: false, started: true })
  })
  it('a salon window of 2 h closes at start − 2 h and says when', async () => {
    db.window = 2
    const v = (await loadManaged('t', START - 60 * min))!.view
    expect(v).toMatchObject({ can_change: false, started: false, window_hours: 2 })
    expect(v.changes_close_at).toBe('2026-12-26T17:00:00.000Z')
  })
})
