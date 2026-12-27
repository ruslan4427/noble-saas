import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { staffAvatarPath } from '@shared/avatars'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import { removeStaff, updateStaff } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'
import { color, font, space } from '@/lib/theme'
import { Button, Card, Field, Notice } from '@/lib/ui'
import { Avatar, AvatarPicker } from '@/components/avatar'
import { NavRow } from '@/components/rows'

// Staff tab: barbers (add with the plan limit checked on the server, rename, remove, photo), each barber's hours,
// and time off for the whole salon.
export default function Staff() {
  const router = useRouter()
  const { salon, staff, reload } = useSalon()
  const [form, setForm] = useState<{ id?: string; name: string; role: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!salon) return null

  async function save() {
    if (!form || !salon || form.name.trim().length < 2) return
    setBusy(true); setErr('')
    try {
      if (form.id) await updateStaff(salon.id, form.id, { name: form.name.trim(), role: form.role.trim() })
      else await api.addStaff({ org_id: salon.id, name: form.name.trim(), role: form.role.trim() })
      await reload(); setForm(null)
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 403 ? 'Your plan’s barber limit is reached. Upgrade on noblelink.app to add more.' : (e as Error).message)
    } finally { setBusy(false) }
  }
  function remove(id: string, name: string) {
    Alert.alert(`Remove ${name}?`, 'Clients won’t be able to book them. Existing bookings stay.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { try { await removeStaff(salon!.id, id); await reload(); setForm(null) } catch (e) { setErr((e as Error).message) } } },
    ])
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3), paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        {!!err && <Notice tone="danger" text={err} />}
        <NavRow title="Time off" detail="Breaks, days off, vacations" onPress={() => router.push('/time-off')} />
        {form ? (
          <Card style={{ gap: space(3) }}>
            {form.id && (
              <AvatarPicker name={form.name} url={staff.find((x) => x.id === form.id)?.avatar_url} path={staffAvatarPath(form.id!)}
                onChange={async (url) => { await updateStaff(salon.id, form.id!, { avatar_url: url }); await reload() }} />
            )}
            <Field id="b-name" label="Name" placeholder="Marco" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" maxLength={60} />
            <Field id="b-role" label="Role (optional)" placeholder="Senior barber" value={form.role} onChangeText={(v) => setForm({ ...form, role: v })} maxLength={60} />
            {!form.id && <Text style={[font.small, { color: color.inkMuted }]}>You can add a photo after saving.</Text>}
            <Button title={form.id ? 'Save' : 'Add barber'} busy={busy} disabled={busy || form.name.trim().length < 2} onPress={save} />
            {form.id && <Button title="Remove barber" tone="danger" onPress={() => remove(form.id!, form.name)} />}
            <Button title="Cancel" tone="quiet" onPress={() => setForm(null)} />
          </Card>
        ) : (
          <Button title="Add barber" onPress={() => setForm({ name: '', role: '' })} />
        )}
        {!staff.length && !form && <Notice text="Add yourself and everyone who takes clients. Each barber gets the salon’s hours; change them per barber." />}
        {staff.map((s) => (
          <Card key={s.id} style={{ gap: space(2), padding: space(4) }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${s.name}${s.role ? `, ${s.role}` : ''}. Hours and breaks`}
              onPress={() => router.push({ pathname: '/salon/hours', params: { staff: s.id } })}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 56 }, pressed && { opacity: 0.7 }]}>
              <Avatar name={s.name} url={s.avatar_url} size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{s.name}</Text>
                <Text style={[font.small, { color: color.inkSecondary }]}>{[s.role, 'Hours and breaks'].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={[font.h2, { color: color.inkMuted }]}>›</Text>
            </Pressable>
            <Button title="Edit name, role or photo" tone="quiet" onPress={() => setForm({ id: s.id, name: s.name, role: s.role ?? '' })} />
          </Card>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
