import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Linking, RefreshControl, ScrollView, Text } from 'react-native'
import { API_BASE } from '@/lib/config'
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

  const load = useCallback(async () => {
    if (!session) return
    try { setSalon(await loadOwnSalon(session.user.id)); setErr('') } catch (e) { setErr((e as Error).message) }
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
      <Text style={[font.small, { color: color.inkMuted }]}>Signed in as {session?.user.email}</Text>
      <Button title="Sign out" tone="quiet" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  )
}
