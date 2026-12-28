import { useState } from 'react'
import { Image, Text, View } from 'react-native'
import { color, font } from './theme'

/** A barber's or the owner's photo (the public URL the web stores in avatar_url); initials only when there is none
 * or it fails to load. */
export function Avatar({ name, url, size = 48 }: { name: string; url: string | null | undefined; size?: number }) {
  const [failed, setFailed] = useState(false)
  const initials = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'
  const show = !!url && !failed
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: color.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
      {show ? <Image source={{ uri: url! }} style={{ width: size, height: size }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
        : <Text style={[font.body, { color: color.inkSecondary, fontWeight: '600' }]}>{initials}</Text>}
    </View>
  )
}
