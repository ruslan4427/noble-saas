// The salon's own page in the app, built like the web salon page (SalonClient hero): the band in the salon's soft
// colour, the salon mark, "Online booking", name, address with the pin, "Book online"; then the Services card
// (five rows, "+N more services →") and the Our team card (photos in a row), as on a phone-width web page.
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { Avatar } from '@core/avatar'
import { deriveSalonAccent } from '@shared/salon-accent'
import { salonInitials } from '@shared/linked-salons'
import { color, font, radius, space } from '@/lib/theme'

export const OVERLINE = { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.96, textTransform: 'uppercase' as const, color: color.inkMuted }

/** The web's four --nb-salon-* values: the salon's brand_color by the same rule, or Noble graphite. */
export interface SalonAccent { accent: string; onAccent: string; ink: string; soft: string }
export function salonAccent(brand: string | null | undefined): SalonAccent {
  const v = deriveSalonAccent(brand)
  return v
    ? { accent: v['--nb-salon-accent'], onAccent: v['--nb-salon-on-accent'], ink: v['--nb-salon-accent-ink'], soft: v['--nb-salon-accent-soft'] }
    : { accent: color.ink, onAccent: color.onInk, ink: color.ink, soft: color.inkSoft }
}

/** Initials on the salon accent, as the web's SalonMark. */
export function SalonMark({ name, size = 'lg', accent }: { name: string; size?: 'sm' | 'lg'; accent?: SalonAccent }) {
  const lg = size === 'lg'
  const a = accent ?? salonAccent(null)
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: lg ? 72 : 32, height: lg ? 72 : 32, borderRadius: lg ? radius.card : radius.slot, backgroundColor: a.accent, alignItems: 'center', justifyContent: 'center', borderWidth: lg ? 4 : 0, borderColor: color.surface }}>
      <Text style={{ color: a.onAccent, fontWeight: '600', fontSize: lg ? 24 : 12 }}>{salonInitials(name)}</Text>
    </View>
  )
}

/** The web's "Online booking" pill with the green dot. */
function OnlineBadge() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.surfaceMuted, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4, marginTop: 16 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color.success }} />
      <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '500', color: color.inkSecondary }}>Online booking</Text>
    </View>
  )
}

export function SalonHero({ name, address, accent, children }: { name: string; address: string | null; accent: SalonAccent; children?: React.ReactNode }) {
  const where = address?.trim()
  return (
    <View style={s.hero}>
      <View style={[s.band, { backgroundColor: accent.soft }]} accessibilityElementsHidden />
      <View style={{ marginTop: -36, alignItems: 'center', paddingHorizontal: space(6) }}>
        <SalonMark name={name} accent={accent} />
        <OnlineBadge />
        <Text accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34, fontWeight: '600', letterSpacing: -0.56, color: color.ink, textAlign: 'center', marginTop: 12, marginBottom: 8 }}>{name}</Text>
        {!!where && (
          <Pressable accessibilityRole="link" accessibilityLabel={`${where}. Open in Maps`} onPress={() => void Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(where)}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 }}>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={color.inkMuted} strokeWidth={2}>
              <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><Circle cx={12} cy={10} r={3} />
            </Svg>
            <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, flexShrink: 1 }}>{where}</Text>
          </Pressable>
        )}
        <View style={{ alignSelf: 'stretch', marginTop: 24, gap: 12 }}>{children}</View>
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

function Chevron() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color.inkMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="m9 18 6-6-6-6" />
    </Svg>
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
      <Chevron />
    </Pressable>
  )
}

/** The web's "+N more services →" row under the first five (salon accent ink). */
export function MoreRow({ text, onPress, accent }: { text: string; onPress: () => void; accent: SalonAccent }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [{ minHeight: 48, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: color.border }, pressed && { backgroundColor: color.surfaceHover }]}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: accent.ink }}>{text}</Text>
    </Pressable>
  )
}

/** The web's Our team card: 64 pt photos (initials when none), first name, role, in a row that scrolls. */
export function TeamCard({ staff, onPick }: { staff: { id: string; name: string; role: string | null; avatar_url: string | null }[]; onPick: (id: string) => void }) {
  return (
    <ListCard title="Our team">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 12, paddingVertical: 16 }}>
        {staff.map((m) => (
          <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Book with ${m.name}${m.role ? `, ${m.role}` : ''}`} onPress={() => onPick(m.id)}
            style={({ pressed }) => [{ alignItems: 'center', gap: 8, padding: 4, borderRadius: radius.control, minWidth: 72 }, pressed && { backgroundColor: color.surfaceHover }]}>
            <View style={{ borderWidth: 1, borderColor: color.border, borderRadius: 33 }}><Avatar name={m.name} url={m.avatar_url} size={64} placeholder="person" /></View>
            <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '500', color: color.ink }} numberOfLines={1}>{m.name.split(' ')[0]}</Text>
            {!!m.role && <Text style={{ fontSize: 12, lineHeight: 16, color: color.inkMuted, marginTop: -6 }} numberOfLines={1}>{m.role}</Text>}
          </Pressable>
        ))}
      </ScrollView>
    </ListCard>
  )
}

const s = StyleSheet.create({
  hero: { backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border, paddingBottom: space(8) },
  band: { height: 112 },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, overflow: 'hidden' },
  cardHead: { paddingHorizontal: space(5), paddingTop: space(4), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: color.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(5), paddingVertical: space(4), minHeight: 60 },
  divider: { borderBottomWidth: 1, borderBottomColor: color.border },
})
