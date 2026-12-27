import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { DAYS, defaultWeek, weekError, type DayHours } from '@shared/salon-setup'
import { loadWeek, saveWeek } from '@/lib/data'
import { amPm } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, layout, radius, space } from '@/lib/theme'
import { Button, Card, Label, Notice } from '@/lib/ui'
import { LoadError } from '@/components/actions'
import { NativeSwitch, SwitchRow } from '@/components/switch-row'
import { TimeField } from '@/components/time-field'
import { useUnsavedGuard } from '@/lib/unsaved'

const ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first, as on the web
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
type Hours = Pick<DayHours, 'work_start' | 'work_end' | 'break_start' | 'break_end'>

/** "9:00 AM – 7:05 PM · break 1:00 PM – 2:00 PM" or "Day off". */
function daySummary(d: DayHours): string {
  if (d.is_day_off) return 'Day off'
  const main = `${amPm(d.work_start)} – ${amPm(d.work_end)}`
  return d.break_start && d.break_end ? `${main} · break ${amPm(d.break_start)} – ${amPm(d.break_end)}` : main
}

// One barber's week, like the web's Staff → Schedule: each day is one line (Working switch and its hours); tap a
// day to change Start, End and Break with the phone's time picker. "Same hours every working day" sets them all at
// once. Nothing is written until "Save hours".
export default function HoursScreen() {
  const { staff: staffId } = useLocalSearchParams<{ staff: string }>()
  const insets = useSafeAreaInsets()
  const { salon, staff } = useSalon()
  const [week, setWeek] = useState<DayHours[] | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [same, setSame] = useState<Hours | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const barber = staff.find((s) => s.id === staffId)

  const load = () => {
    if (!staffId) return
    setLoadErr('')
    loadWeek(staffId)
      .then((w) => setWeek(w ?? defaultWeek(salon?.work_start?.slice(0, 5) || '09:00', salon?.work_end?.slice(0, 5) || '18:00')))
      .catch(() => setLoadErr('Could not load the hours. Please try again.'))
  }
  useEffect(load, [staffId, salon]) // eslint-disable-line react-hooks/exhaustive-deps
  // nothing is written until Save hours; leaving with changes asks first
  useUnsavedGuard(dirty || !!same, () => { setDirty(false); setSame(null) })

  if (loadErr) return <View style={{ padding: space(4) }}><LoadError text={loadErr} onRetry={load} /></View>
  if (!salon || !staffId || !week) return <Text style={[font.small, { color: color.inkMuted, padding: space(4) }]}>Loading…</Text>

  const change = (next: DayHours[]) => { setWeek(next); setDirty(true); setSaved(false); setErr('') }
  const set = (dow: number, f: Partial<DayHours>) => change(week.map((d) => (d.day_of_week === dow ? { ...d, ...f } : d)))
  const firstWorking = week.find((d) => d.day_of_week === 1 && !d.is_day_off) ?? week.find((d) => !d.is_day_off) ?? week[1]

  async function save() {
    const e = weekError(week!)
    if (e) { setErr(e); return }
    setBusy(true); setErr('')
    try { await saveWeek(salon!.id, staffId!, week!); setDirty(false); setSaved(true) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.row, paddingBottom: space(8) + insets.bottom }}>
      <Stack.Screen options={{ title: barber ? `${barber.name}: hours` : 'Hours' }} />

      <Card style={{ gap: layout.row }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>Same hours every working day</Text>
            <Text style={[font.small, { color: color.inkSecondary }]}>Set them once for all the days switched on below.</Text>
          </View>
          {!same && <Button title="Set" tone="secondary" style={{ paddingHorizontal: space(4) }}
            onPress={() => setSame({ work_start: firstWorking.work_start, work_end: firstWorking.work_end, break_start: firstWorking.break_start, break_end: firstWorking.break_end })} />}
        </View>
        {same && <>
          <HoursFields h={same} onChange={(f) => setSame({ ...same, ...f })} />
          <Button title="Apply to all working days" onPress={() => { change(week.map((d) => (d.is_day_off ? d : { ...d, ...same }))); setSame(null) }} />
          <Button title="Cancel" tone="quiet" onPress={() => setSame(null)} />
        </>}
      </Card>

      <View style={{ height: space(1) }} />
      <Label>Week</Label>
      {ORDER.map((dow) => {
        const d = week.find((x) => x.day_of_week === dow)!
        const expanded = open === dow && !d.is_day_off
        return (
          <View key={dow} style={{ backgroundColor: color.surface, borderWidth: 1, borderColor: expanded ? color.ink : color.border, borderRadius: radius.card }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: layout.card, minHeight: 60 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${DAYS[dow]}, ${daySummary(d)}`} accessibilityHint={d.is_day_off ? undefined : 'Change the hours'}
                disabled={d.is_day_off} onPress={() => setOpen(expanded ? null : dow)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) }}>
                <Text style={[font.body, { fontWeight: '600', color: color.ink, width: 40 }]}>{SHORT[dow]}</Text>
                <Text style={[font.small, font.num, { color: d.is_day_off ? color.inkMuted : color.inkSecondary, flex: 1 }]}>{daySummary(d)}</Text>
                {!d.is_day_off && <Text style={[font.h2, { color: color.inkMuted }]}>{expanded ? '⌃' : '›'}</Text>}
              </Pressable>
              <NativeSwitch value={!d.is_day_off} onChange={(on) => { set(dow, { is_day_off: !on }); if (!on && open === dow) setOpen(null) }} a11y={`${DAYS[dow]} working`} />
            </View>
            {expanded && (
              <View style={{ paddingHorizontal: layout.card, paddingBottom: layout.card, gap: layout.row }}>
                <HoursFields h={d} onChange={(f) => set(dow, f)} />
              </View>
            )}
          </View>
        )
      })}

      {!!err && <Notice tone="danger" text={err} />}
      {saved && !dirty && <Notice tone="ok" text="Saved. Clients see the new hours right away." />}
      {dirty && <Text style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>You have unsaved changes.</Text>}
      <Button title="Save hours" busy={busy} disabled={busy || !dirty} onPress={save} />
    </ScrollView>
  )
}

/** Start, End and an optional Break: the web's labels. */
function HoursFields({ h, onChange }: { h: Hours; onChange: (f: Partial<Hours>) => void }) {
  const hasBreak = !!(h.break_start && h.break_end)
  return (
    <View style={{ gap: layout.row }}>
      <TimeField label="Start" value={h.work_start} onChange={(v) => onChange({ work_start: v })} />
      <TimeField label="End" value={h.work_end} onChange={(v) => onChange({ work_end: v })} />
      <SwitchRow label="Break" muted value={hasBreak} onChange={(on) => onChange(on ? { break_start: '13:00', break_end: '14:00' } : { break_start: null, break_end: null })} />
      {hasBreak && <>
        <TimeField label="Break start" value={h.break_start!} onChange={(v) => onChange({ break_start: v })} />
        <TimeField label="Break end" value={h.break_end!} onChange={(v) => onChange({ break_end: v })} />
      </>}
    </View>
  )
}
