import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { ClientBooking } from '@shared/client-api'
import { amPm, price, shortDate } from '@/lib/format'
import { color, font, radius, space } from '@/lib/theme'

export function BookingCard({ b }: { b: ClientBooking }) {
  const router = useRouter()
  const cancelled = b.status === 'cancelled'
  const label = `${b.salon.name}, ${b.service}${b.barber ? ` with ${b.barber}` : ''}, ${shortDate(b.date)} at ${amPm(b.time)}${cancelled ? ', cancelled' : ''}`
  return (
    // Pressable with router.push, not <Link asChild>: Link drops a style function, and the card lost its layout.
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
      style={({ pressed }) => [s.card, pressed && { backgroundColor: color.surfaceMuted }]}>
        <View style={s.when}>
          <Text style={[font.small, { color: color.inkMuted }]}>{shortDate(b.date)}</Text>
          <Text style={[font.h2, font.num, { color: color.ink }, cancelled && s.strike]}>{amPm(b.time)}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[font.body, { fontWeight: '600', color: color.ink }]} numberOfLines={1}>{b.salon.name}</Text>
          <Text style={[font.small, { color: color.inkSecondary }]} numberOfLines={1}>{b.service}{b.barber ? ` · ${b.barber}` : ''}{b.price_cents ? ` · ${price(b.price_cents)}` : ''}</Text>
          {cancelled && <Text style={[font.small, { color: color.inkMuted }]}>Cancelled</Text>}
        </View>
        <Text style={{ color: color.inkMuted, fontSize: 20 }} accessibilityElementsHidden>›</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space(4), backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.border, padding: space(4), minHeight: 72 },
  when: { width: 96 },
  strike: { textDecorationLine: 'line-through', color: color.inkMuted },
})
