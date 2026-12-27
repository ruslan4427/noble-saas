import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { DURATIONS, priceToCents } from '@shared/salon-setup'
import { removeService, saveService, type Service } from '@/lib/data'
import { price } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Card, Field, Label, Notice } from '@/lib/ui'
import { Chips } from '@/components/pickers'
import { ListRow, PageHeader, SmallButton } from '@/components/web-list'

// Services: name, price, length. Removing switches a service off; old bookings keep their details.
export default function Services() {
  const { salon, services, reload } = useSalon()
  const [form, setForm] = useState<{ id?: string; name: string; price: string; duration: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!salon) return null

  const cents = form ? priceToCents(form.price) : null
  async function save() {
    if (!form || !salon || form.name.trim().length < 2 || cents === null) return
    setBusy(true); setErr('')
    try { await saveService(salon.id, { id: form.id, name: form.name.trim(), price_cents: cents, duration_min: Number(form.duration) }); await reload(); setForm(null) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  function remove(s: Service) {
    Alert.alert(`Remove ${s.name}?`, 'Clients won’t see it any more. Existing bookings stay.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { try { await removeService(salon!.id, s.id); await reload(); setForm(null) } catch (e) { setErr((e as Error).message) } } },
    ])
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.row, paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        {!!err && <Notice tone="danger" text={err} />}
        <PageHeader title="Services" action={form ? undefined : { label: '+ Add service', onPress: () => setForm({ name: '', price: '', duration: '30' }) }} />
        {form && (
          <Card style={{ gap: space(3) }}>
            <Field id="svc-name" label="Service" placeholder="Haircut" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} maxLength={60} />
            <Field id="svc-price" label="Price, $" placeholder="35" value={form.price} onChangeText={(v) => setForm({ ...form, price: v })} keyboardType="decimal-pad"
              error={form.price && cents === null ? 'Enter a price like 35 or 35.50' : undefined} />
            <Label>Length</Label>
            <Chips items={DURATIONS.map((d) => ({ id: String(d), label: d < 60 ? `${d} min` : `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60} min` : ''}` }))} value={form.duration} onChange={(v) => setForm({ ...form, duration: v })} />
            <Button title="Save service" busy={busy} disabled={busy || form.name.trim().length < 2 || cents === null} onPress={save} />
            <Button title="Cancel" tone="quiet" onPress={() => setForm(null)} />
          </Card>
        )}
        {!services.length && !form && <Notice text="No services yet. Add what clients can book, with price and length." />}
        {services.map((s) => (
          <ListRow key={s.id}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>{s.name}</Text>
              <Text style={{ fontSize: 13, color: color.inkMuted }}>{s.duration_min} min</Text>
            </View>
            <Text style={[font.num, { fontSize: 16, fontWeight: '600', color: color.olive }]}>{price(s.price_cents) || 'Free'}</Text>
            <SmallButton title="Edit" a11y={`Edit ${s.name}`} onPress={() => setForm({ id: s.id, name: s.name, price: String(s.price_cents / 100), duration: String(s.duration_min) })} />
            <SmallButton title="Remove" a11y={`Remove ${s.name}`} onPress={() => remove(s)} />
          </ListRow>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
