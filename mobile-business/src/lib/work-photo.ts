// "Our work" photo: camera or library, 3:4 crop, max 1080 px wide JPEG under the server's 1 MB limit.
import * as ImageManipulator from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

export async function pickWorkPhoto(source: 'camera' | 'library'): Promise<{ uri: string } | 'denied' | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) return 'denied'
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [3, 4], quality: 1 }
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
  if (r.canceled || !r.assets[0]) return null
  for (const [w, q] of [[1080, 0.8], [900, 0.7], [720, 0.6]] as const) {
    const out = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: w } }], { compress: q, format: ImageManipulator.SaveFormat.JPEG })
    const size = (await (await fetch(out.uri)).blob()).size
    if (size < 950_000) return { uri: out.uri }
  }
  return null
}
