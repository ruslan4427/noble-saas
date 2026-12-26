import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { AI_LIMITS, aiFeatureOn } from '@/lib/ai-looks/config'
import { availability, getSession } from '@/lib/ai-looks/service'
import { getProvider, ProviderError } from '@/lib/ai-looks/provider'
import { publicAnalysis } from '@/lib/ai-looks/hair-analysis'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 20

const Fields = z.object({ session_id: z.string().uuid() })

// Where hair grows on the client's photo (hair, scalp, beard only), so the flow can be honest before a try
// is spent: a note in the hair step and example cards that suit this head. Does not use a try.
// The photo and the result stay in memory for this request: nothing is stored, nothing but the verdict is logged.
// The generate route runs its own analysis; this one only shapes the UI.
export async function POST(req: NextRequest) {
  // Kill switch first: while the feature is off every route is a plain 404, before any parsing.
  if (!aiFeatureOn()) return unavailable()
  let form: FormData
  try { form = await req.formData() } catch { return fail(400, 'INVALID_DATA') }
  let fields: unknown
  try { fields = JSON.parse(String(form.get('fields') ?? '')) } catch { return fail(400, 'INVALID_DATA') }
  const parsed = Fields.safeParse(fields)
  if (!parsed.success) return fail(400, 'INVALID_DATA')
  const photo = form.get('photo')
  if (!(photo instanceof Blob) || photo.type !== 'image/jpeg' || photo.size === 0 || photo.size > AI_LIMITS.maxPhotoBytes) return fail(413, 'PHOTO_INVALID')
  if (!(await allow([{ scope: 'ai:analyze:ip', value: clientIp(req), limit: 20, windowSeconds: 600 }]))) return tooMany()

  const session = await getSession(parsed.data.session_id, knownDevice(req))
  if (!session) return fail(401, 'SESSION_EXPIRED')
  const avail = await availability({ id: session.org_id })
  if (!avail.ok) return unavailable()
  // Per-session cap, except for test salons (AI_UNLIMITED_SLUGS); the per-IP cap above always applies.
  if (!avail.org.unlimited && !(await allow([{ scope: 'ai:analyze:session', value: session.id, limit: 6, windowSeconds: 3600 }]))) return tooMany()

  try {
    const a = await getProvider().analyzeHair(Buffer.from(await photo.arrayBuffer()))
    logger.info({ event: 'ai_hair_analyzed', orgId: session.org_id, usable: a.usable })
    return NextResponse.json({ analysis: publicAnalysis(a) })
  } catch (e) {
    const code = e instanceof ProviderError ? e.code : 'error'
    logger.warn({ event: 'ai_hair_analyze_failed', orgId: session.org_id, code })
    return fail(code === 'blocked' ? 422 : 503, code === 'blocked' ? 'PHOTO_NOT_USABLE' : 'TRY_AGAIN')
  }
}
