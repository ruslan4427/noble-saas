// Reads for the owner's screens, through Supabase with the owner's session: the same RLS rules and the same
// queries as the web dashboard. Every change to a booking goes through /api/owner/bookings* (lib/api.ts).
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import type { SalonSettingsUpdate } from '@shared/salon-settings'
import type { DayHours } from '@shared/salon-setup'
import { supabase } from '@/lib/supabase'
import { API_BASE } from '@/lib/config'

export interface OwnSalon {
  id: string; name: string; slug: string; timezone: string | null; sub_status: string | null; trial_ends_at: string | null
  phone: string | null; address: string | null; owner_name: string | null; owner_avatar_url: string | null; business_category: string | null; work_start: string | null; work_end: string | null
  plan_id: string | null; instagram: string | null; facebook: string | null; tiktok: string | null
}
export interface Staff { id: string; name: string; role: string | null; avatar_url?: string | null }
export interface Service { id: string; name: string; price_cents: number; duration_min: number }
export interface Booking {
  id: string; master_id: string; client_name: string; client_phone: string | null; client_email: string | null
  service_name: string; price_cents: number | null; date: string; time_slot: string; duration_min: number | null; status: string
}

const SALON_COLS = 'id, name, slug, timezone, sub_status, trial_ends_at, phone, address, owner_name, owner_avatar_url, business_category, work_start, work_end, plan_id, instagram, facebook, tiktok'
const BOOKING_COLS = 'id, master_id, client_name, client_phone, client_email, service_name, price_cents, date, time_slot, duration_min, status'

export async function loadOwnSalon(userId: string): Promise<OwnSalon | null> {
  const { data, error } = await supabase.from('organizations')
    .select(SALON_COLS).eq('owner_id', userId).maybeSingle()
  if (error) throw new Error('Could not load your salon. Please try again.')
  return data as OwnSalon | null
}
/** Spec 006: whether the client app is in the stores (web /api/app-config, CLIENT_APP_STORE_LINKS). False on any
 *  error, so the salon code stays hidden rather than pointing owners to an app that does not exist yet. */
export async function clientAppLive(): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}/api/app-config`)
    if (!r.ok) return false
    return ((await r.json()) as { client_app_store_links?: unknown }).client_app_store_links === true
  } catch { return false }
}

/** Spec 006: the salon code clients type in the Noble app (e.g. CHOP-48). Null until salon_code.sql has run
 *  (the column is missing then) or when the read fails: the screens simply leave the code out. */
export async function loadSalonCode(orgId: string): Promise<string | null> {
  const { data, error } = await supabase.from('organizations').select('salon_code').eq('id', orgId).maybeSingle()
  if (error || !data) return null
  const code = (data as { salon_code?: unknown }).salon_code
  return typeof code === 'string' && code ? code : null
}
export async function loadStaff(orgId: string): Promise<Staff[]> {
  const { data } = await supabase.from('staff').select('id, name, role, avatar_url').eq('org_id', orgId).eq('is_active', true).order('name')
  return (data ?? []) as Staff[]
}
export async function loadServices(orgId: string): Promise<Service[]> {
  const { data } = await supabase.from('services').select('id, name, price_cents, duration_min').eq('org_id', orgId).eq('is_active', true).order('name')
  return ((data ?? []) as { id: string; name: string; price_cents: number | null; duration_min: number | null }[])
    .map((s) => ({ id: s.id, name: s.name, price_cents: s.price_cents ?? 0, duration_min: s.duration_min && s.duration_min > 0 ? s.duration_min : 30 }))
}
/** Bookings of the salon from `from` to `to` (inclusive, YYYY-MM-DD), by time. */
export async function loadBookings(orgId: string, from: string, to: string, timeoutMs = 15_000): Promise<Booking[]> {
  // A request that never answers (bad network) must end in an error the screen can show, not endless "Loading…".
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const { data, error } = await supabase.from('bookings').select(BOOKING_COLS)
      .eq('org_id', orgId).gte('date', from).lte('date', to).order('date').order('time_slot').abortSignal(ctrl.signal)
    if (error) throw new Error(ctrl.signal.aborted ? 'Bookings are taking too long to load. Check your connection and try again.' : 'Could not load bookings. Please try again.')
    return (data ?? []) as Booking[]
  } finally { clearTimeout(timer) }
}
export async function loadBooking(orgId: string, id: string): Promise<Booking | null> {
  const { data } = await supabase.from('bookings').select(BOOKING_COLS).eq('org_id', orgId).eq('id', id).maybeSingle()
  return (data as Booking | null) ?? null
}

/**
 * Calls `onChange` when the salon's bookings change: Supabase Realtime (as the web dashboard, spec 004), when the
 * app comes back to the foreground, and every 45 s while it is open (Realtime may be off without its SQL).
 */
let liveSeq = 0
export function useBookingsLive(orgId: string | undefined, onChange: () => void, pollMs = 45_000) {
  const cb = useRef(onChange)
  useEffect(() => { cb.current = onChange }, [onChange])
  useEffect(() => {
    if (!orgId) return
    let debounce: ReturnType<typeof setTimeout> | undefined
    const soon = () => { clearTimeout(debounce); debounce = setTimeout(() => cb.current(), 400) }
    // One topic per screen: supabase.channel() returns the existing channel for a topic that is already joined, and
    // adding a listener to it throws ("cannot add postgres_changes callbacks after subscribe()"). Overview and
    // Calendar are both mounted in the tab bar, so a shared topic broke the second one.
    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      channel = supabase.channel(`owner-bookings-${orgId}-${++liveSeq}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `org_id=eq.${orgId}` }, soon)
        .subscribe()
    } catch { channel = null } // live updates are a bonus: the poll below still refreshes the screen
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') soon() })
    const poll = setInterval(() => { if (AppState.currentState === 'active') cb.current() }, pollMs)
    return () => { clearTimeout(debounce); clearInterval(poll); app.remove(); if (channel) void supabase.removeChannel(channel) }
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

// ── Salon setup (2c): the same writes as the web onboarding and dashboard, through RLS ────────────────────

/** Web onboarding, step "Launch my salon": the org row; the DB starts the trial and onboarding progress. */
export async function createSalon(userId: string, s: { name: string; slug: string; timezone: string; category: string; owner_name: string; work_start: string; work_end: string }): Promise<string> {
  const { data: existing } = await supabase.from('organizations').select('id').eq('owner_id', userId).maybeSingle()
  if (existing) return (existing as { id: string }).id
  const { error } = await supabase.from('organizations').insert({
    slug: s.slug, name: s.name, owner_id: userId, timezone: s.timezone, business_category: s.category,
    owner_name: s.owner_name || null, work_start: s.work_start, work_end: s.work_end,
  })
  if (error) throw new Error(/unique|duplicate/i.test(error.message) ? 'This link is taken. Please choose another one.' : 'Could not create the salon. Please try again.')
  const { data } = await supabase.from('organizations').select('id').eq('owner_id', userId).single()
  const id = (data as { id: string }).id
  await supabase.from('onboarding_progress').update({
    step_salon_name: true, step_category: true, step_timezone: true, step_first_staff: true, step_working_hours: true, step_preview: true,
    completed_at: new Date().toISOString(),
  }).eq('org_id', id)
  return id
}

export async function updateSalon(orgId: string, f: Partial<Pick<OwnSalon, 'name' | 'slug' | 'phone' | 'address' | 'owner_name' | 'owner_avatar_url' | 'timezone'>>) {
  const { error } = await supabase.from('organizations').update(f).eq('id', orgId)
  if (error) throw new Error(/unique|duplicate/i.test(error.message) ? 'This link is taken. Please choose another one.' : 'Could not save. Please try again.')
}

/** Spec 005 client-change window; null when its column does not exist yet (the web hides the field then too). */
export async function loadCancelWindow(orgId: string): Promise<number | null> {
  const { data, error } = await supabase.from('organizations').select('cancel_window_hours').eq('id', orgId).maybeSingle()
  if (error || !data) return null
  const v = (data as { cancel_window_hours?: unknown }).cancel_window_hours
  return typeof v === 'number' ? v : null
}

/** The web's Settings "Save": the salon row, then the new hours on every barber's working days (as the web does). */
export async function saveSalonSettings(orgId: string, update: SalonSettingsUpdate, hoursChanged: boolean) {
  const { error } = await supabase.from('organizations').update(update).eq('id', orgId)
  if (error) throw new Error(/unique|duplicate/i.test(error.message) ? 'This URL is already taken.' : 'Could not save. Please try again.')
  if (hoursChanged) {
    await supabase.from('staff_schedule').update({ work_start: update.work_start, work_end: update.work_end }).eq('org_id', orgId).eq('is_day_off', false)
  }
}

export async function saveService(orgId: string, sv: { id?: string; name: string; price_cents: number; duration_min: number }) {
  const row = { name: sv.name, price_cents: sv.price_cents, duration_min: sv.duration_min }
  const { error } = sv.id
    ? await supabase.from('services').update(row).eq('id', sv.id).eq('org_id', orgId)
    : await supabase.from('services').insert({ ...row, org_id: orgId, is_active: true })
  if (error) throw new Error('Could not save the service. Please try again.')
}
/** Removing keeps old bookings readable: the row is switched off, as on the web. */
export async function removeService(orgId: string, id: string) {
  const { error } = await supabase.from('services').update({ is_active: false }).eq('id', id).eq('org_id', orgId)
  if (error) throw new Error('Could not remove. Please try again.')
}
export async function updateStaff(orgId: string, id: string, f: { name?: string; role?: string; avatar_url?: string | null }) {
  const { error } = await supabase.from('staff').update(f).eq('id', id).eq('org_id', orgId)
  if (error) throw new Error('Could not save. Please try again.')
}
export async function removeStaff(orgId: string, id: string) {
  const { error } = await supabase.from('staff').update({ is_active: false }).eq('id', id).eq('org_id', orgId)
  if (error) throw new Error('Could not remove. Please try again.')
}

export async function loadWeek(staffId: string): Promise<DayHours[] | null> {
  const { data } = await supabase.from('staff_schedule').select('day_of_week, is_day_off, work_start, work_end, break_start, break_end').eq('staff_id', staffId).order('day_of_week')
  const rows = (data ?? []) as { day_of_week: number; is_day_off: boolean; work_start: string | null; work_end: string | null; break_start: string | null; break_end: string | null }[]
  if (rows.length !== 7) return null
  return rows.map((r) => ({ day_of_week: r.day_of_week, is_day_off: r.is_day_off, work_start: r.work_start?.slice(0, 5) || '09:00', work_end: r.work_end?.slice(0, 5) || '18:00', break_start: r.break_start?.slice(0, 5) || null, break_end: r.break_end?.slice(0, 5) || null }))
}
export async function saveWeek(orgId: string, staffId: string, week: DayHours[]) {
  const rows = week.map((d) => ({
    staff_id: staffId, org_id: orgId, day_of_week: d.day_of_week, is_day_off: d.is_day_off,
    work_start: d.is_day_off ? null : d.work_start, work_end: d.is_day_off ? null : d.work_end,
    break_start: d.is_day_off ? null : d.break_start, break_end: d.is_day_off ? null : d.break_end,
    updated_at: new Date().toISOString(),
  }))
  const { error } = await supabase.from('staff_schedule').upsert(rows, { onConflict: 'staff_id,day_of_week' })
  if (error) throw new Error('Could not save the hours. Please try again.')
}

/** One client's bookings, newest first; `key` comes from /api/owner/clients (p:phone, e:email, n:name). */
export async function loadClientBookings(orgId: string, key: string): Promise<Booking[]> {
  const v = key.slice(2)
  const like = v.replace(/[%_\\]/g, '\\$&') // exact match, case-insensitive
  let q = supabase.from('bookings').select(BOOKING_COLS).eq('org_id', orgId)
  q = key.startsWith('p:') ? q.eq('client_phone', v) : key.startsWith('e:') ? q.ilike('client_email', like) : q.ilike('client_name', like)
  const { data, error } = await q.order('date', { ascending: false }).order('time_slot', { ascending: false }).limit(200)
  if (error) throw new Error('Could not load bookings. Please try again.')
  return (data ?? []) as Booking[]
}
