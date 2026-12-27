import type { OwnerClient, OwnerBookingCreate, OwnerDeviceRegister, OwnerMe } from '@shared/owner-api'
import { call } from '@core/http'

export { ApiError } from '@core/http'

export const api = {
  me: () => call<OwnerMe>('/api/owner/me'),
  registerDevice: (d: OwnerDeviceRegister) => call<{ ok: true }>('/api/owner/devices', { method: 'POST', body: JSON.stringify(d) }),
  removeDevice: (token: string) => call<{ ok: true }>(`/api/owner/devices?token=${encodeURIComponent(token)}`, { method: 'DELETE' }),
  createBooking: (b: Omit<OwnerBookingCreate, 'notify_client'> & { notify_client?: boolean }) =>
    call<{ id: string; duration_min: number; price_cents: number }>('/api/owner/bookings', { method: 'POST', body: JSON.stringify(b) }),
  moveBooking: (id: string, to: { date: string; time: string; master_id?: string; notify_client?: boolean }) =>
    call<{ ok: true }>(`/api/owner/bookings/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(to) }),
  setStatus: (id: string, status: 'confirmed' | 'completed' | 'no_show') =>
    call<{ ok: true }>(`/api/owner/bookings/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  cancelBooking: (id: string, notify_client: boolean) =>
    call<{ ok: true }>(`/api/owner/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: JSON.stringify({ notify_client }) }),
  /** Adds a barber (plan limit, default hours from the salon), as the web dashboard. */
  addStaff: (b: { org_id: string; name: string; role: string }) =>
    call<{ staff: { id: string; name: string; role: string | null } }>('/api/staff', { method: 'POST', body: JSON.stringify(b) }),
  /** Spec 003 A2: AI consultant on, with the owner's acceptance of the current terms. */
  aiOwner: (b: { org_id: string; enabled: boolean; accept_terms_version?: string }) =>
    call<unknown>('/api/ai-looks/owner', { method: 'POST', body: JSON.stringify(b) }),
  clients: () => call<{ clients: OwnerClient[]; truncated: boolean }>('/api/owner/clients'),
  /** Public: free times for a barber on a day (the same endpoint the salon page uses). */
  availability: (q: { date: string; staff_id: string; org_id: string; duration: number }) =>
    call<{ slots: { time: string; available: boolean }[] }>(`/api/availability?${new URLSearchParams({ ...q, duration: String(q.duration) })}`),
}
