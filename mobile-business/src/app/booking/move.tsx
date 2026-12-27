import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import { loadBooking, type Booking } from '@/lib/data'
import { amPm, longDate, nextDays, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, space } from '@/lib/theme'
import { Button, Label, Notice } from '@/lib/ui'
import { Chips, DayStrip, SlotGrid } from '@/components/pickers'

// Move a booking to another free time (and, in a salon with several barbers, to another barber).
export default function MoveBooking() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { salon, staff, tz } = useSalon()
  const today = todayIn(tz)
  const days = useMemo(() => nextDays(30, today), [today])
  const [b, setB] = useState<Booking | null | undefined>(undefined)
  const [barber, setBarber] = useState<string | null>(null)
  const [date, setDate] = useState(today)
  const [time, setTime] = useState<string | null>(null)
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!salon || !id) return
    void loadBooking(salon.id, id).then((x) => { setB(x); if (x) { setBarber(x.master_id); setDate(x.date >= today ? x.date : today) } })
  }, [salon, id, today])

  if (b === undefined || !salon) return <Text style={[font.small, { color: color.inkMuted, padding: space(4) }]}>Loading…</Text>
  if (b === null) return <View style={{ padding: space(4) }}><Notice text="This booking was not found." /></View>

  async function save() {
    if (!time || !barber) return
    setBusy(true); setErr('')
    try {
      await api.moveBooking(b!.id, { date, time, ...(barber !== b!.master_id ? { master_id: barber } : {}), notify_client: notify })
      router.back()
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
      if (e instanceof ApiError && e.status === 409) setTime(null)
    } finally { setBusy(false) }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(8) + insets.bottom }}>
      <Text style={[font.body, { color: color.inkSecondary }]}>{b.client_name} · {b.service_name} · now {longDate(b.date)} at {amPm(String(b.time_slot).slice(0, 5))}</Text>
      {staff.length > 1 && <>
        <Label>Barber</Label>
        <Chips items={staff.map((s) => ({ id: s.id, label: s.name }))} value={barber} onChange={(v) => { setBarber(v); setTime(null) }} />
      </>}
      <Label>New day</Label>
      <DayStrip days={days} value={date} onChange={(d) => { setDate(d); setTime(null) }} today={today} />
      <Label>New time</Label>
      {barber && <SlotGrid orgId={salon.id} staffId={barber} date={date} duration={b.duration_min ?? 30} value={time} onChange={setTime} />}
      {(b.client_email || b.client_phone) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <Switch value={notify} onValueChange={setNotify} accessibilityLabel="Tell the client about the new time" />
          <Text style={[font.body, { color: color.ink, flex: 1 }]}>Tell the client about the new time</Text>
        </View>
      ) : null}
      {!!err && <Notice tone="danger" text={err} />}
      <Button title={time ? `Move to ${amPm(time)}` : 'Choose a time'} busy={busy} disabled={!time || busy} onPress={save} />
    </ScrollView>
  )
}
