import type { BookingAction, BookingCreate, ClientSalon, ClientBooking, ClientBookingsResponse, ClientErrorCode, ClientFavorite, ClientMe, DeviceRegister, MePatch } from '@shared/client-api'
import { API_BASE } from './config'
import { supabase } from './supabase'

export class ApiError extends Error {
  constructor(public status: number, public code: ClientErrorCode | 'NETWORK', message: string) { super(message) }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'No connection. Please try again.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (body.code ?? 'SERVER_ERROR') as ClientErrorCode, body.error || 'Something went wrong. Please try again.')
  return body as T
}

export const api = {
  me: () => call<ClientMe>('/api/client/me'),
  updateMe: (p: MePatch) => call<ClientMe>('/api/client/me', { method: 'PATCH', body: JSON.stringify(p) }),
  deleteMe: () => call<{ deleted: true }>('/api/client/me', { method: 'DELETE' }),
  bookings: () => call<ClientBookingsResponse>('/api/client/bookings'),
  booking: (id: string) => call<ClientBooking>(`/api/client/bookings/${encodeURIComponent(id)}`),
  act: (id: string, a: BookingAction) => call<ClientBooking>(`/api/client/bookings/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify(a) }),
  registerDevice: (d: DeviceRegister) => call<{ ok: true }>('/api/client/devices', { method: 'POST', body: JSON.stringify(d) }),
  removeDevice: (token: string) => call<{ ok: true }>(`/api/client/devices?token=${encodeURIComponent(token)}`, { method: 'DELETE' }),
  favorites: () => call<{ favorites: ClientFavorite[] }>('/api/client/favorites'),
  addFavorite: (org_id: string, staff_id: string | null = null) => call<{ favorites: ClientFavorite[] }>('/api/client/favorites', { method: 'POST', body: JSON.stringify({ org_id, staff_id }) }),
  removeFavorite: (org_id: string, staff_id: string | null = null) => call<{ favorites: ClientFavorite[] }>(`/api/client/favorites?${new URLSearchParams(staff_id ? { org_id, staff_id } : { org_id })}`, { method: 'DELETE' }),
  salon: (slug: string) => call<ClientSalon>(`/api/client/salons/${encodeURIComponent(slug)}`),
  /** The web's public booking endpoint; the Bearer session links the booking to this account. */
  book: (b: BookingCreate) => call<{ id: string; time: string; duration_min: number; price_cents: number }>('/api/bookings', { method: 'POST', body: JSON.stringify(b) }),
  /** Public: free times for a barber on a day (the same endpoint the salon page uses). */
  availability: (q: { date: string; staff_id: string; org_id: string; duration: number }) =>
    call<{ slots: { time: string; available: boolean }[] }>(`/api/availability?${new URLSearchParams({ ...q, duration: String(q.duration) })}`),
}
