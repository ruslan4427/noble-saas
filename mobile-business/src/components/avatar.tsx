import { useState } from 'react'
import { ActionSheetIOS, Alert, Image, Platform, Pressable, Text, View } from 'react-native'
import { pickAndUpload } from '@/lib/photo'
import { color, font, space } from '@/lib/theme'

/** Round photo with initials as the fallback; tap to take, choose or remove a photo. */
export function AvatarPicker({ name, url, path, onChange, size = 64 }: { name: string; url: string | null | undefined; path: string; onChange: (url: string | null) => Promise<void>; size?: number }) {
  const [busy, setBusy] = useState(false)
  const initials = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'

  async function run(source: 'camera' | 'library') {
    setBusy(true)
    const r = await pickAndUpload(source, path)
    if (r.ok) await onChange(r.url).catch((e: Error) => Alert.alert(e.message))
    else if (r.reason === 'denied') Alert.alert(source === 'camera' ? 'Camera is off for Noble' : 'Photos are off for Noble', 'Turn access on in your phone’s Settings.')
    else if (r.reason === 'failed') Alert.alert('Could not upload the photo. Please try again.')
    setBusy(false)
  }
  function menu() {
    const options = ['Take photo', 'Choose from library', ...(url ? ['Remove photo'] : []), 'Cancel']
    const act = (i: number) => {
      if (options[i] === 'Take photo') void run('camera')
      else if (options[i] === 'Choose from library') void run('library')
      else if (options[i] === 'Remove photo') void onChange(null)
    }
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: url ? 2 : undefined }, act)
    else Alert.alert('Photo', undefined, options.slice(0, -1).map((o, i) => ({ text: o, onPress: () => act(i) })).concat([{ text: 'Cancel', onPress: () => {} }]))
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={url ? `Change photo of ${name}` : `Add photo of ${name}`} onPress={menu} disabled={busy}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: color.surfaceMuted, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1 }}>
        {url ? <Image source={{ uri: url }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors /> : <Text style={[font.h2, { color: color.inkSecondary }]}>{initials}</Text>}
      </View>
      <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>{busy ? 'Uploading…' : url ? 'Change photo' : 'Add photo'}</Text>
    </Pressable>
  )
}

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
