import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ApiError } from '@core/http'
import { walkInTimes } from '@shared/salon-time'
import type { DayHours } from '@shared/salon-setup'
import { api } from '@/lib/api'
import { loadWeek } from '@/lib/data'
import { toE164 } from '@/lib/phone'
import { amPm, longDate, nextDays, price, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, layout, radius, space } from '@/lib/theme'
import { Notice } from '@/lib/ui'
import { BackButton, DateStrip, PrimaryButton, ServiceOption, StaffOption, StepHeader, Stepper, SummaryBar, SummaryCard, TimeGrid, WebField } from '@/components/booking-flow'
import { SwitchRow } from '@/components/switch-row'

type Step = 0 | 1 | 2 | 3 // Service, Barber, Time, Confirm: the salon page's steps

// A walk-in or a phone call, drawn like the salon page's booking (/salon/<slug>): service → barber → date and
// time → client and confirm. Saved through the owner API (/api/owner/bookings): owner rules, no client SMS consent.
// A new link (or the salon data arriving) starts the flow again from what the link says.
export default function NewBookingRoute() {
  const p = useLocalSearchParams()
  const { services, staff } = useSalon()
  return <NewBooking key={`${JSON.stringify(p)}|${services.length}|${staff.length}`} />
}

function NewBooking() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  // Like the salon page, the step and the choices can come in the link (…/booking/new?step=time&svc=…&staff=…&date=…).
  const params = useLocalSearchParams<{ date?: string; staff?: string; svc?: string; time?: string; step?: string }>()
  const { salon, staff, services, tz } = useSalon()
  const today = todayIn(tz)
  const days = useMemo(() => nextDays(30, today), [today])
  const presetBarber = params.staff || (staff.length === 1 ? staff[0].id : null)
  const initSvc = services.some((s) => s.id === params.svc) ? params.svc! : null
  const [step, setStep] = useState<Step>(() => { const i = ['service', 'staff', 'time', 'confirm'].indexOf(params.step ?? ''); return (i > 0 && initSvc && (i === 1 || presetBarber) ? i : 0) as Step })
  const [service, setService] = useState<string | null>(initSvc)
  const [barber, setBarber] = useState<string | null>(presetBarber)
  const [date, setDate] = useState<string | null>(params.date && params.date >= today ? params.date : today)
  const [time, setTime] = useState<string | null>(params.time && /^\d\d:\d\d$/.test(params.time) ? params.time : null)
  const [earlier, setEarlier] = useState(false)
  const [week, setWeek] = useState<DayHours[] | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const scroll = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null)

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }) }, [step])
  useEffect(() => { setWeek(null); if (barber) void loadWeek(barber).then(setWeek).catch(() => setWeek(null)) }, [barber])

  const svc = services.find((s) => s.id === service)
  const who = staff.find((s) => s.id === barber)
  const e164 = toE164(phone)
  const dayOff = (d: string) => !!week?.find((w) => w.day_of_week === new Date(`${d}T12:00:00Z`).getUTCDay())?.is_day_off
  // a barber's day off can't stay chosen: move to their next working day (as the salon page greys it out)
  useEffect(() => { if (week && date && dayOff(date)) { const next = days.find((d) => d >= date && !dayOff(d)); if (next) { setDate(next); setTime(null) } } }, [week]) // eslint-disable-line react-hooks/exhaustive-deps
  const canSave = !!(salon && svc && barber && date && time && name.trim().length >= 2 && e164 !== null)

  async function save() {
    if (!canSave) return
    setBusy(true); setErr('')
    try {
      const r = await api.createBooking({ master_id: barber!, service_id: svc!.id, date: date!, time: time!, client_name: name.trim(), client_phone: e164 || '', client_email: email.trim(), notify_client: notify })
      router.replace({ pathname: '/booking/[id]', params: { id: r.id } })
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
      if (e instanceof ApiError && e.status === 409) { setTime(null); setStep(2) }
    } finally { setBusy(false) }
  }

  if (!salon) return null
  if (!services.length || !staff.length) return <View style={{ padding: layout.screen }}><Notice text="Add a service and a barber first." /></View>

  const when = date && time ? `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })} at ${amPm(time)}` : undefined

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView ref={scroll as never} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: space(8) + insets.bottom }} keyboardShouldPersistTaps="handled">
        <Stepper current={step} />
        <SummaryBar service={svc?.name} priceText={svc ? price(svc.price_cents) : undefined} barber={step >= 2 ? who?.name : undefined} when={when} />

        {step === 0 && <>
          <StepHeader title="Choose a service" sub="What is the client booking?" />
          <View style={{ gap: 8 }}>
            {services.map((s) => (
              <ServiceOption key={s.id} name={s.name} minutes={s.duration_min} priceText={price(s.price_cents) || '—'}
                onPress={() => { setService(s.id); setTime(null); setStep(presetBarber ? 2 : 1) }} />
            ))}
          </View>
        </>}

        {step === 1 && <>
          <StepHeader title="Choose a specialist" sub="Who will the client see?" />
          <View style={{ gap: 8 }}>
            {staff.map((m) => <StaffOption key={m.id} name={m.name} role={m.role} avatarUrl={m.avatar_url} onPress={() => { setBarber(m.id); setTime(null); setStep(2) }} />)}
          </View>
          <View style={{ marginTop: 20 }}><BackButton onPress={() => setStep(0)} /></View>
        </>}

        {step === 2 && svc && barber && <>
          <StepHeader title="Pick a date & time" sub={who ? `with ${who.name}` : 'Choose when the client comes in'} />
          <DateStrip days={days} value={date} today={today} unavailable={dayOff} onChange={(d) => { setDate(d); setTime(null); setEarlier(false) }} />
          {date && <TimeGrid orgId={salon.id} staffId={barber} date={date} duration={svc.duration_min} value={time} onChange={setTime} />}
          {date === today && (
            <View style={{ marginTop: 16, gap: 12 }}>
              <Pressable accessibilityRole="button" onPress={() => setEarlier(!earlier)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: color.inkSecondary, textDecorationLine: 'underline' }}>{earlier ? 'Hide earlier times' : 'Walk-in: earlier today'}</Text>
              </Pressable>
              {earlier && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {walkInTimes(tz).map((t) => {
                    const on = t === time
                    return (
                      <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setTime(t)}
                        style={{ width: '31.7%', minHeight: 52, borderRadius: radius.slot, borderWidth: 1, borderColor: on ? color.ink : color.border, backgroundColor: on ? color.ink : color.surface, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: on ? color.onInk : color.ink, fontVariant: ['tabular-nums'] }}>{amPm(t)}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              )}
            </View>
          )}
          <View style={{ marginTop: 24, gap: 16 }}>
            {date && time && <PrimaryButton title="Continue →" onPress={() => setStep(3)} />}
            <BackButton onPress={() => setStep(params.staff || staff.length === 1 ? 0 : 1)} />
          </View>
        </>}

        {step === 3 && svc && who && date && time && <>
          <StepHeader title="Confirm the booking" sub="Almost done — just the client's details" />
          <SummaryCard rows={[
            { label: 'Specialist', value: who.name }, { label: 'Service', value: svc.name }, { label: 'Price', value: price(svc.price_cents) || '—' }, 'divider',
            { label: 'Date', value: longDate(date) }, { label: 'Time', value: amPm(time), strong: true },
          ]} />
          <View style={{ gap: 16, marginBottom: 20 }}>
            <WebField id="name" label="Client name" required value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" placeholder="John Smith" />
            <WebField id="phone" label="Phone" hint="optional" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" placeholder="555 000 0000"
              error={e164 === null ? 'Enter a US number or one that starts with +' : undefined} />
            <WebField id="email" label="Email" hint="optional — for confirmation" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" placeholder="client@email.com" />
            <SwitchRow label="Send confirmation" hint="By email, and by text if the client agreed to texts before." value={notify} onChange={setNotify} a11y="Send the client a confirmation" />
          </View>
          {!!err && <View style={{ marginBottom: 16 }}><Notice tone="danger" text={err} /></View>}
          <View style={{ gap: 16 }}>
            <PrimaryButton title="Confirm booking →" busy={busy} disabled={!canSave} onPress={save} />
            <BackButton onPress={() => setStep(2)} />
          </View>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
