import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { AI_LIMITS, aiFeatureOn } from '@/lib/ai-looks/config'
import { availability, draftImage, getSession, recordUsage, saveSideDraft, sideDraftState } from '@/lib/ai-looks/service'
import { SIDE_PROMPT } from '@/lib/ai-looks/prompts'
import { getProvider, ProviderError } from '@/lib/ai-looks/provider'
import { fullCheck } from '@/lib/ai-looks/check'
import { postCheckFails } from '@/lib/ai-looks/hair-analysis'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const Fields = z.object({ session_id: z.string().uuid(), draft_id: z.string().uuid() })

// Addendum A5: one side view per client, only for the look they picked. Does not use a try; counted as
// one image in the salon cap and the budget. The photo is in memory for this request only.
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
  if (!(await allow([{ scope: 'ai:side:ip', value: clientIp(req), limit: 6, windowSeconds: 600 }]))) return tooMany()

  const session = await getSession(parsed.data.session_id, knownDevice(req))
  if (!session) return fail(401, 'SESSION_EXPIRED')
  if (!(await availability({ id: session.org_id })).ok) return unavailable()
  const state = await sideDraftState(session.id, parsed.data.draft_id)
  if (state !== 'none') return fail(429, 'SIDE_USED')
  const front = await draftImage(session.id, parsed.data.draft_id)
  if (!front) return fail(404, 'NOT_FOUND')

  try {
    const provider = getProvider()
    const photoBuf = Buffer.from(await photo.arrayBuffer())
    const beforeP = provider.analyzeHair(photoBuf)
    beforeP.catch(() => {})
    const out = await provider.generate({ photo: photoBuf, references: [front], prompt: SIDE_PROMPT, timeoutMs: 36_000 })
    if (!out.mock) {
      // Same rule as the front view: the side view must not add hair where the client has none.
      const [check, before, after] = await Promise.all([fullCheck(provider, photoBuf, out.image), beforeP, provider.analyzeHair(out.image)])
      // The side shows the back of the hair that a front photo hides, so "longer" is not judged here; colour is.
      if (postCheckFails(before, after, { ...check, longer: false })) {
        await recordUsage(session.org_id, AI_LIMITS.estCostPerImageUsd)
        logger.warn({ event: 'ai_side_rejected', orgId: session.org_id, zones: check.zones.length, hairline: check.hairline_lowered })
        return fail(422, 'LOOK_ADDED_HAIR')
      }
    }
    await saveSideDraft(session.id, parsed.data.draft_id, out.image)
    await recordUsage(session.org_id, out.mock ? 0 : AI_LIMITS.estCostPerImageUsd)
    logger.info({ event: 'ai_side_generated', orgId: session.org_id, ms: out.ms, mock: out.mock })
    return NextResponse.json({ image: `data:${out.mime};base64,${out.image.toString('base64')}`, mock: out.mock, approximate: true })
  } catch (e) {
    const code = e instanceof ProviderError ? e.code : 'error'
    logger.warn({ event: 'ai_side_failed', orgId: session.org_id, code })
    return fail(code === 'blocked' ? 422 : 503, code === 'blocked' ? 'PHOTO_NOT_USABLE' : 'TRY_AGAIN')
  }
}
