import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BackButton, PrimaryButton } from '@core/booking-flow'
import type { ClientBooking } from '@shared/client-api'
import { ManageBanner, ManageBooking } from '@/components/manage-booking'
import { api, ApiError } from '@/lib/api'
import { color } from '@/lib/theme'

const BOOKED = 'You’re booked! The salon has your booking; the reminder comes 2 hours before.'

// One of the client's bookings (My bookings, a push, right after booking): the web's manage page (cancel, move to
// another free time with the same barber and service) through the client API; the server applies the salon's
// rules. Below it: Book again (the same service and barber).
export default function BookingScreen() {
  const { id, booked } = useLocalSearchParams<{ id: string; booked?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scroll = useRef<{ scrollToEnd: (o: { animated: boolean }) => void } | null>(null)
  const [b, setB] = useState<ClientBooking | null>(null)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<string | null>(booked ? BOOKED : null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setB(await api.booking(String(id))); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [id])
  useEffect(() => { void load() }, [load])

  async function act(a: Parameters<typeof api.act>[1], msg: string): Promise<boolean | 'taken'> {
    setBusy(true); setErr(''); setDone(null)
    try { setB(await api.act(String(id), a)); setDone(msg); return true } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (code === 'SLOT_OCCUPIED') { setErr('That time was just taken. Please pick another.'); return 'taken' }
      if (code === 'TOO_LATE' || code === 'NOT_ACTIVE') void load()
      setErr(code === 'NETWORK' ? 'No connection. Please try again.' : (e as Error).message || 'Something went wrong. Please try again.')
      return false
    } finally { setBusy(false) }
  }

  if (!b) return <View style={{ padding: 16 }}>{!!err && <ManageBanner tone="err" text={err} />}</View>
  const again = () => router.push({ pathname: '/salon/[slug]', params: { slug: b.salon.slug, service: b.service, staff: b.master_id } })
  const upcoming = b.active && !b.started

  return (
    <>
      <Stack.Screen options={{ title: b.salon.name }} />
      <ScrollView ref={scroll as never} style={{ backgroundColor: color.bg }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 + insets.bottom }}>
        <ManageBooking onReveal={() => scroll.current?.scrollToEnd({ animated: true })} view={b} busy={busy}
          onCancel={async () => (await act({ action: 'cancel' }, 'Your booking is cancelled. The salon has been told.')) === true}
          onMove={(date, time) => act({ action: 'reschedule', date, time }, 'Done. Your booking has a new time.')}
          banner={<>
            {!!done && <ManageBanner tone="ok" text={done} />}
            {!!err && <ManageBanner tone="err" text={err} />}
          </>}
          footer={<View style={{ marginTop: 16 }}>{upcoming ? <BackButton title="Book again" onPress={again} /> : <PrimaryButton title={b.status === 'cancelled' ? 'Book another time' : 'Book again'} onPress={again} />}</View>} />
      </ScrollView>
    </>
  )
}
