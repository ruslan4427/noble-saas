import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Text, View } from 'react-native'
import { EMAIL_RE, MIN_PASSWORD, startSignUp } from '@/lib/auth'
import { PRIVACY_URL, TERMS_URL } from '@/lib/config'
import { color, font, space } from '@/lib/theme'
import { Button, Field, Notice } from '@/lib/ui'

// Create the owner account (same as the web): name, email, password, then a 6-digit code sent to the email.
export default function SignUp() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const emailOk = EMAIL_RE.test(email.trim())
  const ok = name.trim().length >= 2 && emailOk && password.length >= MIN_PASSWORD

  async function go() {
    if (!ok) return
    setBusy(true); setErr('')
    try {
      const r = await startSignUp(name.trim(), email.trim().toLowerCase(), password)
      if (r === 'already_registered') setErr('This email already has a noblelink account. Please sign in.')
      else router.push('/code')
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(5) }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: space(2) }}>
          <Text style={[font.title, { color: color.ink }]}>Create your account</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Then set up your salon and share your booking link.</Text>
        </View>
        <Field id="name" label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={80} />
        <Field id="email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
          error={email.length > 3 && !emailOk ? 'Enter a valid email.' : undefined} />
        <Field id="password" label={`Password (at least ${MIN_PASSWORD} characters)`} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Continue" onPress={go} busy={busy} disabled={!ok} />
        <Text style={[font.small, { color: color.inkMuted }]}>
          By continuing you agree to the <Text style={{ color: color.olive, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(TERMS_URL)}>Terms</Text> and the <Text style={{ color: color.olive, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
