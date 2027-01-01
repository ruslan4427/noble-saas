import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { EMAIL_RE, sendReset } from '@/lib/auth'
import { color, font, space } from '@/lib/theme'
import { Button, Field, Notice } from '@/lib/ui'

// The reset link opens noblelink.app, where the new password is set (the same flow as the web).
export default function Reset() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  return (
    <ScrollView contentContainerStyle={{ padding: space(5), gap: space(5) }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: space(2) }}>
        <Text style={[font.title, { color: color.ink }]}>Reset your password</Text>
        <Text style={[font.body, { color: color.inkSecondary }]}>We will email you a link. Set a new password there, then sign in here.</Text>
      </View>
      <Field id="email" label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      {sent && <Notice tone="ok" text="If this email has a noblelink account, the link is on its way." />}
      <Button title="Send link" busy={busy} disabled={!EMAIL_RE.test(email.trim())} onPress={async () => { setBusy(true); await sendReset(email); setBusy(false); setSent(true) }} />
    </ScrollView>
  )
}
