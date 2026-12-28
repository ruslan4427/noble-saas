import { Stack, usePathname, useRouter, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { salonFromPath } from '@shared/linked-salons'
import { api } from '@/lib/api'
import { AiLookProvider } from '@/lib/ai-look'
import { LinkedSalonsProvider, useLinkedSalons } from '@/lib/linked-salons'
import { afterSignIn, landed, rememberLink } from '@/lib/pending-link'
import { SessionProvider, useSession } from '@/lib/session'
import { color } from '@/lib/theme'

function Gate() {
  const { session, ready } = useSession()
  const linked = useLinkedSalons()
  const segments = useSegments()
  const router = useRouter()
  const path = usePathname()

  // A salon link (QR, universal link / App Link) links that salon on this device, signed in or not.
  const linkedSlugs = linked.salons.map((x) => x.slug).join(',')
  useEffect(() => {
    const slug = salonFromPath(path)
    if (!slug || !linked.ready || linkedSlugs.split(',').includes(slug)) return
    // Not cancelled when the path changes: signed out, the gate moves on to sign-in right away, and the link must
    // still be kept.
    api.resolve(slug).then((s) => linked.link(s)).catch(() => {})
  }, [path, linked.ready, linkedSlugs]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ready || !linked.ready) return
    const top = segments[0] as string | undefined
    const inSignIn = top === 'sign-in'
    const inLink = top === 'link'
    if (!session) {
      // Spec 006 stage B: without a linked salon the app starts at "Find your barbershop" (no sign-in needed);
      // a salon link goes on to sign-in and returns to the salon.
      // A manage link (/b/<token>) works signed out, as on the web: the token is the key.
      if (inSignIn || inLink || top === 'b') return
      if (!linked.salons.length && !salonFromPath(path)) { router.replace('/link'); return }
      rememberLink(path); router.replace('/sign-in')
    }
    else if (session && inSignIn && (segments as string[])[1] !== 'name') router.replace(afterSignIn() as never)
    else if (session) landed(path)
  }, [session, ready, linked.ready, linked.salons.length, segments, path, router])
  return (
    <Stack screenOptions={{ headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: '' }} />
      <Stack.Screen name="salons" options={({ navigation }) => ({
        title: 'Your barbershops', presentation: 'modal',
        // Native X (iOS 26 draws the one glass circle itself), as in the business app's modals.
        unstable_headerLeftItems: () => [{ type: 'button', label: 'Close', accessibilityLabel: 'Close', icon: { type: 'sfSymbol', name: 'xmark' }, tintColor: color.ink, onPress: () => navigation.goBack() }],
      })} />
      <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
      <Stack.Screen name="ai-look" options={({ navigation }) => ({
        title: 'AI hairstyle preview', presentation: 'modal', contentStyle: { backgroundColor: color.surface }, headerStyle: { backgroundColor: color.surface },
        unstable_headerLeftItems: () => [{ type: 'button', label: 'Close', accessibilityLabel: 'Close', icon: { type: 'sfSymbol', name: 'xmark' }, tintColor: color.ink, onPress: () => navigation.goBack() }],
      })} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="salon/[slug]" options={{ title: '' }} />
      <Stack.Screen name="b/[token]" options={{ title: 'Booking' }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="link/index" options={{ headerShown: false }} />
      <Stack.Screen name="link/scan" options={{ title: 'Scan QR code' }} />
    </Stack>
  )
}

export default function Root() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <LinkedSalonsProvider>
          <AiLookProvider>
            <StatusBar style="dark" />
            <Gate />
          </AiLookProvider>
        </LinkedSalonsProvider>
      </SessionProvider>
    </SafeAreaProvider>
  )
}
