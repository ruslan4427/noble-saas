import { NextRequest, NextResponse } from 'next/server'
import { aiFeatureOn, testSalon } from '@/lib/ai-looks/config'
import { TestEventSchema, testEventRow } from '@/lib/ai-looks/test-events'
import { supabaseAdmin } from '@/lib/supabase-server'
import { allow, clientIp } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

// addendum-women §5: usability events, only for the friends test salon (AI_TEST_SLUGS until AI_TEST_UNTIL).
// Accepts sendBeacon (text/plain). Best effort: analytics never breaks the flow, so every outcome is 204.
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 })
  if (!aiFeatureOn()) return done
  let body: unknown
  try { body = JSON.parse(await req.text()) } catch { return done }
  const parsed = TestEventSchema.safeParse(body)
  if (!parsed.success || !testSalon(parsed.data.slug)) return done
  if (!(await allow([{ scope: 'ai:test-event:ip', value: clientIp(req), limit: 400, windowSeconds: 3600 }]))) return done
  try {
    const { error } = await supabaseAdmin.from('ai_test_events').insert(testEventRow(parsed.data))
    if (error) logger.warn({ event: 'ai_test_event_failed', code: error.code })
  } catch {
    logger.warn({ event: 'ai_test_event_failed' })
  }
  return done
}
