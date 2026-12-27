import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { confirmCode, pendingEmail, sendCode } from '@/lib/auth'
import { color, font, space } from '@/lib/theme'
import { Button, Field, Notice } from '@/lib/ui'

export default function Code() {
  const router = useRouter()
  const email = pendingEmail()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  async function verify(c = code) {
    if (!/^\d{6}$/.test(c)) return
    setBusy(true); setErr('')
    try { await confirmCode(c) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  if (!email) {
    return (
      <View style={{ padding: space(5), gap: space(4) }}>
        <Notice text="Please start again." />
        <Button title="Back to sign in" onPress={() => router.replace('/sign-in')} />
      </View>
    )
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(5) }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: space(2) }}>
          <Text style={[font.title, { color: color.ink }]}>Check your email</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>We sent a 6-digit code to {email}.</Text>
        </View>
        <Field id="code" label="Code" value={code} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} autoFocus
          onChangeText={(v) => { const d = v.replace(/\D/g, ''); setCode(d); if (d.length === 6) void verify(d) }} style={[font.h2, font.num, { letterSpacing: 8 }]} />
        {!!err && <Notice tone="danger" text={err} />}
        {!!info && <Notice tone="ok" text={info} />}
        <Button title="Confirm" onPress={() => verify()} busy={busy} disabled={code.length !== 6} />
        <Button title="Send a new code" tone="quiet" onPress={async () => { setErr(''); try { await sendCode(); setInfo('A new code is on its way.') } catch (e) { setErr((e as Error).message) } }} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
