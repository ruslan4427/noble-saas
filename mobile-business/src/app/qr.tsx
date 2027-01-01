import * as FileSystem from 'expo-file-system/legacy'
import * as MediaLibrary from 'expo-media-library'
import QRCode from 'qrcode'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, Share, Text, useWindowDimensions, View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { useSalon } from '@/lib/salon-context'
import { bookingLink } from '@/lib/salon'
import { clientAppLive, loadSalonCode } from '@/lib/data'
import { color, font, radius, space } from '@/lib/theme'
import { Button, Notice } from '@/lib/ui'

type SvgWithData = { toDataURL: (cb: (base64: string) => void, opts?: { width: number; height: number }) => void }

// The booking link as a big QR code, for the mirror or the counter. Saved to Photos as a PNG.
export default function Qr() {
  const { salon } = useSalon()
  const { width, height } = useWindowDimensions()
  const ref = useRef<SvgWithData | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const link = salon ? bookingLink(salon.slug) : ''
  const [code, setCode] = useState<string | null>(null)
  const orgId = salon?.id
  useEffect(() => {
    if (!orgId) return
    let live = true
    // The code only once the client app is in the stores (CLIENT_APP_STORE_LINKS); the QR is always shown.
    void Promise.all([clientAppLive(), loadSalonCode(orgId)]).then(([on, c]) => { if (live) setCode(on ? c : null) })
    return () => { live = false }
  }, [orgId])
  const qr = useMemo(() => (link ? QRCode.create(link, { errorCorrectionLevel: 'M' }).modules : null), [link])
  if (!salon || !qr) return null

  const quiet = 4, n = qr.size + quiet * 2
  const side = Math.min(width - space(8), 360, Math.round(height * 0.34)) // the code card and both buttons fit without scrolling
  const cells: React.ReactNode[] = []
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
    if (qr.data[y * qr.size + x]) cells.push(<Rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} fill="#000" />)
  }

  async function save() {
    setBusy(true); setMsg(null)
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo'])
      if (!perm.granted) { setMsg({ tone: 'danger', text: 'Photos are off for noblelink. Turn access on in your phone’s Settings.' }); return }
      const base64 = await new Promise<string>((resolve) => ref.current!.toDataURL(resolve, { width: 1200, height: 1200 }))
      const file = `${FileSystem.cacheDirectory}noble-qr-${salon!.slug}.png`
      await FileSystem.writeAsStringAsync(file, base64, { encoding: FileSystem.EncodingType.Base64 })
      await MediaLibrary.saveToLibraryAsync(file)
      setMsg({ tone: 'ok', text: 'Saved to Photos.' })
    } catch {
      setMsg({ tone: 'danger', text: 'Could not save the QR code. Please try again.' })
    } finally { setBusy(false) }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: color.bg }} contentContainerStyle={{ alignItems: 'center', padding: space(4), paddingBottom: space(8), gap: space(4) }}>
      <Text style={[font.h2, { color: color.ink, textAlign: 'center' }]}>{salon.name}</Text>
      <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: space(2) }} accessible accessibilityRole="image" accessibilityLabel={`QR code for ${link}`}>
        <Svg ref={ref as never} width={side} height={side} viewBox={`0 0 ${n} ${n}`}>
          <Rect x={0} y={0} width={n} height={n} fill="#fff" />
          {cells}
        </Svg>
      </View>
      <Text style={[font.body, { color: color.inkSecondary }]} selectable>{link.replace(/^https?:\/\//, '')}</Text>
      <Text style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>Clients point their camera here to book.</Text>
      {code && (
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space(1), backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card, padding: space(4) }}
          accessible accessibilityLabel={`Salon code ${code.split('').join(' ')}. Clients type it in the noblelink app to find your salon.`}>
          <Text style={[font.small, { color: color.inkSecondary, fontWeight: '600' }]}>Salon code</Text>
          <Text style={[font.h2, { color: color.ink, letterSpacing: 2 }]} selectable>{code}</Text>
          <Text style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>Clients type it in the noblelink app to find your salon.</Text>
        </View>
      )}
      {msg && <Notice tone={msg.tone} text={msg.text} />}
      <View style={{ alignSelf: 'stretch', gap: space(2) }}>
        <Button title="Save to Photos" busy={busy} disabled={busy} onPress={save} />
        <Button title="Share link" tone="secondary" onPress={() => Share.share({ message: link, url: link })} />
      </View>
    </ScrollView>
  )
}
