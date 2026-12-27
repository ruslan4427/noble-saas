import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { DAYS, defaultWeek, weekError, type DayHours } from '@shared/salon-setup'
import { loadWeek, saveWeek } from '@/lib/data'
import { useSalon } from '@/lib/salon-context'
import { color, font, radius, space } from '@/lib/theme'
import { Button, Notice } from '@/lib/ui'
import { TimeStepper } from '@/components/pickers'

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first

// One barber's week: day off or open–close, and a break. The same rows the web's staff schedule edits.
export default function Hours() {
  const { staff: staffId } = useLocalSearchParams<{ staff: string }>()
  const router = useRouter()
  const { salon, staff } = useSalon()
  const [week, setWeek] = useState<DayHours[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const barber = staff.find((s) => s.id === staffId)

  useEffect(() => {
    if (!staffId) return
    void loadWeek(staffId).then((w) => setWeek(w ?? defaultWeek(salon?.work_start?.slice(0, 5) || '09:00', salon?.work_end?.slice(0, 5) || '18:00')))
  }, [staffId, salon])

  if (!salon || !staffId || !week) return <Text style={[font.small, { color: color.inkMuted, padding: space(4) }]}>Loading…</Text>
  const set = (dow: number, f: Partial<DayHours>) => setWeek(week.map((d) => (d.day_of_week === dow ? { ...d, ...f } : d)))

  async function save() {
    const e = weekError(week!)
    if (e) { setErr(e); return }
    setBusy(true); setErr('')
    try { await saveWeek(salon!.id, staffId!, week!); router.back() } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3), paddingBottom: space(10) }}>
      <Stack.Screen options={{ title: barber ? `${barber.name}: hours` : 'Hours' }} />
      {ORDER.map((dow) => {
        const d = week.find((x) => x.day_of_week === dow)!
        const hasBreak = !!(d.break_start && d.break_end)
        return (
          <View key={dow} style={{ gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: space(4) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[font.body, { fontWeight: '600', color: color.ink, flex: 1 }]}>{DAYS[dow]}</Text>
              <Text style={[font.small, { color: color.inkSecondary, marginRight: space(2) }]}>{d.is_day_off ? 'Day off' : 'Working'}</Text>
              <Switch value={!d.is_day_off} onValueChange={(on) => set(dow, { is_day_off: !on })} accessibilityLabel={`${DAYS[dow]} working`} />
            </View>
            {!d.is_day_off && <>
              <View style={{ flexDirection: 'row', gap: space(3) }}>
                <TimeStepper label="Opens" value={toMin(d.work_start)} step={30} min={5 * 60} max={22 * 60} onChange={(m) => set(dow, { work_start: hhmm(m) })} />
                <TimeStepper label="Closes" value={toMin(d.work_end)} step={30} min={6 * 60} max={23 * 60 + 30} onChange={(m) => set(dow, { work_end: hhmm(m) })} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[font.small, { color: color.inkSecondary, flex: 1 }]}>Break</Text>
                <Switch value={hasBreak} accessibilityLabel={`${DAYS[dow]} break`}
                  onValueChange={(on) => set(dow, on ? { break_start: '13:00', break_end: '14:00' } : { break_start: null, break_end: null })} />
              </View>
              {hasBreak && (
                <View style={{ flexDirection: 'row', gap: space(3) }}>
                  <TimeStepper label="Break from" value={toMin(d.break_start!)} step={15} onChange={(m) => set(dow, { break_start: hhmm(m) })} />
                  <TimeStepper label="to" value={toMin(d.break_end!)} step={15} onChange={(m) => set(dow, { break_end: hhmm(m) })} />
                </View>
              )}
            </>}
          </View>
        )
      })}
      <Button title="Copy Monday to all working days" tone="quiet" onPress={() => {
        const mon = week.find((x) => x.day_of_week === 1)!
        setWeek(week.map((d) => (d.is_day_off ? d : { ...d, work_start: mon.work_start, work_end: mon.work_end, break_start: mon.break_start, break_end: mon.break_end })))
      }} />
      {!!err && <Notice tone="danger" text={err} />}
      <Button title="Save hours" busy={busy} disabled={busy} onPress={save} />
    </ScrollView>
  )
}
