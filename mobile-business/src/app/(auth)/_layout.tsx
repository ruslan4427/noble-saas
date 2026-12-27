import { Stack } from 'expo-router'
import { color } from '@/lib/theme'

export default function AuthLayout() {
  return <Stack screenOptions={{ headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal', title: '' }} />
}
