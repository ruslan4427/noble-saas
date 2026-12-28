import type { BookingAction, BookingCreate, ClientSalon, ClientBooking, ClientBookingsResponse, ClientFavorite, ClientMe, DeviceRegister, MePatch } from '@shared/client-api'
import type { ResolvedSalon } from '@shared/salon-code'
import type { ManageView } from '@shared/manage-view'
import { call } from '@core/http'

export { ApiError } from '@core/http'

export const api = {
  /** Public (no sign-in): a salon link, salon code or slug → the salon's public card. */
  resolve: (q: string) => call<ResolvedSalon>(`/api/client/resolve?q=${encodeURIComponent(q)}`),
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
  /** The web's manage link (/b/<token>): the token is the key, no account needed. */
  manage: (token: string) => call<ManageView>(`/api/manage/${encodeURIComponent(token)}`),
  manageAct: (token: string, a: BookingAction) => call<ManageView | { ok: true }>(`/api/manage/${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(a) }),
  salon: (slug: string) => call<ClientSalon>(`/api/client/salons/${encodeURIComponent(slug)}`),
  /** The web's public booking endpoint; the Bearer session links the booking to this account. */
  book: (b: BookingCreate) => call<{ id: string; time: string; duration_min: number; price_cents: number }>('/api/bookings', { method: 'POST', body: JSON.stringify(b) }),
  /** Public: free times for a barber on a day (the same endpoint the salon page uses). */
  availability: (q: { date: string; staff_id: string; org_id: string; duration: number }) =>
    call<{ slots: { time: string; available: boolean }[] }>(`/api/availability?${new URLSearchParams({ ...q, duration: String(q.duration) })}`),
}
