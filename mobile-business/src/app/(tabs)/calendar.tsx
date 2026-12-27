import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { longDate, nextDays, shortDate, todayIn } from '@/lib/format'
import { color, font, space, layout, STAFF_COLORS } from '@/lib/theme'
import { Button, Label, Notice } from '@/lib/ui'
import { FloatingNewBooking, LoadError, SalonLoading } from '@/components/actions'
import { DateStrip } from '@/components/booking-flow'
import { Segmented, StaffLegend } from '@/components/web-list'
import { BookingRow as Row } from '@/components/booking-row'
import { loadBookings, useBookingsLive, type Booking } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'

// Today (and the next two weeks): who is coming, per barber. Live: new, moved and cancelled bookings show up by
// themselves. Tap a booking for details; "New booking" for a walk-in or a phone call.
export default function Calendar() {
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

  if (!salon) return <SalonLoading error={salonErr} onRetry={() => void reloadSalon()} />

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(28) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}>
        {!!err && <LoadError text={err} onRetry={() => { setErr(''); void load() }} />}
        <Segmented items={[{ id: 'week', label: 'Week' }, { id: 'day', label: 'Day' }]} value={view} onChange={setView} />
        <View style={{ marginBottom: -layout.section }}><DateStrip days={days} value={day} onChange={setDay} today={today} /></View>
        {staff.length > 1 && <StaffLegend staff={staff} value={barber} onChange={setBarber} colors={STAFF_COLORS} />}
        {(view === 'day' ? [day] : nextDays(7, day)).map((d) => {
          const rows = shown.filter((b) => b.date === d)
          return (
            <View key={d} style={{ gap: space(2) }}>
              <Label>{view === 'day' ? longDate(d) : `${d === today ? 'Today, ' : ''}${shortDate(d)}${rows.length ? ` · ${rows.filter((b) => b.status !== 'cancelled').length}` : ''}`}</Label>
              {list === null ? (err ? null : <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>)
                : !rows.length ? (view === 'day' ? <Notice text={d === today ? 'No bookings today yet.' : 'No bookings this day.'} /> : <Text style={[font.small, { color: color.inkMuted }]}>No bookings</Text>)
                : rows.map((b) => <Row key={b.id} b={b} barber={staff.length > 1 ? names.get(b.master_id) ?? '' : ''} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} />)}
            </View>
          )
        })}
        {cancelled > 0 && <Button title={showCancelled ? 'Hide cancelled' : `Show cancelled (${cancelled})`} tone="quiet" onPress={() => setShowCancelled(!showCancelled)} />}
      </ScrollView>
      <FloatingNewBooking date={day} staff={barber === 'all' ? '' : barber} />
    </View>
  )
}
