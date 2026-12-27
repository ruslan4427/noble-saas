import { describe, it, expect } from 'vitest'
import { groupClients, clientKey } from './clients'

const b = (o: Partial<{ client_name: string; client_phone: string | null; client_email: string | null; date: string; status: string }>) =>
  ({ client_name: 'Riley', client_phone: '+13035550123', client_email: null, date: '2027-01-01', status: 'completed', ...o })

describe('groupClients', () => {
  it('one client per phone: visits, no-shows, last and next visit; latest name wins', () => {
    const c = groupClients([
      b({ date: '2026-11-01' }), b({ date: '2026-12-01', status: 'confirmed', client_name: 'Riley K' }),
      b({ date: '2026-12-10', status: 'no_show' }), b({ date: '2026-12-15', status: 'cancelled' }),
      b({ date: '2027-01-10', status: 'confirmed' }), b({ date: '2027-02-10', status: 'confirmed' }),
    ], '2027-01-05')
    expect(c).toEqual([{ key: 'p:+13035550123', name: 'Riley', phone: '+13035550123', email: null, visits: 2, no_shows: 1, last_visit: '2026-12-01', next_visit: '2027-01-10' }])
  })
  it('walk-ins without phone group by email, then by name; newest first', () => {
    const c = groupClients([
      b({ client_phone: '', client_email: 'A@x.co', client_name: 'Ann', date: '2026-12-01' }),
      b({ client_phone: null, client_email: 'a@x.co', client_name: 'Ann', date: '2026-12-20' }),
      b({ client_phone: '', client_name: ' Walk In ', date: '2026-10-01' }),
    ], '2027-01-05')
    expect(c.map((x) => [x.key, x.visits])).toEqual([['e:a@x.co', 2], ['n:walk in', 1]])
    expect(clientKey({ client_phone: '', client_email: null, client_name: 'Bo' })).toBe('n:bo')
  })
})
