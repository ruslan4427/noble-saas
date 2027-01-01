import { Link, Stack } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { signIn, EMAIL_RE } from '@/lib/auth'
import { supabaseConfigured } from '@/lib/supabase'
import { color, font, space } from '@/lib/theme'
import { Button, Field, Notice } from '@/lib/ui'

// The same account as noblelink.app: email and password.
export default function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ok = EMAIL_RE.test(email.trim()) && password.length > 0

  async function go() {
    if (!ok) return
    setBusy(true); setErr('')
    try { await signIn(email, password) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space(5), gap: space(5) }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: space(2) }}>
          <Text style={[font.title, { color: color.ink }]}>Your salon, in your pocket</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>Sign in with your noblelink account, the same one you use on noblelink.app.</Text>
        </View>
        {!supabaseConfigured && <Notice tone="danger" text="This build is not configured yet." />}
        <Field id="email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" returnKeyType="next" />
        <Field id="password" label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={go} />
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Sign in" onPress={go} busy={busy} disabled={!ok || !supabaseConfigured} />
        <Link href="/reset" asChild><Button title="Forgot password?" tone="quiet" /></Link>
        <View style={{ height: 1, backgroundColor: color.border }} />
        <Text style={[font.body, { color: color.inkSecondary, textAlign: 'center' }]}>New to noblelink?</Text>
        <Link href="/sign-up" asChild><Button title="Create an account" tone="secondary" /></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
