// Push permission and token. Asked only after sign-in, behind our own explainer screen (Settings and the first
// run of My bookings), never on app start. Without an EAS project id there is no token yet: then nothing is sent
// and the client keeps getting SMS, exactly as on the web.
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { api } from './api'

const KEY = 'noble.pushToken'

export async function pushStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const { status } = await Notifications.getPermissionsAsync()
  return status
}

export async function enablePush(): Promise<'on' | 'denied' | 'unsupported'> {
  if (!Device.isDevice) return 'unsupported'
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('bookings', { name: 'Bookings and reminders', importance: Notifications.AndroidImportance.HIGH })
  }
  let { status } = await Notifications.getPermissionsAsync()
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
  if (status !== 'granted') return 'denied'
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) return 'unsupported'
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  await api.registerDevice({ token, platform: Platform.OS === 'ios' ? 'ios' : 'android' })
  await SecureStore.setItemAsync(KEY, token)
  return 'on'
}

/** On sign-out / delete: this device must stop getting this client's pushes. */
export async function forgetPush(): Promise<void> {
  const token = await SecureStore.getItemAsync(KEY)
  if (!token) return
  await api.removeDevice(token).catch(() => {})
  await SecureStore.deleteItemAsync(KEY)
}
