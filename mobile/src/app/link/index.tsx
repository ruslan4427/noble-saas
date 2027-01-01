import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { normalizeSalonCode, parseSalonInput, type ResolvedSalon } from '@shared/salon-code'
import { Button, Card, Field, Notice } from '@/components/ui'
import { openLinkedSalon } from '@/lib/after-link'
import { api, ApiError } from '@/lib/api'
import { useLinkedSalons } from '@/lib/linked-salons'
import { useSession } from '@/lib/session'
import { color, font, radius, space, TOUCH } from '@/lib/theme'

const NOT_FOUND = 'No barbershop with this code or link. Check it with your barbershop.'

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'NOT_FOUND' || e.code === 'INVALID_DATA') return NOT_FOUND
    if (e.code === 'TOO_MANY') return 'Too many tries. Please wait a few minutes.'
    if (e.code === 'UNAVAILABLE') return 'The noblelink app is not available yet. You can still book on your barbershop’s page.'
  }
  return (e as Error).message || 'Something went wrong. Please try again.'
}

// Spec 006 stage B · "Find your barbershop": the first screen without a linked salon, and "Add another salon".
// Three ways in: the QR at the barbershop, a pasted salon link (system paste button, no paste prompt), the salon code.
export default function LinkSalon() {
  const router = useRouter()
  const { q } = useLocalSearchParams<{ q?: string }>()
  const { session } = useSession()
  const { salons, link } = useLinkedSalons()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [found, setFound] = useState<ResolvedSalon | null>(null)

  async function find(input: string) {
    setErr(''); setFound(null)
    if (!parseSalonInput(input).length) { setErr(NOT_FOUND); return }
    setBusy(true)
    try { setFound(await api.resolve(input.trim())) } catch (e) { setErr(message(e)) } finally { setBusy(false) }
  }

  // From the scanner (or a deep link to /link?q=…).
  useEffect(() => { if (q) void find(q) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  async function pasteFallback() {
    try { const t = await Clipboard.getStringAsync(); if (t) void find(t); else setErr('The clipboard is empty. Copy the salon link first.') } catch { setErr('Could not read the clipboard.') }
  }

  function confirm() {
    if (!found) return
    link(found)
    openLinkedSalon(router, found.slug, !!session)
  }

  if (found) {
    return (
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}>
        <Text style={[font.title, { color: color.ink }]}>Is this your barbershop?</Text>
        <Card style={{ gap: space(1) }}>
          <Text style={[font.h2, { color: color.ink }]}>{found.name}</Text>
          {!!found.address && <Text style={[font.body, { color: color.inkSecondary }]}>{found.address}</Text>}
        </Card>
        <Button title="Yes, open it" onPress={confirm} />
        <Button title="No, try again" tone="secondary" onPress={() => { setFound(null); router.setParams({ q: undefined }) }} />
      </ScrollView>
      </SafeAreaView>
    )
  }

  const codeOk = !!normalizeSalonCode(code) || parseSalonInput(code).length > 0
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space(4), gap: space(4) }}>
        <View style={{ gap: space(2) }}>
          <Text style={[font.title, { color: color.ink }]}>{salons.length ? 'Add a barbershop' : 'Find your barbershop'}</Text>
          <Text style={[font.body, { color: color.inkSecondary }]}>noblelink opens the barbershop you book with. Use its QR code, its link or its salon code.</Text>
        </View>
        {!!err && <Notice tone="danger" text={err} />}

        <Card style={{ gap: space(3) }}>
          <View style={{ gap: space(1) }}>
            <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Scan the QR code</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>It is at the mirror or the front desk of your barbershop.</Text>
          </View>
          <Button title="Scan QR code" onPress={() => router.push('/link/scan')} disabled={busy} />
        </Card>

        <Card style={{ gap: space(3) }}>
          <View style={{ gap: space(1) }}>
            <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Paste the salon link</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>Tapped “Get the app” on the barbershop’s page? The link is already copied.</Text>
          </View>
          {Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable ? (
            <Clipboard.ClipboardPasteButton acceptedContentTypes={['plain-text']} displayMode="iconAndLabel" cornerStyle="medium"
              backgroundColor={color.surfaceMuted} foregroundColor={color.ink}
              onPress={(d) => { if (d.type === 'text') void find(d.text) }}
              style={{ height: TOUCH, width: '100%' }} />
          ) : (
            <Button title="Paste link" tone="secondary" onPress={pasteFallback} disabled={busy} />
          )}
        </Card>

        <Card style={{ gap: space(3) }}>
          <Field id="salonCode" label="Or enter the salon code" value={code} onChangeText={setCode} placeholder="e.g. CHOP-77"
            autoCapitalize="characters" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => codeOk && find(code)}
            style={{ letterSpacing: 1, borderRadius: radius.control }} />
          <Button title="Find barbershop" tone="secondary" onPress={() => find(code)} busy={busy} disabled={!codeOk} />
        </Card>
        {!!salons.length && <Button title="Cancel" tone="quiet" onPress={() => router.back()} />}
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
