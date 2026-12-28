import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, Notice } from '@/components/ui'
import { PRIVACY_URL, TERMS_URL } from '@/lib/config'
import { useLinkedSalons } from '@/lib/linked-salons'
import { supabase, supabaseConfigured, toE164US } from '@/lib/supabase'
import { color, font, radius, space, TOUCH } from '@/lib/theme'

// Step 1: phone number. One SMS code; no password, no social login.
export default function Phone() {
  const router = useRouter()
  const { current } = useLinkedSalons()
  const [raw, setRaw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const phone = toE164US(raw)

  async function send() {
    if (!phone) return
    setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithOtp({ phone })
    setBusy(false)
    if (error) { setErr(/rate|many/i.test(error.message) ? 'Too many codes. Please wait a few minutes.' : 'Could not send the code. Please try again.'); return }
    router.push({ pathname: '/sign-in/code', params: { phone } })
  }

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.wrap}>
        <View style={{ gap: space(2) }}>
          <Text style={[font.title, { color: color.ink }]}>{current ? current.name : 'Your bookings, in one place'}</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>{current ? 'Sign in with the phone number you book with. We will text you a code.' : 'Sign in with the phone number you use to book. We will text you a code.'}</Text>
        </View>
        {!supabaseConfigured && <Notice tone="danger" text="This build is not configured yet." />}
        <View style={{ gap: space(2) }}>
          <Text nativeID="phoneLabel" style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>Mobile number (US or Canada)</Text>
          <View style={s.row}>
            <Text style={[font.body, s.prefix]}>+1</Text>
            <TextInput accessibilityLabelledBy="phoneLabel" value={raw} onChangeText={setRaw} placeholder="(303) 555-0123" placeholderTextColor={color.inkMuted}
              keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" autoFocus style={[font.body, s.input]} returnKeyType="done" onSubmitEditing={send} />
          </View>
          {!!raw && !phone && raw.replace(/\D/g, '').length >= 10 && <Text style={[font.small, { color: color.danger }]}>Enter a US or Canada number.</Text>}
        </View>
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Send code" onPress={send} busy={busy} disabled={!phone || !supabaseConfigured} />
        <Text style={[font.small, { color: color.inkMuted }]}>
          By continuing you agree to the <Text style={s.link} onPress={() => Linking.openURL(TERMS_URL)}>Terms</Text> and the <Text style={s.link} onPress={() => Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>. Message and data rates may apply.
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: space(5), gap: space(6), justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, minHeight: TOUCH },
  prefix: { paddingLeft: space(4), color: color.inkSecondary },
  input: { flex: 1, paddingHorizontal: space(3), minHeight: TOUCH, color: color.ink },
  link: { color: color.olive, textDecorationLine: 'underline' },
})
