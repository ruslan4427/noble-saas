import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { SessionRequest } from '@/lib/ai-looks/schema'
import { availability, createSession, triesToday } from '@/lib/ai-looks/service'
import { AI_LIMITS, AI_TEST_LIMITS, UNLIMITED_TRIES } from '@/lib/ai-looks/config'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { deviceId, fail, setDeviceCookie, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

// Step 1 of the client flow: consent (3 boxes) → anonymous AI session. No photo yet.
export async function POST(req: NextRequest) {
  // Kill switch first: while the feature is off every route is a plain 404, before any parsing.
  if (!aiFeatureOn()) return unavailable()
  let body: unknown
  try { body = await req.json() } catch { return fail(400, 'INVALID_DATA') }
  const parsed = SessionRequest.safeParse(body)
  if (!parsed.success) return fail(400, 'CONSENT_REQUIRED')

  const ip = clientIp(req)
  if (!(await allow([{ scope: 'ai:session:ip', value: ip, limit: 10, windowSeconds: 3600 }]))) return tooMany()

  const a = await availability({ slug: parsed.data.slug })
  if (!a.ok) return unavailable()

  const device = deviceId(req)
  const session = await createSession(a.org, device.id, ip)
  if (!session) { logger.error({ event: 'ai_session_failed', orgId: a.org.id }); return fail(503, 'UNAVAILABLE') }
  const unlimited = !!a.org.unlimited
  const today = unlimited ? null : await triesToday(session)
  const perDevice = a.org.test ? AI_TEST_LIMITS.triesPerDevice : AI_LIMITS.triesPerDevicePerDay
  const triesLeft = today ? Math.max(0, Math.min(a.org.tries, perDevice - today.device)) : UNLIMITED_TRIES

  logger.info({ event: 'ai_session_created', orgId: a.org.id })
  const res = NextResponse.json({ session_id: session.id, tries_left: triesLeft, tries_per_client: a.org.tries, unlimited, test: !!a.org.test })
  return device.isNew ? setDeviceCookie(res, device.id) : res
}
