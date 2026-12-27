import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Share, Text } from 'react-native'
import { slugError, TIMEZONES } from '@shared/salon-setup'
import { updateSalon } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'
import { bookingLink, bookingLinkText } from '@/lib/salon'
import { color, font, space } from '@/lib/theme'
import { Button, Card, Field, Label, Notice } from '@/lib/ui'
import { AvatarPicker } from '@/components/avatar'
import { NavRow } from '@/components/rows'

// Settings tab: salon details, the booking link, AI and Our work, clients, account.
export default function Settings() {
  const router = useRouter()
  const { salon, reload } = useSalon()
  const [edit, setEdit] = useState(false)
  const [f, setF] = useState({ name: '', slug: '', phone: '', address: '', owner_name: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (salon) setF({ name: salon.name, slug: salon.slug, phone: salon.phone ?? '', address: salon.address ?? '', owner_name: salon.owner_name ?? '' })
  }, [salon])

  if (!salon) return null
  const link = bookingLink(salon.slug)
  const slugErr = f.slug !== salon.slug ? slugError(f.slug) : null

  async function save() {
    if (!salon || f.name.trim().length < 2 || slugErr) return
    setBusy(true); setErr('')
    try {
      await updateSalon(salon.id, { name: f.name.trim(), slug: f.slug, phone: f.phone.trim() || null, address: f.address.trim() || null, owner_name: f.owner_name.trim() || null })
      await reload(); setEdit(false); setSaved(true)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3), paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: space(2) }}>
          <Label>Booking link</Label>
          <Text style={[font.body, { color: color.ink }]} selectable>{bookingLinkText(salon.slug)}</Text>
          <Button title="Share link" tone="secondary" onPress={() => Share.share({ message: link, url: link })} />
          <Button title="Show QR code" tone="secondary" onPress={() => router.push('/qr')} />
        </Card>
        <NavRow title="AI consultant and Our work" detail="Haircut previews for clients, your photos" onPress={() => router.push('/salon/ai')} />
        <NavRow title="Clients" detail="Everyone who booked, with visits" onPress={() => router.push('/clients')} />
        <NavRow title="Account" detail="Subscription, notifications, sign out, delete" onPress={() => router.push('/account')} />
        {saved && !edit && <Notice tone="ok" text="Saved." />}
        {!edit ? (
          <Card style={{ gap: space(2) }}>
            <Label>Details</Label>
            <Text style={[font.h2, { color: color.ink }]}>{salon.name}</Text>
            <AvatarPicker name={salon.owner_name || salon.name} url={salon.owner_avatar_url} path={`managers/${salon.id}`}
              onChange={async (url) => { await updateSalon(salon.id, { owner_avatar_url: url }); await reload() }} />
            <Text style={[font.body, { color: color.inkSecondary }]}>{[salon.phone, salon.address].filter(Boolean).join(' · ') || 'No phone or address yet'}</Text>
            <Text style={[font.small, { color: color.inkMuted }]}>{TIMEZONES.find((t) => t.id === salon.timezone)?.label ?? salon.timezone}</Text>
            <Button title="Edit details" tone="secondary" onPress={() => { setEdit(true); setSaved(false) }} />
          </Card>
        ) : (
          <Card style={{ gap: space(3) }}>
            <Field id="name" label="Salon name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={60} />
            <Field id="slug" label="Booking link" value={f.slug} autoCapitalize="none" autoCorrect={false} maxLength={32}
              onChangeText={(v) => setF({ ...f, slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '') })} error={slugErr ?? undefined} />
            {f.slug !== salon.slug && !slugErr && <Text style={[font.small, { color: color.inkMuted }]}>The old link stops working. Update it in your Instagram bio and Google profile.</Text>}
            <Field id="phone" label="Salon phone" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={30} />
            <Field id="address" label="Address" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} textContentType="fullStreetAddress" maxLength={200} />
            <Field id="owner" label="Your name" value={f.owner_name} onChangeText={(v) => setF({ ...f, owner_name: v })} maxLength={60} />
            {!!err && <Notice tone="danger" text={err} />}
            <Button title="Save" busy={busy} disabled={busy || f.name.trim().length < 2 || !!slugErr} onPress={save} />
            <Button title="Cancel" tone="quiet" onPress={() => setEdit(false)} />
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
