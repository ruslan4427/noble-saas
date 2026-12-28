// The salon page's AI look entry (AiLookEntry in AiLook.tsx): a dashed card "Not sure what you want?" that opens the
// flow, or, once a look is chosen, a chip with the preview, View and Remove. Nothing at all unless
// /api/ai-looks/status says the salon offers it (kill switch, the owner's setting and terms, the plan).
import { useRouter } from 'expo-router'
import { Image, Pressable, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { AI_LOOK_TEXT } from '@shared/ai-looks/texts'
import type { SalonAccent } from '@/components/salon-home'
import { useAiLook } from '@/lib/ai-look'
import { color, radius } from '@/lib/theme'

const t = AI_LOOK_TEXT.en

export function AiLookEntry({ slug, name, brand, accent, gapBelow = 0 }: { slug: string; name: string; brand?: string | null; accent: SalonAccent; gapBelow?: number }) {
  const router = useRouter()
  const { status, choice, setChoice } = useAiLook(slug)
  if (!status?.available && !choice) return null
  const open = () => router.push({ pathname: '/ai-look', params: { slug, name, ...(brand ? { brand } : {}) } })

  if (choice) return (
    <View style={{ marginBottom: gapBelow, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: 12 }}>
      <Image source={{ uri: choice.image }} style={{ width: 48, height: 48, borderRadius: radius.control }} accessibilityIgnoresInvertColors />
      <Text style={{ flex: 1, fontSize: 14, fontWeight: '500', color: color.ink }}>{choice.attach ? `${t.attached} ✓` : t.saved}</Text>
      <Link text={t.view} onPress={open} />
      <Link text={t.remove} onPress={() => setChoice(null)} />
    </View>
  )

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.entryTitle} ${t.entrySub}`} accessibilityHint={t.entryCta} onPress={open}
      style={({ pressed }) => [{ marginBottom: gapBelow, backgroundColor: pressed ? color.surfaceHover : color.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: color.borderControl, borderRadius: radius.card, padding: 16, gap: 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: accent.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={accent.ink} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" /><Path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: color.ink }}>{t.entryTitle}</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted }}>{t.entrySub}</Text>
        </View>
      </View>
      <View style={{ minHeight: 44, borderRadius: radius.control, borderWidth: 1, borderColor: color.borderControl, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: accent.ink }}>{t.entryCta} →</Text>
      </View>
    </Pressable>
  )
}

function Link({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: color.inkMuted }}>{text}</Text>
    </Pressable>
  )
}
