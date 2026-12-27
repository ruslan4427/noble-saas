import { Pressable, Text, View } from 'react-native'
import { color, font, radius, space, layout } from '@/lib/theme'

/** A tappable row: title, optional detail, chevron. */
export function NavRow({ title, detail, onPress, done }: { title: string; detail?: string; onPress: () => void; done?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail].filter(Boolean).join(', ')} onPress={onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 56, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, paddingHorizontal: layout.card, paddingVertical: space(3) }, pressed && { backgroundColor: color.surfaceMuted }]}>
      {done !== undefined && <Text style={[font.body, { color: done ? color.olive : color.inkMuted, width: 20 }]}>{done ? '✓' : '○'}</Text>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[font.body, { fontWeight: '600', color: color.ink }]}>{title}</Text>
        {!!detail && <Text style={[font.small, { color: color.inkSecondary }]} numberOfLines={2}>{detail}</Text>}
      </View>
      <Text style={[font.h2, { color: color.inkMuted }]}>›</Text>
    </Pressable>
  )
}
