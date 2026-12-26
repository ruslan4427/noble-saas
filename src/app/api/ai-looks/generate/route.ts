import { aiFeatureOn } from '@/lib/ai-looks/config'
import { NextRequest, NextResponse } from 'next/server'
import { GenerateFields, CutCardSchema } from '@/lib/ai-looks/schema'
import { availability, getSession, triesToday, reserveTry, refundTry, recordUsage, saveDraft, IP_TRIES_PER_DAY } from '@/lib/ai-looks/service'
import { AI_LIMITS } from '@/lib/ai-looks/config'
import { cardById } from '@/lib/ai-looks/cards'
import { buildImagePrompt, cleanNote, cutCardText, stripNames } from '@/lib/ai-looks/prompts'
import { getProvider, ProviderError } from '@/lib/ai-looks/provider'
import type { CutCard, StoredCutCard } from '@/lib/ai-looks/types'
import { allow, clientIp, tooMany } from '@/lib/rate-limit'
import { fail, knownDevice, unavailable } from '@/lib/ai-looks/http'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_REF_BYTES = 800_000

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

  const today = await triesToday(session)
  if (today.device >= AI_LIMITS.triesPerDevicePerDay || today.ip >= IP_TRIES_PER_DAY) return fail(429, 'DAILY_LIMIT', { tries_left: 0 })
  if (f.path === 'examples' && avail.org.cards && !avail.org.cards.includes(f.card_id)) return fail(400, 'INVALID_DATA')
  const reserved = await reserveTry(session, avail.org.tries)
  if (reserved === null) return fail(429, 'TRIES_USED', { tries_left: 0 })
  const triesLeft = avail.org.tries - reserved

  const provider = getProvider()
  const photoBuf = Buffer.from(await photo.arrayBuffer())
  const refBufs = await Promise.all(refs.map(async (r) => Buffer.from(await r.arrayBuffer())))

  try {
    let card: CutCard
    let trustedName = false
    let note = ''
    if (f.path === 'examples') {
      const c = cardById(f.card_id)
      if (!c) { await refundTry(session.id, reserved); return fail(400, 'INVALID_DATA') }
      card = c; trustedName = true; note = cleanNote(f.note)
    } else if (f.path === 'words') {
      card = { ...f.card, notes: f.card.notes ? cleanNote(f.card.notes) : undefined }
    } else {
      const raw = CutCardSchema.safeParse(await provider.interpret({ text: cleanNote(f.note), references: refBufs, hair: f.answers }))
      if (!raw.success || (raw.data.confidence ?? 1) < 0.5) {
        await refundTry(session.id, reserved)
        return fail(422, 'REFERENCE_UNCLEAR', { tries_left: triesLeft + 1 })
      }
      card = { ...raw.data, notes: raw.data.notes ? stripNames(raw.data.notes) : undefined }
    }

    const { prompt, achievable } = buildImagePrompt({ card, answers: f.answers, note, withReference: f.path === 'reference', trustedName })
    const out = await provider.generate({ photo: photoBuf, references: f.path === 'reference' ? refBufs : [], prompt })

    const stored: StoredCutCard = { card, answers: f.answers, path: f.path, achievable: achievable.ok, weeks_to_grow: achievable.weeks }
    const draftId = await saveDraft(session.id, out.image, stored)
    await recordUsage(session.org_id, out.mock ? 0 : AI_LIMITS.estCostPerImageUsd)
    logger.info({ event: 'ai_generated', orgId: session.org_id, path: f.path, ms: out.ms, mock: out.mock, achievable: achievable.ok })

    return NextResponse.json({
      draft_id: draftId,
      image: `data:${out.mime};base64,${out.image.toString('base64')}`,
      mock: out.mock,
      achievable: achievable.ok,
      weeks_to_grow: achievable.weeks,
      cut_card: card,
      cut_card_text: cutCardText(stored),
      tries_left: triesLeft,
    })
  } catch (e) {
    await refundTry(session.id, reserved)
    const code = e instanceof ProviderError ? e.code : 'error'
    logger.warn({ event: 'ai_generate_failed', orgId: session.org_id, path: f.path, code })
    if (code === 'blocked') return fail(422, 'PHOTO_NOT_USABLE', { tries_left: triesLeft + 1 })
    return fail(503, 'TRY_AGAIN', { tries_left: triesLeft + 1 })
  }
}
