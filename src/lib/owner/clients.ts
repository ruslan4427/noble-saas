// Spec 007 · 2d: the salon's clients, built from its bookings (there is no separate clients table).
// One client = one phone number; bookings without a phone (walk-ins) group by email, then by name.
import type { OwnerClient } from '@shared/owner-api'

export interface ClientBookingRow { client_name: string; client_phone: string | null; client_email: string | null; date: string; status: string }

export const clientKey = (b: Pick<ClientBookingRow, 'client_phone' | 'client_email' | 'client_name'>) =>
  b.client_phone ? `p:${b.client_phone}` : b.client_email ? `e:${b.client_email.toLowerCase()}` : `n:${b.client_name.trim().toLowerCase()}`

/** Rows sorted by date ascending give the latest name/email; `today` is the salon's date (YYYY-MM-DD). */
export function groupClients(rows: ClientBookingRow[], today: string): OwnerClient[] {
  const map = new Map<string, OwnerClient>()
  for (const b of [...rows].sort((a, z) => a.date.localeCompare(z.date))) {
    const key = clientKey(b)
    const c = map.get(key) ?? { key, name: b.client_name, phone: b.client_phone || null, email: b.client_email || null, visits: 0, no_shows: 0, last_visit: null, next_visit: null }
    c.name = b.client_name || c.name
    c.email = b.client_email || c.email
    if (b.status === 'no_show') c.no_shows++
    else if (b.status !== 'cancelled') {
      if (b.date < today || b.status === 'completed') { c.visits++; c.last_visit = b.date }
      else if (!c.next_visit) c.next_visit = b.date
    }
    map.set(key, c)
  }
  return [...map.values()].sort((a, z) => (z.last_visit ?? z.next_visit ?? '').localeCompare(a.last_visit ?? a.next_visit ?? '') || a.name.localeCompare(z.name))
}
