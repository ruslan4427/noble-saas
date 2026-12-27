// Push permission and token. Asked only after sign-in, behind our own explainer screen (Settings and the first
// run of My bookings), never on app start. Without an EAS project id there is no token yet: then nothing is sent
// and the client keeps getting SMS, exactly as on the web.
import * as SecureStore from 'expo-secure-store'
import { getPushToken } from '@core/push-token'
import { api } from './api'

export { pushStatus } from '@core/push-token'

const KEY = 'noble.pushToken'

export async function enablePush(): Promise<'on' | 'denied' | 'unsupported'> {
  const r = await getPushToken({ id: 'bookings', name: 'Bookings and reminders' })
  if (typeof r === 'string') return r
  await api.registerDevice(r)
  await SecureStore.setItemAsync(KEY, r.token)
  return 'on'
}

/** On sign-out / delete: this device must stop getting this client's pushes. */
export async function forgetPush(): Promise<void> {
  const token = await SecureStore.getItemAsync(KEY)
  if (!token) return
  await api.removeDevice(token).catch(() => {})
  await SecureStore.deleteItemAsync(KEY)
}
