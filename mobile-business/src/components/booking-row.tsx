import { Pressable, Text, View } from 'react-native'
import type { Booking } from '@/lib/data'
import { amPm, price } from '@/lib/format'
import { color, font, radius, space, layout } from '@/lib/theme'
import { StatusChip } from '@/components/pickers'

/** One booking in a list: time, client, service · barber · price, status. */
export function BookingRow({ b, barber, onPress, when }: { b: Booking; barber: string; onPress: () => void; when?: string }) {
  const t = amPm(String(b.time_slot).slice(0, 5))
  return (
    <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={`${when ? `${when}, ` : ''}${t}, ${b.client_name}, ${b.service_name}${barber ? `, ${barber}` : ''}`}
      style={({ pressed }) => [{ flexDirection: 'row', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(4) }, pressed && { backgroundColor: color.surfaceMuted }, b.status === 'cancelled' && { opacity: 0.6 }]}>
      <View style={{ width: 76, gap: 2 }}>
        <Text style={[font.body, font.num, { fontWeight: '600', color: color.ink }]}>{t}</Text>
        {!!when && <Text style={[font.small, { color: color.inkMuted }]}>{when}</Text>}
      </View>
      <View style={{ flex: 1, gap: space(1) }}>
        <Text style={[font.body, { fontWeight: '600', color: color.ink, textDecorationLine: b.status === 'cancelled' ? 'line-through' : 'none' }]}>{b.client_name}</Text>
        <Text style={[font.small, { color: color.inkSecondary }]}>{[b.service_name, barber, price(b.price_cents ?? 0)].filter(Boolean).join(' · ')}</Text>
        <StatusChip status={b.status} />
      </View>
    </Pressable>
  )
}
