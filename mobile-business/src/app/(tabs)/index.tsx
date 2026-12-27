import { useFocusEffect, useRouter } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native'
import { billingLine } from '@shared/billing-status'
import { loadBookings, useBookingsLive, type Booking } from '@/lib/data'
import { nextDays, shortDate, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { bookingLink, bookingLinkText } from '@/lib/salon'
import { color, font, radius, space, layout } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'
import { FloatingNewBooking, LoadError, SalonLoading } from '@/components/actions'
import { BookingRow } from '@/components/booking-row'

const ACTIVE = ['confirmed', 'pending']
const sharedKey = (orgId: string) => `noble.business.linkShared.${orgId}`

// Overview: the phone version of the web dashboard's Overview tab. What is left to set up, the salon at a glance,
// today's and the next bookings, and the booking link.
export default function Overview() {
  const router = useRouter()
  const { salon, staff, services, tz, error: salonErr, reload: reloadSalon } = useSalon()
  const today = todayIn(tz)
  const [list, setList] = useState<Booking[] | null>(null)
  const [err, setErr] = useState('')
  const [shared, setShared] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    if (!salon) return
    try { setList(await loadBookings(salon.id, today, nextDays(8, today)[7])); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [salon, today])
  useFocusEffect(useCallback(() => { void load() }, [load]))
  useBookingsLive(salon?.id, load)
  useEffect(() => {
    if (salon) void SecureStore.getItemAsync(sharedKey(salon.id)).then((v) => setShared(v === '1')).catch(() => {})
  }, [salon])

  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff])
  if (!salon) return <SalonLoading error={salonErr} onRetry={() => void reloadSalon()} />

  const link = bookingLink(salon.slug)
  const active = (list ?? []).filter((b) => ACTIVE.includes(b.status) || (b.date === today && b.status === 'completed'))
  const todays = active.filter((b) => b.date === today)
  const upcoming = active.filter((b) => b.date > today).slice(0, 5)
  const tomorrow = nextDays(2, today)[1]
  const when = (d: string) => (d === tomorrow ? 'Tomorrow' : shortDate(d).replace(/,.*$/, ''))

  const steps = [
    { id: 'service', done: services.length > 0, label: 'Add your first service', sub: 'e.g. Haircut · 30 min · $25', cta: 'Add service', go: () => router.push('/services') },
    { id: 'staff', done: staff.length > 0, label: 'Add a staff member', sub: 'Let clients choose their barber', cta: 'Add staff', go: () => router.push('/staff') },
    { id: 'link', done: shared, label: 'Share your booking link', sub: 'Share it with your clients', cta: 'Share link', go: () => void shareLink() },
  ]
  const doneCount = steps.filter((s) => s.done).length
  const billing = billingLine(salon.sub_status, salon.trial_ends_at)
  const trialDays = salon.sub_status === 'trialing' && salon.trial_ends_at ? Math.max(0, Math.ceil((Date.parse(salon.trial_ends_at) - Date.now()) / 86_400_000)) : null
  const status = ({ trialing: 'Trial', active: 'Active', past_due: 'Payment due', unpaid: 'Payment due', canceled: 'Canceled' } as Record<string, string>)[salon.sub_status ?? ''] ?? 'No plan'

  async function shareLink() {
    if (!salon) return
    const r = await Share.share({ message: link, url: link }).catch(() => null)
    if (r && r.action !== Share.dismissedAction) {
      await SecureStore.setItemAsync(sharedKey(salon.id), '1').catch(() => {})
      setShared(true)
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(28) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}>
        {!!err && <LoadError text={err} onRetry={() => { setErr(''); void load() }} />}

        {doneCount < steps.length && (
          <Card style={{ gap: space(3) }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <View>
                <Text style={[font.h2, { color: color.ink }]}>Get started</Text>
                <Text style={[font.small, { color: color.inkMuted }]}>{doneCount} of {steps.length} steps completed</Text>
              </View>
              <Text style={[font.small, font.num, { color: color.olive, fontWeight: '600' }]}>{Math.round((doneCount / steps.length) * 100)}%</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: color.surfaceMuted, overflow: 'hidden' }}>
              <View style={{ width: `${(doneCount / steps.length) * 100}%`, height: 6, backgroundColor: color.ink }} />
            </View>
            {steps.map((s, i) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 48 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: s.done ? color.ink : color.borderControl, backgroundColor: s.done ? color.ink : color.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={[font.small, { color: s.done ? color.onInk : color.inkSecondary, fontWeight: '600' }]}>{s.done ? '✓' : i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[font.body, { color: s.done ? color.inkMuted : color.ink, fontWeight: '600', textDecorationLine: s.done ? 'line-through' : 'none' }]}>{s.label}</Text>
                  {!s.done && <Text style={[font.small, { color: color.inkSecondary }]}>{s.sub}</Text>}
                </View>
                {!s.done && <Button title={s.cta} tone="secondary" onPress={s.go} style={{ paddingHorizontal: space(3) }} />}
              </View>
            ))}
          </Card>
        )}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
          <Stat label="Barbers" value={String(staff.length)} onPress={() => router.push('/staff')} />
          <Stat label="Services" value={String(services.length)} onPress={() => router.push('/services')} />
          <Stat label="Status" value={status} onPress={() => router.push('/account')} />
          {trialDays !== null
            ? <Stat label="Trial days left" value={String(trialDays)} onPress={() => router.push('/account')} />
            : <Stat label="Today" value={String(todays.filter((b) => b.status !== 'completed').length)} onPress={() => router.push('/calendar')} />}
        </View>
        {billing.tone === 'danger' && <Notice tone="danger" text={billing.text} />}

        <View style={{ gap: space(2) }}>
          <Label>{`Today${todays.length ? ` · ${todays.length}` : ''}`}</Label>
          {list === null ? (err ? null : <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>)
            : !todays.length ? <Notice text="No bookings today yet." />
            : todays.map((b) => <BookingRow key={b.id} b={b} barber={staff.length > 1 ? names.get(b.master_id) ?? '' : ''} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} />)}
        </View>

        {list !== null && (
          <View style={{ gap: space(2) }}>
            <Label>Upcoming</Label>
            {!upcoming.length ? <Text style={[font.small, { color: color.inkMuted }]}>Nothing booked for the next 7 days.</Text>
              : upcoming.map((b) => <BookingRow key={b.id} b={b} when={when(b.date)} barber={staff.length > 1 ? names.get(b.master_id) ?? '' : ''} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} />)}
            <Button title="Open calendar" tone="quiet" onPress={() => router.push('/calendar')} />
          </View>
        )}

        <Card style={{ gap: space(2) }}>
          <Label>Your booking page</Label>
          <Text style={[font.small, { color: color.inkSecondary }]}>Share this link so clients can book online.</Text>
          <Text style={[font.body, font.num, { color: color.ink, backgroundColor: color.surfaceMuted, borderRadius: radius.control, padding: space(3) }]} selectable>{bookingLinkText(salon.slug)}</Text>
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button title="Share link" onPress={() => void shareLink()} style={{ flex: 1 }} />
            <Button title="QR code" tone="secondary" onPress={() => router.push('/qr')} style={{ flex: 1 }} />
          </View>
        </Card>
      </ScrollView>
      <FloatingNewBooking date={today} />
    </View>
  )
}

function Stat({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress}
      style={({ pressed }) => [{ flexBasis: '47%', flexGrow: 1, minHeight: 84, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(4), gap: space(1) }, pressed && { backgroundColor: color.surfaceMuted }]}>
      <Text style={[font.small, { color: color.inkSecondary }]}>{label}</Text>
      <Text style={[font.h2, font.num, { color: color.ink }]} numberOfLines={1}>{value}</Text>
    </Pressable>
  )
}
