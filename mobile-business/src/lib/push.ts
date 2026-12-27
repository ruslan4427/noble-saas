// Push for the owner: new bookings, cancellations and moves. Asked only after our own explainer on the home
// screen, never on app start. The token is kept so sign-out can unregister this phone.
import * as SecureStore from 'expo-secure-store'
import { getPushToken } from '@core/push-token'
import { api } from './api'

export { pushStatus } from '@core/push-token'

const KEY = 'noble.business.pushToken'

export async function enablePush(): Promise<'on' | 'denied' | 'unsupported'> {
  const r = await getPushToken({ id: 'bookings', name: 'New bookings and changes' })
  if (typeof r === 'string') return r
  await api.registerDevice(r)
  await SecureStore.setItemAsync(KEY, r.token)
  return 'on'
}

export async function pushIsOn(): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(KEY))
}

/** On sign-out: this phone must stop getting this salon's pushes. */
export async function forgetPush(): Promise<void> {
  const token = await SecureStore.getItemAsync(KEY)
  if (!token) return
  await api.removeDevice(token).catch(() => {})
  await SecureStore.deleteItemAsync(KEY)
}
