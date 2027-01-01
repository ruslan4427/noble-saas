import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useRef } from 'react'
import { Linking, Text, View } from 'react-native'
import { parseSalonInput } from '@shared/salon-code'
import { Button } from '@/components/ui'
import { color, font, radius, space } from '@/lib/theme'

// Scan the barbershop's QR (its booking link). Anything that is not a Noble salon link is ignored, so a random QR
// in view does nothing. The link screen resolves and confirms the salon.
export default function Scan() {
  const router = useRouter()
  const [perm, ask] = useCameraPermissions()
  const done = useRef(false)

  if (!perm) return <View style={{ flex: 1, backgroundColor: color.bg }} />
  if (!perm.granted) {
    return (
      <View style={{ flex: 1, padding: space(4), gap: space(4), justifyContent: 'center', backgroundColor: color.bg }}>
        <Text style={[font.h2, { color: color.ink }]}>Camera access</Text>
        <Text style={[font.body, { color: color.inkSecondary }]}>noblelink uses the camera only to read your barbershop’s QR code. Nothing is recorded.</Text>
        {perm.canAskAgain
          ? <Button title="Allow camera" onPress={() => void ask()} />
          : <Button title="Open Settings" onPress={() => void Linking.openSettings()} />}
        <Button title="Use the link or the code instead" tone="secondary" onPress={() => router.back()} />
      </View>
    )
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current || !parseSalonInput(data).some((r) => r.kind === 'slug') || !/^https?:\/\//i.test(data)) return
          done.current = true
          router.navigate({ pathname: '/link', params: { q: data } })
        }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 240, height: 240, borderRadius: radius.card, borderWidth: 3, borderColor: '#fff' }} />
        <Text style={[font.body, { color: '#fff', marginTop: space(4), fontWeight: '600' }]}>Point at the QR code</Text>
      </View>
    </View>
  )
}
