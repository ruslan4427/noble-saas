import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { staffAvatarPath } from '@shared/avatars'
import { ApiError } from '@core/http'
import { api } from '@/lib/api'
import { removeStaff, updateStaff } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'
import { color, font, space, layout } from '@/lib/theme'
import { Button, Card, Field, Notice } from '@/lib/ui'
import { Avatar, AvatarPicker } from '@/components/avatar'
import { NavRow } from '@/components/rows'
import { ListRow, PageHeader, SmallButton } from '@/components/web-list'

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
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.row, paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        {!!err && <Notice tone="danger" text={err} />}
        <PageHeader title="Staff" action={form ? undefined : { label: '+ Add staff', onPress: () => setForm({ name: '', role: '' }) }} />
        {form && (
          <Card style={{ gap: space(3) }}>
            {form.id && (
              <AvatarPicker name={form.name} url={staff.find((x) => x.id === form.id)?.avatar_url} path={staffAvatarPath(form.id!)}
                onChange={async (url) => { await updateStaff(salon.id, form.id!, { avatar_url: url }); await reload() }} />
            )}
            <Field id="b-name" label="Name" placeholder="Marco" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" maxLength={60} />
            <Field id="b-role" label="Role (optional)" placeholder="Senior barber" value={form.role} onChangeText={(v) => setForm({ ...form, role: v })} maxLength={60} />
            {!form.id && <Text style={[font.small, { color: color.inkMuted }]}>You can add a photo after saving.</Text>}
            <Button title={form.id ? 'Save' : 'Add staff'} busy={busy} disabled={busy || form.name.trim().length < 2} onPress={save} />
            <Button title="Cancel" tone="quiet" onPress={() => setForm(null)} />
          </Card>
        )}
        {!staff.length && !form && <Notice text="Add yourself and everyone who takes clients. Each barber gets the salon’s hours; change them per barber." />}
        {staff.map((s) => (
          <ListRow key={s.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: space(3) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
              <Avatar name={s.name} url={s.avatar_url} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>{s.name}</Text>
                {!!s.role && <Text style={{ fontSize: 13, color: color.inkMuted }}>{s.role}</Text>}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space(2) }}>
              <View style={{ flex: 1 }}><SmallButton title="Schedule" a11y={`${s.name}: schedule`} onPress={() => router.push({ pathname: '/salon/hours', params: { staff: s.id } })} /></View>
              <View style={{ flex: 1 }}><SmallButton title="Edit" a11y={`Edit ${s.name}`} onPress={() => setForm({ id: s.id, name: s.name, role: s.role ?? '' })} /></View>
              <View style={{ flex: 1 }}><SmallButton title="Remove" a11y={`Remove ${s.name}`} onPress={() => remove(s.id, s.name)} /></View>
            </View>
          </ListRow>
        ))}
        <View style={{ height: space(2) }} />
        <NavRow title="Time off" detail="Breaks, days off, vacations (Calendar → Blocks on the web)" onPress={() => router.push('/time-off')} />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
