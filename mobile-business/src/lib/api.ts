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
  aiState: (orgId: string) => call<AiState>(`/api/ai-looks/owner?org_id=${encodeURIComponent(orgId)}`),
  aiSave: (b: { org_id: string; enabled?: boolean; accept_terms_version?: string; tries_per_client?: number; card_ids?: string[] | null; catalog_default?: CatalogDefault }) =>
    call<AiState>('/api/ai-looks/owner', { method: 'POST', body: JSON.stringify(b) }),
  works: (orgId: string) => call<{ ready: boolean; works: Work[]; rights_version: string }>(`/api/ai-looks/works?org_id=${encodeURIComponent(orgId)}`),
  addWork: (form: FormData) => call<{ ready: boolean; works: Work[] }>('/api/ai-looks/works', { method: 'POST', body: form }),
  deleteWork: (orgId: string, id: string) => call<{ ready: boolean; works: Work[] }>(`/api/ai-looks/works?org_id=${encodeURIComponent(orgId)}&id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteAccount: (confirm_name: string) => call<{ ok: true; purge_after: string | null }>('/api/owner/account', { method: 'DELETE', body: JSON.stringify({ confirm_name }) }),
  clients: () => call<{ clients: OwnerClient[]; truncated: boolean }>('/api/owner/clients'),
  /** Public: free times for a barber on a day (the same endpoint the salon page uses). */
  availability: (q: { date: string; staff_id: string; org_id: string; duration: number }) =>
    call<{ slots: { time: string; available: boolean }[] }>(`/api/availability?${new URLSearchParams({ ...q, duration: String(q.duration) })}`),
}

export interface AiState {
  enabled: boolean; terms_version: string | null; terms_accepted_at: string | null; current_terms_version: string
  usage: { generations: number; cap: number }; tries_per_client?: number; card_ids?: string[] | null; settings_ready?: boolean
  cards?: { id: string; name: string; image: string }[]
  /** addendum-women: which styles the client sees first (men / women / ask). Absent on an older server. */
  catalog_default?: CatalogDefault
}
export type CatalogDefault = 'men' | 'women' | 'ask'
export interface Work { id: string; url: string; caption: string | null }
