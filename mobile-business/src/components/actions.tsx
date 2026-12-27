import { useRouter } from 'expo-router'
import { CloseIcon } from '@/components/icons'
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

/** X in the header of a modal screen (iOS asks for an explicit way out; Android gets it too). 44 pt target. */
export function HeaderClose() {
  const router = useRouter()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, borderRadius: 22 }, pressed && { backgroundColor: color.surfaceMuted }]}>
      <CloseIcon color={color.ink} size={24} />
    </Pressable>
  )
}

/** A load that failed: what happened and "Try again", instead of an endless "Loading…". */
export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: color.dangerSoft, borderRadius: radius.control, padding: space(4), gap: space(3) }}>
      <Text style={[font.body, { color: color.ink }]}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry}
        style={({ pressed }) => [{ minHeight: TOUCH, borderRadius: radius.control, backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.85 }]}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Try again</Text>
      </Pressable>
    </View>
  )
}

/** While the salon itself loads (or fails to): every tab shows this instead of a blank screen. */
export function SalonLoading({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, padding: space(4), justifyContent: error ? 'flex-start' : 'center', alignItems: error ? 'stretch' : 'center' }}>
      {error ? <LoadError text={error} onRetry={onRetry} /> : <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>}
    </View>
  )
}
