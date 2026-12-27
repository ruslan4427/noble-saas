import * as FileSystem from 'expo-file-system/legacy'
import * as MediaLibrary from 'expo-media-library'
import QRCode from 'qrcode'
import { useMemo, useRef, useState } from 'react'
import { Share, Text, useWindowDimensions, View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { API_BASE } from '@/lib/config'
import { useSalon } from '@/lib/salon-context'
import { color, font, space } from '@/lib/theme'
import { Button, Notice } from '@/lib/ui'

type SvgWithData = { toDataURL: (cb: (base64: string) => void, opts?: { width: number; height: number }) => void }

// The booking link as a big QR code, for the mirror or the counter. Saved to Photos as a PNG.
export default function Qr() {
  const { salon } = useSalon()
  const { width } = useWindowDimensions()
  const ref = useRef<SvgWithData | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const link = salon ? `${API_BASE}/${salon.slug}` : ''
  const qr = useMemo(() => (link ? QRCode.create(link, { errorCorrectionLevel: 'M' }).modules : null), [link])
  if (!salon || !qr) return null

  const quiet = 4, n = qr.size + quiet * 2
  const side = Math.min(width - space(8), 360)
  const cells: React.ReactNode[] = []
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
    if (qr.data[y * qr.size + x]) cells.push(<Rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} fill="#000" />)
  }

  async function save() {
    setBusy(true); setMsg(null)
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo'])
      if (!perm.granted) { setMsg({ tone: 'danger', text: 'Photos are off for Noble. Turn access on in your phone’s Settings.' }); return }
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
    <View style={{ flex: 1, alignItems: 'center', padding: space(4), gap: space(4), backgroundColor: color.bg }}>
      <Text style={[font.h2, { color: color.ink, textAlign: 'center' }]}>{salon.name}</Text>
      <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: space(2) }} accessible accessibilityRole="image" accessibilityLabel={`QR code for ${link}`}>
        <Svg ref={ref as never} width={side} height={side} viewBox={`0 0 ${n} ${n}`}>
          <Rect x={0} y={0} width={n} height={n} fill="#fff" />
          {cells}
        </Svg>
      </View>
      <Text style={[font.body, { color: color.inkSecondary }]} selectable>{link.replace(/^https?:\/\//, '')}</Text>
      <Text style={[font.small, { color: color.inkMuted, textAlign: 'center' }]}>Clients point their camera here to book.</Text>
      {msg && <Notice tone={msg.tone} text={msg.text} />}
      <View style={{ alignSelf: 'stretch', gap: space(2) }}>
        <Button title="Save to Photos" busy={busy} disabled={busy} onPress={save} />
        <Button title="Share link" tone="secondary" onPress={() => Share.share({ message: link, url: link })} />
      </View>
    </View>
  )
}
