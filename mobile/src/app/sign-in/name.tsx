import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { Button, Notice } from '@/components/ui'
import { api } from '@/lib/api'
import { color, font, radius, space, TOUCH } from '@/lib/theme'
import { afterSignIn } from '@/lib/pending-link'

// Step 3 (first sign-in only): the name the salon sees on your bookings made in the app.
export default function Name() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function save() {
    setBusy(true); setErr('')
    try { await api.updateMe({ name: name.trim() }); router.replace(afterSignIn() as never) } catch { setErr('Could not save. Please try again.') } finally { setBusy(false) }
  }
  return (
    <View style={s.wrap}>
      <Text style={[font.title, { color: color.ink }]}>What is your name?</Text>
      <Text style={[font.body, { color: color.inkSecondary }]}>Salons see it on bookings you make in the app.</Text>
      <TextInput accessibilityLabel="Your name" value={name} onChangeText={setName} autoFocus textContentType="name" autoComplete="name" maxLength={80} style={[font.body, s.input]} returnKeyType="done" onSubmitEditing={save} />
      {!!err && <Notice tone="danger" text={err} />}
      <Button title="Continue" onPress={save} busy={busy} disabled={!name.trim()} />
      <Button title="Skip for now" tone="quiet" onPress={() => router.replace(afterSignIn() as never)} />
    </View>
  )
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: space(5), gap: space(4) },
  input: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, minHeight: TOUCH, paddingHorizontal: space(4), color: color.ink },
})
