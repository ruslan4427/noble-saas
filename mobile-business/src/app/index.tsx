import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Linking, RefreshControl, ScrollView, Text } from 'react-native'
import { api } from '@/lib/api'
import { API_BASE } from '@/lib/config'
import { enablePush, forgetPush, pushIsOn } from '@/lib/push'
import { loadOwnSalon, type OwnSalon } from '@/lib/salon'
import { useSession } from '@/lib/session'
import { supabase } from '@/lib/supabase'
import { color, font, space } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'

// Stage 2a home: who is signed in and which salon. The calendar (2b) and salon setup (2c) replace it.
export default function Home() {
  const { session } = useSession()
  const [salon, setSalon] = useState<OwnSalon | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [push, setPush] = useState<'unknown' | 'available' | 'on' | 'off'>('unknown')
  const [pushMsg, setPushMsg] = useState('')

  const load = useCallback(async () => {
    if (!session) return
    try { setSalon(await loadOwnSalon(session.user.id)); setErr('') } catch (e) { setErr((e as Error).message) }
    // Push needs the server side (spec 007 SQL); until then the card stays hidden.
    const available = await api.me().then((m) => m.push_available).catch(() => false)
    setPush(!available ? 'off' : (await pushIsOn()) ? 'on' : 'available')
  }, [session])
  useFocusEffect(useCallback(() => { void load() }, [load]))

  const link = salon ? `${API_BASE.replace(/^https?:\/\//, '')}/${salon.slug}` : ''
  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false) }} />}>
      {!!err && <Notice tone="danger" text={err} />}
      {salon && (
        <Card style={{ gap: space(2) }}>
          <Label>Your salon</Label>
          <Text style={[font.h2, { color: color.ink }]}>{salon.name}</Text>
          <Text style={[font.body, { color: color.inkSecondary }]} selectable>{link}</Text>
        </Card>
      )}
      {salon === null && (
        <Card style={{ gap: space(3) }}>
          <Text style={[font.h2, { color: color.ink }]}>Set up your salon</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Salon setup in the app is coming next. For now, you can create it on noblelink.app with the same account.</Text>
          <Button title="Open noblelink.app" tone="secondary" onPress={() => Linking.openURL(`${API_BASE}/onboarding`)} />
        </Card>
      )}
      {salon && push === 'available' && (
        <Card style={{ gap: space(3) }}>
          <Text style={[font.h2, { color: color.ink }]}>Know the moment someone books</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Get a notification for every new booking, cancellation and time change. You can turn it off any time.</Text>
          {!!pushMsg && <Notice text={pushMsg} />}
          <Button title="Turn on notifications" onPress={async () => {
            try {
              const r = await enablePush()
              if (r === 'on') setPush('on')
              else setPushMsg(r === 'denied' ? 'Notifications are off for Noble. Turn them on in your phone’s Settings.' : 'Notifications are not available on this device.')
            } catch (e) { setPushMsg((e as Error).message) }
          }} />
        </Card>
      )}
      {salon && push === 'on' && <Notice tone="ok" text="Notifications are on for new bookings and changes." />}
      <Text style={[font.small, { color: color.inkMuted }]}>Signed in as {session?.user.email}</Text>
      <Button title="Sign out" tone="quiet" onPress={async () => { await forgetPush(); await supabase.auth.signOut() }} />
    </ScrollView>
  )
}
