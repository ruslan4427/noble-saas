// Spec 006 · the AI look (spec 003) in the client app: the same /api/ai-looks/* endpoints as the salon page, the same
// device cookie (the phone keeps it like a browser), the same limits and consent. Photos stay on the phone until
// a request needs them; the server deletes them as on the web.
import * as FileSystem from 'expo-file-system/legacy'
import * as ImageManipulator from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import * as MediaLibrary from 'expo-media-library'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { call } from '@core/http'
import { API_BASE } from '@/lib/config'

/** What the salon page keeps as AiLookChoice; the original photo is a local file, sent only with share consent. */
export interface AiLookChoice {
  slug: string
  sessionId: string
  draftId: string
  image: string
  cutCardText: string
  attach: boolean
  originalUri?: string
  sideImage?: string
}

/** catalog: which styles open first (addendum-women §1: men / women / ask); test: the friends test salon. */
export interface AiStatus { available: boolean; tries: number; cards: string[] | null; unlimited: boolean; catalog: 'men' | 'women' | 'ask'; test: boolean }

/** GET /api/ai-looks/status: is the consultant offered for this salon (kill switch, owner setting, terms, plan). */
export async function aiStatus(slug: string): Promise<AiStatus> {
  try {
    const j = await call<{ available?: boolean; tries_per_client?: number; card_ids?: unknown; unlimited?: boolean; catalog_default?: unknown; test?: boolean }>(`/api/ai-looks/status?slug=${encodeURIComponent(slug)}`)
    return { available: !!j.available, tries: Number(j.tries_per_client) || 3, cards: Array.isArray(j.card_ids) ? (j.card_ids as string[]) : null, unlimited: j.unlimited === true,
      catalog: j.catalog_default === 'women' || j.catalog_default === 'ask' ? j.catalog_default : 'men', test: j.test === true }
  } catch { return { available: false, tries: 3, cards: null, unlimited: false, catalog: 'men', test: false } }
}

/** A JPEG on the phone to send in a multipart request. */
export interface JpegFile { field: string; uri: string; filename: string }

// Expo's fetch takes no React Native { uri } FormData parts, so the multipart body is built here: the same
// `fields` JSON + JPEG parts the salon page sends with FormData.
async function multipart(fields: object, files: JpegFile[]): Promise<{ body: Uint8Array; contentType: string }> {
  const boundary = `----NobleAiLook${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  const enc = new TextEncoder()
  const parts: Uint8Array[] = [enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="fields"\r\n\r\n${JSON.stringify(fields)}\r\n`)]
  for (const f of files) {
    const b64 = await FileSystem.readAsStringAsync(f.uri, { encoding: FileSystem.EncodingType.Base64 })
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${f.field}"; filename="${f.filename}"\r\nContent-Type: image/jpeg\r\n\r\n`), bytes, enc.encode('\r\n'))
  }
  parts.push(enc.encode(`--${boundary}--\r\n`))
  const body = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { body.set(p, o); o += p.length }
  return { body, contentType: `multipart/form-data; boundary=${boundary}` }
}

/** POST fields + photos to an /api/ai-looks route (analyze, generate, side, attach). */
export async function aiPost<T>(path: string, fields: object, files: JpegFile[]): Promise<T> {
  const m = await multipart(fields, files)
  return call<T>(path, { method: 'POST', body: m.body as unknown as BodyInit, headers: { 'Content-Type': m.contentType } })
}

/** The salon page's toJpeg: longest side ≤ max, JPEG re-encode (drops EXIF, incl. location). */
export async function toJpeg(uri: string, width: number, height: number, max = 1024, quality = 0.85): Promise<string> {
  const scale = Math.min(1, max / Math.max(width || max, height || max))
  const resize = width >= height ? { width: Math.round((width || max) * scale) } : { height: Math.round((height || max) * scale) }
  const r = await ImageManipulator.manipulateAsync(uri, [{ resize }], { compress: quality, format: ImageManipulator.SaveFormat.JPEG })
  return r.uri
}

export type PickOutcome = { ok: true; uris: string[] } | { ok: false; reason: 'cancelled' | 'denied' | 'failed' }

/** Camera or library → JPEG files ready to send. `count` > 1 lets the library pick several (references). */
export async function pickPhotos(source: 'camera' | 'library', count = 1, max = 1024, quality = 0.85): Promise<PickOutcome> {
  try {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) return { ok: false, reason: 'denied' }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false, ...(source === 'camera' ? { cameraType: ImagePicker.CameraType.front } : count > 1 ? { allowsMultipleSelection: true, selectionLimit: count } : {}) }
    const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts)
    if (r.canceled || !r.assets?.length) return { ok: false, reason: 'cancelled' }
    const uris = await Promise.all(r.assets.slice(0, count).map((a) => toJpeg(a.uri, a.width, a.height, max, quality)))
    return { ok: true, uris }
  } catch { return { ok: false, reason: 'failed' } }
}

/** A salon "Our work" photo as a haircut reference (path A), as the salon page does. */
export async function downloadAsJpeg(url: string): Promise<string> {
  const local = `${FileSystem.cacheDirectory}ai-work-${Date.now()}.img`
  const d = await FileSystem.downloadAsync(url, local)
  return toJpeg(d.uri, 0, 0, 768, 0.8)
}

/** "Save to my phone": the preview (a data URL) into Photos. */
export async function saveToPhotos(dataUrl: string): Promise<'ok' | 'denied' | 'failed'> {
  try {
    const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo'])
    if (!perm.granted) return 'denied'
    const file = `${FileSystem.cacheDirectory}noble-ai-look-${Date.now()}.jpg`
    await FileSystem.writeAsStringAsync(file, dataUrl.replace(/^data:[^,]+,/, ''), { encoding: FileSystem.EncodingType.Base64 })
    await MediaLibrary.saveToLibraryAsync(file)
    return 'ok'
  } catch { return 'failed' }
}

/** After POST /api/bookings: attach the shared look (best effort, never blocks; as attach-client.ts on the web). */
export async function attachAiLook(choice: AiLookChoice | null | undefined, bookingId: unknown): Promise<boolean> {
  if (!choice?.attach || typeof bookingId !== 'string' || !bookingId) return false
  const fields = { session_id: choice.sessionId, draft_id: choice.draftId, booking_id: bookingId, share_consent: true }
  try {
    if (choice.originalUri) await aiPost('/api/ai-looks/attach', fields, [{ field: 'original', uri: choice.originalUri, filename: 'original.jpg' }])
    else await call('/api/ai-looks/attach', { method: 'POST', body: JSON.stringify(fields) })
    return true
  } catch { return false }
}

/** Static pictures of the gallery (cards, style examples) are served by the web. */
export const webAsset = (path: string) => (path.startsWith('http') || path.startsWith('data:') ? path : `${API_BASE}${path}`)

// The look chosen for a salon, kept until it is attached to a booking (or removed). Memory only, like the web.
type Ctx = { choice: (slug: string) => AiLookChoice | null; set: (c: AiLookChoice | null, slug: string) => void; status: (slug: string) => AiStatus | null; load: (slug: string) => void }
const AiLookContext = createContext<Ctx>({ choice: () => null, set: () => {}, status: () => null, load: () => {} })

export function AiLookProvider({ children }: { children: ReactNode }) {
  const [choices, setChoices] = useState<Record<string, AiLookChoice | null>>({})
  const [statuses, setStatuses] = useState<Record<string, AiStatus>>({})
  const choice = useCallback((slug: string) => choices[slug] ?? null, [choices])
  const set = useCallback((c: AiLookChoice | null, slug: string) => setChoices((x) => ({ ...x, [slug]: c })), [])
  const asked = useRef(new Set<string>())
  const load = useCallback((slug: string) => {
    if (asked.current.has(slug)) return
    asked.current.add(slug)
    void aiStatus(slug).then((s) => setStatuses((x) => ({ ...x, [slug]: s })))
  }, [])
  const status = useCallback((slug: string) => statuses[slug] ?? null, [statuses])
  const v = useMemo(() => ({ choice, set, status, load }), [choice, set, status, load])
  return <AiLookContext.Provider value={v}>{children}</AiLookContext.Provider>
}

/** The salon's AI status (fetched once per app run) and the client's look for it. */
export function useAiLook(slug: string | undefined) {
  const c = useContext(AiLookContext)
  useEffect(() => { if (slug) c.load(slug) }, [slug, c])
  const st = slug ? c.status(slug) : null
  return { status: st, choice: slug ? c.choice(slug) : null, setChoice: (v: AiLookChoice | null) => slug && c.set(v, slug) }
}
