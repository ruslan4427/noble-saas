import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Alert, Linking, ScrollView, Text, View } from 'react-native'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import { loadBooking, useBookingsLive, type Booking } from '@/lib/data'
import { amPm, displayPhone, longDate, price } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'
import { StatusChip } from '@/components/pickers'

// One booking: who, when, call or text the client, mark done / no-show, move, cancel.
export default function BookingDetails() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { salon, staff } = useSalon()
  const [b, setB] = useState<Booking | null | undefined>(undefined)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  const load = useCallback(async () => { if (salon && id) setB(await loadBooking(salon.id, id)) }, [salon, id])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  useBookingsLive(salon?.id, load)

  if (b === undefined) return <Text style={[font.small, { color: color.inkMuted, padding: space(4) }]}>Loading…</Text>
  if (b === null) return <View style={{ padding: space(4) }}><Notice text="This booking was not found." /></View>

  const time = String(b.time_slot).slice(0, 5)
  const active = b.status === 'confirmed' || b.status === 'pending'
  const barber = staff.find((s) => s.id === b.master_id)?.name ?? ''
  const phone = b.client_phone || ''
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')

  async function status(s: 'confirmed' | 'completed' | 'no_show') {
    setBusy(s); setErr('')
    try { await api.setStatus(b!.id, s); await load() } catch (e) { fail(e) } finally { setBusy('') }
  }
  function cancel() {
    const go = async (notify: boolean) => {
      setBusy('cancel'); setErr('')
      try { await api.cancelBooking(b!.id, notify); await load() } catch (e) { fail(e) } finally { setBusy('') }
    }
    const tell = b!.client_email || phone
    Alert.alert('Cancel this booking?', tell ? 'We can let the client know by email or text.' : 'The time becomes free again.', [
      { text: 'Keep it', style: 'cancel' },
      ...(tell ? [{ text: 'Cancel, don’t tell', onPress: () => void go(false) }] : []),
      { text: tell ? 'Cancel and tell the client' : 'Cancel booking', style: 'destructive' as const, onPress: () => void go(true) },
    ])
  }

  return (
    <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section }}>
      <Stack.Screen options={{ title: b.client_name }} />
      {!!err && <Notice tone="danger" text={err} />}
      <Card style={{ gap: space(2) }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Label>{longDate(b.date)}</Label>
          <StatusChip status={b.status} />
        </View>
        <Text style={[font.title, font.num, { color: color.ink }]}>{amPm(time)}</Text>
        <Text style={[font.body, { color: color.inkSecondary }]}>{[b.service_name, `${b.duration_min ?? 30} min`, price(b.price_cents ?? 0)].filter(Boolean).join(' · ')}</Text>
        {!!barber && <Text style={[font.body, { color: color.inkSecondary }]}>with {barber}</Text>}
      </Card>
      <Card style={{ gap: space(2) }}>
        <Label>Client</Label>
        <Text style={[font.h2, { color: color.ink }]}>{b.client_name}</Text>
        {!!phone && <Text style={[font.body, font.num, { color: color.inkSecondary }]} selectable>{displayPhone(phone)}</Text>}
        {!!b.client_email && <Text style={[font.body, { color: color.inkSecondary }]} selectable>{b.client_email}</Text>}
        {!!phone && (
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button style={{ flex: 1 }} title="Call" tone="secondary" onPress={() => Linking.openURL(`tel:${phone}`)} />
            <Button style={{ flex: 1 }} title="Text" tone="secondary" onPress={() => Linking.openURL(`sms:${phone}`)} />
          </View>
        )}
      </Card>
      {active && (
        <>
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button style={{ flex: 1 }} title="Done" busy={busy === 'completed'} disabled={!!busy} onPress={() => status('completed')} />
            <Button style={{ flex: 1 }} title="No-show" tone="secondary" busy={busy === 'no_show'} disabled={!!busy} onPress={() => status('no_show')} />
          </View>
          <Button title="Move" tone="secondary" disabled={!!busy} onPress={() => router.push({ pathname: '/booking/move', params: { id: b.id } })} />
          <Button title="Cancel booking" tone="danger" busy={busy === 'cancel'} disabled={!!busy} onPress={cancel} />
        </>
      )}
      {(b.status === 'completed' || b.status === 'no_show') && (
        <Button title="Undo, mark as booked" tone="quiet" busy={busy === 'confirmed'} disabled={!!busy} onPress={() => status('confirmed')} />
      )}
    </ScrollView>
  )
}
