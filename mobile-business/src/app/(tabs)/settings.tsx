import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ownerAvatarPath } from '@shared/avatars'
import { billingLine } from '@shared/billing-status'
import { CANCEL_WINDOW_OPTIONS, salonSettingsUpdate, settingsSlug, type SalonSettingsForm } from '@shared/salon-settings'
import { loadCancelWindow, saveSalonSettings, updateSalon } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'
import { color, font, radius, space, TOUCH, layout } from '@/lib/theme'
import { Button, Card, Field, Label, Notice } from '@/lib/ui'
import { SalonLoading } from '@/components/actions'
import { AvatarPicker } from '@/components/avatar'
import { Chips } from '@/components/pickers'
import { NavRow } from '@/components/rows'
import { TimeField } from '@/components/time-field'

const hm = (t: string | null | undefined, d: string) => (t || d).slice(0, 5)

// Settings tab: the web's /dashboard → Settings, the same sections in the same order (Salon, Working hours, Client
// changes when the salon has them, Manager profile, Social media, Save, Subscription) and the same save rules
// (shared/salon-settings.ts). Below them, what only the app has: AI and Our work, Clients, Account.
export default function Settings() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { salon, error: salonErr, reload } = useSalon()
  const [f, setF] = useState<SalonSettingsForm | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!salon) return
    const form: SalonSettingsForm = {
      name: salon.name, slug: salon.slug, phone: salon.phone ?? '', address: salon.address ?? '',
      owner_name: salon.owner_name ?? '', owner_avatar_url: salon.owner_avatar_url,
      instagram: salon.instagram ?? '', facebook: salon.facebook ?? '', tiktok: salon.tiktok ?? '',
      work_start: hm(salon.work_start, '09:00'), work_end: hm(salon.work_end, '18:00'), cancel_window_hours: null,
    }
    setF(form)
    void loadCancelWindow(salon.id).then((w) => setF((cur) => (cur ? { ...cur, cancel_window_hours: w } : cur)))
  }, [salon])

  if (!salon || !f) return <SalonLoading error={salonErr} onRetry={() => void reload()} />
  const set = (p: Partial<SalonSettingsForm>) => { setF({ ...f, ...p }); setSaved(false); setErr('') }

  async function save() {
    if (!salon || !f) return
    const r = salonSettingsUpdate(f)
    if (!r.ok) { setErr(r.error === 'name_required' ? 'Enter the salon name.' : 'This URL is already taken.'); return }
    setBusy(true); setErr('')
    try {
      const hoursChanged = r.update.work_start !== hm(salon.work_start, '09:00') || r.update.work_end !== hm(salon.work_end, '18:00')
      await saveSalonSettings(salon.id, r.update, hoursChanged)
      await reload(); setSaved(true)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  const billing = billingLine(salon.sub_status, salon.trial_ends_at)
  const slugChanged = settingsSlug(f.slug) !== salon.slug

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(8) + insets.bottom }} keyboardShouldPersistTaps="handled">

        <Section title="Salon">
          <Field id="s-name" label="Salon name" value={f.name} maxLength={60} onChangeText={(v) => set({ name: v, slug: settingsSlug(v) })} />
          <View style={{ gap: space(2) }}>
            <Text nativeID="s-slug" style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>Booking URL</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: TOUCH, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, backgroundColor: color.surface, overflow: 'hidden' }}>
              <Text style={[font.small, { color: color.inkMuted, paddingHorizontal: space(3), borderRightWidth: 1, borderRightColor: color.border, alignSelf: 'stretch', textAlignVertical: 'center', lineHeight: TOUCH - 2 }]}>noblelink.app/salon/</Text>
              <TextInput accessibilityLabelledBy="s-slug" value={f.slug} autoCapitalize="none" autoCorrect={false} maxLength={32}
                onChangeText={(v) => set({ slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-') })}
                style={[font.body, { flex: 1, minHeight: TOUCH, paddingHorizontal: space(3), color: color.ink }]} />
            </View>
            <Text style={[font.small, { color: slugChanged ? color.danger : color.inkMuted }]}>Changing this will break existing links shared with clients.</Text>
          </View>
          <Field id="s-phone" label="Phone" value={f.phone} placeholder="+1 (555) 000-0000" keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={30} onChangeText={(v) => set({ phone: v })} />
          <Field id="s-address" label="Address" value={f.address} placeholder="123 Main St, City" textContentType="fullStreetAddress" maxLength={200} onChangeText={(v) => set({ address: v })} />
        </Section>

        <Section title="Working hours" sub="Sets the booking window for all staff. Changes apply to existing schedules.">
          <TimeField label="Opens at" value={f.work_start} onChange={(v) => set({ work_start: v })} />
          <TimeField label="Closes at" value={f.work_end} onChange={(v) => set({ work_end: v })} />
        </Section>

        {f.cancel_window_hours !== null && (
          <Section title="Client changes" sub="Clients get a Manage booking link in their confirmation and reminder. They can cancel or pick another time themselves until the visit starts. Set hours only if you want changes to close earlier; after that, they are asked to call you.">
            <Chips items={[...new Set([...CANCEL_WINDOW_OPTIONS, f.cancel_window_hours])].sort((a, b) => a - b).map((h) => ({ id: String(h), label: h === 0 ? 'Until the visit starts' : `${h} h before` }))}
              value={String(f.cancel_window_hours)} onChange={(v) => set({ cancel_window_hours: Number(v) })} />
          </Section>
        )}

        <Section title="Manager profile">
          <AvatarPicker name={f.owner_name || salon.name} url={f.owner_avatar_url} path={ownerAvatarPath(salon.id)}
            onChange={async (url) => { await updateSalon(salon.id, { owner_avatar_url: url }); set({ owner_avatar_url: url }) }} />
          <Field id="s-owner" label="Your name" value={f.owner_name} placeholder="John Smith" maxLength={60} onChangeText={(v) => set({ owner_name: v })} />
        </Section>

        <Section title="Social media" sub="Links appear on your booking page so clients can follow you.">
          <Field id="s-ig" label="Instagram" value={f.instagram} placeholder="https://instagram.com/yoursalon" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={(v) => set({ instagram: v })} />
          <Field id="s-fb" label="Facebook" value={f.facebook} placeholder="https://facebook.com/yoursalon" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={(v) => set({ facebook: v })} />
          <Field id="s-tt" label="TikTok" value={f.tiktok} placeholder="https://tiktok.com/@yoursalon" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={(v) => set({ tiktok: v })} />
        </Section>

        {!!err && <Notice tone="danger" text={err} />}
        {saved && <Notice tone="ok" text="Settings saved." />}
        <Button title="Save settings" busy={busy} disabled={busy || !f.name.trim() || !f.slug.trim()} onPress={save} />

        <Section title="Subscription">
          <Text style={[font.body, { color: color.inkSecondary }]}>Plan: <Text style={{ color: color.ink, textTransform: 'capitalize' }}>{salon.plan_id ?? '—'}</Text> · Status: <Text style={{ color: color.ink }}>{billing.text}</Text></Text>
          <Text style={[font.small, { color: color.inkMuted }]}>Your subscription is managed on the Noble website.</Text>
        </Section>

        <Label>In the app</Label>
        <NavRow title="AI consultant and Our work" detail="Haircut previews for clients, your photos" onPress={() => router.push('/salon/ai')} />
        <NavRow title="Clients" detail="Everyone who booked, with visits" onPress={() => router.push('/clients')} />
        <NavRow title="Account" detail="Notifications, sign out, delete account" onPress={() => router.push('/account')} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ gap: space(1) }}>
        <Text style={[font.label, { color: color.inkSecondary, textTransform: 'uppercase' }]}>{title}</Text>
        {!!sub && <Text style={[font.small, { color: color.inkMuted }]}>{sub}</Text>}
      </View>
      {children}
    </Card>
  )
}
