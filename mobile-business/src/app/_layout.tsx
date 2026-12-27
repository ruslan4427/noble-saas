import { Stack, useRouter, useSegments, type ErrorBoundaryProps } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as Notifications from 'expo-notifications'
import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SalonProvider } from '@/lib/salon-context'
import { HeaderCancel } from '@/components/actions'
import { SessionProvider, useSession } from '@/lib/session'
import { color } from '@/lib/theme'

// Signed out → the (auth) screens; signed in → the salon. The code screen signs in itself, so it is left alone.
function Gate() {
  const { session, ready } = useSession()
  const segments = useSegments()
  const router = useRouter()
  useEffect(() => {
    if (!ready) return
    const inAuth = segments[0] === '(auth)'
    if (!session && !inAuth) router.replace('/sign-in')
    else if (session && inAuth) router.replace('/')
  }, [session, ready, segments, router])

  // Tapping a booking notification opens that booking (also when the tap started the app).
  const signedIn = !!session
  useEffect(() => {
    if (!signedIn) return
    const open = (r: Notifications.NotificationResponse | null) => {
      const id = (r?.notification.request.content.data as { booking_id?: unknown } | undefined)?.booking_id
      if (typeof id === 'string' && id) router.push({ pathname: '/booking/[id]', params: { id } })
    }
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {})
    const sub = Notifications.addNotificationResponseReceivedListener(open)
    return () => sub.remove()
  }, [signedIn, router])
  return (
    <Stack screenOptions={{ headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
      <Stack.Screen name="account" options={{ title: 'Account' }} />
      <Stack.Screen name="delete-account" options={{ title: 'Delete account', presentation: 'modal', headerLeft: () => <HeaderCancel /> }} />
      <Stack.Screen name="time-off" options={{ title: 'Time off' }} />
      <Stack.Screen name="clients/index" options={{ title: 'Clients' }} />
      <Stack.Screen name="clients/[key]" options={{ title: 'Client' }} />
      <Stack.Screen name="qr" options={{ title: 'QR code', presentation: 'modal', headerLeft: () => <HeaderCancel label="Close" /> }} />
      <Stack.Screen name="setup" options={{ title: 'Create your salon' }} />
      <Stack.Screen name="salon/hours" options={{ title: 'Hours' }} />
      <Stack.Screen name="salon/ai" options={{ title: 'AI consultant' }} />
      <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
      <Stack.Screen name="booking/new" options={{ title: 'New booking', presentation: 'modal', headerLeft: () => <HeaderCancel /> }} />
      <Stack.Screen name="booking/move" options={{ title: 'Move booking', presentation: 'modal', headerLeft: () => <HeaderCancel /> }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
    </Stack>
  )
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <SalonProvider>
          <Gate />
        </SalonProvider>
      </SessionProvider>
    </SafeAreaProvider>
  )
}

// A screen error shows this instead of closing the app.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: 'center', padding: 24, gap: 12 }}>
      <Text style={{ fontSize: 20, fontWeight: '600', color: color.ink }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: color.inkSecondary }}>Please try again. If it keeps happening, write to support@noblelink.app.</Text>
      <Text style={{ fontSize: 12, color: color.inkMuted }} selectable>{error.message}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 48, borderRadius: 10, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: color.onInk, fontWeight: '600', fontSize: 16 }}>Try again</Text>
      </Pressable>
    </View>
  )
}
