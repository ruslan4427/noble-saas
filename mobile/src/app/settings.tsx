import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, Linking, ScrollView, Text, View } from 'react-native'
import type { ClientMe } from '@shared/client-api'
import { Button, Card, Label, Notice } from '@/components/ui'
import { api } from '@/lib/api'
import { PRIVACY_URL, TERMS_URL } from '@/lib/config'
import { displayPhone } from '@/lib/format'
import { enablePush, forgetPush, pushStatus } from '@/lib/push'
import { supabase } from '@/lib/supabase'
import { color, font, space } from '@/lib/theme'

// Settings: notifications (our explainer, then the system prompt), legal links, sign out, delete account
// (Apple 5.1.1(v) / Google Play: deletion inside the app).
export default function Settings() {
  const router = useRouter()
  const [me, setMe] = useState<ClientMe | null>(null)
  const [push, setPush] = useState<string>('…')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.me().then(setMe).catch(() => {}); pushStatus().then(setPush).catch(() => setPush('undetermined')) }, [])

  async function turnOnPush() {
    const r = await enablePush().catch(() => 'unsupported' as const)
    setPush(r === 'on' ? 'granted' : r)
    setMsg(r === 'on' ? 'Reminders will come as notifications. We stop texting them to you.' : r === 'denied' ? 'Notifications are off in your phone settings. We will keep texting reminders.' : 'Notifications are not available in this build yet. We will keep texting reminders.')
  }
  async function signOut() { await forgetPush(); await supabase.auth.signOut() }
  function del() {
    Alert.alert('Delete your noblelink account?', 'We delete your account, favorites, saved looks and devices. Salons keep the records of your visits. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: async () => {
        setBusy(true)
        try { await forgetPush(); await api.deleteMe(); await supabase.auth.signOut() } catch { setMsg('Could not delete the account. Please try again.') } finally { setBusy(false) }
      } },
    ])
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}>
      {msg && <Notice text={msg} />}
      <Card style={{ gap: space(1) }}>
        <Label>Account</Label>
        <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>{me?.name || 'No name yet'}</Text>
        <Text style={[font.body, { color: color.inkSecondary }]}>{me ? displayPhone(me.phone) : ''}</Text>
      </Card>
      <Card style={{ gap: space(3) }}>
        <Label>Reminders</Label>
        <Text style={[font.body, { color: color.inkSecondary }]}>Get booking confirmations and the reminder 2 hours before your visit as notifications instead of texts.</Text>
        {push === 'granted' ? <Text style={[font.body, { color: color.olive, fontWeight: '600' }]}>Notifications are on</Text> : <Button title="Turn on notifications" onPress={turnOnPush} />}
      </Card>
      <View style={{ gap: space(3) }}>
        <Button title="Your barbershops" tone="secondary" onPress={() => router.push('/salons')} />
        <Button title="Privacy Policy" tone="secondary" onPress={() => Linking.openURL(PRIVACY_URL)} />
        <Button title="Terms" tone="secondary" onPress={() => Linking.openURL(TERMS_URL)} />
        <Button title="Sign out" tone="secondary" onPress={signOut} />
        <Button title="Delete account" tone="danger" onPress={del} busy={busy} />
      </View>
    </ScrollView>
  )
}
