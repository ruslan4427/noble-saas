// Reads for the owner's screens, through Supabase with the owner's session: the same RLS rules and the same
// queries as the web dashboard. Every change to a booking goes through /api/owner/bookings* (lib/api.ts).
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { supabase } from '@/lib/supabase'

export interface OwnSalon { id: string; name: string; slug: string; timezone: string | null; sub_status: string | null; trial_ends_at: string | null }
export interface Staff { id: string; name: string; role: string | null }
export interface Service { id: string; name: string; price_cents: number; duration_min: number }
export interface Booking {
  id: string; master_id: string; client_name: string; client_phone: string | null; client_email: string | null
  service_name: string; price_cents: number | null; date: string; time_slot: string; duration_min: number | null; status: string
}

const BOOKING_COLS = 'id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot, duration_min, status'

export async function loadOwnSalon(userId: string): Promise<OwnSalon | null> {
  const { data, error } = await supabase.from('organizations')
    .select('id, name, slug, timezone, sub_status, trial_ends_at').eq('owner_id', userId).maybeSingle()
  if (error) throw new Error('Could not load your salon. Please try again.')
  return data as OwnSalon | null
}
export async function loadStaff(orgId: string): Promise<Staff[]> {
  const { data } = await supabase.from('staff').select('id, name, role').eq('org_id', orgId).eq('is_active', true).order('name')
  return (data ?? []) as Staff[]
}
export async function loadServices(orgId: string): Promise<Service[]> {
  const { data } = await supabase.from('services').select('id, name, price_cents, duration_min').eq('org_id', orgId).eq('is_active', true).order('name')
  return ((data ?? []) as { id: string; name: string; price_cents: number | null; duration_min: number | null }[])
    .map((s) => ({ id: s.id, name: s.name, price_cents: s.price_cents ?? 0, duration_min: s.duration_min && s.duration_min > 0 ? s.duration_min : 30 }))
}
/** Bookings of the salon from `from` to `to` (inclusive, YYYY-MM-DD), by time. */
export async function loadBookings(orgId: string, from: string, to: string): Promise<Booking[]> {
  const { data, error } = await supabase.from('bookings').select(BOOKING_COLS)
    .eq('org_id', orgId).gte('date', from).lte('date', to).order('date').order('time_slot')
  if (error) throw new Error('Could not load bookings. Please try again.')
  return (data ?? []) as Booking[]
}
export async function loadBooking(orgId: string, id: string): Promise<Booking | null> {
  const { data } = await supabase.from('bookings').select(BOOKING_COLS).eq('org_id', orgId).eq('id', id).maybeSingle()
  return (data as Booking | null) ?? null
}

/**
 * Calls `onChange` when the salon's bookings change: Supabase Realtime (as the web dashboard, spec 004), when the
 * app comes back to the foreground, and every 45 s while it is open (Realtime may be off without its SQL).
 */
export function useBookingsLive(orgId: string | undefined, onChange: () => void, pollMs = 45_000) {
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange }, [onChange])
  useEffect(() => {
    if (!orgId) return
    let debounce: ReturnType<typeof setTimeout> | undefined
    const soon = () => { clearTimeout(debounce); debounce = setTimeout(() => cb.current(), 400) }
    const channel = supabase.channel(`owner-bookings-${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `org_id=eq.${orgId}` }, soon)
      .subscribe()
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') soon() })
    const poll = setInterval(() => { if (AppState.currentState === 'active') cb.current() }, pollMs)
    return () => { clearTimeout(debounce); clearInterval(poll); app.remove(); void supabase.removeChannel(channel) }
  }, [orgId, pollMs])
}

// ── Time off: the same tables the web dashboard writes (RLS: the owner's org only) ────────────────────────
/** calendar_blocks: hours or whole days, for one barber or (staff_id null) the whole salon. */
export interface Block { id: string; staff_id: string | null; start_time: string; end_time: string; reason: string | null; type: 'time' | 'full_day' }
/** vacation_blocks: whole days for one barber. */
export interface Vacation { id: string; staff_id: string; date_from: string; date_to: string; note: string | null }

export async function loadTimeOff(orgId: string, today: string): Promise<{ blocks: Block[]; vacations: Vacation[] }> {
  const [b, v] = await Promise.all([
    supabase.from('calendar_blocks').select('id, staff_id, start_time, end_time, reason, type').eq('org_id', orgId)
      .gt('end_time', new Date().toISOString()).order('start_time'),
    supabase.from('vacation_blocks').select('id, staff_id, date_from, date_to, note').eq('org_id', orgId)
      .gte('date_to', today).order('date_from'),
  ])
  if (b.error || v.error) throw new Error('Could not load time off. Please try again.')
  return { blocks: (b.data ?? []) as Block[], vacations: (v.data ?? []) as Vacation[] }
}
export async function addBlock(orgId: string, b: { staff_id: string | null; start_time: string; end_time: string; reason: string; type: 'time' | 'full_day' }) {
  const { error } = await supabase.from('calendar_blocks').insert({ org_id: orgId, ...b, updated_at: new Date().toISOString() })
  if (error) throw new Error('Could not save. Please try again.')
}
export async function addVacation(orgId: string, v: { staff_id: string; date_from: string; date_to: string; note: string | null }) {
  const { error } = await supabase.from('vacation_blocks').insert({ org_id: orgId, ...v })
  if (error) throw new Error('Could not save. Please try again.')
}
export async function removeTimeOff(kind: 'block' | 'vacation', orgId: string, id: string) {
  const { error } = await supabase.from(kind === 'block' ? 'calendar_blocks' : 'vacation_blocks').delete().eq('id', id).eq('org_id', orgId)
  if (error) throw new Error('Could not remove. Please try again.')
}
