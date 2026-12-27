import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Text } from 'react-native'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import { API_BASE } from '@/lib/config'
import { forgetPush } from '@/lib/push'
import { useSalon } from '@/lib/salon-context'
import { supabase } from '@/lib/supabase'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Card, Field, Notice } from '@/lib/ui'

// Delete the owner account (Apple 5.1.1(v)): what happens, type the salon name, confirm. See src/lib/owner/delete.ts.
export default function DeleteAccount() {
  const { salon } = useSalon()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  const ready = !salon || norm(name) === norm(salon.name)

  async function go() {
    setBusy(true); setErr('')
    try {
      await api.deleteAccount(salon ? name : '')
      await forgetPush().catch(() => {})
      await supabase.auth.signOut()
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        {salon ? (
          <Card style={{ gap: space(2) }}>
            <Text style={[font.h2, { color: color.ink }]}>What happens</Text>
            {[
              'Your subscription is cancelled, so you are not charged again.',
              'Your booking page goes offline and clients can no longer book.',
              'Upcoming bookings are cancelled and those clients get a “cancelled by the salon” message.',
              'You are signed out and can no longer sign in.',
              'After 30 days we delete the salon for good: your login, services, barbers, hours, booking records and photos. Until then you can ask us to restore it.',
            ].map((t) => <Text key={t} style={[font.body, { color: color.inkSecondary }]}>•  {t}</Text>)}
            <Text style={[font.small, { color: color.ink, textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(`${API_BASE}/account/delete#salon-owners`)}>More details</Text>
          </Card>
        ) : <Notice text="Your account has no salon. It is deleted right away." />}
        {salon && <Field id="confirm" label={`Type “${salon.name}” to confirm`} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} />}
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Delete account" tone="danger" busy={busy} disabled={!ready || busy} onPress={go} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
