import { describe, it, expect, vi, beforeEach } from 'vitest'

const st: { count: number; countErr: { code: string } | null; uploads: string[]; removed: string[]; inserted: unknown[]; row: { storage_path: string } | null; filters: [string, string][] } =
  { count: 0, countErr: null, uploads: [], removed: [], inserted: [], row: null, filters: [] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  from: () => {
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: (_c: string, o?: { head?: boolean }) => { if (o?.head) return { eq: async () => ({ count: st.count, error: st.countErr }) }; return b },
      eq: (k: string, v: string) => { st.filters.push([k, v]); return b },
      maybeSingle: async () => ({ data: st.row, error: null }),
      insert: async (r: unknown) => { st.inserted.push(r); return { error: null } },
      delete: () => b, then: (f: (x: unknown) => unknown) => f({ error: null }),
    })
    return b
  },
  storage: { from: () => ({ upload: async (p: string) => { st.uploads.push(p); return { error: null } }, remove: async (p: string[]) => { st.removed.push(...p); return { error: null } }, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://cdn/${p}` } }) }) },
} }))
vi.mock('./jpeg', () => ({ stripJpegMetadata: (b: Buffer) => (b[0] === 0xff ? b : null) }))

import { addWork, deleteWork, MAX_WORKS } from './works'

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
beforeEach(() => { st.count = 0; st.countErr = null; st.uploads = []; st.removed = []; st.inserted = []; st.row = null; st.filters = [] })

describe('salon works', () => {
  it('stores a cleaned JPEG under the org folder with the rights version', async () => {
    expect(await addWork('org1', JPG, 'Mid fade')).toBe('ok')
    expect(st.uploads[0]).toMatch(/^org1\/[0-9a-f-]{36}\.jpg$/)
    expect(st.inserted[0]).toMatchObject({ org_id: 'org1', caption: 'Mid fade', rights_text_version: '2026-12-26.1' })
  })
  it('refuses non-JPEG, a full gallery, and reports a missing table as no_sql', async () => {
    expect(await addWork('org1', Buffer.from('png'), null)).toBe('invalid')
    st.count = MAX_WORKS; expect(await addWork('org1', JPG, null)).toBe('full')
    st.count = 0; st.countErr = { code: '42P01' }; expect(await addWork('org1', JPG, null)).toBe('no_sql')
    expect(st.uploads).toHaveLength(0)
  })
  it('delete looks up by id AND org (another salon cannot delete it)', async () => {
    expect(await deleteWork('org1', 'w1')).toBe('not_found')
    expect(st.filters).toEqual(expect.arrayContaining([['id', 'w1'], ['org_id', 'org1']]))
    st.row = { storage_path: 'org1/a.jpg' }
    expect(await deleteWork('org1', 'w1')).toBe('ok')
    expect(st.removed).toEqual(['org1/a.jpg'])
  })
})
