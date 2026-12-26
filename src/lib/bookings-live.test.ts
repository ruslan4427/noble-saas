import { describe, it, expect } from 'vitest'
import { diffSnapshots, type LiveRow } from './bookings-live'

const row = (id: string, o: Partial<LiveRow> = {}): LiveRow => ({ id, status: 'confirmed', date: '2026-12-27', time_slot: '10:00', master_id: 'm1', client_name: 'Alex', ...o })

describe('live dashboard diff', () => {
  it('the first snapshot is a baseline (no toast for existing bookings)', () => {
    expect(diffSnapshots(null, [row('a')])).toMatchObject({ changed: false, added: [] })
  })
  it('a new booking is added and changed', () => {
    const base = diffSnapshots(null, [row('a')]).snapshot
    const d = diffSnapshots(base, [row('a'), row('b', { client_name: 'Sam' })])
    expect(d.changed).toBe(true)
    expect(d.added.map((r) => r.client_name)).toEqual(['Sam'])
  })
  it('a cancellation or a move is a change without a "new booking" toast', () => {
    const base = diffSnapshots(null, [row('a'), row('b')]).snapshot
    expect(diffSnapshots(base, [row('a', { status: 'cancelled' }), row('b')])).toMatchObject({ changed: true, added: [] })
    expect(diffSnapshots(base, [row('a', { time_slot: '11:00' }), row('b')])).toMatchObject({ changed: true, added: [] })
    expect(diffSnapshots(base, [row('a')])).toMatchObject({ changed: true, added: [] })
  })
  it('nothing changed → no refresh', () => {
    const base = diffSnapshots(null, [row('a')]).snapshot
    expect(diffSnapshots(base, [row('a')]).changed).toBe(false)
  })
  it('a booking that arrives already cancelled does not toast', () => {
    const base = diffSnapshots(null, []).snapshot
    expect(diffSnapshots(base, [row('x', { status: 'cancelled' })])).toMatchObject({ changed: true, added: [] })
  })
})
