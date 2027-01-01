import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { GenerateFields, CutCardSchema } from '@/lib/ai-looks/schema'
import { availability, getSession, triesToday, reserveTry, refundTry, recordUsage, saveDraft, IP_TRIES_PER_DAY } from '@/lib/ai-looks/service'
import { AI_LIMITS, AI_TEST_LIMITS, UNLIMITED_TRIES } from '@/lib/ai-looks/config'
import { cardById } from '@/lib/ai-looks/cards'
import { buildImagePrompt, cleanNote, cutCardText, stripNames } from '@/lib/ai-looks/prompts'
import { getProvider, ProviderError } from '@/lib/ai-looks/provider'
import { fullCheck } from '@/lib/ai-looks/check'
import type { CutCard, StoredCutCard } from '@/lib/ai-looks/types'
import { dropReference, postCheckFails, publicAnalysis, type HairAnalysis, type HairCompare } from '@/lib/ai-looks/hair-analysis'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_REF_BYTES = 800_000
// Time plan inside maxDuration (60 s): analysis ≈ 2 s, image ≈ 10 s (max 38), post-check ≈ 2 s.
// A retry after a rejected result runs only if there is still room for a full image + check.
const DEADLINE_MS = 55_000
const CHECK_RESERVE_MS = 9_000
const MIN_IMAGE_MS = 14_000

// One try: photo (+ references for path A) → preview. The photo and references stay in memory
// for this request only: never stored, never logged. Failed or blocked attempts are refunded.
export async function POST(req: NextRequest) {
  // Kill switch first: while the feature is off every route is a plain 404, before any parsing.
  if (!aiFeatureOn()) return unavailable()
  let form: FormData
  try { form = await req.formData() } catch { return fail(400, 'INVALID_DATA') }
  let fieldsJson: unknown
  try { fieldsJson = JSON.parse(String(form.get('fields') ?? '')) } catch { return fail(400, 'INVALID_DATA') }
  const parsed = GenerateFields.safeParse(fieldsJson)
  if (!parsed.success) return fail(400, 'INVALID_DATA')
  const f = parsed.data

  const photo = form.get('photo')
  if (!(photo instanceof Blob) || photo.type !== 'image/jpeg' || photo.size === 0 || photo.size > AI_LIMITS.maxPhotoBytes) return fail(413, 'PHOTO_INVALID')
  const refs = form.getAll('reference').filter((r): r is File => typeof r !== 'string')
  if (f.path === 'reference' && (refs.length < 1 || refs.length > AI_LIMITS.maxReferences)) return fail(400, 'REFERENCE_REQUIRED')
  if (refs.some((r) => r.type !== 'image/jpeg' || r.size > MAX_REF_BYTES)) return fail(413, 'REFERENCE_INVALID')

  const ip = clientIp(req)
  if (!(await allow([{ scope: 'ai:gen:ip', value: ip, limit: 20, windowSeconds: 600 }]))) return tooMany()

  const session = await getSession(f.session_id, knownDevice(req))
  if (!session) return fail(401, 'SESSION_EXPIRED')
  const avail = await availability({ id: session.org_id })
  if (!avail.ok) return unavailable()

  // Test salons (AI_UNLIMITED_SLUGS): no per-client or per-device/IP limits; the global budget still applies.
  const unlimited = !!avail.org.unlimited
  // Friends test (addendum-women §5): 5 per device, 15 per IP a day instead of 3 / 9.
  const test = !!avail.org.test
  if (!unlimited) {
    const today = await triesToday(session)
    const devMax = test ? AI_TEST_LIMITS.triesPerDevice : AI_LIMITS.triesPerDevicePerDay
    const ipMax = test ? AI_TEST_LIMITS.triesPerIpPerDay : IP_TRIES_PER_DAY
    if (today.device >= devMax || today.ip >= ipMax) return fail(429, 'DAILY_LIMIT', { tries_left: 0 })
  }
  // The salon's chosen gallery (A3) lists men's styles; women's cards (w-…) are not filtered by it.
  if (f.path === 'examples' && avail.org.cards && !f.card_id.startsWith('w-') && !avail.org.cards.includes(f.card_id)) return fail(400, 'INVALID_DATA')
  const women = f.answers.catalog === 'women'
  const reserved = await reserveTry(session, avail.org.tries, unlimited, test ? AI_TEST_LIMITS.triesPerDevice : AI_LIMITS.triesPerClient)
  if (reserved === null) return fail(429, 'TRIES_USED', { tries_left: 0 })
  const triesLeft = unlimited ? UNLIMITED_TRIES : avail.org.tries - reserved

  const provider = getProvider()
  const photoBuf = Buffer.from(await photo.arrayBuffer())
  const refBufs = await Promise.all(refs.map(async (r) => Buffer.from(await r.arrayBuffer())))
  const t0 = Date.now()
  const left = () => DEADLINE_MS - (Date.now() - t0)
  let cost = 0

  try {
    // 1) Read where hair grows on the original (in parallel with the interpreter on path A).
    const analysisP = provider.analyzeHair(photoBuf)
    analysisP.catch(() => {})
    let card: CutCard
    let trustedName = false
    let note = ''
    if (f.path === 'examples') {
      const c = cardById(f.card_id)
      if (!c || (c.catalog === 'women') !== women) { await refundTry(session.id, reserved); return fail(400, 'INVALID_DATA') }
      card = c; trustedName = true; note = cleanNote(f.note)
    } else if (f.path === 'words') {
      if ((f.card.catalog === 'women') !== women) { await refundTry(session.id, reserved); return fail(400, 'INVALID_DATA') }
      card = { ...f.card, notes: f.card.notes ? cleanNote(f.card.notes) : undefined }
    } else {
      const raw = CutCardSchema.safeParse(await provider.interpret({ text: cleanNote(f.note), references: refBufs, hair: f.answers }))
      if (!raw.success || (raw.data.confidence ?? 1) < 0.5) {
        await analysisP.catch(() => null)
        await refundTry(session.id, reserved)
        return fail(422, 'REFERENCE_UNCLEAR', { tries_left: triesLeft + 1 })
      }
      card = { ...raw.data, notes: raw.data.notes ? stripNames(raw.data.notes) : undefined }
      if (women) card.catalog = 'women'
    }

    const analysis: HairAnalysis = await analysisP
    if (!analysis.usable) { await refundTry(session.id, reserved); return fail(422, 'PHOTO_NOT_USABLE', { tries_left: triesLeft + 1 }) }
    // Tied-up hair hides its length: the preview could only guess it (addendum-women §3).
    if (women && analysis.tied_up) { await refundTry(session.id, reserved); return fail(422, 'HAIR_TIED', { tries_left: triesLeft + 1 }) }

    // 2) Honest limits: a haircut can't add hair. Not feasible → no generation, the try is not spent.
    const base = { card, answers: f.answers, note, withReference: f.path === 'reference', trustedName, analysis }
    const first = buildImagePrompt(base)
    const feas = first.feasibility!
    if (feas.verdict === 'not_feasible') {
      await refundTry(session.id, reserved)
      logger.info({ event: 'ai_not_feasible', orgId: session.org_id, path: f.path, reasons: feas.reasons })
      return fail(422, 'NOT_FEASIBLE', { tries_left: triesLeft + 1, reasons: feas.reasons, analysis: publicAnalysis(analysis) })
    }

    // 3) Generate, 4) check the result the same way; one stricter retry if it added hair.
    let out = null as Awaited<ReturnType<typeof provider.generate>> | null
    let rejected = 0
    let lastCheck: HairCompare | null = null
    const useRefs = f.path === 'reference' && !dropReference(feas)
    for (const strict of [false, true]) {
      if (left() < MIN_IMAGE_MS + CHECK_RESERVE_MS) break
      const { prompt } = strict ? buildImagePrompt({ ...base, withReference: useRefs, strict: true }) : useRefs === base.withReference ? first : buildImagePrompt({ ...base, withReference: useRefs })
      const img = await provider.generate({ photo: photoBuf, references: useRefs ? refBufs : [], prompt, timeoutMs: left() - CHECK_RESERVE_MS })
      if (!img.mock) cost += AI_LIMITS.estCostPerImageUsd
      const t = Math.min(10_000, left())
      const [check, after] = await Promise.all([fullCheck(provider, photoBuf, img.image, t), provider.analyzeHair(img.image, t)])
      if (!postCheckFails(analysis, after, check)) { out = img; break }
      rejected++
      lastCheck = check
      logger.warn({ event: 'ai_look_rejected', orgId: session.org_id, path: f.path, attempt: strict ? 2 : 1, zones: check.zones.length, hairline: check.hairline_lowered, beard: check.beard_added, longer: !!check.longer, colour: !!check.colour_changed })
    }
    if (!out) {
      await refundTry(session.id, reserved)
      if (cost) await recordUsage(session.org_id, cost)
      const changed = !!lastCheck && (!!lastCheck.longer || !!lastCheck.colour_changed) && !lastCheck.added_hair && !lastCheck.zones.length && !lastCheck.hairline_lowered && !lastCheck.beard_added
      return fail(422, rejected ? (changed ? 'LOOK_CHANGED' : 'LOOK_ADDED_HAIR') : 'TRY_AGAIN', { tries_left: triesLeft + 1, reasons: feas.reasons })
    }

    const achievable = first.achievable
    const stored: StoredCutCard = { card, answers: f.answers, path: f.path, achievable: achievable.ok, weeks_to_grow: achievable.weeks }
    const draftId = await saveDraft(session.id, out.image, stored)
    await recordUsage(session.org_id, cost)
    logger.info({ event: 'ai_generated', orgId: session.org_id, path: f.path, ms: out.ms, mock: out.mock, achievable: achievable.ok, verdict: feas.verdict, rejected, catalog: women ? 'women' : 'men' })

    return NextResponse.json({
      draft_id: draftId,
      image: `data:${out.mime};base64,${out.image.toString('base64')}`,
      mock: out.mock,
      achievable: achievable.ok,
      weeks_to_grow: achievable.weeks,
      cut_card: card,
      cut_card_text: cutCardText(stored),
      tries_left: triesLeft,
      verdict: feas.verdict,
      unlimited,
      reasons: feas.reasons,
    })
  } catch (e) {
    await refundTry(session.id, reserved)
    if (cost) await recordUsage(session.org_id, cost).catch(() => {})
    const code = e instanceof ProviderError ? e.code : 'error'
    if (code === 'billing') logger.error({ event: 'ai_provider_billing', orgId: session.org_id })
    else logger.warn({ event: 'ai_generate_failed', orgId: session.org_id, path: f.path, code })
    if (code === 'blocked') return fail(422, 'PHOTO_NOT_USABLE', { tries_left: triesLeft + 1 })
    return fail(503, 'TRY_AGAIN', { tries_left: triesLeft + 1 })
  }
}
