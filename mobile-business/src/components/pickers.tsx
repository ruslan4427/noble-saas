import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { amPm } from '@/lib/format'
import { color, font, radius, space, TOUCH } from '@/lib/theme'
import { Notice } from '@/lib/ui'
import { api } from '@/lib/api'

/** Horizontal row of days (YYYY-MM-DD). */
export function DayStrip({ days, value, onChange, today }: { days: string[]; value: string; onChange: (d: string) => void; today?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
      {days.map((d) => {
        const on = d === value, dt = new Date(`${d}T12:00:00Z`)
        const wd = d === today ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
        return (
          <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
            onPress={() => onChange(d)} style={[s.day, on && s.on]}>
            <Text style={[font.small, { color: on ? color.onInk : color.inkMuted }]}>{wd}</Text>
            <Text style={[font.h2, font.num, { color: on ? color.onInk : color.ink }]}>{dt.getUTCDate()}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** Pills to choose one of a few options (barbers, services). */
export function Chips<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
      {items.map((it) => {
        const on = it.id === value
        return (
          <Pressable key={it.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(it.id)} style={[s.chip, on && s.on]}>
            <Text style={[font.body, { fontWeight: '600', color: on ? color.onInk : color.ink }]}>{it.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Free times for a barber on a day (/api/availability), as on the salon page. `keep` stays selectable (the booking's own time). */
export function SlotGrid({ orgId, staffId, date, duration, value, onChange }: { orgId: string; staffId: string; date: string; duration: number; value: string | null; onChange: (t: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null)
  useEffect(() => {
    let alive = true
    setSlots(null)
    api.availability({ date, staff_id: staffId, org_id: orgId, duration })
      .then((r) => alive && setSlots(r.slots.filter((x) => x.available).map((x) => x.time)))
      .catch(() => alive && setSlots([]))
    return () => { alive = false }
  }, [orgId, staffId, date, duration])
  if (slots === null) return <Text style={[font.small, { color: color.inkMuted }]}>Loading times…</Text>
  if (!slots.length) return <Notice text="No free times this day. Try another day or barber." />
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
      {slots.map((t) => (
        <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: t === value }} onPress={() => onChange(t)} style={[s.slot, t === value && s.on]}>
          <Text style={[font.body, font.num, { fontWeight: '600', color: t === value ? color.onInk : color.ink }]}>{amPm(t)}</Text>
        </Pressable>
      ))}
    </View>
  )
}

// Status as on the web (src/components/status.ts): a word plus a dot, fixed height, never lime as a fill.
export const STATUS: Record<string, { label: string; fg: string; bg: string; strike?: boolean }> = {
  confirmed: { label: 'Confirmed', fg: color.success, bg: color.successSoft },
  pending: { label: 'Pending', fg: color.warning, bg: color.warningSoft },
  completed: { label: 'Completed', fg: color.info, bg: color.infoSoft },
  no_show: { label: 'No-show', fg: color.danger, bg: color.dangerSoft },
  cancelled: { label: 'Cancelled', fg: color.inkMuted, bg: color.surfaceMuted, strike: true },
}
export function StatusChip({ status }: { status: string }) {
  const st = STATUS[status] ?? STATUS.confirmed
  return (
    <View accessibilityLabel={`Status: ${st.label}`} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space(1) + 2, height: 24, paddingHorizontal: space(2) + 2, borderRadius: radius.pill, backgroundColor: st.bg }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: st.fg }} />
      <Text numberOfLines={1} style={[font.small, { fontSize: 12, lineHeight: 16, fontWeight: '600', color: st.fg, textDecorationLine: st.strike ? 'line-through' : 'none' }]}>{st.label}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  day: { width: 60, minHeight: 64, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: TOUCH - 8, paddingHorizontal: space(4), borderRadius: radius.pill, borderWidth: 1, borderColor: color.borderControl, backgroundColor: color.surface, justifyContent: 'center' },
  slot: { width: '31%', minHeight: TOUCH, borderRadius: radius.control, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: color.ink, borderColor: color.ink },
})

/** "− 9:00 AM +" in `step`-minute steps between `min` and `max` (minutes after midnight). */
export function TimeStepper({ label, value, onChange, step = 15, min = 0, max = 24 * 60 - 15 }: { label: string; value: number; onChange: (m: number) => void; step?: number; min?: number; max?: number }) {
  const t = `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
  const btn = (txt: string, d: number, a11y: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} disabled={value + d < min || value + d > max}
      onPress={() => onChange(Math.min(max, Math.max(min, value + d)))} hitSlop={6}
      style={({ pressed }) => [stepStyle.step, pressed && { backgroundColor: color.surfaceMuted }, (value + d < min || value + d > max) && { opacity: 0.4 }]}>
      <Text style={[font.h2, { color: color.ink }]}>{txt}</Text>
    </Pressable>
  )
  return (
    <View style={{ flex: 1, gap: space(1) }}>
      <Text style={[font.small, { color: color.inkMuted }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }} accessibilityLabel={`${label} ${amPm(t)}`}>
        {btn('−', -step, `${label} earlier`)}
        <Text style={[font.body, font.num, { fontWeight: '600', color: color.ink, flex: 1, textAlign: 'center' }]}>{amPm(t)}</Text>
        {btn('+', step, `${label} later`)}
      </View>
    </View>
  )
}
const stepStyle = StyleSheet.create({ step: { width: TOUCH, height: TOUCH, borderRadius: radius.control, borderWidth: 1, borderColor: color.borderControl, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' } })
