import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Text, View } from 'react-native'
import { AI_OWNER_TERMS_VERSION } from '@shared/ai-terms'
import { CATEGORIES, defaultTimezone, slugError, slugify, TIMEZONES } from '@shared/salon-setup'
import { api } from '@/lib/api'
import { API_BASE } from '@/lib/config'
import { createSalon } from '@/lib/data'
import { bookingLinkText } from '@/lib/salon'
import { useSalon } from '@/lib/salon-context'
import { useSession } from '@/lib/session'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Field, Label, Notice } from '@/lib/ui'
import { Chips, TimeStepper } from '@/components/pickers'

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Create the salon from the phone: the same fields and rules as the web onboarding. Services and barbers next.
export default function Setup() {
  const router = useRouter()
  const { session } = useSession()
  const { reload } = useSalon()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [category, setCategory] = useState<string | null>(null)
  const [tz, setTz] = useState(defaultTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone))
  const [owner, setOwner] = useState('')
  const [open, setOpen] = useState(9 * 60)
  const [close, setClose] = useState(19 * 60)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const link = slugTouched ? slug : slugify(name, 24)
  const linkErr = link ? slugError(link) : null
  const ready = name.trim().length >= 2 && !!link && !linkErr && !!category && owner.trim().length >= 2 && close > open

  async function launch() {
    if (!ready || !session) return
    setBusy(true); setErr('')
    try {
      const orgId = await createSalon(session.user.id, { name: name.trim(), slug: link, timezone: tz, category: category!, owner_name: owner.trim(), work_start: hhmm(open), work_end: hhmm(close) })
      // spec 003 A2: the consultant is on for new salons; the terms were accepted on this screen (best effort, as the web)
      await api.aiOwner({ org_id: orgId, enabled: true, accept_terms_version: AI_OWNER_TERMS_VERSION }).catch(() => {})
      await reload()
      router.replace('/')
    } catch (e) { setErr((e as Error).message); setBusy(false) }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Field id="name" label="Salon name" placeholder="Noble Barbershop" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60} />
        <Field id="slug" label="Your booking link" value={link} autoCapitalize="none" autoCorrect={false} maxLength={32}
          onChangeText={(v) => { setSlugTouched(true); setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, '')) }}
          error={link && linkErr ? linkErr : undefined} />
        {!!link && !linkErr && <Text style={[font.small, { color: color.inkMuted, marginTop: -space(2) }]}>{bookingLinkText(link)}</Text>}
        <Label>Category</Label>
        <Chips items={CATEGORIES.map((c) => ({ id: c, label: c }))} value={category} onChange={setCategory} />
        <Label>Time zone</Label>
        <Chips items={TIMEZONES.map((t) => ({ id: t.id, label: t.label }))} value={tz} onChange={setTz} />
        <Field id="owner" label="Your name" placeholder="John Smith" value={owner} onChangeText={setOwner} autoCapitalize="words" textContentType="name" maxLength={60} />
        <Label>Opening hours</Label>
        <View style={{ flexDirection: 'row', gap: space(3) }}>
          <TimeStepper label="Opens" value={open} onChange={(m) => { setOpen(m); if (close <= m) setClose(m + 60) }} step={30} min={5 * 60} max={22 * 60} />
          <TimeStepper label="Closes" value={close} onChange={setClose} step={30} min={6 * 60} max={23 * 60 + 30} />
        </View>
        <Text style={[font.small, { color: color.inkMuted }]}>Each barber’s hours can be changed later. Your 14-day free trial starts now.</Text>
        <Text style={[font.small, { color: color.inkSecondary }]}>
          By launching your salon you agree to our{' '}
          <Text style={{ textDecorationLine: 'underline', color: color.ink }} onPress={() => Linking.openURL(`${API_BASE}/legal/terms`)}>Terms</Text>
          , including the AI hairstyle consultant terms. The consultant is on for your clients; you can turn it off in Settings.
        </Text>
        {!!err && <Notice tone="danger" text={err} />}
        <Button title="Launch my salon" busy={busy} disabled={!ready || busy} onPress={launch} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
