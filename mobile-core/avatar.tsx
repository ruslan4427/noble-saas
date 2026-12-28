import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { color, font } from './theme'

/** A barber's or the owner's photo (the public URL the web stores in avatar_url); initials only when there is none
 * or it fails to load. */
/** `placeholder="person"`: the salon page's AvatarPlaceholder (person outline on cloud-200) instead of initials. */
export function Avatar({ name, url, size = 48, placeholder = 'initials' }: { name: string; url: string | null | undefined; size?: number; placeholder?: 'initials' | 'person' }) {
  const [failed, setFailed] = useState(false)
  const initials = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'
  const show = !!url && !failed
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: color.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
      {show ? <Image source={{ uri: url! }} style={{ width: size, height: size }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
        : placeholder === 'person'
          ? <Svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="none" stroke={color.inkMuted} strokeWidth={1.75}><Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><Circle cx={12} cy={7} r={4} /></Svg>
          : <Text style={[font.body, { color: color.inkSecondary, fontWeight: '600' }]}>{initials}</Text>}
    </View>
  )
}
