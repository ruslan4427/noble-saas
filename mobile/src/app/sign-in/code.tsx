import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { Button, Notice } from '@/components/ui'
import { api } from '@/lib/api'
import { displayPhone } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { color, font, radius, space, TOUCH } from '@/lib/theme'
import { afterSignIn } from '@/lib/pending-link'

// Step 2: the 6-digit code. After it, the server links bookings made with this (now confirmed) number.
export default function Code() {
  const { phone } = useLocalSearchParams<{ phone: string }>()
  const router = useRouter()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function verify(c = code) {
    if (c.length !== 6 || !phone) return
    setBusy(true); setErr('')
    const { error } = await supabase.auth.verifyOtp({ phone, token: c, type: 'sms' })
    if (error) { setBusy(false); setErr('That code did not work. Check it or send a new one.'); return }
    const me = await api.me().catch(() => null)
    setBusy(false)
    router.replace(me && !me.name ? '/sign-in/name' : (afterSignIn() as never))
  }

  return (
    <View style={s.wrap}>
      <Text style={[font.title, { color: color.ink }]}>Enter the code</Text>
      <Text style={[font.body, { color: color.inkSecondary }]}>We sent it to {displayPhone(String(phone ?? ''))}.</Text>
      <TextInput accessibilityLabel="6-digit code" value={code} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" maxLength={6}
        onChangeText={(v) => { const d = v.replace(/\D/g, ''); setCode(d); if (d.length === 6) void verify(d) }}
        style={[font.title, s.input]} />
      {!!err && <Notice tone="danger" text={err} />}
      <Button title="Continue" onPress={() => verify()} busy={busy} disabled={code.length !== 6} />
      <Button title="Send a new code" tone="quiet" onPress={async () => { setErr(''); const { error } = await supabase.auth.signInWithOtp({ phone: String(phone) }); if (error) setErr('Please wait a minute before asking again.') }} />
    </View>
  )
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: space(5), gap: space(4) },
  input: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, minHeight: TOUCH + 8, textAlign: 'center', letterSpacing: 8, color: color.ink },
})
