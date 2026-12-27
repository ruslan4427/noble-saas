// The dashboard's list pieces (src/app/dashboard/page.tsx: Staff and Services tabs) in React Native: a page title
// with its "+ Add …" button, and compact rows with small outlined actions (Schedule, Edit, Remove).
import { Pressable, Text, View, type ViewStyle } from 'react-native'
import { color, layout, radius, space } from '@/lib/theme'

export function PageHeader({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: space(1) }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26, fontWeight: '600', color: color.ink }}>{title}</Text>
      {action && (
        <Pressable accessibilityRole="button" onPress={action.onPress}
          style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: space(4), borderRadius: radius.control, backgroundColor: color.ink, justifyContent: 'center' }, pressed && { opacity: 0.85 }]}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: color.onInk }}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  )
}

/** "Edit", "Remove": outlined, 44 pt tall (the web's 36 px button, raised to a touch target). */
export function SmallButton({ title, onPress, a11y }: { title: string; onPress: () => void; a11y?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? title} onPress={onPress}
      style={({ pressed }) => [{ minHeight: 44, minWidth: 44, paddingHorizontal: space(3), borderRadius: radius.control, borderWidth: 1, borderColor: color.borderControl, backgroundColor: pressed ? color.surfaceHover : color.surface, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: color.ink }}>{title}</Text>
    </Pressable>
  )
}

export function ListRow({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card - 4, paddingVertical: space(3) }, style]}>
      {children}
    </View>
  )
}

/** The dashboard's two-way switch (Members | Schedule, Bookings | Blocks, Week | Day): a muted track, the chosen
 * side white with a hairline. */
export function Segmented<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignSelf: 'flex-start', padding: 3, gap: 2, borderRadius: radius.control, backgroundColor: color.surfaceMuted }}>
      {items.map((it) => {
        const on = it.id === value
        return (
          <Pressable key={it.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.id)}
            style={{ minHeight: 40, paddingHorizontal: space(4), borderRadius: radius.control - 2, justifyContent: 'center', backgroundColor: on ? color.surface : 'transparent', borderWidth: on ? 1 : 0, borderColor: color.border }}>
            <Text style={{ fontSize: 14, fontWeight: on ? '600' : '500', color: on ? color.ink : color.inkMuted }}>{it.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The calendar's barber legend: a coloured dot per barber (the web's --nb-staff-1…6), tap to show only them. */
export function StaffLegend({ staff, value, onChange, colors }: { staff: { id: string; name: string }[]; value: string; onChange: (v: string) => void; colors: readonly string[] }) {
  const pill = (id: string, label: string, dot?: string) => {
    const on = value === id
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(id)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: space(3), borderRadius: radius.pill, borderWidth: 1, borderColor: on ? color.ink : color.border, backgroundColor: on ? color.surfaceHover : color.surface }}>
        {dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
        <Text style={{ fontSize: 13, fontWeight: on ? '600' : '500', color: color.ink }}>{label}</Text>
      </Pressable>
    )
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
      {pill('all', 'All staff')}
      {staff.map((s, i) => pill(s.id, s.name, colors[i % colors.length]))}
    </View>
  )
}
