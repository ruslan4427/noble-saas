import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { aiFeatureOn, AI_OWNER_TERMS_VERSION } from '@/lib/ai-looks/config'
import { ownerState, setOwnerAi } from '@/lib/ai-looks/service'
import { requireOrgOwner } from '@/lib/auth'
import { fail, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

// Owner settings for the AI consultant: state (GET) and the toggle with terms acceptance (POST).
export async function GET(req: NextRequest) {
  if (!aiFeatureOn()) return unavailable()
  const auth = await requireOrgOwner(req, req.nextUrl.searchParams.get('org_id'))
  if (!auth.ok) return auth.response
  const state = await ownerState(auth.orgId)
  if (!state) return unavailable()  // SQL not run yet
  return NextResponse.json({ ...state, current_terms_version: AI_OWNER_TERMS_VERSION })
}

const Body = z.object({ org_id: z.string().uuid(), enabled: z.boolean(), accept_terms_version: z.string().max(40).optional() })

export async function POST(req: NextRequest) {
  if (!aiFeatureOn()) return unavailable()
  let body: unknown
  try { body = await req.json() } catch { return fail(400, 'INVALID_DATA') }
  const parsed = Body.safeParse(body)
  if (!parsed.success) return fail(400, 'INVALID_DATA')
  const auth = await requireOrgOwner(req, parsed.data.org_id)
  if (!auth.ok) return auth.response
  const state = await ownerState(auth.orgId)
  if (!state) return unavailable()
  const r = await setOwnerAi(auth.orgId, parsed.data.enabled, parsed.data.accept_terms_version, state, AI_OWNER_TERMS_VERSION)
  if (r === 'terms') return fail(409, 'TERMS_REQUIRED', { current_terms_version: AI_OWNER_TERMS_VERSION })
  if (r === 'failed') return fail(503, 'TRY_AGAIN')
  logger.info({ event: 'ai_owner_toggle', orgId: auth.orgId, enabled: parsed.data.enabled, termsVersion: AI_OWNER_TERMS_VERSION })
  return NextResponse.json({ ...(await ownerState(auth.orgId)), current_terms_version: AI_OWNER_TERMS_VERSION })
}
