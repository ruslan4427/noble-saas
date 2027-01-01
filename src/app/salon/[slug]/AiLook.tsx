'use client'
// Spec 003 · AI hairstyle consultant on the salon page (client UI).
// Fully optional: renders nothing unless /api/ai-looks/status says it is available for this salon.
// The client's photo is resized in the browser (≤1024px JPEG, EXIF dropped) and sent only to our
// server for one request; it is never stored. Booking logic is not touched here.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cardById, cardsFor } from '@/lib/ai-looks/cards'
import { FADE_EXPLAINERS, STYLE_EXAMPLES, addStyleText, styleById, type StyleExample } from '@/lib/ai-looks/styles'
import { cutCardText } from '@/lib/ai-looks/prompts'
import { toJpeg } from '@/lib/ai-looks/to-jpeg'
import type { CutCard, HairAnswers, PathKind } from '@/lib/ai-looks/types'
import { bareTop, fromPublic, fullyBald, type PublicAnalysis } from '@/lib/ai-looks/hair-analysis'
import { AI_LOOK_TEXT as T, type AiLookDict as Dict } from '@shared/ai-looks/texts'
import { WOMEN_STYLES, womenCardsFor, womenStyleById } from '@shared/ai-looks/women'
import type { TestEvent } from '@/lib/ai-looks/test-events'

type Catalog = 'men' | 'women'
type CatalogDefault = Catalog | 'ask'

type Lang = 'en' | 'es'

export interface AiLookChoice {
  sessionId: string
  draftId: string
  image: string
  cutCardText: string
  /** true = the client agreed to share it with the salon for this booking */
  attach: boolean
  /** The client's current photo: sent with the look only when they share it (addendum A4). Memory only. */
  original?: Blob
  /** Approximate side view of the chosen look, if the client made one (addendum A5). */
  sideImage?: string
}

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
const BTN = `inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors duration-150 disabled:opacity-50 ${FOCUS}`
const BTN_PRIMARY = `${BTN} h-12 px-5 text-[15px] bg-salon-accent text-salon-on-accent hover:bg-salon-accent-hover`
const BTN_SECONDARY = `${BTN} h-12 px-5 text-[15px] border border-border-control bg-surface text-ink hover:bg-surface-hover`
const LINK = `text-sm font-medium text-ink-muted hover:text-ink px-1 py-2 min-h-[44px] rounded-control ${FOCUS}`
const OPTION = (on: boolean) => `rounded-control border px-3 min-h-[44px] text-sm font-medium transition-colors ${FOCUS} ${
  on ? 'border-salon-accent bg-salon-accent text-salon-on-accent' : 'border-border-control bg-surface text-ink hover:bg-surface-hover'}`

// Texts (EN/ES) incl. the consent wording live in shared/ai-looks/texts.ts: the client app shows the same words.


interface Result { draftId: string; image: string; mock: boolean; achievable: boolean; weeks: number; text: string; styleImage?: string; styleName?: string; keptAsIs?: boolean
  women?: boolean; styling?: string; cardId?: string }

/** Friends test (addendum-women §5): one random id per opening of the sheet, kept in memory only. */
const newRunId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-000000000000')
const deviceClass = () => (typeof window === 'undefined' ? undefined : window.innerWidth < 768 ? 'phone' : window.innerWidth < 1024 ? 'tablet' : 'desktop')
/** Wave label from the link (?t=friends); only short lowercase words pass. */
const waveFromUrl = () => { try { const v = new URLSearchParams(window.location.search).get('t') ?? ''; return /^[a-z0-9-]{1,20}$/.test(v) ? v : undefined } catch { return undefined } }

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b) })

/** A tappable photo example: what a style or a barber term looks like. */
function StyleTile({ s, lang, size, on, onPick }: { s: StyleExample; lang: Lang; size: 'md' | 'sm'; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick}
      className={`flex flex-none flex-col rounded-card border p-1.5 text-left transition-colors ${FOCUS} ${size === 'md' ? 'w-28' : 'w-24'} ${on ? 'border-salon-accent ring-1 ring-salon-accent' : 'border-border hover:bg-surface-hover'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${s.image}.webp`} alt="" width={480} height={640} loading="lazy" decoding="async" className="aspect-[3/4] w-full rounded-control bg-surface-hover object-cover" />
      <span className="mt-1.5 px-0.5 text-xs font-semibold leading-tight text-ink">{s.label[lang]}</span>
    </button>
  )
}

/** Steps of the salon page that show the entry card. Prod bug 2026-12-26: it lived only on the service step,
 *  but the page opens on the hero, whose price list jumps past that step, so after a reload the card was
 *  missing until the client went back. The hero shows it too. */
export const AI_ENTRY_STEPS = ['hero', 'service'] as const
export const showsAiEntry = (step: string) => (AI_ENTRY_STEPS as readonly string[]).includes(step)

// ── Entry card + chip (shown on the hero and the service step) ────────────────────────
export function AiLookEntry({ slug, salonName, lang, value, onChange }: {
  slug: string; salonName: string; lang: Lang; value: AiLookChoice | null; onChange: (v: AiLookChoice | null) => void
}) {
  const t = T[lang] ?? T.en
  const [available, setAvailable] = useState(false)
  const [prefs, setPrefs] = useState<{ tries: number; cards: string[] | null; unlimited: boolean; catalog: CatalogDefault; test: boolean }>({ tries: 3, cards: null, unlimited: false, catalog: 'men', test: false })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let alive = true
    fetch(`/api/ai-looks/status?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then((j) => {
      if (!alive) return
      setAvailable(!!j.available)
      setPrefs({ tries: Number(j.tries_per_client) || 3, cards: Array.isArray(j.card_ids) ? j.card_ids : null, unlimited: j.unlimited === true,
        catalog: j.catalog_default === 'women' || j.catalog_default === 'ask' ? j.catalog_default : 'men', test: j.test === true })
      // A link with ?ai=1 (the friends test link) opens the helper straight away.
      if (j.available && new URLSearchParams(window.location.search).get('ai') === '1') setOpen(true)
    }).catch(() => {})
    return () => { alive = false }
  }, [slug])
  if (!available && !value) return null

  return (
    <>
      {value ? (
        <div className="mb-4 flex items-center gap-3 rounded-card border border-border bg-surface p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.image} alt="" className="h-12 w-12 flex-none rounded-control object-cover" />
          <div className="min-w-0 flex-1 text-sm font-medium text-ink">{value.attach ? `${t.attached} ✓` : t.saved}</div>
          <button type="button" onClick={() => setOpen(true)} className={LINK}>{t.view}</button>
          <button type="button" onClick={() => onChange(null)} className={LINK}>{t.remove}</button>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)}
          className={`mb-4 flex w-full min-w-0 flex-wrap items-center gap-3 rounded-card border border-dashed border-border-control bg-surface p-4 text-left hover:bg-surface-hover transition-colors sm:flex-nowrap ${FOCUS}`}>
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-salon-accent-soft text-salon-accent-ink">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
          </span>
          <span className="min-w-0 flex-1 break-words">
            <span className="block text-[15px] font-semibold text-ink">{t.entryTitle}</span>
            <span className="block text-sm text-ink-muted">{t.entrySub}</span>
          </span>
          <span className="flex min-h-[44px] w-full items-center justify-center rounded-control border border-border-control text-sm font-semibold text-salon-accent-ink sm:min-h-0 sm:w-auto sm:flex-none sm:border-0 sm:justify-end">{t.entryCta} →</span>
        </button>
      )}
      {open && <AiLookSheet t={t} slug={slug} salonName={salonName} lang={lang} initial={value} tries={prefs.tries} allowedCards={prefs.cards} unlimited={prefs.unlimited}
        catalogDefault={prefs.catalog} test={prefs.test}
        onClose={() => setOpen(false)} onDone={(v) => { onChange(v); setOpen(false) }} />}
    </>
  )
}

// ── The sheet ────────────────────────────────────────────────────────────────────────
type Step = 'test' | 'catalog' | 'consent' | 'photo' | 'hair' | 'how' | 'ref' | 'words' | 'confirm' | 'cards' | 'generating' | 'result' | 'thanks'
/** Steps where the Men's / Women's switch is shown (before a try is made). */
const SWITCH_STEPS: Step[] = ['consent', 'photo', 'hair', 'how', 'ref', 'words', 'confirm', 'cards']

function AiLookSheet({ t, slug, salonName, lang, initial, tries, allowedCards, unlimited, catalogDefault, test, onClose: close, onDone }: {
  t: Dict; slug: string; salonName: string; lang: Lang; initial: AiLookChoice | null; tries: number; allowedCards: string[] | null; unlimited: boolean
  catalogDefault: CatalogDefault; test: boolean
  onClose: () => void; onDone: (v: AiLookChoice | null) => void
}) {
  const [step, setStep] = useState<Step>(initial ? 'result' : test ? 'test' : catalogDefault === 'ask' ? 'catalog' : 'consent')
  // addendum-women §1: a choice of catalogue, not a question about the person. Nothing about it is stored.
  const [catalog, setCatalog] = useState<Catalog>(catalogDefault === 'women' ? 'women' : 'men')
  const women = catalog === 'women'

  // ── Friends test events (addendum-women §5): steps and timings only, no photo or personal data ──
  const run = useRef({ id: '', opened: 0, stepAt: 0, wave: undefined as string | undefined, closed: false, feedback: false })
  const stepRef = useRef<Step>(step)
  // Read through a ref: some callers (startSession) keep an older `track`, and must still log the current catalogue.
  const catalogRef = useRef<Catalog>(catalog)
  useEffect(() => { catalogRef.current = catalog }, [catalog])
  const track = useCallback((event: TestEvent, extra: Record<string, unknown> = {}) => {
    if (!test) return
    const now = Date.now()
    const body = JSON.stringify({ slug, run_id: run.current.id, wave: run.current.wave, event, catalog: catalogRef.current, lang, device: deviceClass(),
      ms_in_step: Math.min(now - run.current.stepAt, 3_600_000), ms_since_open: Math.min(now - run.current.opened, 3_600_000), ...extra })
    try {
      if (navigator.sendBeacon?.('/api/ai-looks/test-event', body)) return
    } catch { /* fall through */ }
    fetch('/api/ai-looks/test-event', { method: 'POST', body, keepalive: true }).catch(() => {})
  }, [test, slug, lang])
  useEffect(() => {
    if (!test) return
    Object.assign(run.current, { id: newRunId(), opened: Date.now(), stepAt: Date.now(), wave: waveFromUrl() })
    track('open')
    const onHide = () => { if (!run.current.closed) { run.current.closed = true; track('close', { at_step: stepRef.current }) } }
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test])
  useEffect(() => { stepRef.current = step; run.current.stepAt = Date.now() }, [step])
  const onClose = useCallback(() => {
    if (test && !run.current.closed) { run.current.closed = true; track('close', { at_step: stepRef.current }) }
    close()
  }, [test, track, close])
  const [consent, setConsent] = useState({ adult: false, own: false, processing: false })
  const [sessionId, setSessionId] = useState<string | null>(initial?.sessionId ?? null)
  const [triesLeft, setTriesLeft] = useState(tries)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Partial<HairAnswers>>({ beard: 'keep' })
  // Where hair grows on the photo (hair only, memory only): honest notes and cards that suit this head.
  const [hair, setHair] = useState<PublicAnalysis | null>(null)
  const [path, setPath] = useState<PathKind>('examples')
  const [refs, setRefs] = useState<Blob[]>([])
  const [refConsent, setRefConsent] = useState(false)
  // "Our work" (addendum A3): the salon's own haircut photos, loaded when the gallery opens.
  const [works, setWorks] = useState<{ id: string; url: string; caption: string | null }[] | null>(null)
  useEffect(() => {
    if (step !== 'cards' || works !== null) return
    let alive = true
    fetch(`/api/ai-looks/works?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then((j) => { if (alive) setWorks(Array.isArray(j.works) ? j.works : []) }).catch(() => { if (alive) setWorks([]) })
    return () => { alive = false }
  }, [step, works, slug])
  /** A salon photo becomes the haircut reference (path A); the hair guard still applies. */
  async function pickWork(u: string) {
    setError(null)
    try {
      const blob = await (await fetch(u)).blob()
      const jpg = await toJpeg(new File([blob], 'work.jpg', { type: blob.type || 'image/jpeg' }), 768, 0.8)
      setRefs([jpg]); setRefConsent(true); setPath('reference'); setStep('ref')
    } catch { setError(errText('default')) }
  }
  const [words, setWords] = useState('')
  const [styleId, setStyleId] = useState<string | null>(null)
  const [side, setSide] = useState<{ draftId: string; image: string } | null>(initial?.sideImage ? { draftId: initial.draftId, image: initial.sideImage } : null)
  const [sideBusy, setSideBusy] = useState(false)
  const [card, setCard] = useState<CutCard | null>(null)
  const [cardId, setCardId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [results, setResults] = useState<Result[]>(initial ? [{ draftId: initial.draftId, image: initial.image, mock: false, achievable: true, weeks: 0, text: initial.cutCardText }] : [])
  const [picked, setPicked] = useState(0)
  const [share, setShare] = useState(initial?.attach ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  useEffect(() => { panel.current?.focus() }, [step])
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  const errText = (code: string) => t.err[code] ?? t.err.default
  const hairDone = women
    ? !!(answers.texture && answers.density && answers.length_level !== undefined && answers.cut_tolerance && answers.styling_min)
    : !!(answers.texture && answers.density && answers.current_top_in && answers.styling_min)
  /** What the server gets: the women's catalogue has no beard and a landmark length instead of inches on top. */
  const sentAnswers = (): HairAnswers => (women
    ? { ...(answers as HairAnswers), catalog: 'women', current_top_in: 4, beard: undefined, constraints: answers.constraints }
    : { ...(answers as HairAnswers), catalog: undefined, length_level: undefined, cut_tolerance: undefined, bangs_now: undefined })
  function switchCatalog(next: Catalog) {
    if (next === catalog) return
    setCatalog(next)
    // Texture, thickness and styling time carry over; the length and beard/bangs scales differ, so they are asked again.
    setAnswers((a) => ({ texture: a.texture, density: a.density, styling_min: a.styling_min, constraints: a.constraints, beard: next === 'men' ? 'keep' : undefined }))
    setCardId(null); setCard(null); setStyleId(null); setWords(''); setError(null)
    if (step === 'confirm' || step === 'words' || step === 'cards' || step === 'ref') setStep('hair')
    track('catalog_pick', { catalog: next })
  }

  const startSession = useCallback(async () => {
    setBusy(true); setError(null)
    try {
      const r = await fetch('/api/ai-looks/session', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, lang, consent: { adult: true, own_photo: true, processing: true } }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.code ?? 'default')
      setSessionId(j.session_id); setTriesLeft(j.tries_left); track('consent_ok')
      setStep(j.tries_left > 0 ? 'photo' : 'consent')
      if (j.tries_left <= 0) setError(errText('DAILY_LIMIT'))
    } catch (e) { setError(errText((e as Error).message)) } finally { setBusy(false) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, lang])

  async function pickPhoto(f: File | undefined) {
    if (!f) return
    setError(null)
    try {
      const jpg = await toJpeg(f)
      setPhoto(jpg)
      if (photoUrl) URL.revokeObjectURL(photoUrl)
      setPhotoUrl(URL.createObjectURL(jpg))
    } catch { setError(errText('PHOTO_INVALID')) }
  }

  async function analyzePhoto() {
    setStep('hair'); track('photo_ok')
    if (!sessionId || !photo) return
    setHair(null)
    const fd = new FormData()
    fd.set('fields', JSON.stringify({ session_id: sessionId }))
    fd.set('photo', photo, 'photo.jpg')
    try {
      const r = await fetch('/api/ai-looks/analyze', { method: 'POST', body: fd })
      if (!r.ok) return // the server checks again at generation; the flow works without this
      const a = (await r.json()).analysis as PublicAnalysis
      setHair(a)
      // Prefill only what the client hasn't chosen yet; they can change it.
      setAnswers((cur) => ({
        ...cur,
        texture: cur.texture ?? (a.texture !== 'none' ? a.texture : undefined),
        current_top_in: cur.current_top_in ?? (!women && a.zones.top === 'none' ? 0.3 : undefined),
        density: cur.density ?? (a.zones.top !== 'normal' && a.zones.top !== 'not_visible' || a.zones.crown === 'thin' ? 'thin' : undefined),
        constraints: (a.hairline === 'receding' || a.hairline === 'bald') && !(cur.constraints ?? []).includes('thinning') ? [...(cur.constraints ?? []), 'thinning'] : cur.constraints,
      }))
    } catch { /* optional */ }
  }

  async function addRefs(files: FileList | null) {
    if (!files) return
    const room = 3 - refs.length
    try {
      const next = await Promise.all(Array.from(files).slice(0, room).map((f) => toJpeg(f, 768, 0.8)))
      setRefs([...refs, ...next])
    } catch { setError(errText('PHOTO_INVALID')) }
  }

  async function interpret() {
    if (!sessionId) return
    setBusy(true); setError(null)
    try {
      const r = await fetch('/api/ai-looks/interpret', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sessionId, text: words, answers: hairDone ? sentAnswers() : undefined }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.code ?? 'default')
      if (j.ask) { setError(j.ask); return }
      setCard(j.card); setStep('confirm')
    } catch (e) { setError(errText((e as Error).message)) } finally { setBusy(false) }
  }

  async function generate() {
    if (!sessionId || !photo || !hairDone) return
    setBusy(true); setError(null); setStep('generating')
    track('generate_start', { path, card_id: path === 'examples' ? cardId ?? undefined : styleId ?? undefined })
    const fd = new FormData()
    const base = { session_id: sessionId, answers: sentAnswers() }
    const fields = path === 'examples' ? { ...base, path, card_id: cardId, note: note || undefined }
      : path === 'words' ? { ...base, path, card } : { ...base, path, note: note || undefined }
    fd.set('fields', JSON.stringify(fields))
    fd.set('photo', photo, 'photo.jpg')
    if (path === 'reference') refs.forEach((r, i) => fd.append('reference', r, `ref-${i}.jpg`))
    try {
      const r = await fetch('/api/ai-looks/generate', { method: 'POST', body: fd })
      const j = await r.json()
      if (typeof j.tries_left === 'number') setTriesLeft(j.tries_left)
      if (j.analysis) setHair(j.analysis)
      if (!r.ok) throw new Error(j.code ?? 'default')
      track('generate_done', { path, outcome: 'shown' })
      const shown = path === 'examples' ? cardById(cardId ?? '') : null
      const chosen = path === 'words' ? (women ? womenStyleById(styleId) : styleById(styleId)) : null
      const style = shown ? { styleImage: `/ai-looks/${shown.catalog === 'women' ? 'women' : 'cards'}/${shown.image}.webp`, styleName: shown.name }
        : chosen ? { styleImage: `${chosen.image}.webp`, styleName: chosen.label[lang] }
        : path === 'reference' && refs[0] ? { styleImage: await blobToDataUrl(refs[0]).catch(() => undefined), styleName: t.yourRef }
        : {}
      const next = [...results, { draftId: j.draft_id, image: j.image, mock: j.mock, achievable: j.achievable, weeks: j.weeks_to_grow, text: j.cut_card_text, keptAsIs: j.verdict === 'partial', women, styling: j.cut_card?.styling, cardId: path === 'examples' ? cardId ?? undefined : undefined, ...style }]
      setResults(next); setPicked(next.length - 1); setStep('result')
    } catch (e) {
      const code = (e as Error).message
      track('generate_done', { path, outcome: code === 'NOT_FEASIBLE' ? 'not_feasible' : code === 'LOOK_ADDED_HAIR' || code === 'LOOK_CHANGED' ? 'rejected'
        : code === 'DAILY_LIMIT' || code === 'TRIES_USED' || code === 'UNAVAILABLE' ? 'limit' : 'error' })
      setError(errText(code))
      setStep(code === 'NOT_FEASIBLE' ? (hairDone ? 'cards' : 'hair') : results.length ? 'result' : code === 'SESSION_EXPIRED' ? 'consent' : path === 'reference' ? 'ref' : path === 'words' ? 'confirm' : 'cards')
    } finally { setBusy(false) }
  }

  async function makeSide() {
    if (!sessionId || !photo || !current || side) return
    setSideBusy(true); setError(null)
    const fd = new FormData()
    fd.set('fields', JSON.stringify({ session_id: sessionId, draft_id: current.draftId }))
    fd.set('photo', photo, 'photo.jpg')
    try {
      const r = await fetch('/api/ai-looks/side', { method: 'POST', body: fd })
      const j = await r.json()
      if (!r.ok) throw new Error(j.code ?? 'default')
      setSide({ draftId: current.draftId, image: j.image }); track('side_view')
    } catch (e) { setError(errText((e as Error).message)) } finally { setSideBusy(false) }
  }

  const current = results[picked]
  const header = (title: string, backTo?: Step) => (
    <>
    <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
      <div className="flex min-w-0 items-center gap-1">
        {backTo && <button type="button" onClick={() => { setError(null); setStep(backTo) }} className={`-ml-2 flex min-h-[48px] min-w-[48px] flex-none items-center justify-center rounded-control text-xl text-ink-secondary hover:bg-surface-hover hover:text-ink sm:-ml-1 sm:min-h-[44px] sm:min-w-[44px] sm:text-base ${FOCUS}`} aria-label={t.back}>←</button>}
        <h2 className="truncate text-[17px] font-semibold text-ink">{title}</h2>
      </div>
      <div className="flex flex-none items-center gap-2">
        {sessionId && <span className="text-xs font-medium text-ink-muted tabular-nums" aria-live="polite">{unlimited ? t.unlimited : t.triesLeft(triesLeft)}</span>}
        <button type="button" onClick={onClose} className={`${LINK} text-ink`} aria-label={t.close}>✕</button>
      </div>
    </div>
    {SWITCH_STEPS.includes(step) && (
      // addendum-women §1: always shown (barbershops too). Switching never uses a try.
      <div className="border-b border-border px-4 py-2">
        <div role="radiogroup" aria-label={t.catalogTitle} className="grid grid-cols-2 gap-1 rounded-control bg-surface-muted p-1">
          {(['men', 'women'] as const).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={catalog === c} onClick={() => switchCatalog(c)}
              className={`min-h-[40px] rounded-control text-sm font-semibold transition-colors ${FOCUS} ${catalog === c ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
              {c === 'men' ? t.catalogMen : t.catalogWomen}
            </button>
          ))}
        </div>
      </div>
    )}
    </>
  )
  const seg = <K extends keyof HairAnswers>(key: K, values: readonly HairAnswers[K][], labels: Record<string, string>) => (
    <div className="flex flex-wrap gap-2">
      {values.map((v) => (
        <button key={String(v)} type="button" aria-pressed={answers[key] === v} onClick={() => setAnswers({ ...answers, [key]: v })} className={OPTION(answers[key] === v)}>
          {labels[String(v)]}
        </button>
      ))}
    </div>
  )
  const full = hair ? fromPublic(hair) : null
  const hairNote = !full ? null : fullyBald(full) ? t.hairNone : bareTop(full) ? t.hairBare
    : full.hairline === 'receding' || full.zones.top === 'thin' || full.zones.crown === 'thin' ? t.hairThin : null
  // "Not feasible" is guidance, not a failure: shown in a neutral box.
  const errorBox = error && (error === t.err.NOT_FEASIBLE
    ? <p role="status" className="mt-3 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">{error}</p>
    : <p role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>)

  let body: React.ReactNode = null
  if (step === 'test') body = (
    <>
      {header(t.testTitle)}
      <div className="flex-1 overflow-y-auto px-4 py-5 text-[15px] text-ink"><p>{t.testLine}</p></div>
      <div className="border-t border-border p-4">
        <button type="button" onClick={() => { track('test_ok'); setStep(catalogDefault === 'ask' ? 'catalog' : 'consent') }} className={`${BTN_PRIMARY} w-full`}>{t.testOk}</button>
      </div>
    </>
  )
  else if (step === 'catalog') body = (
    <>
      {header(t.title)}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-[15px] font-semibold text-ink">{t.catalogTitle}</p>
        <p className="mt-1 text-sm text-ink-muted">{t.catalogSub}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {([['men', t.catalogMen, '/ai-looks/cards/textured-crop-mid-fade'], ['women', t.catalogWomen, '/ai-looks/women/w-lob']] as const).map(([c, label, img]) => (
            <button key={c} type="button" onClick={() => { setCatalog(c); setAnswers(c === 'men' ? { beard: 'keep' } : {}); track('catalog_pick', { catalog: c }); setStep('consent') }}
              className={`flex flex-col rounded-card border border-border p-2 text-left hover:border-salon-accent hover:bg-surface-hover transition-colors ${FOCUS}`}>
              {/* Illustrations are fictional people (spec 003 P10), never real clients. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${img}.webp`} alt="" width={480} height={640} className="aspect-[3/4] w-full rounded-control bg-surface-hover object-cover" />
              <span className="mt-2 px-1 pb-1 text-[15px] font-semibold text-ink">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
  else if (step === 'consent') body = (
    <>
      {header(t.title)}
      <div className="flex-1 overflow-y-auto px-4 py-5 text-sm text-ink">
        <p className="font-semibold">{unlimited ? t.unlimited : t.triesNotice(tries)}</p>
        <p className="mt-2 text-ink-secondary">{t.consentLead}</p>
        <details className="mt-2 text-ink-secondary">
          <summary className="cursor-pointer font-medium text-ink">{t.policy}</summary>
          <p className="mt-2">{t.policyText}</p>
        </details>
        <div className="mt-4 space-y-3">
          {([['adult', t.adult], ['own', t.own], ['processing', t.processing]] as const).map(([k, label]) => (
            <label key={k} className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" checked={consent[k]} onChange={(e) => setConsent({ ...consent, [k]: e.target.checked })} className="h-5 w-5 accent-[var(--nb-salon-accent)]" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {errorBox}
      </div>
      <div className="border-t border-border p-4">
        <button type="button" disabled={busy || !(consent.adult && consent.own && consent.processing)} onClick={startSession} className={`${BTN_PRIMARY} w-full`}>{t.next}</button>
      </div>
    </>
  )
  else if (step === 'photo') body = (
    <>
      {header(t.photoTitle)}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-sm text-ink-muted">{t.photoHint}</p>
        {photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="mx-auto mt-4 max-h-72 rounded-card object-contain" />
        )}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <label className={`${BTN_SECONDARY} cursor-pointer lg:hidden`}>
            {t.takePhoto}<input type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
          <label className={`${BTN_SECONDARY} cursor-pointer`}>
            {photoUrl ? t.change : <><span className="lg:hidden">{t.choose}</span><span className="hidden lg:inline">{t.upload}</span></>}
            <input type="file" accept="image/jpeg,image/png,image/heic,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
        </div>
        {errorBox}
      </div>
      <div className="border-t border-border p-4">
        <button type="button" disabled={!photo} onClick={analyzePhoto} className={`${BTN_PRIMARY} w-full`}>{t.next}</button>
      </div>
    </>
  )
  else if (step === 'hair') body = (
    <>
      {header(t.hairTitle, 'photo')}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
        <p className="text-sm text-ink-muted">{t.hairSub}</p>
        {hairNote && <p role="status" className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">{hairNote}</p>}
        <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q1}</legend>{seg('texture', ['straight', 'wavy', 'curly', 'coily'] as const, t.tex)}</fieldset>
        <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q2}</legend>{seg('density', ['thin', 'medium', 'thick'] as const, t.den)}</fieldset>
        {women ? <>
          <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.wq3}</legend>{seg('length_level', [0, 1, 2, 3, 4, 5, 6, 7] as const, Object.fromEntries(t.wlen.map((l, i) => [String(i), l])))}</fieldset>
          <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.wq4}</legend>{seg('cut_tolerance', ['ends', 'some', 'big'] as const, t.tol)}</fieldset>
        </> : <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q3}</legend>{seg('current_top_in', [0.3, 1, 2.5, 4] as const, t.len)}</fieldset>}
        <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q4}</legend>{seg('styling_min', [1, 5, 10] as const, t.sty)}</fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">{t.q5}</legend>
          <div className="flex flex-wrap gap-2">
            {(['dress_code', 'sport', 'thinning'] as const).map((c) => {
              const on = (answers.constraints ?? []).includes(c)
              return <button key={c} type="button" aria-pressed={on} className={OPTION(on)}
                onClick={() => setAnswers({ ...answers, constraints: on ? (answers.constraints ?? []).filter((x) => x !== c) : [...(answers.constraints ?? []), c] })}>{t.con[c]}</button>
            })}
          </div>
        </fieldset>
        {women
          ? <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.wq6}</legend>{seg('bangs_now', ['none', 'have', 'growing'] as const, t.bangsNow)}</fieldset>
          : <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q6}</legend>{seg('beard', ['none', 'keep', 'trim', 'lineup'] as const, t.brd)}</fieldset>}
      </div>
      <div className="border-t border-border p-4">
        <button type="button" disabled={!hairDone} onClick={() => { track('hair_done'); setStep('how') }} className={`${BTN_PRIMARY} w-full`}>{t.next}</button>
      </div>
    </>
  )
  else if (step === 'how') body = (
    <>
      {header(t.howTitle, 'hair')}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5">
        {(women
          ? [['reference', t.wPathA, t.wPathASub, 'ref'], ['words', t.wPathB, t.wPathBSub, 'words'], ['examples', t.wPathC, t.wPathCSub, 'cards']] as const
          : [['reference', t.pathA, t.pathASub, 'ref'], ['words', t.pathB, t.pathBSub, 'words'], ['examples', t.pathC, t.pathCSub, 'cards']] as const).map(([p, title, sub, next]) => (
          <button key={p} type="button" onClick={() => { setPath(p); setError(null); track('path_pick', { path: p }); setStep(next) }}
            className={`w-full rounded-card border border-border bg-surface p-4 text-left hover:border-salon-accent hover:bg-surface-hover transition-colors ${FOCUS}`}>
            <span className="block text-[15px] font-semibold text-ink">{title}</span>
            <span className="mt-0.5 block text-sm text-ink-muted">{sub}</span>
          </button>
        ))}
      </div>
    </>
  )
  else if (step === 'ref') body = (
    <>
      {header(t.refTitle, 'how')}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-sm text-ink-muted">{women ? t.wRefHint : t.refHint}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {refs.map((r, i) => <RefThumb key={i} blob={r} onRemove={() => setRefs(refs.filter((_, j) => j !== i))} label={t.remove} />)}
          {refs.length < 3 && (
            <label className={`flex h-24 w-24 cursor-pointer items-center justify-center rounded-control border border-dashed border-border-control text-center text-xs font-medium text-ink-muted hover:bg-surface-hover ${FOCUS}`}>
              + {t.refAdd}<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addRefs(e.target.files)} />
            </label>
          )}
        </div>
        <label className="mt-4 flex min-h-[44px] items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={refConsent} onChange={(e) => setRefConsent(e.target.checked)} className="h-5 w-5" />{women ? t.wRefConsent : t.refConsent}
        </label>
        <NoteField t={t} value={note} onChange={setNote} />
        {errorBox}
      </div>
      <GenerateBar t={t} disabled={busy || !refs.length || !refConsent || triesLeft <= 0} onClick={generate} />
    </>
  )
  else if (step === 'words') body = (
    <>
      {header(t.wordsTitle, 'how')}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-sm font-semibold text-ink">{t.stylesLabel}</p>
        <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {(women ? WOMEN_STYLES : STYLE_EXAMPLES).map((s) => (
            <StyleTile key={s.id} s={s} lang={lang} size="md" on={styleId === s.id}
              onPick={() => { setStyleId(s.id); track('style_pick', { path: 'words', card_id: s.id }); setWords((w) => addStyleText(w, s.text[lang])) }} />
          ))}
        </div>
        <textarea value={words} onChange={(e) => setWords(e.target.value.slice(0, 300))} placeholder={women ? t.wWordsPh : t.wordsPh} rows={3}
          className="mt-4 w-full rounded-control border border-border-control bg-surface px-4 py-3 text-[15px] text-ink placeholder:text-ink-muted outline-none focus:border-salon-accent-ink" />
        <p className="mt-4 text-sm font-semibold text-ink">{t.tweaksLabel}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(women ? t.wChips : t.chips).map((c) => <button key={c} type="button" className={OPTION(false)} onClick={() => setWords((w) => addStyleText(w, c.toLowerCase()))}>{c}</button>)}
        </div>
        {women ? <p className="mt-5 text-xs text-ink-muted">{t.wColourKept}</p> : <>
        <p className="mt-5 text-sm font-semibold text-ink">{t.fadeLabel}</p>
        <p className="text-xs text-ink-muted">{t.fadeSub}</p>
        <div className="mt-2 flex gap-2">
          {FADE_EXPLAINERS.map((s) => (
            <StyleTile key={s.id} s={s} lang={lang} size="sm" on={words.toLowerCase().includes(s.text[lang])}
              onPick={() => setWords((w) => addStyleText(w, s.text[lang]))} />
          ))}
        </div>
        </>}
        {errorBox}
      </div>
      <div className="border-t border-border p-4">
        <button type="button" disabled={busy || !words.trim()} onClick={interpret} className={`${BTN_PRIMARY} w-full`}>{t.check}</button>
      </div>
    </>
  )
  else if (step === 'confirm' && card) body = (
    <>
      {header(t.check, 'words')}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-sm text-ink-muted">{t.readBack}</p>
        <pre className="mt-3 whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-4 font-sans text-sm text-ink">
          {cutCardText({ card, answers: sentAnswers(), path: 'words', achievable: true, weeks_to_grow: 0 }).split('\n').slice(0, 3).join('\n')}
        </pre>
        <button type="button" onClick={() => setStep('words')} className={`mt-2 ${LINK}`}>{t.edit}</button>
        {errorBox}
      </div>
      <GenerateBar t={t} label={t.looksRight} disabled={busy || triesLeft <= 0} onClick={generate} />
    </>
  )
  else if (step === 'cards' && hairDone) {
    const list: (ReturnType<typeof cardsFor>[number] & { big_change?: boolean; needs_length?: boolean })[] = women
      ? womenCardsFor(sentAnswers(), 10, full)
      : cardsFor(answers as HairAnswers, 10, allowedCards, full)
    body = (
      <>
        {header(t.cardsTitle, 'how')}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          {!women && !!works?.length && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-medium text-ink-muted">{t.worksLabel(salonName)}</p>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                {works.map((w) => (
                  <button key={w.id} type="button" onClick={() => pickWork(w.url)}
                    className={`flex w-24 flex-none flex-col rounded-card border border-border p-1.5 text-left hover:bg-surface-hover ${FOCUS}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={w.url} alt={w.caption ?? ''} width={240} height={320} loading="lazy" decoding="async" className="aspect-[3/4] w-full rounded-control bg-surface-hover object-cover" />
                    {w.caption && <span className="mt-1.5 px-0.5 text-xs font-semibold leading-tight text-ink">{w.caption}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!list.length && <p className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">{t.noCards}</p>}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
            {list.map((c) => (
              <button key={c.id} type="button" aria-pressed={cardId === c.id} onClick={() => { setCardId(c.id); track('style_pick', { path: 'examples', card_id: c.id }) }}
                className={`flex flex-col rounded-card border p-2 text-left transition-colors ${FOCUS} ${cardId === c.id ? 'border-salon-accent ring-1 ring-salon-accent' : 'border-border hover:bg-surface-hover'}`}>
                {/* Illustrations are fictional people (spec 003 P10), never real clients. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/ai-looks/${women ? 'women' : 'cards'}/${c.image}.webp`} alt="" width={480} height={640} loading="lazy" decoding="async"
                  className="aspect-[3/4] w-full rounded-control bg-surface-hover object-cover" />
                <span className="mt-2 px-1 text-sm font-semibold text-ink">{c.name}</span>
                <span className="mt-1 px-1 text-xs text-ink-muted">{c.styling_min} {t.styling} · {t.visit(c.upkeep_weeks[0], c.upkeep_weeks[1])}</span>
                {c.fits && <span className="mt-1 px-1 pb-1 text-xs font-semibold text-salon-accent-ink">{t.fits}</span>}
                {c.needs_length && <span className="mt-1 px-1 pb-1 text-xs font-medium text-ink-muted">{t.wNeedsLength}</span>}
                {!c.needs_length && c.big_change && <span className="mt-1 px-1 pb-1 text-xs font-medium text-ink-muted">{t.wBigChange}</span>}
              </button>
            ))}
          </div>
          <NoteField t={t} value={note} onChange={setNote} />
          {errorBox}
        </div>
        <GenerateBar t={t} disabled={busy || !cardId || triesLeft <= 0} onClick={generate} />
      </>
    )
  }
  else if (step === 'generating') body = (
    <>
      {header(t.title)}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center" aria-live="polite" aria-busy="true">
        {photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="max-h-60 rounded-card object-contain opacity-70" />
        )}
        <div className="mt-5 h-1 w-48 overflow-hidden rounded-full bg-surface-muted"><div className="h-full w-1/3 animate-pulse rounded-full bg-salon-accent motion-reduce:animate-none" /></div>
        <p className="mt-4 text-[15px] font-semibold text-ink">{t.generating}</p>
        <p className="mt-1 text-sm text-ink-muted">{t.usually}</p>
      </div>
    </>
  )
  else if (step === 'result' && current) body = (
    <>
      {header(t.resultTitle)}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        {current.mock && <p className="mb-3 rounded-control bg-surface-muted px-3 py-2 text-xs font-medium text-ink-secondary">{t.demo}</p>}
        <div className="grid grid-cols-2 gap-2">
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="" className="aspect-[3/4] w-full rounded-card object-cover" />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current.image} alt={t.resultTitle} className={`aspect-[3/4] w-full rounded-card object-cover ${photoUrl ? '' : 'col-span-2'}`} />
        </div>
        {results.length > 1 && (
          <div className="mt-3 flex gap-2" role="radiogroup">
            {results.map((r, i) => (
              <button key={r.draftId} type="button" role="radio" aria-checked={i === picked} onClick={() => setPicked(i)}
                className={`h-14 w-14 overflow-hidden rounded-control border-2 ${FOCUS} ${i === picked ? 'border-salon-accent' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.image} alt={`${i + 1}`} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {side && side.draftId === current.draftId ? (
          <figure className="mt-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={side.image} alt={t.sideLbl} className="aspect-[3/4] w-full rounded-card object-cover sm:w-1/2" />
            <figcaption className="mt-1 text-xs text-ink-muted">{t.sideApprox}</figcaption>
          </figure>
        ) : !side && photo && sessionId ? (
          <div className="mt-3">
            <button type="button" disabled={sideBusy} onClick={makeSide} className={`${BTN_SECONDARY} w-full`}>{sideBusy ? t.sideMaking : t.sideBtn}</button>
            <p className="mt-1 text-xs text-ink-muted">{t.sideOnce}</p>
          </div>
        ) : null}
        {current.styleImage && (
          <div className="mt-3 flex items-center gap-3 rounded-card border border-border p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.styleImage} alt="" className="h-16 w-12 flex-none rounded-control bg-surface-hover object-cover" />
            <div className="min-w-0 text-sm"><p className="text-xs text-ink-muted">{t.styleShown}</p><p className="truncate font-semibold text-ink">{current.styleName}</p></div>
          </div>
        )}
        <p className="mt-3 text-xs text-ink-muted">{current.women ? t.wDisclaimer : t.disclaimer}</p>
        {current.women && (current.styling === 'blowout' || current.styling === 'sleek') && (
          <p className="mt-1 text-xs text-ink-muted">{answers.texture === 'curly' || answers.texture === 'coily' ? t.wCurlsStyled : t.wStyled}</p>
        )}
        {!current.achievable && <p className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-ink">{current.women ? t.wNotYet(current.weeks) : t.notYet(current.weeks)}</p>}
        {test && (
          <div className="mt-3 flex gap-2">
            {(['like', 'dislike'] as const).map((k) => (
              <button key={k} type="button" className={OPTION(false)} onClick={() => track(k, { card_id: current.cardId })}>{k === 'like' ? t.like : t.dislike}</button>
            ))}
          </div>
        )}
        {current.keptAsIs && <p className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">{t.keptAsIs}</p>}
        <details className="mt-3 rounded-card border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink">{current.women ? t.wCutCard : t.cutCard}</summary>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-ink-secondary">{current.text}</pre>
        </details>
        <a href={current.image} download="noble-ai-look.jpg" onClick={() => track('save')} className={`${BTN_SECONDARY} mt-4 w-full`}>{t.save}</a>
        <label className="mt-4 flex min-h-[44px] items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="h-5 w-5" />{t.share(salonName)}
        </label>
        {triesLeft <= 0 && <p className="mt-2 text-sm text-ink-muted">{t.outOfTries}</p>}
        {test && <p className="mt-2 text-xs text-ink-muted">{t.testNoBooking}</p>}
        {errorBox}
      </div>
      <div className="flex flex-col gap-2 border-t border-border p-4">
        <button type="button" disabled={!share || !sessionId} onClick={() => test ? (track('attach', { card_id: current.cardId }), setStep('thanks')) : onDone({ sessionId: sessionId!, draftId: current.draftId, image: current.image, cutCardText: current.text, attach: true, original: photo ?? undefined, sideImage: side?.draftId === current.draftId ? side.image : undefined })} className={`${BTN_PRIMARY} w-full`}>{t.attach}</button>
        <div className="flex items-center justify-between">
          {triesLeft > 0 && photo
            ? <button type="button" onClick={() => { track('try_again'); setStep(path === 'reference' ? 'ref' : path === 'words' ? 'words' : 'cards') }} className={LINK}>{t.another} ({unlimited ? t.unlimited : t.triesLeft(triesLeft)})</button>
            : <span />}
          <button type="button" onClick={() => test ? setStep('thanks') : onDone(sessionId ? { sessionId, draftId: current.draftId, image: current.image, cutCardText: current.text, attach: false, sideImage: side?.draftId === current.draftId ? side.image : undefined } : null)} className={LINK}>{t.done}</button>
        </div>
        {triesLeft > 0 && photo && <button type="button" onClick={() => setStep('how')} className={`${LINK} self-start`}>{t.changeWay}</button>}
      </div>
    </>
  )

  else if (step === 'thanks') body = <ThanksStep t={t} header={header(t.finishTest)} onClose={onClose}
    onSend={(rating, unclear) => { run.current.feedback = true; track('feedback', { rating, unclear: unclear || undefined }) }} />

  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/40 lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-label={t.title}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panel} tabIndex={-1} className="flex h-[100dvh] w-full flex-col bg-surface outline-none lg:h-auto lg:max-h-[90vh] lg:max-w-[560px] lg:rounded-card lg:shadow-overlay">
        {body}
      </div>
    </div>
  )
}

/** Friends test (addendum-women §5): 1–5 rating + "what was confusing", then a thank-you. */
function ThanksStep({ t, header, onSend, onClose }: { t: Dict; header: React.ReactNode; onSend: (rating: number, unclear: string) => void; onClose: () => void }) {
  const [rating, setRating] = useState(0)
  const [unclear, setUnclear] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <>
      {header}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        {sent ? (
          <div role="status"><p className="text-[17px] font-semibold text-ink">{t.thanksTitle}</p><p className="mt-2 text-sm text-ink-secondary">{t.thanksBody}</p></div>
        ) : <>
          <p className="text-[15px] font-semibold text-ink">{t.rateTitle}</p>
          <div role="radiogroup" aria-label={t.rateTitle} className="mt-3 flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t.rateStar(n)} onClick={() => setRating(n)}
                className={`flex h-12 w-12 items-center justify-center rounded-control border text-xl ${FOCUS} ${n <= rating ? 'border-salon-accent bg-salon-accent-soft text-salon-accent-ink' : 'border-border-control text-ink-muted hover:bg-surface-hover'}`}>★</button>
            ))}
          </div>
          <label className="mt-5 block">
            <span className="mb-1 block text-sm font-medium text-ink">{t.unclearLabel}</span>
            <span className="mb-2 block text-xs text-ink-muted">{t.unclearHint}</span>
            <textarea value={unclear} onChange={(e) => setUnclear(e.target.value.slice(0, 300))} rows={3} maxLength={300}
              className="w-full rounded-control border border-border-control bg-surface px-4 py-3 text-[15px] text-ink outline-none focus:border-salon-accent-ink" />
          </label>
        </>}
      </div>
      <div className="border-t border-border p-4">
        {sent
          ? <button type="button" onClick={onClose} className={`${BTN_PRIMARY} w-full`}>{t.close}</button>
          : <button type="button" disabled={!rating} onClick={() => { onSend(rating, unclear.trim()); setSent(true) }} className={`${BTN_PRIMARY} w-full`}>{t.sendFeedback}</button>}
      </div>
    </>
  )
}

function NoteField({ t, value, onChange }: { t: Dict; value: string; onChange: (v: string) => void }) {
  return (
    <label className="mt-4 block">
      <span className="mb-2 block text-sm font-medium text-ink">{t.noteLabel}</span>
      <input value={value} onChange={(e) => onChange(e.target.value.slice(0, 200))} maxLength={200}
        className="w-full rounded-control border border-border-control bg-surface px-4 min-h-[48px] text-[15px] text-ink outline-none focus:border-salon-accent-ink" />
    </label>
  )
}

function GenerateBar({ t, onClick, disabled, label }: { t: Dict; onClick: () => void; disabled: boolean; label?: string }) {
  return (
    <div className="border-t border-border p-4">
      <button type="button" disabled={disabled} onClick={onClick} className={`${BTN_PRIMARY} w-full`}>{label ?? t.show}</button>
      <p className="mt-2 text-center text-xs text-ink-muted">{t.usesTry}</p>
    </div>
  )
}

function RefThumb({ blob, onRemove, label }: { blob: Blob; onRemove: () => void; label: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <div className="relative h-24 w-24">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {<img src={url} alt="" className="h-full w-full rounded-control object-cover" />}
      <button type="button" onClick={onRemove} aria-label={label} className={`absolute right-1 top-1 h-7 w-7 rounded-full bg-surface text-xs text-ink shadow-overlay ${FOCUS}`}>✕</button>
    </div>
  )
}
