// Push permission and the Expo push token. Each app registers the token with its own API.
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

export async function pushStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  const { status } = await Notifications.getPermissionsAsync()
  return status
}

/** Asks for permission (only after our own explainer) and returns the token, or why there is none. */
export async function getPushToken(channel: { id: string; name: string }): Promise<{ token: string; platform: 'ios' | 'android' } | 'denied' | 'unsupported'> {
  if (!Device.isDevice) return 'unsupported'
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channel.id, { name: channel.name, importance: Notifications.AndroidImportance.HIGH })
  }
  let { status } = await Notifications.getPermissionsAsync()
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
  if (status !== 'granted') return 'denied'
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) return 'unsupported'
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data
  return { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' }
}
