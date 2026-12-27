import type { OwnerDeviceRegister, OwnerMe } from '@shared/owner-api'
import { call } from '@core/http'

export { ApiError } from '@core/http'

export const api = {
  me: () => call<OwnerMe>('/api/owner/me'),
  registerDevice: (d: OwnerDeviceRegister) => call<{ ok: true }>('/api/owner/devices', { method: 'POST', body: JSON.stringify(d) }),
  removeDevice: (token: string) => call<{ ok: true }>(`/api/owner/devices?token=${encodeURIComponent(token)}`, { method: 'DELETE' }),
}
