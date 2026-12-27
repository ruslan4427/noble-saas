// Photos for the booking page (spec 007 · 2c): the barber's or the owner's picture, from the camera or the
// library, square-cropped by the picker, resized to 512 px JPEG and stored where the web dashboard stores them
// (public bucket "avatars", same paths), so the salon page shows them the same way.
import * as ImageManipulator from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { AVATAR_BUCKET, avatarPublicUrl } from '@shared/avatars'
import { SUPABASE_URL } from '@/lib/config'
import { supabase } from '@/lib/supabase'

export type PickResult = { ok: true; url: string } | { ok: false; reason: 'cancelled' | 'denied' | 'failed' }

async function pick(source: 'camera' | 'library'): Promise<string | null | 'denied'> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) return 'denied'
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 }
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  return r.canceled ? null : r.assets[0]?.uri ?? null
}

/** `path` without extension, as on the web: `staff/<id>` or `managers/<org id>`. Returns the public URL. */
export async function pickAndUpload(source: 'camera' | 'library', path: string): Promise<PickResult> {
  try {
    const uri = await pick(source)
    if (uri === 'denied') return { ok: false, reason: 'denied' }
    if (!uri) return { ok: false, reason: 'cancelled' }
    // HEIC and large photos become a small JPEG (also drops EXIF, e.g. location)
    const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 512 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG })
    const body = await (await fetch(small.uri)).arrayBuffer()
    const file = `${path}.jpg`
    const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(file, body, { contentType: 'image/jpeg', upsert: true })
    if (error) return { ok: false, reason: 'failed' }
    return { ok: true, url: avatarPublicUrl(SUPABASE_URL, file) }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
