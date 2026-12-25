import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { AttachRequest } from '@/lib/ai-looks/schema'
import { attachDraft, getSession } from '@/lib/ai-looks/service'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

// After the booking is created: attach the chosen preview to it (only with share consent).
// While the kill switch is off this is a 404 too (nothing can be attached).
export async function POST(req: NextRequest) {
  // Kill switch first: while the feature is off every route is a plain 404, before any parsing.
  if (!aiFeatureOn()) return unavailable()
  let body: unknown
  try { body = await req.json() } catch { return fail(400, 'INVALID_DATA') }
  const parsed = AttachRequest.safeParse(body)
  if (!parsed.success) return fail(400, 'INVALID_DATA')
  if (!(await allow([{ scope: 'ai:attach:ip', value: clientIp(req), limit: 10, windowSeconds: 600 }]))) return tooMany()

  const session = await getSession(parsed.data.session_id, knownDevice(req))
  if (!session) return fail(401, 'SESSION_EXPIRED')
  const r = await attachDraft(session, parsed.data.draft_id, parsed.data.booking_id)
  logger.info({ event: 'ai_attach', orgId: session.org_id, result: r })
  if (r === 'ok') return NextResponse.json({ ok: true })
  if (r === 'not_found') return fail(404, 'NOT_FOUND')
  if (r === 'forbidden') return fail(403, 'FORBIDDEN')
  if (r === 'exists') return fail(409, 'ALREADY_ATTACHED')
  return fail(503, 'TRY_AGAIN')
}
