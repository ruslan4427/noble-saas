// Spec 006 · a client's bookings across all Noble salons, matched by the VERIFIED phone only.
// Bookings stay the salon's data: the app gets only what the client already saw in their own messages.
import type { ClientBooking, ClientBookingsResponse } from '@shared/client-api'
import { HISTORY_MONTHS } from '@shared/client-api'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { loadManagedById, type Managed } from '@/lib/booking/manage'

const MAX = 200

export function historyStart(nowMs: number): string {
  const d = new Date(nowMs); d.setUTCMonth(d.getUTCMonth() - HISTORY_MONTHS)
  return d.toISOString()
}

export function toClientBooking(id: string, m: Managed): ClientBooking {
  const v = m.view
  return {
    id, salon: v.salon, barber: v.barber, service: v.service, date: v.date, time: v.time,
    duration_min: v.duration_min, price_cents: v.price_cents, status: v.status, active: v.active,
    can_change: v.can_change, started: v.started, window_hours: v.window_hours,
    changes_close_at: v.changes_close_at, tz: v.tz, org_id: v.org_id, master_id: v.master_id,
  }
}

export async function listClientBookings(phone: string, nowMs = Date.now()): Promise<ClientBookingsResponse | null> {
  const { data, error } = await db.from('bookings').select('id')
    .eq('client_phone', phone).gte('created_at', historyStart(nowMs))
    .order('date', { ascending: false }).limit(MAX)
  if (error) return null
  const views = (await Promise.all((data ?? []).map(async (r: { id: string }) => {
    const m = await loadManagedById(r.id, nowMs)
    return m && m.row.client_phone === phone ? toClientBooking(r.id, m) : null
  }))).filter((b): b is ClientBooking => !!b)
  const upcoming = views.filter((b) => b.active && !b.started).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const past = views.filter((b) => !(b.active && !b.started))
  return { upcoming, past }
}

/** The booking, only if it belongs to this verified phone and is inside the history window. */
export async function loadOwnBooking(id: string, phone: string, nowMs = Date.now()): Promise<Managed | null> {
  const { data } = await db.from('bookings').select('id, created_at, client_phone').eq('id', id).maybeSingle()
  if (!data || data.client_phone !== phone || data.created_at < historyStart(nowMs)) return null
  return loadManagedById(id, nowMs)
}
