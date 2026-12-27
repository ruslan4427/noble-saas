import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type TextInputProps, type ViewStyle } from 'react-native'
import { color, font, radius, space, TOUCH } from './theme'

type Tone = 'primary' | 'secondary' | 'danger' | 'quiet'

export function Button({ title, tone = 'primary', busy, style, ...rest }: PressableProps & { title: string; tone?: Tone; busy?: boolean; style?: ViewStyle }) {
  const disabled = rest.disabled || busy
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled, busy: !!busy }} {...rest} disabled={disabled}
      style={({ pressed }) => [s.btn, s[tone], pressed && { opacity: 0.85 }, disabled && { opacity: 0.5 }, style]}>
      {busy ? <ActivityIndicator color={tone === 'primary' || tone === 'danger' ? color.onInk : color.ink} />
        : <Text style={[s.btnText, (tone === 'primary' || tone === 'danger') && { color: color.onInk }, tone === 'quiet' && { color: color.inkSecondary }]}>{title}</Text>}
    </Pressable>
  )
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>
}

export function Notice({ title, text, tone = 'muted' }: { title?: string; text: string; tone?: 'muted' | 'danger' | 'ok' }) {
  const bg = tone === 'danger' ? color.dangerSoft : tone === 'ok' ? color.successSoft : color.surfaceMuted
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : undefined} style={[s.notice, { backgroundColor: bg }]}>
      {title && <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{title}</Text>}
      <Text style={[font.small, { color: color.ink }]}>{text}</Text>
    </View>
  )
}

export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={[font.label, { color: color.inkMuted, textTransform: 'uppercase', marginBottom: space(2) }]}>{children}</Text>
}

/** Labelled text input, 48 pt tall. `error` shows under the field and is announced. */
export function Field({ label, error, id, ...input }: TextInputProps & { label: string; error?: string; id: string }) {
  return (
    <View style={{ gap: space(2) }}>
      <Text nativeID={id} style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>{label}</Text>
      <TextInput accessibilityLabelledBy={id} placeholderTextColor={color.inkMuted} {...input}
        style={[font.body, s.input, !!error && { borderColor: color.danger }, input.style]} />
      {!!error && <Text accessibilityRole="alert" style={[font.small, { color: color.danger }]}>{error}</Text>}
    </View>
  )
}

const s = StyleSheet.create({
  input: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.control, minHeight: TOUCH, paddingHorizontal: space(4), color: color.ink },
  btn: { minHeight: TOUCH, paddingHorizontal: space(5), borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: color.ink },
  secondary: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.borderControl },
  danger: { backgroundColor: color.danger },
  quiet: { backgroundColor: 'transparent' },
  btnText: { ...font.body, fontWeight: '600', color: color.ink },
  card: { backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.border, padding: space(5) },
  notice: { borderRadius: radius.control, padding: space(4), gap: space(1) },
})
