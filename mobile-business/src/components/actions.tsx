import { useRouter } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { color, font, radius, space, TOUCH } from '@/lib/theme'

/** The main action on Overview and Calendar: a booking the owner makes, for a walk-in or a phone call. */
export function NewBookingButton({ date, staff }: { date?: string; staff?: string }) {
  const router = useRouter()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="New booking, for a walk-in or a phone call"
      onPress={() => router.push({ pathname: '/booking/new', params: { ...(date ? { date } : {}), staff: staff ?? '' } })}
      style={({ pressed }) => [{ minHeight: TOUCH + 8, borderRadius: radius.control, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', paddingVertical: space(2) }, pressed && { opacity: 0.85 }]}>
      <Text style={[font.body, { color: color.onInk, fontWeight: '600' }]}>+ New booking</Text>
      <Text style={[font.small, { color: color.onInk, opacity: 0.8, fontSize: 13, lineHeight: 18 }]}>Walk-in or phone call</Text>
    </Pressable>
  )
}

/** The same button, floating above the tab bar at the bottom of a scrolling screen. */
export function FloatingNewBooking(p: { date?: string; staff?: string }) {
  return (
    <View style={{ position: 'absolute', left: space(4), right: space(4), bottom: space(3) }}>
      <NewBookingButton {...p} />
    </View>
  )
}

/** "Cancel" in the header of a modal screen (iOS asks for an explicit way out; Android gets it too). */
export function HeaderCancel({ label = 'Cancel' }: { label?: string }) {
  const router = useRouter()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
      <Text style={[font.body, { color: color.ink }]}>{label}</Text>
    </Pressable>
  )
}
