import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PrimaryButton } from '@core/booking-flow'
import { MANAGE_TOKEN_RE, type ManageView } from '@shared/manage-view'
import { ManageBanner, ManageBooking, ManageNotice } from '@/components/manage-booking'
import { api, ApiError } from '@/lib/api'
import { color } from '@/lib/theme'

type State = 'loading' | 'ready' | 'gone' | 'limited'

// A "Manage booking" link from an SMS or email (/b/<token>) opened in the app: the web page in the app. The token
// is the only key (the same /api/manage/<token> as the web), so it works signed out too; the app never shows the
// client's phone or email here.
export default function ManageLink() {
  const { token } = useLocalSearchParams<{ token: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scroll = useRef<{ scrollToEnd: (o: { animated: boolean }) => void } | null>(null)
  const [view, setView] = useState<ManageView | null>(null)
  const [state, setState] = useState<State>('loading')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'cancelled' | 'moved' | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!MANAGE_TOKEN_RE.test(String(token))) { setState('gone'); return }
    try { setView(await api.manage(String(token))); setState('ready') } catch (e) {
      setState(e instanceof ApiError && e.status === 429 ? 'limited' : 'gone')
    }
  }, [token])
  useEffect(() => { void load() }, [load])

  async function act(body: { action: 'cancel' } | { action: 'reschedule'; date: string; time: string }, then: 'cancelled' | 'moved'): Promise<boolean | 'taken'> {
    setBusy(true); setError(''); setDone(null)
    try {
      const v = await api.manageAct(String(token), body)
      if (v && 'salon' in v) setView(v)
      setDone(then); return true
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (code === 'SLOT_OCCUPIED') { setError('That time was just taken. Please pick another.'); return 'taken' }
      if (code === 'TOO_LATE' || code === 'NOT_ACTIVE') void load()
      setError(code === 'NETWORK' ? 'No connection. Please try again.' : (e as Error).message || 'Something went wrong. Please try again.')
      return false
    } finally { setBusy(false) }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Your booking' }} />
      <ScrollView ref={scroll as never} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32 + insets.bottom }}>
        {state === 'loading' && <View accessibilityLabel="Loading" style={{ height: 256, borderRadius: 12, backgroundColor: color.surfaceMuted }} />}
        {state === 'limited' && <ManageNotice title="Too many attempts" text="Please wait a few minutes and open the link again." />}
        {state === 'gone' && <ManageNotice title="This link has expired" text="Booking links work until the end of the visit day. For changes, contact the salon." />}
        {state === 'ready' && view && <>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: color.ink, marginBottom: 16 }}>{view.salon.name}</Text>
          <ManageBooking onReveal={() => scroll.current?.scrollToEnd({ animated: true })} view={view} busy={busy}
            onCancel={async () => (await act({ action: 'cancel' }, 'cancelled')) === true}
            onMove={(date, time) => act({ action: 'reschedule', date, time }, 'moved')}
            banner={<>
              {done === 'cancelled' && <ManageBanner tone="ok" text="Your booking is cancelled. The salon has been told." />}
              {done === 'moved' && <ManageBanner tone="ok" text="Done. Your booking has a new time." />}
              {!!error && <ManageBanner tone="err" text={error} />}
            </>}
            footer={done === 'cancelled' ? <View style={{ marginTop: 16 }}><PrimaryButton title="Book another time" onPress={() => router.push({ pathname: '/salon/[slug]', params: { slug: view.salon.slug } })} /></View> : null} />
        </>}
      </ScrollView>
    </>
  )
}
