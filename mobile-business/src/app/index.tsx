import { Link, Stack, useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { amPm, longDate, nextDays, price, shortDate, todayIn } from '@/lib/format'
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
  const [view, setView] = useState<'day' | 'week'>('day')
  const [list, setList] = useState<Booking[] | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)
  const [err, setErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    if (!salon) return
    const to = view === 'week' ? nextDays(7, day)[6] : day
    try { setList(await loadBookings(salon.id, day, to)); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [salon, day, view])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  useBookingsLive(salon?.id, load)

  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff])
  const shown = (list ?? []).filter((b) => (barber === 'all' || b.master_id === barber) && (showCancelled || b.status !== 'cancelled'))
  const cancelled = (list ?? []).filter((b) => b.status === 'cancelled' && (barber === 'all' || b.master_id === barber)).length

  const header = <Stack.Screen options={{ title: salon?.name ?? 'Noble', headerRight: () => (
    <View style={{ flexDirection: 'row', gap: space(4) }}>
    <Link href="/time-off" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Time off" hitSlop={8} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Time off</Text>
      </Pressable>
    </Link>
    <Link href="/account" asChild>
      <Pressable accessibilityRole="button" accessibilityLabel="Account and settings" hitSlop={8} style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Account</Text>
      </Pressable>
    </Link>
    </View>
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
        <Chips items={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }]} value={view} onChange={setView} />
        {staff.length > 1 && <Chips items={[{ id: 'all', label: 'All' }, ...staff.map((s) => ({ id: s.id, label: s.name }))]} value={barber} onChange={setBarber} />}
        {(view === 'day' ? [day] : nextDays(7, day)).map((d) => {
          const rows = shown.filter((b) => b.date === d)
          return (
            <View key={d} style={{ gap: space(2) }}>
              <Label>{view === 'day' ? longDate(d) : `${d === today ? 'Today, ' : ''}${shortDate(d)}${rows.length ? ` · ${rows.filter((b) => b.status !== 'cancelled').length}` : ''}`}</Label>
              {list === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>
                : !rows.length ? (view === 'day' ? <Notice text={d === today ? 'No bookings today yet.' : 'No bookings this day.'} /> : <Text style={[font.small, { color: color.inkMuted }]}>No bookings</Text>)
                : rows.map((b) => <Row key={b.id} b={b} barber={staff.length > 1 ? names.get(b.master_id) ?? '' : ''} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} />)}
            </View>
          )
        })}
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

function Row({ b, barber, onPress }: { b: Booking; barber: string; onPress: () => void }) {
  const t = amPm(String(b.time_slot).slice(0, 5))
  return (
    <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={`${t}, ${b.client_name}, ${b.service_name}${barber ? `, ${barber}` : ''}`}
      style={({ pressed }) => [{ flexDirection: 'row', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: space(4) }, pressed && { backgroundColor: color.surfaceMuted }, b.status === 'cancelled' && { opacity: 0.6 }]}>
      <Text style={[font.body, font.num, { fontWeight: '600', color: color.ink, width: 76 }]}>{t}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[font.body, { fontWeight: '600', color: color.ink, textDecorationLine: b.status === 'cancelled' ? 'line-through' : 'none' }]}>{b.client_name}</Text>
        <Text style={[font.small, { color: color.inkSecondary }]}>{[b.service_name, barber, price(b.price_cents ?? 0)].filter(Boolean).join(' · ')}</Text>
      </View>
      {b.status !== 'confirmed' && <StatusChip status={b.status} />}
    </Pressable>
  )
}
