import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { loadClientBookings, type Booking } from '@/lib/data'
import { amPm, displayPhone, price, shortDate } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, radius, space, layout } from '@/lib/theme'
import { Button, Card, Notice } from '@/lib/ui'
import { StatusChip } from '@/components/pickers'

// One client: contact buttons and all their bookings at this salon (read-only; tap a booking for details).
export default function ClientDetails() {
  const { key, name } = useLocalSearchParams<{ key: string; name?: string }>()
  const router = useRouter()
  const { salon, staff } = useSalon()
  const [list, setList] = useState<Booking[] | null>(null)
  const [err, setErr] = useState('')
  useFocusEffect(useCallback(() => {
    if (!salon || !key) return
    loadClientBookings(salon.id, key).then(setList).catch((e: Error) => setErr(e.message))
  }, [salon, key]))

  const latest = list?.[0]
  const phone = latest?.client_phone || (key?.startsWith('p:') ? key.slice(2) : '')
  const email = list?.find((b) => b.client_email)?.client_email ?? null
  const names = new Map(staff.map((s) => [s.id, s.name]))

  return (
    <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.row }}>
      <Stack.Screen options={{ title: latest?.client_name || name || 'Client' }} />
      {!!err && <Notice tone="danger" text={err} />}
      <Card style={{ gap: space(2) }}>
        {!!phone && <Text style={[font.body, font.num, { color: color.ink }]} selectable>{displayPhone(phone)}</Text>}
        {!!email && <Text style={[font.body, { color: color.inkSecondary }]} selectable>{email}</Text>}
        {!!phone && (
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button style={{ flex: 1 }} title="Call" tone="secondary" onPress={() => Linking.openURL(`tel:${phone}`)} />
            <Button style={{ flex: 1 }} title="Text" tone="secondary" onPress={() => Linking.openURL(`sms:${phone}`)} />
          </View>
        )}
        {!phone && !email && <Text style={[font.small, { color: color.inkMuted }]}>No phone or email saved.</Text>}
      </Card>
      {list === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text> : list.map((b) => (
        <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(4) }, pressed && { backgroundColor: color.surfaceMuted }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{shortDate(b.date)}, {amPm(String(b.time_slot).slice(0, 5))}</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>{[b.service_name, staff.length > 1 ? names.get(b.master_id) : '', price(b.price_cents ?? 0)].filter(Boolean).join(' · ')}</Text>
          </View>
          <StatusChip status={b.status} />
        </Pressable>
      ))}
    </ScrollView>
  )
}
