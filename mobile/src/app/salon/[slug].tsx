import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BackButton, CheckRow, FavoriteButton, DateStrip, MailNote, PrimaryButton, ServiceOption, StaffOption, StepHeader, Stepper, SummaryBar, SummaryCard, TimeGrid, WebField } from '@core/booking-flow'
import { SMS_CONSENT_TEXT, type ClientMe, type ClientSalon } from '@shared/client-api'
import { AiLookEntry } from '@/components/ai-look-entry'
import { salonAccent } from '@/components/salon-home'
import { Notice } from '@/components/ui'
import { attachAiLook, useAiLook } from '@/lib/ai-look'
import { api, ApiError } from '@/lib/api'
import { amPm, displayPhone, nextDays, price, todayIn } from '@/lib/format'
import { color, space, TOUCH } from '@/lib/theme'

type Step = 0 | 1 | 2 | 3 // Service, Barber, Time, Confirm: the salon page's steps

const shortDate = (d: string, month: 'short' | 'long') =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...(month === 'long' ? { weekday: 'short' as const } : {}), day: 'numeric', month, timeZone: 'UTC' })

// Booking in the client app, drawn like the salon page (/salon/<slug>) with the mobile-core components the business
// app uses: service → barber → date and time → confirm. Same server rules as the web (POST /api/bookings); the
// account gives the phone. "Book again" opens it with ?service=<name>&staff=<id>, so the client only picks a time.
export default function Salon() {
  const { slug, service: svcName, staff: staffParam } = useLocalSearchParams<{ slug: string; service?: string; staff?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [salon, setSalon] = useState<ClientSalon | null>(null)
  const [me, setMe] = useState<ClientMe | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [step, setStep] = useState<Step>(0)
  const [serviceId, setServiceId] = useState<string | null>(null)
  const [staffId, setStaffId] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [sms, setSms] = useState(false)
  const [busy, setBusy] = useState(false)
  const ai = useAiLook(slug ? String(slug) : undefined)
  const scroll = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all([api.salon(String(slug)), api.me()]).then(([s, m]) => {
      if (!alive) return
      setSalon(s); setMe(m); setName(m.name ?? ''); setEmail(m.email ?? '')
      setDay(todayIn(s.timezone))
      const svc = svcName ? s.services.find((x) => x.name === svcName) : undefined
      const stf = staffParam ? s.staff.find((x) => x.id === staffParam) : undefined
      if (svc) setServiceId(svc.id)
      if (stf) setStaffId(stf.id)
      if (svc && (stf || s.staff.length === 1)) { if (!stf) setStaffId(s.staff[0].id); setStep(2) }
      else if (svc) setStep(1)
    }).catch((e) => alive && setErr((e as Error).message))
    return () => { alive = false }
  }, [slug, svcName, staffParam])

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }) }, [step])

  const service = salon?.services.find((s) => s.id === serviceId) ?? null
  const barber = salon?.staff.find((s) => s.id === staffId) ?? null
  const today = salon ? todayIn(salon.timezone) : ''
  const days = useMemo(() => (today ? nextDays(14, today) : []), [today])
  const oneBarber = salon?.staff.length === 1

  const toggleFav = useCallback(async (staff: string | null) => {
    if (!salon) return
    const on = staff ? salon.favorite_staff.includes(staff) : salon.favorite
    setSalon({ ...salon, favorite: staff ? salon.favorite : !on, favorite_staff: staff ? (on ? salon.favorite_staff.filter((x) => x !== staff) : [...salon.favorite_staff, staff]) : salon.favorite_staff })
    try { await (on ? api.removeFavorite(salon.id, staff) : api.addFavorite(salon.id, staff)) } catch { setErr('Could not save the favorite. Please try again.') }
  }, [salon])

  async function book() {
    if (!salon || !service || !barber || !day || !time || !me) return
    if (name.trim().length < 2) { setErr('Please fill in all required fields'); return }
    setBusy(true); setErr(null)
    try {
      if (name.trim() !== (me.name ?? '')) await api.updateMe({ name: name.trim() }).catch(() => {})
      const r = await api.book({ org_id: salon.id, master_id: barber.id, service_id: service.id, date: day, time, client_name: name.trim(), client_phone: me.phone, client_email: email.trim() || me.email, sms_consent: sms })
      // Spec 003: the chosen AI look goes with the booking (share consent only; best effort, as on the web).
      void attachAiLook(ai.choice, r.id)
      ai.setChoice(null)
      router.replace({ pathname: '/booking/[id]', params: { id: r.id, booked: '1' } })
    } catch (e) {
      const taken = e instanceof ApiError && e.code === 'SLOT_OCCUPIED'
      setErr(taken ? 'This slot was just taken. Please choose another time.' : (e as Error).message || 'Something went wrong. Please try again.')
      if (taken) { setTime(null); setStep(2) }
    } finally { setBusy(false) }
  }

  if (!salon) return <View style={{ padding: space(4) }}>{err && <Notice tone="danger" text={err} />}</View>

  const when = day && time ? `${shortDate(day, 'short')} at ${amPm(time)}` : undefined

  return (
    <>
      <Stack.Screen options={{ title: salon.name,
        // The salon as a favourite: a native star bar button on iOS (as the gear and ✕), FavoriteButton on Android.
        ...(Platform.OS === 'ios'
          ? { unstable_headerRightItems: () => [{ type: 'button' as const, label: salon.favorite ? 'Remove salon from favorites' : 'Add salon to favorites', accessibilityLabel: salon.favorite ? 'Remove salon from favorites' : 'Add salon to favorites',
              icon: { type: 'sfSymbol' as const, name: (salon.favorite ? 'star.fill' : 'star') as never }, tintColor: salon.favorite ? color.olive : color.ink, onPress: () => void toggleFav(null) }] }
          : { headerRight: () => <FavoriteButton on={salon.favorite} name="salon" onPress={() => void toggleFav(null)} /> }),
      }} />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView ref={scroll as never} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: space(8) + insets.bottom }} keyboardShouldPersistTaps="handled">
          <Stepper current={step} />
          <SummaryBar service={service?.name} priceText={service ? price(service.price_cents) : undefined} barber={step >= 2 ? barber?.name : undefined} when={when} />

          {step === 0 && <>
            <StepHeader title="Choose a service" sub="What can we do for you today?" />
            <AiLookEntry slug={salon.slug} name={salon.name} brand={salon.brand_color} accent={salonAccent(salon.brand_color)} gapBelow={16} />
            <View style={{ gap: 8 }}>
              {salon.services.map((s) => (
                <ServiceOption key={s.id} name={s.name} minutes={s.duration_min} priceText={price(s.price_cents) || '—'}
                  onPress={() => { setServiceId(s.id); setTime(null); if (oneBarber) { setStaffId(salon.staff[0].id); setStep(2) } else if (barber) setStep(2); else setStep(1) }} />
              ))}
              {!salon.services.length && <Notice text="No services added yet. The salon owner will add information soon." />}
            </View>
          </>}

          {step === 1 && <>
            <StepHeader title="Choose a specialist" sub="Pick who you'd like to work with" />
            <View style={{ gap: 8 }}>
              {salon.staff.map((m) => (
                <StaffOption key={m.id} name={m.name} role={m.role} avatarUrl={m.avatar_url} onPress={() => { setStaffId(m.id); setTime(null); setStep(2) }}
                  accessory={<FavoriteButton on={salon.favorite_staff.includes(m.id)} name={m.name} onPress={() => toggleFav(m.id)} />} />
              ))}
            </View>
            <View style={{ marginTop: 20 }}><BackButton onPress={() => setStep(0)} /></View>
          </>}

          {step === 2 && service && barber && <>
            <StepHeader title="Pick a date & time" sub={`with ${barber.name}`} />
            <DateStrip days={days} value={day} today={today} onChange={(d) => { setDay(d); setTime(null) }} />
            {day && <TimeGrid orgId={salon.id} staffId={barber.id} date={day} duration={service.duration_min} value={time} onChange={setTime} />}
            {!!err && <View style={{ marginTop: 16 }}><Notice tone="danger" text={err} /></View>}
            <View style={{ marginTop: 24, gap: 16 }}>
              {day && time && <PrimaryButton title="Continue →" onPress={() => { setErr(null); setStep(3) }} />}
              <BackButton onPress={() => setStep(oneBarber ? 0 : 1)} />
            </View>
          </>}

          {step === 3 && service && barber && day && time && <>
            <StepHeader title="Confirm your booking" sub="Almost done — just a few details" />
            <SummaryCard rows={[
              { label: 'Specialist', value: barber.name }, { label: 'Service', value: service.name }, { label: 'Price', value: price(service.price_cents) || '—' }, 'divider',
              { label: 'Date', value: shortDate(day, 'long') }, { label: 'Time', value: amPm(time), strong: true },
            ]} />
            <View style={{ gap: 16, marginBottom: 20 }}>
              <WebField id="name" label="Your name" required value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" autoComplete="name" placeholder="John Smith" maxLength={80} />
              <WebField id="phone" label="Phone" hint="from your account" value={me ? displayPhone(me.phone) : ''} editable={false} />
              <WebField id="email" label="Email" hint="optional — for confirmation" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" autoComplete="email" placeholder="your@email.com" />
              <CheckRow label={SMS_CONSENT_TEXT} value={sms} onChange={setSms} />
              <MailNote text="You will receive a confirmation by email and SMS reminder before your appointment." />
            </View>
            {!!err && <View style={{ marginBottom: 16 }}><Notice tone="danger" text={err} /></View>}
            <View style={{ gap: 16 }}>
              <PrimaryButton title={busy ? 'Booking…' : 'Confirm booking →'} busy={busy} onPress={book} />
              <BackButton onPress={() => setStep(2)} />
            </View>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  )
}
