// The salon page's booking flow (src/app/salon/[slug]/SalonClient.tsx) drawn in React Native: the same stepper,
// summary bar, option cards, date strip, time grid, summary card, fields and buttons, with the web's sizes, radii
// and colours (Noble graphite, the salon page default). Only the look is shared; the web logic stays where it is.
// In mobile-core (spec 006 stage C): the business app (walk-in booking, move) and the client app (booking) use it.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { Avatar } from './avatar'
import { amPm } from './format'
import { call } from './http'
import { color, radius, space } from './theme'

/** Public: free and taken times of a barber on a day (the endpoint the salon page uses). */
const availability = (q: { date: string; staff_id: string; org_id: string; duration: number }) =>
  call<{ slots: { time: string; available: boolean }[] }>(`/api/availability?${new URLSearchParams({ ...q, duration: String(q.duration) })}`)

const ACCENT = color.ink // --nb-salon-accent: slate-950
const ACCENT_SOFT = color.inkSoft // --nb-salon-accent-soft
const BOOKED = { bg: color.surfaceMuted, fg: color.inkMuted, border: color.border } // .slot-booked: cloud-200 / slate-600 / cloud-300

const T = {
  h2: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const, letterSpacing: -0.22, color: color.ink },
  sub: { fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.96, textTransform: 'uppercase' as const, color: color.inkMuted },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '500' as const, color: color.ink },
  meta: { fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 2 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const, color: color.ink, marginBottom: 8 },
}

function Chevron() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color.inkMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="m9 18 6-6-6-6" />
    </Svg>
  )
}
function Check({ c }: { c: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M20 6 9 17l-5-5" />
    </Svg>
  )
}

export const STEP_LABELS = ['Service', 'Barber', 'Time', 'Confirm'] as const

/** 1 Service — 2 Barber — 3 Time — 4 Confirm; only the current step is named on a phone, as on the web. */
export function Stepper({ current }: { current: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Step ${current + 1} of ${STEP_LABELS.length}: ${STEP_LABELS[current]}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 28 }}>
      {STEP_LABELS.map((l, i) => {
        const done = current > i, on = current === i
        return (
          <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: i > 0 ? 1 : 0 }}>
            {i > 0 && <View style={{ flex: 1, minWidth: 12, height: 2, borderRadius: 1, backgroundColor: done || on ? ACCENT : color.border }} />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
                backgroundColor: on ? ACCENT : done ? ACCENT_SOFT : color.surface, borderColor: on ? ACCENT : done ? ACCENT : color.borderControl }}>
                {done ? <Check c={ACCENT} /> : <Text style={{ fontSize: 12, fontWeight: '600', color: on ? color.onInk : color.inkMuted, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>}
              </View>
              {on && <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: color.ink }}>{l}</Text>}
            </View>
          </View>
        )
      })}
    </View>
  )
}

/** "Haircut $35 · Marco · Dec 28 at 10:00 AM" above the step. */
export function SummaryBar({ service, priceText, barber, when }: { service?: string; priceText?: string; barber?: string; when?: string }) {
  if (!service && !barber && !when) return null
  return (
    <View style={{ backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 20, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
      {!!service && <Text style={{ fontSize: 14, fontWeight: '600', color: color.ink }}>{service}</Text>}
      {!!priceText && <Text style={{ fontSize: 14, fontWeight: '600', color: ACCENT }}>{priceText}</Text>}
      {!!barber && <Text style={{ fontSize: 14, color: color.inkMuted }}>· {barber}</Text>}
      {!!when && <Text style={{ fontSize: 14, color: color.inkMuted }}>· <Text style={{ fontWeight: '600', color: color.ink }}>{when}</Text></Text>}
    </View>
  )
}

export function StepHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text accessibilityRole="header" style={T.h2}>{title}</Text>
      {!!sub && <Text style={T.sub}>{sub}</Text>}
    </View>
  )
}

/** A service row: name and minutes on the left, price and chevron on the right (64 pt). */
export function ServiceOption({ name, minutes, priceText, onPress }: { name: string; minutes: number; priceText: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${minutes} minutes, ${priceText}`} onPress={onPress}
      style={({ pressed }) => [opt, { minHeight: 64, paddingVertical: 14, justifyContent: 'space-between' }, pressed && optPressed]}>
      <View style={{ flex: 1 }}>
        <Text style={T.name}>{name}</Text>
        <Text style={T.meta}>{minutes} min</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: color.ink }}>{priceText}</Text>
        <Chevron />
      </View>
    </Pressable>
  )
}

/** A barber row: 56 pt photo (initials without one), name, role, chevron. */
export function StaffOption({ name, role, avatarUrl, onPress, selected, accessory }: { name: string; role?: string | null; avatarUrl?: string | null; onPress: () => void; selected?: boolean; accessory?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }} accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={onPress}
      style={({ pressed }) => [opt, { paddingVertical: 12, gap: 16 }, (pressed || selected) && optPressed, selected && { borderWidth: 1.5 }]}>
      <View style={{ borderWidth: 1, borderColor: color.border, borderRadius: 29 }}><Avatar name={name} url={avatarUrl} size={56} placeholder="person" /></View>
      <View style={{ flex: 1 }}>
        <Text style={T.name}>{name}</Text>
        {!!role && <Text style={T.meta}>{role}</Text>}
      </View>
      {accessory}
      {selected === undefined ? <Chevron /> : selected ? <Check c={ACCENT} /> : null}
    </Pressable>
  )
}

/** A barber or salon kept as a favourite: a 44 pt round button inside the card (star outline / olive fill), its own
 * tap target, labelled for VoiceOver. Olive, not lime, on light (Noble rule). */
export function FavoriteButton({ on, name, onPress }: { on: boolean; name: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: 4, backgroundColor: on ? color.signalSoft : pressed ? color.surfaceMuted : 'transparent' })}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill={on ? color.olive : 'none'} stroke={on ? color.olive : color.inkMuted} strokeWidth={1.75} strokeLinejoin="round">
        <Path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z" />
      </Svg>
    </Pressable>
  )
}
const opt = { flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: 16 }
const optPressed = { borderColor: ACCENT, backgroundColor: color.surfaceHover }

/** 14 days from the salon's today: weekday, date, TODAY; days off struck through. Runs edge to edge. */
export function DateStrip({ days, value, onChange, today, unavailable }: { days: string[]; value: string | null; onChange: (d: string) => void; today: string; unavailable?: (d: string) => boolean }) {
  // A day chosen further on (moving a booking starts on its day) is scrolled into view once, one day before it showing.
  const strip = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null)
  const revealed = useRef(false)
  return (
    <ScrollView ref={strip as never} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
      {days.map((d) => {
        const dt = new Date(`${d}T12:00:00Z`), on = d === value, off = !!unavailable?.(d)
        const wd = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase()
        return (
          <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} disabled={off}
            accessibilityLabel={dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
            onPress={() => onChange(d)}
            onLayout={on ? (e) => { if (revealed.current) return; revealed.current = true; const x = e.nativeEvent.layout.x; if (x > 200) strip.current?.scrollTo({ x: x - 16 - 72, animated: false }) } : undefined}
            style={{ minWidth: 56, minHeight: 64, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
              backgroundColor: off ? color.surfaceMuted : on ? ACCENT : color.surface, borderColor: off ? 'transparent' : on ? ACCENT : color.border }}>
            <Text style={{ fontSize: 11, fontWeight: '500', letterSpacing: 0.44, color: on ? color.onInk : color.inkMuted }}>{wd}</Text>
            <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: '600', marginTop: 2, color: off ? color.inkMuted : on ? color.onInk : color.ink, textDecorationLine: off ? 'line-through' : 'none', fontVariant: ['tabular-nums'] }}>{dt.getUTCDate()}</Text>
            {d === today && <Text style={{ fontSize: 10, lineHeight: 12, fontWeight: '600', marginTop: 2, color: on ? color.onInk : ACCENT }}>TODAY</Text>}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** All times of the day in three columns, taken ones grey and struck through ("Unavailable"), as on the web. */
export function TimeGrid({ orgId, staffId, date, duration, value, onChange, keep }: { orgId: string; staffId: string; date: string; duration: number; value: string | null; onChange: (t: string) => void; keep?: string }) {
  const [slots, setSlots] = useState<{ time: string; available: boolean }[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setSlots(null); setFailed(false)
    availability({ date, staff_id: staffId, org_id: orgId, duration })
      .then((r) => alive && setSlots(r.slots.map((x) => (x.time === keep ? { ...x, available: true } : x))))
      .catch(() => { if (alive) { setSlots([]); setFailed(true) } })
    return () => { alive = false }
  }, [orgId, staffId, date, duration, keep])

  if (slots === null) return (
    <View style={[card, { padding: 32, alignItems: 'center' }]}>
      <ActivityIndicator color={color.ink} />
      <Text style={{ fontSize: 14, color: color.inkMuted, marginTop: 12 }}>Loading availability…</Text>
    </View>
  )
  if (!slots.length) return (
    <View style={[card, { padding: 24, alignItems: 'center', gap: 4 }]}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: color.ink }}>{failed ? 'Could not load times' : 'No openings this day'}</Text>
      <Text style={{ fontSize: 14, color: color.inkMuted }}>{failed ? 'Check your connection and pick the day again.' : 'Try a different date or barber'}</Text>
    </View>
  )
  const free = slots.filter((x) => x.available).length
  return (
    <View>
      <Text style={{ fontSize: 14, color: color.inkMuted, marginBottom: 12 }}>{free > 0 ? `${free} ${free === 1 ? 'opening' : 'openings'} available` : 'All slots are taken — try another date'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {slots.map(({ time, available }) => {
          const on = time === value
          return available ? (
            <Pressable key={time} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(time)}
              style={[slot, { backgroundColor: on ? ACCENT : color.surface, borderColor: on ? ACCENT : color.border }]}>
              <Text style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: on ? color.onInk : color.ink, fontVariant: ['tabular-nums'] }}>{amPm(time)}</Text>
            </Pressable>
          ) : (
            <View key={time} accessibilityLabel={`${amPm(time)}, unavailable`} style={[slot, { backgroundColor: BOOKED.bg, borderColor: BOOKED.border, gap: 2 }]}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: BOOKED.fg, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] }}>{amPm(time)}</Text>
              <Text style={{ fontSize: 10, lineHeight: 10, letterSpacing: 0.2, color: BOOKED.fg }}>Unavailable</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}
const card = { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card }
// three columns with two 8 pt gaps
const slot = { width: '31.7%' as const, minHeight: 52, paddingVertical: 8, borderRadius: radius.slot, borderWidth: 1, alignItems: 'center' as const, justifyContent: 'center' as const }

/** Label-value rows of the confirm step; a line before Date. */
export function SummaryCard({ rows }: { rows: ({ label: string; value: string; strong?: boolean } | 'divider')[] }) {
  return (
    <View style={[card, { padding: 20, marginBottom: 20, gap: 12 }]}>
      {rows.map((r, i) => r === 'divider' ? <View key={i} style={{ height: 1, backgroundColor: color.border }} /> : (
        <View key={r.label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 14, color: color.inkMuted }}>{r.label}</Text>
          <Text style={{ fontSize: r.strong ? 16 : 14, fontWeight: '600', color: color.ink, flexShrink: 1, textAlign: 'right' }}>{r.value}</Text>
        </View>
      ))}
    </View>
  )
}

/** The web's input: 52 pt, 16 px side padding, label above (14, medium), red * when required. */
export function WebField({ label, required, hint, error, id, ...input }: TextInputProps & { label: string; required?: boolean; hint?: string; error?: string; id: string }) {
  return (
    <View>
      <Text nativeID={id} style={T.label}>{label}{required && <Text style={{ color: color.danger, fontWeight: '400' }}> *</Text>}{!!hint && <Text style={{ color: color.inkMuted, fontWeight: '400' }}> {hint}</Text>}</Text>
      <TextInput accessibilityLabelledBy={id} placeholderTextColor={color.inkMuted} {...input}
        style={{ minHeight: 52, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, borderColor: error ? color.danger : color.borderControl, backgroundColor: input.editable === false ? color.surfaceMuted : color.surface, fontSize: 16, color: input.editable === false ? color.inkSecondary : color.ink }} />
      {!!error && <Text accessibilityRole="alert" style={{ fontSize: 14, color: color.danger, marginTop: 6 }}>{error}</Text>}
    </View>
  )
}

/** Primary 52 pt button and the phone "← Back" button (48 pt, outlined, full width). */
export function PrimaryButton({ title, onPress, disabled, busy, accent }: { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; accent?: { bg: string; fg: string } }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 52, borderRadius: radius.control, backgroundColor: accent?.bg ?? ACCENT, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
        pressed && { transform: [{ scale: 0.98 }] }, (disabled || busy) && { opacity: 0.5 }]}>
      {busy && <ActivityIndicator color={accent?.fg ?? color.onInk} />}
      <Text style={{ fontSize: 15, fontWeight: '600', color: accent?.fg ?? color.onInk }}>{title}</Text>
    </Pressable>
  )
}
/** The web's danger button (bg-danger-fill, white text): "Yes, cancel". */
export function DangerButton({ title, onPress, busy }: { title: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy, busy: !!busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 48, borderRadius: radius.control, backgroundColor: color.danger, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
        pressed && { transform: [{ scale: 0.98 }] }, busy && { opacity: 0.5 }]}>
      {busy && <ActivityIndicator color={color.onInk} />}
      <Text style={{ fontSize: 15, fontWeight: '600', color: color.onInk }}>{title}</Text>
    </Pressable>
  )
}
export function BackButton({ onPress, title = '← Back' }: { onPress: () => void; title?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title.replace('← ', '')} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 48, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, borderColor: color.borderControl, backgroundColor: pressed ? color.surfaceHover : color.surface, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: color.ink }}>{title}</Text>
    </Pressable>
  )
}

export const OVERLINE = T.overline

/** The web's consent checkbox: a 20 pt box (radius 6) before the text, the whole row is the tap target. */
export function CheckRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44, paddingVertical: 2 }}>
      <View style={{ width: 20, height: 20, marginTop: 1, borderRadius: radius.check, borderWidth: value ? 0 : 1, borderColor: color.borderControl, backgroundColor: value ? ACCENT : color.surface, alignItems: 'center', justifyContent: 'center' }}>
        {value && <Check c={color.onInk} />}
      </View>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 22, color: color.inkSecondary }}>{label}</Text>
    </Pressable>
  )
}

/** The web's grey note with an envelope (confirm step: "You will receive a confirmation…"). */
export function MailNote({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.surfaceMuted, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10 }}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color.inkMuted} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </Svg>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: color.inkSecondary }}>{text}</Text>
    </View>
  )
}
