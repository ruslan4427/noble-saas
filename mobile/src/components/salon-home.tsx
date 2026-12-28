// The salon's own page in the app, built like the web salon page (SalonClient hero): the salon mark, name and
// address, "Book online", then the Services card (overline header, divided rows: name, minutes, price, chevron).
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { salonInitials } from '@shared/linked-salons'
import { color, font, radius, space } from '@/lib/theme'

export const OVERLINE = { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.96, textTransform: 'uppercase' as const, color: color.inkMuted }

/** Initials on the salon accent (Noble graphite), as the web's SalonMark. */
export function SalonMark({ name, size = 'lg' }: { name: string; size?: 'sm' | 'lg' }) {
  const lg = size === 'lg'
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: lg ? 72 : 32, height: lg ? 72 : 32, borderRadius: lg ? radius.card : radius.slot, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', borderWidth: lg ? 4 : 0, borderColor: color.surface }}>
      <Text style={{ color: color.onInk, fontWeight: '600', fontSize: lg ? 24 : 12 }}>{salonInitials(name)}</Text>
    </View>
  )
}

export function SalonHero({ name, address, children }: { name: string; address: string | null; children?: React.ReactNode }) {
  return (
    <View style={s.hero}>
      <View style={s.band} />
      <View style={{ marginTop: -36, alignItems: 'center', paddingHorizontal: space(6), gap: space(2) }}>
        <SalonMark name={name} />
        <Text accessibilityRole="header" style={[font.title, { color: color.ink, textAlign: 'center', marginTop: space(2) }]}>{name}</Text>
        {!!address && (
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(address)}`)}
            style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>{address}</Text>
        )}
        <View style={{ alignSelf: 'stretch', marginTop: space(4), gap: space(2) }}>{children}</View>
      </View>
    </View>
  )
}

export function ListCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.cardHead}><Text accessibilityRole="header" style={OVERLINE}>{title}</Text></View>
      {children}
    </View>
  )
}

export function ServiceRow({ name, minutes, price, onPress, last }: { name: string; minutes: number; price: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${minutes} minutes, ${price}. Book`} onPress={onPress}
      style={({ pressed }) => [s.row, !last && s.divider, pressed && { backgroundColor: color.surfaceHover }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '500', color: color.ink }}>{name}</Text>
        <Text style={[font.small, { color: color.inkMuted }]}>{minutes} min</Text>
      </View>
      <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{price}</Text>
      <Text style={{ color: color.inkMuted, fontSize: 20 }} accessibilityElementsHidden>›</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  hero: { backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border, paddingBottom: space(8) },
  band: { height: 112, backgroundColor: color.inkSoft },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, overflow: 'hidden' },
  cardHead: { paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: color.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(5), paddingVertical: space(4), minHeight: 60 },
  divider: { borderBottomWidth: 1, borderBottomColor: color.border },
})
