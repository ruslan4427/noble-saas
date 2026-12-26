import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { InterpretRequest, CutCardSchema } from '@/lib/ai-looks/schema'
import { getSession, availability } from '@/lib/ai-looks/service'
import { getProvider, ProviderError } from '@/lib/ai-looks/provider'
import { stripNames } from '@/lib/ai-looks/prompts'
import { allow, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

// Path B: words/vibe → cut card, shown to the client for confirmation. Does NOT use a try.
export async function POST(req: NextRequest) {
  // Kill switch first: while the feature is off every route is a plain 404, before any parsing.
  if (!aiFeatureOn()) return unavailable()
  let body: unknown
  try { body = await req.json() } catch { return fail(400, 'INVALID_DATA') }
  const parsed = InterpretRequest.safeParse(body)
  if (!parsed.success) return fail(400, 'INVALID_DATA')

  const session = await getSession(parsed.data.session_id, knownDevice(req))
  if (!session) return fail(401, 'SESSION_EXPIRED')
  if (!(await allow([{ scope: 'ai:interp', value: session.id, limit: 10, windowSeconds: 7200 }]))) return tooMany()
  if (!(await availability({ id: session.org_id })).ok) return unavailable()

  const text = parsed.data.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/https?:\/\/\S+/gi, '').trim()
  if (!text) return NextResponse.json({ ask: 'Tell us what you would like: the top, the sides, or both.' })
  try {
    const raw = await getProvider().interpret({ text, references: [], hair: parsed.data.answers })
    const card = CutCardSchema.safeParse(raw)
    if (!card.success) return NextResponse.json({ ask: 'Could you describe it a bit more? For example: shorter on the sides, 2 inches on top.' })
    if (card.data.notes) card.data.notes = stripNames(card.data.notes)
    if ((card.data.confidence ?? 1) < 0.5) return NextResponse.json({ ask: card.data.notes || 'Could you describe it a bit more, or add a reference photo?' })
    return NextResponse.json({ card: card.data })
  } catch (e) {
    logger.warn({ event: 'ai_interpret_failed', orgId: session.org_id, code: e instanceof ProviderError ? e.code : 'error' })
    return fail(503, 'TRY_AGAIN')
  }
}
