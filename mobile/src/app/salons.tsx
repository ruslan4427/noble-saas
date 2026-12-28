import { useRouter } from 'expo-router'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { SalonMark } from '@/components/salon-home'
import { Button } from '@/components/ui'
import { useLinkedSalons } from '@/lib/linked-salons'
import { color, font, radius, space } from '@/lib/theme'

// Spec 006 stage B · switch barbershop (two or more linked), add another, or remove one from this phone.
export default function Salons() {
  const router = useRouter()
  const { salons, current, select, unlink } = useLinkedSalons()

  function remove(slug: string, name: string) {
    Alert.alert(`Remove ${name}?`, 'It disappears from this phone. Your bookings there stay, and you can add it again with its QR code, link or code.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => unlink(slug) },
    ])
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3) }}>
      <View style={{ backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, overflow: 'hidden' }}>
        {salons.map((x, i) => {
          const on = x.slug === current?.slug
          return (
            <View key={x.slug} style={[{ flexDirection: 'row', alignItems: 'center' }, i < salons.length - 1 && { borderBottomWidth: 1, borderBottomColor: color.border }]}>
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${x.name}${x.address ? `, ${x.address}` : ''}`}
                onPress={() => { select(x.slug); router.back() }}
                style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3), minHeight: 64 }, pressed && { backgroundColor: color.surfaceHover }]}>
                <SalonMark name={x.name} size="sm" />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[font.body, { color: color.ink, fontWeight: on ? '600' : '500' }]} numberOfLines={1}>{x.name}</Text>
                  {!!x.address && <Text style={[font.small, { color: color.inkMuted }]} numberOfLines={1}>{x.address}</Text>}
                </View>
                {on && <Text style={[font.body, { color: color.ink, fontWeight: '600' }]} accessibilityElementsHidden>✓</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${x.name}`} onPress={() => remove(x.slug, x.name)} hitSlop={4}
                style={{ minHeight: 48, paddingHorizontal: space(4), justifyContent: 'center' }}>
                <Text style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>Remove</Text>
              </Pressable>
            </View>
          )
        })}
      </View>
      <Button title="Add another barbershop" tone="secondary" onPress={() => router.push('/link')} />
    </ScrollView>
  )
}
