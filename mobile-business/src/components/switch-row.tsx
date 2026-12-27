import { Switch, Text, View } from 'react-native'
import { color, font, layout } from '@/lib/theme'

/**
 * The native switch inside its own box. Without the box, React Native on current iOS draws the switch at the top
 * of a taller row even though its frame is centred (it looked shifted up in Hours). Its own size stays native
 * (wider on iOS 26): no width, no scale.
 */
export function NativeSwitch({ value, onChange, disabled, a11y }: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean; a11y: string }) {
  return (
    <View style={{ justifyContent: 'center', alignItems: 'flex-end' }}>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={a11y} />
    </View>
  )
}

/** Label (and optional hint) on the left, taking the free width and wrapping; the switch on the right edge, centred
 * on the label. Every on/off row in the app uses this. */
export function SwitchRow({ label, hint, value, onChange, disabled, a11y, strong, muted }: {
  label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; a11y?: string; strong?: boolean; muted?: boolean
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: layout.row, minHeight: 44 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[strong ? font.h2 : font.body, { color: muted ? color.inkSecondary : color.ink }]}>{label}</Text>
        {!!hint && <Text style={[font.small, { color: color.inkSecondary }]}>{hint}</Text>}
      </View>
      <NativeSwitch value={value} onChange={onChange} disabled={disabled} a11y={a11y ?? label} />
    </View>
  )
}
