import { describe, it, expect, vi, beforeEach } from 'vitest'

// Prod bug 2026-12-26: generate → side → booking → attach ended in "not_found" and ai_looks stayed empty.
// Cause: the cut card was uploaded as .json into ai-drafts, a bucket that only accepts image/jpeg (the
// upload error was ignored). This fake storage enforces the same bucket rule as ai_looks.sql.
const st = vi.hoisted(() => ({
  files: new Map<string, { bytes: Buffer; type: string }>(),
  rows: { ai_looks: [] as Record<string, unknown>[], ai_consents: [] as Record<string, unknown>[] },
  booking: null as Record<string, unknown> | null,
}))
vi.mock('@/lib/supabase-server', () => {
  const bucket = (name: string) => ({
    upload: async (path: string, body: Buffer, opts: { contentType: string; upsert?: boolean }) => {
      const key = `${name}/${path}`
      if (opts.contentType !== 'image/jpeg') return { error: { message: 'mime type not supported' } }
      if (st.files.has(key) && !opts.upsert) return { error: { message: 'exists' } }
      st.files.set(key, { bytes: Buffer.from(body), type: opts.contentType }); return { error: null }
    },
    download: async (path: string) => {
      const f = st.files.get(`${name}/${path}`)
      return f ? { data: new Blob([new Uint8Array(f.bytes)]), error: null } : { data: null, error: { message: 'not found' } }
    },
    list: async (dir: string) => ({ data: [...st.files.keys()].filter((k) => k.startsWith(`${name}/${dir}/`)).map((k) => ({ name: k.slice(`${name}/${dir}/`.length) })), error: null }),
    remove: async (paths: string[]) => { for (const p of paths) st.files.delete(`${name}/${p}`); return { error: null } },
  })
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: () => b, eq: () => b,
      maybeSingle: async () => ({ data: table === 'bookings' ? st.booking : null, error: null }),
      insert: async (row: Record<string, unknown>) => { (st.rows as Record<string, Record<string, unknown>[]>)[table]?.push(row); return { error: null } },
    })
    return b
  }
  return { supabaseAdmin: { from, storage: { from: bucket } } }
})
import { attachDraft, saveDraft, saveSideDraft, lookFiles } from './service'
import { isJpeg, readComment } from './jpeg'

// A tiny valid JPEG skeleton: SOI, APP1 (pretend EXIF), DQT stub, SOS + data, EOI.
const jpeg = (tag: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x45, 0x78, 0xff, 0xdb, 0x00, 0x03, 0x01, 0xff, 0xda, 0x00, 0x02, tag, 0xff, 0xd9])
const session = { id: 'sess-1', org_id: 'org-1', device_hash: 'd', ip_hash: 'i', tries_used: 1, created_at: '2026-12-26T03:00:00Z', expires_at: '2026-12-26T05:00:00Z' }
const card = { card: { name: 'Buzz cut', top_in: 0.25, min_top_in: 0.2, sides: { type: 'clipper' as const }, back: 'tapered' as const, finish: 'even' }, answers: { texture: 'straight' as const, density: 'thin' as const, current_top_in: 0.3, styling_min: 1 }, path: 'examples' as const, achievable: true, weeks_to_grow: 0 }

beforeEach(() => {
  st.files.clear(); st.rows.ai_looks = []; st.rows.ai_consents = []
  st.booking = { id: 'book-1', org_id: 'org-1', date: '2026-12-27', status: 'confirmed', created_at: '2026-12-26T03:20:00Z' }
})

describe('full path: generate → side → booking → attach', () => {
  it('creates the ai_looks row with the look, the original and the side view', async () => {
    const draftId = await saveDraft(session.id, jpeg(1), card)                // generate
    expect([...st.files.keys()]).toEqual([`ai-drafts/${session.id}/${draftId}.jpg`]) // one file, accepted by the bucket
    await saveSideDraft(session.id, draftId, jpeg(2))                          // side
    const r = await attachDraft(session, draftId, 'book-1', jpeg(3))           // after POST /api/bookings
    expect(r).toBe('ok')
    expect(st.rows.ai_looks).toHaveLength(1)
    expect(st.rows.ai_looks[0]).toMatchObject({ org_id: 'org-1', booking_id: 'book-1', storage_path: 'org-1/book-1.jpg', path_kind: 'examples', delete_after: '2027-01-26' })
    expect((st.rows.ai_looks[0].cut_card as typeof card).card.name).toBe('Buzz cut')
    const f = lookFiles('org-1/book-1.jpg')
    for (const k of [f.look, f.original, f.side]) expect(st.files.has(`ai-looks/${k}`)).toBe(true)
    // Stored look carries no metadata: neither our card comment nor EXIF.
    const look = st.files.get(`ai-looks/${f.look}`)!.bytes
    expect(isJpeg(look)).toBe(true)
    expect(readComment(look)).toBeNull()
    expect(look.includes(Buffer.from([0xff, 0xe1]))).toBe(false)
    expect(st.rows.ai_consents[0]).toMatchObject({ kind: 'share', session_id: session.id })
    expect([...st.files.keys()].some((k) => k.startsWith('ai-drafts/'))).toBe(false) // drafts removed
  })
  it('still refuses a booking of another salon or made before the session', async () => {
    const draftId = await saveDraft(session.id, jpeg(1), card)
    st.booking = { ...st.booking!, org_id: 'org-2' }
    expect(await attachDraft(session, draftId, 'book-1')).toBe('forbidden')
    st.booking = { ...st.booking!, org_id: 'org-1', created_at: '2026-12-26T02:00:00Z' }
    expect(await attachDraft(session, draftId, 'book-1')).toBe('forbidden')
  })
  it('an unknown draft is not found', async () => {
    expect(await attachDraft(session, 'nope', 'book-1')).toBe('not_found')
  })
})
