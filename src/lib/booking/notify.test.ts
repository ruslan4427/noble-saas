/* eslint-disable @typescript-eslint/no-unused-vars -- typed vi.fn mocks */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const BOOKING = { id: 'b1', org_id: 'o1', master_id: 'm1', client_name: 'Riley', client_phone: '+13035550123', client_email: 'r@x.co', service_name: 'Haircut', price_cents: 3500, date: '2027-01-06', time_slot: '11:00' }
const ORG = { name: 'Chop Chop', owner_id: 'u1', timezone: 'America/Chicago', address: null }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: (t: string) => { const b: Record<string, unknown> = {}; Object.assign(b, {
    select: () => b, eq: () => b, upsert: async () => ({}),
    maybeSingle: async () => ({ data: t === 'bookings' ? BOOKING : t === 'staff' ? { name: 'Marco' } : { consented: false } }),
    single: async () => ({ data: ORG }),
  }); return b },
  auth: { admin: { getUserById: vi.fn(async () => ({ data: { user: { email: 'owner@x.co' } } })) } },
} }))
const mail = { client: vi.fn(async (_p?: unknown) => ({})), owner: vi.fn(async (_p?: unknown) => ({})) }
vi.mock('@/lib/email', () => ({ sendBookingConfirmation: (p: unknown) => mail.client(p), sendBookingNotification: (p: unknown) => mail.owner(p) }))
vi.mock('@/lib/sms', () => ({ SMS_ENABLED: false, sendSMS: vi.fn(), smsConfirmation: () => '' }))
vi.mock('@/lib/booking/manage-token', () => ({ issueLink: async () => null }))
vi.mock('@/lib/client/push', () => ({ pushOrSms: async () => 'sms' }))
const ownerPush = vi.fn(async (..._a: unknown[]) => 0)
vi.mock('@/lib/owner/push', () => ({ pushOwner: (...a: unknown[]) => ownerPush(...a) }))

import { notifyNewBooking } from './notify'

beforeEach(() => { mail.client.mockClear(); mail.owner.mockClear(); ownerPush.mockClear() })

describe('notifyNewBooking', () => {
  it('online booking: client email, owner email, owner push', async () => {
    await notifyNewBooking('b1', false)
    expect(mail.client).toHaveBeenCalled(); expect(mail.owner).toHaveBeenCalled()
    expect(ownerPush).toHaveBeenCalledWith('new', expect.objectContaining({ bookingId: 'b1', orgId: 'o1' }))
  })
  it('spec 007, made by the owner: the client is told, the owner gets no copy', async () => {
    await notifyNewBooking('b1', false, { fromOwner: true })
    expect(mail.client).toHaveBeenCalled(); expect(mail.owner).not.toHaveBeenCalled(); expect(ownerPush).not.toHaveBeenCalled()
  })
})
