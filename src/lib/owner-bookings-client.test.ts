/* eslint-disable @typescript-eslint/no-unused-vars -- typed vi.fn mocks */
import { describe, it, expect, vi } from 'vitest'
import { setBookingStatus, moveBookingTo } from './owner-bookings-client'

const fake = (status = 200, body: unknown = { ok: true }) => vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const call = (f: ReturnType<typeof vi.fn>) => ({ url: f.mock.calls[0][0], method: f.mock.calls[0][1].method, body: JSON.parse(f.mock.calls[0][1].body) })

describe('dashboard → /api/owner/bookings*', () => {
  it('cancel goes to the cancel route and tells the client', async () => {
    const f = fake()
    expect(await setBookingStatus('b1', 'cancelled', f)).toEqual({ ok: true })
    expect(call(f)).toEqual({ url: '/api/owner/bookings/b1/cancel', method: 'POST', body: { notify_client: true } })
  })
  it('done / no-show / confirm are a status PATCH (no messages)', async () => {
    for (const s of ['completed', 'no_show', 'confirmed']) {
      const f = fake()
      await setBookingStatus('b1', s, f)
      expect(call(f)).toEqual({ url: '/api/owner/bookings/b1', method: 'PATCH', body: { status: s } })
    }
  })
  it('move sends salon-clock date and HH:MM, barber when given', async () => {
    const f = fake()
    await moveBookingTo('b1', { date: '2027-01-07', time: '12:30:00', master_id: 'm2' }, f)
    expect(call(f)).toEqual({ url: '/api/owner/bookings/b1', method: 'PATCH', body: { date: '2027-01-07', time: '12:30', master_id: 'm2', notify_client: true } })
  })
  it('server refusal and no connection come back as an error to show', async () => {
    expect(await moveBookingTo('b1', { date: '2027-01-07', time: '12:30' }, fake(409, { error: 'This time slot is already booked.' })))
      .toEqual({ ok: false, status: 409, error: 'This time slot is already booked.' })
    const down = vi.fn(async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
    expect(await setBookingStatus('b1', 'completed', down)).toMatchObject({ ok: false, status: 0 })
  })
})
