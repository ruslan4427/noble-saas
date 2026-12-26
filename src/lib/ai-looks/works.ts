// Spec 003 addendum A3 · "Our work": the salon's own haircut photos, shown to clients in the AI consultant
// (a strip in "I don't know what I want"; a client can use one as a haircut reference). Owner-only writes,
// each photo with a rights confirmation (version + time). Public bucket: marketing images, no client data.
// Table and bucket come from specs/003-ai-hairstyle/sql/salon_works.sql; before it runs → empty / 'no_sql'.
import { randomUUID } from 'crypto'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { stripJpegMetadata } from './jpeg'

export const WORKS_BUCKET = 'salon-works'
export const MAX_WORKS = 12
export const MAX_WORK_BYTES = 1_000_000
/** Bump when the confirmation text changes (AiLooksSettings: works.confirm). */
export const WORKS_RIGHTS_VERSION = '2026-12-26.1'

export interface Work { id: string; url: string; caption: string | null }

const missing = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /salon_works|does not exist|schema cache/i.test(e.message ?? ''))
const url = (path: string) => db.storage.from(WORKS_BUCKET).getPublicUrl(path).data.publicUrl

export async function listWorks(orgId: string): Promise<{ ready: boolean; works: Work[] }> {
  const { data, error } = await db.from('salon_works').select('id, storage_path, caption').eq('org_id', orgId).order('created_at', { ascending: false }).limit(MAX_WORKS)
  if (error) return { ready: !missing(error), works: [] }
  return { ready: true, works: (data ?? []).map((w) => ({ id: w.id, url: url(w.storage_path), caption: w.caption })) }
}

export async function addWork(orgId: string, photo: Buffer, caption: string | null): Promise<'ok' | 'no_sql' | 'full' | 'invalid' | 'failed'> {
  const clean = stripJpegMetadata(photo)
  if (!clean) return 'invalid'
  const { count, error: cErr } = await db.from('salon_works').select('id', { count: 'exact', head: true }).eq('org_id', orgId)
  if (cErr) return missing(cErr) ? 'no_sql' : 'failed'
  if ((count ?? 0) >= MAX_WORKS) return 'full'
  const path = `${orgId}/${randomUUID()}.jpg`
  const up = await db.storage.from(WORKS_BUCKET).upload(path, clean, { contentType: 'image/jpeg', upsert: false })
  if (up.error) return /bucket/i.test(up.error.message) ? 'no_sql' : 'failed'
  const ins = await db.from('salon_works').insert({ org_id: orgId, storage_path: path, caption,
    rights_confirmed_at: new Date().toISOString(), rights_text_version: WORKS_RIGHTS_VERSION })
  if (ins.error) { await db.storage.from(WORKS_BUCKET).remove([path]); return missing(ins.error) ? 'no_sql' : 'failed' }
  return 'ok'
}

/** Only a work of this org: the id alone is not enough. */
export async function deleteWork(orgId: string, id: string): Promise<'ok' | 'not_found' | 'failed'> {
  const { data, error } = await db.from('salon_works').select('storage_path').eq('id', id).eq('org_id', orgId).maybeSingle()
  if (error) return 'failed'
  if (!data) return 'not_found'
  await db.storage.from(WORKS_BUCKET).remove([data.storage_path])
  const del = await db.from('salon_works').delete().eq('id', id).eq('org_id', orgId)
  return del.error ? 'failed' : 'ok'
}

export async function orgIdBySlug(slug: string): Promise<string | null> {
  const { data } = await db.from('organizations').select('id').eq('slug', slug).maybeSingle()
  return data?.id ?? null
}
