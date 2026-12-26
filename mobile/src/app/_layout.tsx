import { Stack, usePathname, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { afterSignIn, landed, rememberLink } from '@/lib/pending-link'
import { SessionProvider, useSession } from '@/lib/session'
import { color } from '@/lib/theme'

function Gate() {
  const { session, ready } = useSession()
  const segments = useSegments()
  const router = useRouter()
  const path = usePathname()
  useEffect(() => {
    if (!ready) return
    const inSignIn = segments[0] === 'sign-in'
    if (!session && !inSignIn) { rememberLink(path); router.replace('/sign-in') }
    else if (session && inSignIn && (segments as string[])[1] !== 'name') router.replace(afterSignIn() as never)
    else if (session) landed(path)
  }, [session, ready, segments, path, router])
  return (
    <Stack screenOptions={{ headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'My bookings' }} />
      <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="salon/[slug]" options={{ title: '' }} />
      <Stack.Screen name="b/[token]" options={{ title: 'Booking' }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
    </Stack>
  )
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Gate />
      </SessionProvider>
    </SafeAreaProvider>
  )
}
