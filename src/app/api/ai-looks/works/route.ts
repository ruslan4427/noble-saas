import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { aiFeatureOn } from '@/lib/ai-looks/config'
import { availability } from '@/lib/ai-looks/service'
import { addWork, deleteWork, listWorks, MAX_WORK_BYTES, WORKS_RIGHTS_VERSION } from '@/lib/ai-looks/works'
import { requireOrgOwner } from '@/lib/auth'
import { fail, unavailable } from '@/lib/ai-looks/http'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Addendum A3 · "Our work". GET ?slug= (public, only while the consultant is on for that salon): URLs and
// captions. GET ?org_id= (owner): the same plus whether the SQL has run. POST (owner, multipart): one JPEG
// with a rights confirmation. DELETE ?org_id=&id= (owner).
export async function GET(req: NextRequest) {
  if (!aiFeatureOn()) return unavailable()
  const slug = req.nextUrl.searchParams.get('slug')
  if (slug !== null) {
    if (!slug || slug.length > 80) return NextResponse.json({ works: [] })
    const a = await availability({ slug })
    if (!a.ok) return NextResponse.json({ works: [] })
    return NextResponse.json({ works: (await listWorks(a.org.id)).works })
  }
  const auth = await requireOrgOwner(req, req.nextUrl.searchParams.get('org_id'))
  if (!auth.ok) return auth.response
  const r = await listWorks(auth.orgId)
  return NextResponse.json({ ...r, rights_version: WORKS_RIGHTS_VERSION })
}

const Fields = z.object({
  org_id: z.string().uuid(),
  caption: z.string().max(60).optional(),
  rights_confirmed: z.literal(true),
  rights_version: z.literal(WORKS_RIGHTS_VERSION),
})

export async function POST(req: NextRequest) {
  if (!aiFeatureOn()) return unavailable()
  let form: FormData
  try { form = await req.formData() } catch { return fail(400, 'INVALID_DATA') }
  let raw: unknown
  try { raw = JSON.parse(String(form.get('fields') ?? '')) } catch { return fail(400, 'INVALID_DATA') }
  const parsed = Fields.safeParse(raw)
  if (!parsed.success) return fail(400, 'RIGHTS_REQUIRED')
  const photo = form.get('photo')
  if (!(photo instanceof Blob) || photo.type !== 'image/jpeg' || photo.size === 0 || photo.size > MAX_WORK_BYTES) return fail(413, 'PHOTO_INVALID')
  if (!(await allow([{ scope: 'ai:works:ip', value: clientIp(req), limit: 30, windowSeconds: 600 }]))) return tooMany()
  const auth = await requireOrgOwner(req, parsed.data.org_id)
  if (!auth.ok) return auth.response
  // Shown as text only (never in a prompt): drop control characters and links.
  const caption = (parsed.data.caption ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, 60) || null
  const r = await addWork(auth.orgId, Buffer.from(await photo.arrayBuffer()), caption)
  if (r === 'no_sql') return fail(409, 'WORKS_NEED_SQL')
  if (r === 'full') return fail(409, 'WORKS_FULL')
  if (r === 'invalid') return fail(413, 'PHOTO_INVALID')
  if (r === 'failed') return fail(503, 'TRY_AGAIN')
  logger.info({ event: 'ai_work_added', orgId: auth.orgId, rightsVersion: WORKS_RIGHTS_VERSION })
  return NextResponse.json(await listWorks(auth.orgId))
}

export async function DELETE(req: NextRequest) {
  if (!aiFeatureOn()) return unavailable()
  const id = req.nextUrl.searchParams.get('id') ?? ''
  if (!z.string().uuid().safeParse(id).success) return fail(400, 'INVALID_DATA')
  const auth = await requireOrgOwner(req, req.nextUrl.searchParams.get('org_id'))
  if (!auth.ok) return auth.response
  const r = await deleteWork(auth.orgId, id)
  if (r === 'not_found') return fail(404, 'NOT_FOUND')
  if (r === 'failed') return fail(503, 'TRY_AGAIN')
  logger.info({ event: 'ai_work_deleted', orgId: auth.orgId })
  return NextResponse.json(await listWorks(auth.orgId))
}
