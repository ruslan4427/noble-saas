import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { ClientBooking } from '@shared/client-api'
import { Button, Card, Label, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { amPm, displayPhone, longDate, nextDays, price, todayIn } from '@/lib/format'
import { color, font, radius, space, TOUCH } from '@/lib/theme'

// One booking: details, cancel, reschedule (same barber and service; the server applies the salon's rules).
export default function BookingScreen() {
  const { id, booked } = useLocalSearchParams<{ id: string; booked?: string }>()
  const router = useRouter()
  const [b, setB] = useState<ClientBooking | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(booked ? 'You’re booked! The salon has your booking; the reminder comes 2 hours before.' : null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setB(await api.booking(String(id))); setErr(null) } catch (e) { setErr((e as Error).message) }
  }, [id])
  useEffect(() => { void load() }, [load])

  async function act(a: Parameters<typeof api.act>[1], msg: string) {
    setBusy(true); setErr(null)
    try { setB(await api.act(String(id), a)); setDone(msg); setPicking(false) } catch (e) {
      setErr((e as Error).message)
      if (e instanceof ApiError && (e.code === 'TOO_LATE' || e.code === 'NOT_ACTIVE')) void load()
    } finally { setBusy(false) }
  }
  function confirmCancel() {
    Alert.alert('Cancel this booking?', 'The time will be offered to other clients. This can’t be undone.', [
      { text: 'Keep booking', style: 'cancel' },
      { text: 'Yes, cancel', style: 'destructive', onPress: () => act({ action: 'cancel' }, 'Your booking is cancelled. The salon has been told.') },
    ])
  }

  if (!b) return <View style={{ padding: space(4) }}>{err ? <Notice tone="danger" text={err} /> : null}</View>
  const cancelled = b.status === 'cancelled'
  const phone = b.salon.phone

  return (
    <>
      <Stack.Screen options={{ title: b.salon.name }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}>
        {done && <Notice tone="ok" text={done} />}
        {err && <Notice tone="danger" text={err} />}
        <Card style={{ gap: space(3) }}>
          <Label>{cancelled ? 'Cancelled' : b.active && !b.started ? 'Your booking' : 'Past booking'}</Label>
          <Text style={[font.title, { color: color.ink }, cancelled && { textDecorationLine: 'line-through', color: color.inkMuted }]}>{longDate(b.date)}, {amPm(b.time)}</Text>
          <Row k="Service" v={`${b.service}${b.price_cents ? ` · ${price(b.price_cents)}` : ''}`} />
          {!!b.barber && <Row k="Barber" v={b.barber} />}
          <Row k="Duration" v={`${b.duration_min} min`} />
          {!!b.salon.address && <Row k="Where" v={b.salon.address} />}
        </Card>

        {b.active && b.can_change && !picking && (
          <View style={{ gap: space(3) }}>
            <Button title="Reschedule" onPress={() => setPicking(true)} />
            <Button title="Cancel booking" tone="secondary" onPress={confirmCancel} busy={busy} />
          </View>
        )}
        {b.active && !b.can_change && (
          <Notice text={b.started || b.window_hours === 0 ? 'This visit has started or passed, so it can’t be changed in the app.' : `This salon closes online changes ${b.window_hours} ${b.window_hours === 1 ? 'hour' : 'hours'} before the visit.`} />
        )}
        {picking && <Picker b={b} busy={busy} onPick={(date, time) => act({ action: 'reschedule', date, time }, 'Done. Your booking has a new time.')} onClose={() => setPicking(false)} />}
        <Button title="Book again" tone={b.active && !b.started ? 'secondary' : 'primary'}
          onPress={() => router.push({ pathname: '/salon/[slug]', params: { slug: b.salon.slug, service: b.service, staff: b.master_id } })} />
        {!!phone && <Button title={`Call ${displayPhone(phone)}`} tone="secondary" onPress={() => Linking.openURL(`tel:${phone}`)} />}
      </ScrollView>
    </>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space(4) }}>
      <Text style={[font.body, { width: 88, color: color.inkMuted }]}>{k}</Text>
      <Text style={[font.body, { flex: 1, color: color.ink, fontWeight: '500' }]}>{v}</Text>
    </View>
  )
}

function Picker({ b, busy, onPick, onClose }: { b: ClientBooking; busy: boolean; onPick: (d: string, t: string) => void; onClose: () => void }) {
  const days = useMemo(() => nextDays(14, todayIn(b.tz)), [b.tz])
  const [day, setDay] = useState(b.date >= days[0] ? b.date : days[0])
  const [slots, setSlots] = useState<string[] | null>(null)
  const [time, setTime] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setSlots(null); setTime(null)
    api.availability({ date: day, staff_id: b.master_id, org_id: b.org_id, duration: b.duration_min })
      .then((r) => { if (alive) setSlots(r.slots.filter((s) => s.available && !(day === b.date && s.time === b.time)).map((s) => s.time)) })
      .catch(() => { if (alive) setSlots([]) })
    return () => { alive = false }
  }, [day, b])
  return (
    <Card style={{ gap: space(3) }}>
      <Text style={[font.h2, { color: color.ink }]}>Pick a new time</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
        {days.map((d) => {
          const on = d === day
          const dt = new Date(`${d}T12:00:00Z`)
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={longDate(d)} onPress={() => setDay(d)}
              style={[s.day, on && { backgroundColor: color.ink, borderColor: color.ink }]}>
              <Text style={[font.small, { color: on ? color.onInk : color.inkMuted }]}>{dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</Text>
              <Text style={[font.h2, font.num, { color: on ? color.onInk : color.ink }]}>{dt.getUTCDate()}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
      {slots === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading times…</Text>
        : slots.length === 0 ? <Notice text="No free times this day. Try another day." />
        : (
          <View style={s.grid}>
            {slots.map((t) => (
              <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: t === time }} onPress={() => setTime(t)}
                style={[s.slot, t === time && { backgroundColor: color.ink, borderColor: color.ink }]}>
                <Text style={[font.body, font.num, { fontWeight: '600', color: t === time ? color.onInk : color.ink }]}>{amPm(t)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      <Button title={time ? `Move to ${amPm(time)}` : 'Choose a time'} disabled={!time} busy={busy} onPress={() => time && onPick(day, time)} />
      <Button title="Keep current time" tone="secondary" onPress={onClose} />
    </Card>
  )
}

const s = StyleSheet.create({
  day: { width: 60, minHeight: 64, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  slot: { width: '31%', minHeight: TOUCH, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
})
