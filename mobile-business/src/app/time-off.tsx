import { useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { salonToUtcMs, utcToSalon } from '@shared/salon-time'
import { addBlock, addVacation, loadTimeOff, removeTimeOff, type Block, type Vacation } from '@/lib/data'
import { amPm, nextDays, shortDate, todayIn } from '@/lib/format'
import { useSalon } from '@/lib/salon-context'
import { color, font, radius, space, layout } from '@/lib/theme'
import { Button, Card, Field, Label, Notice } from '@/lib/ui'
import { Chips, DayStrip, TimeStepper } from '@/components/pickers'

// Time off: block some hours (lunch, a meeting) or whole days (vacation, salon closed). Online booking skips them;
// existing bookings stay as they are.
export default function TimeOff() {
  const { salon, staff, tz } = useSalon()
  const today = todayIn(tz)
  const days = useMemo(() => nextDays(120, today), [today])
  const [data, setData] = useState<{ blocks: Block[]; vacations: Vacation[] } | null>(null)
  const [err, setErr] = useState('')
  const [adding, setAdding] = useState<'hours' | 'days' | null>(null)
  const [who, setWho] = useState<string>(staff.length === 1 ? staff[0].id : 'all')
  const [date, setDate] = useState(today)
  const [dateTo, setDateTo] = useState(today)
  const [from, setFrom] = useState(12 * 60)
  const [to, setTo] = useState(13 * 60)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!salon) return
    try { setData(await loadTimeOff(salon.id, today)); setErr('') } catch (e) { setErr((e as Error).message) }
  }, [salon, today])
  useFocusEffect(useCallback(() => { void load() }, [load]))

  const names = new Map(staff.map((s) => [s.id, s.name]))
  const whoName = (id: string | null) => (id ? names.get(id) ?? 'Barber' : 'Whole salon')

  async function save() {
    if (!salon || !adding) return
    setBusy(true); setErr('')
    try {
      if (adding === 'hours') {
        if (to <= from) throw new Error('End time must be after start time.')
        await addBlock(salon.id, { staff_id: who === 'all' ? null : who, type: 'time', reason: note.trim(),
          start_time: new Date(salonToUtcMs(date, from, tz)).toISOString(), end_time: new Date(salonToUtcMs(date, to, tz)).toISOString() })
      } else {
        const end = dateTo < date ? date : dateTo
        if (who === 'all') {
          // salon closed: one full-day block over the whole range, midnight to midnight on the salon's clock
          await addBlock(salon.id, { staff_id: null, type: 'full_day', reason: note.trim(),
            start_time: new Date(salonToUtcMs(date, 0, tz)).toISOString(), end_time: new Date(salonToUtcMs(end, 24 * 60 - 1, tz) + 59_000).toISOString() })
        } else {
          await addVacation(salon.id, { staff_id: who, date_from: date, date_to: end, note: note.trim() || null })
        }
      }
      setAdding(null); setNote('')
      await load()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  function remove(kind: 'block' | 'vacation', id: string) {
    Alert.alert('Remove this time off?', 'Online booking opens again for this time.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await removeTimeOff(kind, salon!.id, id); await load() } catch (e) { setErr((e as Error).message) }
      } },
    ])
  }

  const blockText = (b: Block) => {
    const a = utcToSalon(Date.parse(b.start_time), tz), z = utcToSalon(Date.parse(b.end_time) - 1, tz)
    if (b.type === 'full_day') return a.date === z.date ? shortDate(a.date) : `${shortDate(a.date)} – ${shortDate(z.date)}`
    const end = utcToSalon(Date.parse(b.end_time), tz)
    return `${shortDate(a.date)}, ${amPm(a.time)} – ${amPm(end.time)}`
  }
  const items = [
    ...(data?.blocks ?? []).map((b) => ({ key: `b${b.id}`, sort: b.start_time, title: blockText(b), who: whoName(b.staff_id), note: b.reason, onRemove: () => remove('block', b.id) })),
    ...(data?.vacations ?? []).map((v) => ({ key: `v${v.id}`, sort: new Date(salonToUtcMs(v.date_from, 0, tz)).toISOString(), title: v.date_from === v.date_to ? shortDate(v.date_from) : `${shortDate(v.date_from)} – ${shortDate(v.date_to)}`, who: whoName(v.staff_id), note: v.note, onRemove: () => remove('vacation', v.id) })),
  ].sort((a, b) => a.sort.localeCompare(b.sort))

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: layout.screen, gap: layout.section, paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        {!!err && <Notice tone="danger" text={err} />}
        {!adding ? (
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button style={{ flex: 1 }} title="Block hours" tone="secondary" onPress={() => { setAdding('hours'); setDate(today) }} />
            <Button style={{ flex: 1 }} title="Days off" tone="secondary" onPress={() => { setAdding('days'); setDate(today); setDateTo(today) }} />
          </View>
        ) : (
          <Card style={{ gap: space(3) }}>
            <Text style={[font.h2, { color: color.ink }]}>{adding === 'hours' ? 'Block hours' : 'Days off'}</Text>
            {(staff.length > 1 || adding === 'days') && (
              <Chips items={[{ id: 'all', label: staff.length > 1 ? 'Whole salon' : 'Salon closed' }, ...staff.map((s) => ({ id: s.id, label: s.name }))]} value={who} onChange={setWho} />
            )}
            <Label>{adding === 'hours' ? 'Day' : 'From'}</Label>
            <DayStrip days={days} value={date} onChange={(d) => { setDate(d); if (dateTo < d) setDateTo(d) }} today={today} />
            {adding === 'days' && <>
              <Label>To (including)</Label>
              <DayStrip days={days.filter((d) => d >= date)} value={dateTo < date ? date : dateTo} onChange={setDateTo} today={today} />
            </>}
            {adding === 'hours' && (
              <View style={{ flexDirection: 'row', gap: space(3) }}>
                <TimeStepper label="From" value={from} onChange={(m) => { setFrom(m); if (to <= m) setTo(m + 15) }} />
                <TimeStepper label="To" value={to} onChange={setTo} min={15} max={24 * 60 - 15} />
              </View>
            )}
            <Field id="note" label="Note (only you see it)" value={note} onChangeText={setNote} maxLength={100} />
            <Text style={[font.small, { color: color.inkMuted }]}>Clients can’t book this time online. Bookings you already have stay as they are.</Text>
            <View style={{ flexDirection: 'row', gap: space(2) }}>
              <Button style={{ flex: 1 }} title="Cancel" tone="quiet" onPress={() => setAdding(null)} />
              <Button style={{ flex: 1 }} title="Save" busy={busy} disabled={busy} onPress={save} />
            </View>
          </Card>
        )}
        <Label>Coming up</Label>
        {data === null ? <Text style={[font.small, { color: color.inkMuted }]}>Loading…</Text>
          : !items.length ? <Notice text="No time off planned." />
          : items.map((it) => (
            <View key={it.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(4) }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{it.title}</Text>
                <Text style={[font.small, { color: color.inkSecondary }]}>{[it.who, it.note].filter(Boolean).join(' · ')}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove time off ${it.title}`} onPress={it.onRemove} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={[font.body, { color: color.danger, fontWeight: '600' }]}>Remove</Text>
              </Pressable>
            </View>
          ))}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
