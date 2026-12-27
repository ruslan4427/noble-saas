import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import type { DayHours } from '@shared/salon-setup'
import { loadBooking, loadWeek, type Booking } from '@/lib/data'
import { amPm, nextDays, shortDate, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, space } from '@/lib/theme'
import { Notice } from '@/lib/ui'
import { DateStrip, OVERLINE, PrimaryButton, StaffOption, StepHeader, SummaryCard, TimeGrid } from '@/components/booking-flow'
import { SwitchRow } from '@/components/switch-row'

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
  const [week, setWeek] = useState<DayHours[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!salon || !id) return
    void loadBooking(salon.id, id).then((x) => { setB(x); if (x) { setBarber(x.master_id); setDate(x.date >= today ? x.date : today) } })
  }, [salon, id, today])

  useEffect(() => { setWeek(null); if (barber) void loadWeek(barber).then(setWeek).catch(() => setWeek(null)) }, [barber])
  const dayOff = (d: string) => !!week?.find((w) => w.day_of_week === new Date(`${d}T12:00:00Z`).getUTCDay())?.is_day_off
  // a barber's day off can't stay chosen: move to their next working day (as the salon page greys it out)
  useEffect(() => { if (week && date && dayOff(date)) { const next = days.find((d) => d >= date && !dayOff(d)); if (next) { setDate(next); setTime(null) } } }, [week]) // eslint-disable-line react-hooks/exhaustive-deps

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

  const when = time ? `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })} at ${amPm(time)}` : undefined
  const now = String(b.time_slot).slice(0, 5)
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: space(8) + insets.bottom }} keyboardShouldPersistTaps="handled">
      <StepHeader title="Pick a new date & time" sub={`${b.client_name} · ${b.service_name ?? 'Booking'}`} />
      <SummaryCard rows={[{ label: 'Now', value: `${shortDate(b.date)} at ${amPm(now)}` }, ...(when ? [{ label: 'New time', value: when, strong: true }] : [])]} />
      {staff.length > 1 && <>
        <Text style={[OVERLINE, { marginBottom: 12 }]}>Barber</Text>
        <View style={{ gap: 8, marginBottom: 24 }}>
          {staff.map((m) => <StaffOption key={m.id} name={m.name} role={m.role} avatarUrl={m.avatar_url} selected={m.id === barber} onPress={() => { setBarber(m.id); setTime(null) }} />)}
        </View>
      </>}
      <Text style={[OVERLINE, { marginBottom: 12 }]}>Date</Text>
      <DateStrip days={days} value={date} today={today} unavailable={dayOff} onChange={(d) => { setDate(d); setTime(null) }} />
      {barber && <TimeGrid orgId={salon.id} staffId={barber} date={date} duration={b.duration_min ?? 30} value={time} onChange={setTime}
        keep={date === b.date && barber === b.master_id ? now : undefined} />}
      <View style={{ marginTop: 24, gap: 16 }}>
        {(b.client_email || b.client_phone) ? (
          <SwitchRow label="Tell the client" hint="Send them the new time." value={notify} onChange={setNotify} a11y="Tell the client about the new time" />
        ) : null}
        {!!err && <Notice tone="danger" text={err} />}
        <PrimaryButton title={time ? `Move to ${amPm(time)} →` : 'Choose a time'} busy={busy} disabled={!time} onPress={save} />
      </View>
    </ScrollView>
  )
}
