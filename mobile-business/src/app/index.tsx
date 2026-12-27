import { Link, Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { amPm, longDate, nextDays, price, todayIn } from '@/lib/format'
import { color, font, radius, space, TOUCH } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'
import { Chips, DayStrip, StatusChip } from '@/components/pickers'
import { API_BASE } from '@/lib/config'
import { loadBookings, useBookingsLive, type Booking } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'

// Today (and the next two weeks): who is coming, per barber. Live: new, moved and cancelled bookings show up by
// themselves. Tap a booking for details; "New booking" for a walk-in or a phone call.
export default function Today() {
  const router = useRouter()
  const { salon, staff, tz, error: salonErr, reload: reloadSalon } = useSalon()
  const today = todayIn(tz)
  const days = useMemo(() => nextDays(14, today), [today])
  const [day, setDay] = useState(today)
  const [barber, setBarber] = useState<string>('all')
  const [list, setList] = useState<Booking[] | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)
  const [err, setErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    if (!salon) return
    try { setList(await loadBookings(salon.id, day, day)); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [salon, day])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  useBookingsLive(salon?.id, load)

  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff])
  const shown = (list ?? []).filter((b) => (barber === 'all' || b.master_id === barber) && (showCancelled || b.status !== 'cancelled'))
  const cancelled = (list ?? []).filter((b) => b.status === 'cancelled' && (barber === 'all' || b.master_id === barber)).length

  const header = <Stack.Screen options={{ title: salon?.name ?? 'Noble', headerRight: () => (
    <Link href="/account" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Account and settings" hitSlop={8} style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Account</Text>
      </Pressable>
    </Link>
  ) }} />

  if (salon === null) {
    return (
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}>
        {header}
        <Card style={{ gap: space(3) }}>
          <Text style={[font.h2, { color: color.ink }]}>Set up your salon</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Salon setup in the app is coming next. For now, you can create it on noblelink.app with the same account.</Text>
          <Button title="Open noblelink.app" tone="secondary" onPress={() => Linking.openURL(`${API_BASE}/onboarding`)} />
          <Button title="I have created it" tone="quiet" onPress={() => reloadSalon()} />
        </Card>
      </ScrollView>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      {header}
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(24) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}>
        {!!(err || salonErr) && <Notice tone="danger" text={err || salonErr} />}
        <DayStrip days={days} value={day} onChange={setDay} today={today} />
        {staff.length > 1 && <Chips items={[{ id: 'all', label: 'All' }, ...staff.map((s) => ({ id: s.id, label: s.name }))]} value={barber} onChange={setBarber} />}
        <Label>{longDate(day)}</Label>
        {list === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>
          : !shown.length ? <Notice text={day === today ? 'No bookings today yet.' : 'No bookings this day.'} />
          : shown.map((b) => (
            <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
              accessibilityLabel={`${amPm(String(b.time_slot).slice(0, 5))}, ${b.client_name}, ${b.service_name}, ${names.get(b.master_id) ?? ''}`}
              style={({ pressed }) => [{ flexDirection: 'row', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: space(4) }, pressed && { backgroundColor: color.surfaceMuted }, b.status === 'cancelled' && { opacity: 0.6 }]}>
              <Text style={[font.body, font.num, { fontWeight: '600', color: color.ink, width: 76 }]}>{amPm(String(b.time_slot).slice(0, 5))}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[font.body, { fontWeight: '600', color: color.ink, textDecorationLine: b.status === 'cancelled' ? 'line-through' : 'none' }]}>{b.client_name}</Text>
                <Text style={[font.small, { color: color.inkSecondary }]}>{[b.service_name, staff.length > 1 ? names.get(b.master_id) : '', price(b.price_cents ?? 0)].filter(Boolean).join(' · ')}</Text>
              </View>
              {b.status !== 'confirmed' && <StatusChip status={b.status} />}
            </Pressable>
          ))}
        {cancelled > 0 && <Button title={showCancelled ? 'Hide cancelled' : `Show cancelled (${cancelled})`} tone="quiet" onPress={() => setShowCancelled(!showCancelled)} />}
      </ScrollView>
      {salon && (
        <View style={{ position: 'absolute', left: space(4), right: space(4), bottom: space(6) }}>
          <Button title="New booking" onPress={() => router.push({ pathname: '/booking/new', params: { date: day, staff: barber === 'all' ? '' : barber } })} />
        </View>
      )}
    </View>
  )
}
