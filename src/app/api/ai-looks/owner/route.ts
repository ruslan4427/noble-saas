import { NextRequest, NextResponse } from 'next/server'
import { EXAMPLE_CARDS } from '@/lib/ai-looks/cards'
import { z } from 'zod'
import { aiFeatureOn, AI_LIMITS, AI_OWNER_TERMS_VERSION } from '@/lib/ai-looks/config'
import { ownerState, setOrgPrefs, setOwnerAi } from '@/lib/ai-looks/service'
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
  return NextResponse.json({ ...state, current_terms_version: AI_OWNER_TERMS_VERSION, cards: CARDS })
}

const CARD_IDS = new Set(EXAMPLE_CARDS.map((c) => c.id))
// spec 007: the business app's style picker (images at /ai-looks/cards/<image>.webp)
const CARDS = EXAMPLE_CARDS.map((c) => ({ id: c.id, name: c.name, image: c.image }))
const Body = z.object({
  org_id: z.string().uuid(),
  enabled: z.boolean().optional(),
  accept_terms_version: z.string().max(40).optional(),
  // Barber settings (addendum A3): 1–3 tries; at least 4 known styles, or null for all.
  tries_per_client: z.number().int().min(1).max(AI_LIMITS.triesPerClient).optional(),
  card_ids: z.array(z.string().refine((id) => CARD_IDS.has(id))).min(4).max(40).nullable().optional(),
  // addendum-women §1: barbershop → men, women's salon → women, unisex → ask.
  catalog_default: z.enum(['men', 'women', 'ask']).optional(),
})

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
  const { enabled, tries_per_client, card_ids, catalog_default } = parsed.data
  if (enabled !== undefined) {
    const r = await setOwnerAi(auth.orgId, enabled, parsed.data.accept_terms_version, state, AI_OWNER_TERMS_VERSION)
    if (r === 'terms') return fail(409, 'TERMS_REQUIRED', { current_terms_version: AI_OWNER_TERMS_VERSION })
    if (r === 'failed') return fail(503, 'TRY_AGAIN')
  }
  if (tries_per_client !== undefined || card_ids !== undefined || catalog_default !== undefined) {
    const p = await setOrgPrefs(auth.orgId, { tries: tries_per_client, cards: card_ids === undefined ? undefined : card_ids && [...new Set(card_ids)], catalog: catalog_default })
    if (p === 'no_sql') return fail(409, 'SETTINGS_NEED_SQL')
    if (p === 'failed') return fail(503, 'TRY_AGAIN')
  }
  logger.info({ event: 'ai_owner_settings', orgId: auth.orgId, enabled, tries: tries_per_client, cards: card_ids === undefined ? undefined : card_ids?.length ?? 'all', catalog: catalog_default, termsVersion: AI_OWNER_TERMS_VERSION })
  return NextResponse.json({ ...(await ownerState(auth.orgId)), current_terms_version: AI_OWNER_TERMS_VERSION })
}
