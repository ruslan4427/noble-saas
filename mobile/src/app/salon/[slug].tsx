import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { SMS_CONSENT_TEXT, type ClientMe, type ClientSalon } from '@shared/client-api'
import { Button, Card, Label, Notice } from '@/components/ui'
import { api, ApiError } from '@/lib/api'
import { amPm, displayPhone, longDate, nextDays, price, todayIn } from '@/lib/format'
import { color, font, radius, space, TOUCH } from '@/lib/theme'

type Step = 'service' | 'barber' | 'time' | 'confirm'

// A salon in the app: pick service → barber → time → confirm. "Book again" opens it with ?service=<name>&staff=<id>
// so the client only picks a time. Same server rules as the web (POST /api/bookings).
export default function Salon() {
  const { slug, service: svcName, staff: staffParam } = useLocalSearchParams<{ slug: string; service?: string; staff?: string }>()
  const router = useRouter()
  const [salon, setSalon] = useState<ClientSalon | null>(null)
  const [me, setMe] = useState<ClientMe | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [step, setStep] = useState<Step>('service')
  const [serviceId, setServiceId] = useState<string | null>(null)
  const [staffId, setStaffId] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [slots, setSlots] = useState<string[] | null>(null)
  const [name, setName] = useState('')
  const [sms, setSms] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([api.salon(String(slug)), api.me()]).then(([s, m]) => {
      if (!alive) return
      setSalon(s); setMe(m); setName(m.name ?? '')
      const svc = svcName ? s.services.find((x) => x.name === svcName) : undefined
      const stf = staffParam ? s.staff.find((x) => x.id === staffParam) : undefined
      if (svc) setServiceId(svc.id)
      if (stf) setStaffId(stf.id)
      if (svc && (stf || s.staff.length === 1)) { if (!stf) setStaffId(s.staff[0].id); setStep('time') }
      else if (svc) setStep('barber')
    }).catch((e) => alive && setErr((e as Error).message))
    return () => { alive = false }
  }, [slug, svcName, staffParam])

  const service = salon?.services.find((s) => s.id === serviceId) ?? null
  const barber = salon?.staff.find((s) => s.id === staffId) ?? null
  const days = useMemo(() => (salon ? nextDays(14, todayIn(salon.timezone)) : []), [salon])

  useEffect(() => {
    if (step !== 'time' || !salon || !service || !barber) return
    const d = day ?? days[0]
    if (!day) setDay(d)
    let alive = true
    setSlots(null); setTime(null)
    api.availability({ date: d, staff_id: barber.id, org_id: salon.id, duration: service.duration_min })
      .then((r) => alive && setSlots(r.slots.filter((x) => x.available).map((x) => x.time)))
      .catch(() => alive && setSlots([]))
    return () => { alive = false }
  }, [step, day, salon, service, barber, days])

  const toggleFav = useCallback(async (staff: string | null) => {
    if (!salon) return
    const on = staff ? salon.favorite_staff.includes(staff) : salon.favorite
    setSalon({ ...salon, favorite: staff ? salon.favorite : !on, favorite_staff: staff ? (on ? salon.favorite_staff.filter((x) => x !== staff) : [...salon.favorite_staff, staff]) : salon.favorite_staff })
    try { await (on ? api.removeFavorite(salon.id, staff) : api.addFavorite(salon.id, staff)) } catch { setErr('Could not save the favorite. Please try again.') }
  }, [salon])

  async function book() {
    if (!salon || !service || !barber || !day || !time || !me) return
    setBusy(true); setErr(null)
    try {
      if (name.trim() && name.trim() !== me.name) await api.updateMe({ name: name.trim() }).catch(() => {})
      const r = await api.book({ org_id: salon.id, master_id: barber.id, service_id: service.id, date: day, time, client_name: name.trim(), client_phone: me.phone, client_email: me.email, sms_consent: sms })
      router.replace({ pathname: '/booking/[id]', params: { id: r.id, booked: '1' } })
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'SLOT_OCCUPIED' ? 'That time was just taken. Please pick another.' : (e as Error).message)
      if (e instanceof ApiError && e.code === 'SLOT_OCCUPIED') { setStep('time'); setDay(day) }
    } finally { setBusy(false) }
  }

  if (!salon) return <View style={{ padding: space(4) }}>{err && <Notice tone="danger" text={err} />}</View>

  return (
    <>
      <Stack.Screen options={{ title: salon.name, headerRight: () => (
        <Pressable accessibilityRole="button" accessibilityLabel={salon.favorite ? 'Remove salon from favorites' : 'Add salon to favorites'} onPress={() => toggleFav(null)} hitSlop={8}
          style={{ minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Text style={{ fontSize: 24, color: salon.favorite ? color.olive : color.inkMuted }}>{salon.favorite ? '★' : '☆'}</Text>
        </Pressable>
      ) }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }} keyboardShouldPersistTaps="handled">
        {err && <Notice tone="danger" text={err} />}
        {(salon.address || salon.phone) && (
          <Text style={[font.small, { color: color.inkSecondary }]}>{[salon.address, salon.phone && displayPhone(salon.phone)].filter(Boolean).join(' · ')}</Text>
        )}

        {step === 'service' && (
          <View style={{ gap: space(2) }}>
            <Label>Service</Label>
            {salon.services.map((s) => (
              <Choice key={s.id} title={s.name} sub={`${s.duration_min} min`} right={price(s.price_cents)} onPress={() => { setServiceId(s.id); if (salon.staff.length === 1) { setStaffId(salon.staff[0].id); setStep('time') } else setStep('barber') }} />
            ))}
            {!salon.services.length && <Notice text="This salon has no services online yet." />}
          </View>
        )}

        {step === 'barber' && (
          <View style={{ gap: space(2) }}>
            <Label>Barber</Label>
            {salon.staff.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                <View style={{ flex: 1 }}><Choice title={m.name} sub={m.role ?? undefined} onPress={() => { setStaffId(m.id); setStep('time') }} /></View>
                <Pressable accessibilityRole="button" accessibilityLabel={salon.favorite_staff.includes(m.id) ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`} onPress={() => toggleFav(m.id)}
                  style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 22, color: salon.favorite_staff.includes(m.id) ? color.olive : color.inkMuted }}>{salon.favorite_staff.includes(m.id) ? '★' : '☆'}</Text>
                </Pressable>
              </View>
            ))}
            <Button title="Back" tone="secondary" onPress={() => setStep('service')} />
          </View>
        )}

        {step === 'time' && service && barber && (
          <Card style={{ gap: space(3) }}>
            <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>{service.name} · {barber.name}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
              {days.map((d) => {
                const on = d === day, dt = new Date(`${d}T12:00:00Z`)
                return (
                  <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={longDate(d)} onPress={() => setDay(d)} style={[s.day, on && s.on]}>
                    <Text style={[font.small, { color: on ? color.onInk : color.inkMuted }]}>{dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</Text>
                    <Text style={[font.h2, font.num, { color: on ? color.onInk : color.ink }]}>{dt.getUTCDate()}</Text>
                  </Pressable>
                )
              })}
            </ScrollView>
            {slots === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading times…</Text>
              : !slots.length ? <Notice text="No free times this day. Try another day." />
              : <View style={s.grid}>{slots.map((t) => (
                  <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: t === time }} onPress={() => setTime(t)} style={[s.slot, t === time && s.on]}>
                    <Text style={[font.body, font.num, { fontWeight: '600', color: t === time ? color.onInk : color.ink }]}>{amPm(t)}</Text>
                  </Pressable>))}</View>}
            <Button title="Continue" disabled={!time} onPress={() => setStep('confirm')} />
            <Button title="Back" tone="secondary" onPress={() => setStep(salon.staff.length === 1 ? 'service' : 'barber')} />
          </Card>
        )}

        {step === 'confirm' && service && barber && day && time && (
          <Card style={{ gap: space(3) }}>
            <Label>Confirm</Label>
            <Text style={[font.h2, { color: color.ink }]}>{longDate(day)}, {amPm(time)}</Text>
            <Text style={[font.body, { color: color.inkSecondary }]}>{service.name} with {barber.name}{service.price_cents ? ` · ${price(service.price_cents)}` : ''}</Text>
            <Text nativeID="nameLabel" style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>Your name</Text>
            <TextInput accessibilityLabelledBy="nameLabel" value={name} onChangeText={setName} maxLength={80} textContentType="name" style={[font.body, s.input]} />
            <Text style={[font.small, { color: color.inkMuted }]}>Phone: {me ? displayPhone(me.phone) : ''}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
              <Switch value={sms} onValueChange={setSms} accessibilityLabel={SMS_CONSENT_TEXT} />
              <Text style={[font.small, { flex: 1, color: color.inkSecondary }]}>{SMS_CONSENT_TEXT}</Text>
            </View>
            <Button title="Confirm booking" busy={busy} disabled={name.trim().length < 2} onPress={book} />
            <Button title="Back" tone="secondary" onPress={() => setStep('time')} />
          </Card>
        )}
      </ScrollView>
    </>
  )
}

function Choice({ title, sub, right, onPress }: { title: string; sub?: string; right?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, sub, right].filter(Boolean).join(', ')} onPress={onPress}
      style={({ pressed }) => [s.choice, pressed && { backgroundColor: color.surfaceMuted }]}>
      <View style={{ flex: 1 }}>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>{title}</Text>
        {!!sub && <Text style={[font.small, { color: color.inkMuted }]}>{sub}</Text>}
      </View>
      {!!right && <Text style={[font.body, font.num, { color: color.ink, fontWeight: '600' }]}>{right}</Text>}
    </Pressable>
  )
}

const s = StyleSheet.create({
  choice: { flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: space(4), minHeight: 64 },
  day: { width: 60, minHeight: 64, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: color.ink, borderColor: color.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  slot: { width: '31%', minHeight: TOUCH, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, minHeight: TOUCH, paddingHorizontal: space(4), color: color.ink },
})
