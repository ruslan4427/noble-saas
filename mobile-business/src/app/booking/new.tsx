import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from '@core/http'
import { walkInTimes } from '@shared/salon-time'
import { api } from '@/lib/api'
import { toE164 } from '@/lib/phone'
import { amPm, nextDays, price, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, space } from '@/lib/theme'
import { Button, Field, Label, Notice } from '@/lib/ui'
import { Chips, DayStrip, SlotGrid } from '@/components/pickers'

// A walk-in or a phone call: service → barber → day → free time → client. Same checks as online booking.
export default function NewBooking() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ date?: string; staff?: string }>()
  const { salon, staff, services, tz } = useSalon()
  const today = todayIn(tz)
  const days = useMemo(() => nextDays(30, today), [today])
  const [service, setService] = useState<string | null>(services.length === 1 ? services[0].id : null)
  const [barber, setBarber] = useState<string | null>(params.staff || (staff.length === 1 ? staff[0].id : null))
  const [date, setDate] = useState(params.date && params.date >= today ? params.date : today)
  // walk-in times are generated on the salon's clock; the server checks the barber is free and allows 12 h back
  const [time, setTime] = useState<string | null>(null)
  const [earlier, setEarlier] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const svc = services.find((s) => s.id === service)
  const e164 = toE164(phone)
  const canSave = !!(salon && svc && barber && time && name.trim().length >= 2 && e164 !== null)

  async function save() {
    if (!canSave) return
    setBusy(true); setErr('')
    try {
      const r = await api.createBooking({ master_id: barber!, service_id: svc!.id, date, time: time!, client_name: name.trim(), client_phone: e164 || '', client_email: email.trim(), notify_client: notify })
      router.replace({ pathname: '/booking/[id]', params: { id: r.id } })
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
      if (e instanceof ApiError && e.status === 409) setTime(null)
    } finally { setBusy(false) }
  }

  if (!salon) return null
  if (!services.length || !staff.length) return <View style={{ padding: space(4) }}><Notice text="Add a service and a barber on noblelink.app first." /></View>

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(8) + insets.bottom }} keyboardShouldPersistTaps="handled">
        <Label>Service</Label>
        <Chips items={services.map((s) => ({ id: s.id, label: [s.name, price(s.price_cents)].filter(Boolean).join(' · ') }))} value={service} onChange={(v) => { setService(v); setTime(null) }} />
        {staff.length > 1 && <>
          <Label>Barber</Label>
          <Chips items={staff.map((s) => ({ id: s.id, label: s.name }))} value={barber} onChange={(v) => { setBarber(v); setTime(null) }} />
        </>}
        <Label>Day</Label>
        <DayStrip days={days} value={date} onChange={(d) => { setDate(d); setTime(null) }} today={today} />
        {svc && barber ? <>
          <Label>Time</Label>
          <SlotGrid orgId={salon.id} staffId={barber} date={date} duration={svc.duration_min} value={time} onChange={setTime} />
          {date === today && <>
            <Button title={earlier ? 'Hide earlier times' : 'Walk-in: earlier today'} tone="quiet" onPress={() => setEarlier(!earlier)} />
            {earlier && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
                {walkInTimes(tz).map((t) => (
                  <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: t === time }} onPress={() => setTime(t)}
                    style={{ width: '23%', minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: t === time ? color.ink : color.border, backgroundColor: t === time ? color.ink : color.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[font.small, font.num, { fontWeight: '600', color: t === time ? color.onInk : color.ink }]}>{amPm(t)}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>}
        </> : <Text style={[font.small, { color: color.inkMuted }]}>Choose a service{staff.length > 1 ? ' and a barber' : ''} to see free times.</Text>}
        <Label>Client</Label>
        <Field id="name" label="Name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />
        <Field id="phone" label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber"
          error={e164 === null ? 'Enter a US number or one that starts with +' : undefined} />
        <Field id="email" label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <Switch value={notify} onValueChange={setNotify} accessibilityLabel="Send the client a confirmation" />
          <Text style={[font.body, { color: color.ink, flex: 1 }]}>Send the client a confirmation by email (and text, if they agreed to texts before)</Text>
        </View>
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Save booking" busy={busy} disabled={!canSave || busy} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
