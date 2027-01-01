import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BackButton, CheckRow, PrimaryButton } from '@core/booking-flow'
import { cardById, cardsFor } from '@shared/ai-looks/cards'
import { cutCardText } from '@shared/ai-looks/cut-card'
import { bareTop, fromPublic, fullyBald, type PublicAnalysis } from '@shared/ai-looks/hair-analysis'
import { FADE_EXPLAINERS, STYLE_EXAMPLES, addStyleText, styleById, type StyleExample } from '@shared/ai-looks/styles'
import { AI_LOOK_TEXT } from '@shared/ai-looks/texts'
import type { Catalog, CutCard, HairAnswers, PathKind } from '@shared/ai-looks/types'
import { WOMEN_STYLES, womenCardsFor, womenStyleById } from '@shared/ai-looks/women'
import { salonAccent } from '@/components/salon-home'
import { call, ApiError } from '@core/http'
import { aiPost, downloadAsJpeg, pickPhotos, saveToPhotos, useAiLook, webAsset } from '@/lib/ai-look'
import { color, radius } from '@/lib/theme'

// Spec 006 · the salon page's AI look (src/app/salon/[slug]/AiLook.tsx) in the app, step for step: consent → photo →
// about your hair → how to choose (reference / words / ideas) → preview → share with the salon for the booking.
// Same endpoints, same limits, same words (shared/ai-looks/texts.ts). The app is English, as the rest of it.
const t = AI_LOOK_TEXT.en
type Step = 'catalog' | 'consent' | 'photo' | 'hair' | 'how' | 'ref' | 'words' | 'confirm' | 'cards' | 'generating' | 'result'
interface Result { draftId: string; image: string; mock: boolean; achievable: boolean; weeks: number; text: string; styleImage?: string; styleName?: string; keptAsIs?: boolean
  women?: boolean; styling?: string }
/** addendum-women §1: the Men's / Women's switch is shown on these steps (before a try), always, in every salon. */
const SWITCH_STEPS: Step[] = ['consent', 'photo', 'hair', 'how', 'ref', 'words', 'confirm', 'cards']

const errText = (code: string) => t.err[code] ?? t.err.default
const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'default')

export default function AiLookScreen() {
  const { slug, name: salonName = 'the salon', brand } = useLocalSearchParams<{ slug: string; name?: string; brand?: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const accent = salonAccent(brand)
  const { status, choice: initial, setChoice } = useAiLook(slug)
  const tries = status?.tries ?? 3
  const unlimited = !!status?.unlimited

  const [step, setStep] = useState<Step>(initial ? 'result' : status?.catalog === 'ask' ? 'catalog' : 'consent')
  // A choice of catalogue, not a question about the person; nothing about it is stored (as on the web).
  const [catalog, setCatalog] = useState<Catalog>(status?.catalog === 'women' ? 'women' : 'men')
  const women = catalog === 'women'
  const [consent, setConsent] = useState({ adult: false, own: false, processing: false })
  const [sessionId, setSessionId] = useState<string | null>(initial?.sessionId ?? null)
  const [triesLeft, setTriesLeft] = useState(tries)
  const [photo, setPhoto] = useState<string | null>(initial?.originalUri ?? null)
  const [answers, setAnswers] = useState<Partial<HairAnswers>>({ beard: 'keep' })
  const [hair, setHair] = useState<PublicAnalysis | null>(null)
  const [path, setPath] = useState<PathKind>('examples')
  const [refs, setRefs] = useState<string[]>([])
  const [refConsent, setRefConsent] = useState(false)
  const [works, setWorks] = useState<{ id: string; url: string; caption: string | null }[] | null>(null)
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
  const scroll = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void } | null>(null)

  useEffect(() => { if (!sessionId) setTriesLeft(tries) }, [tries, sessionId])
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }) }, [step])
  useEffect(() => {
    if (step !== 'cards' || works !== null || !slug) return
    let alive = true
    call<{ works?: unknown }>(`/api/ai-looks/works?slug=${encodeURIComponent(slug)}`)
      .then((j) => { if (alive) setWorks(Array.isArray(j.works) ? (j.works as typeof works & object) : []) })
      .catch(() => { if (alive) setWorks([]) })
    return () => { alive = false }
  }, [step, works, slug])

  const hairDone = women
    ? !!(answers.texture && answers.density && answers.length_level !== undefined && answers.cut_tolerance && answers.styling_min)
    : !!(answers.texture && answers.density && answers.current_top_in && answers.styling_min)
  /** What the server gets (same as the web): women's catalogue has no beard and a landmark length instead of inches on top. */
  const sentAnswers = (): HairAnswers => (women
    ? { ...(answers as HairAnswers), catalog: 'women', current_top_in: 4, beard: undefined }
    : { ...(answers as HairAnswers), catalog: undefined, length_level: undefined, cut_tolerance: undefined, bangs_now: undefined })
  function switchCatalog(next: Catalog) {
    if (next === catalog) return
    setCatalog(next)
    // Texture, thickness and styling time carry over; the length and beard/bangs scales differ, so they are asked again.
    setAnswers((a) => ({ texture: a.texture, density: a.density, styling_min: a.styling_min, constraints: a.constraints, beard: next === 'men' ? 'keep' : undefined }))
    setCardId(null); setCard(null); setStyleId(null); setWords(''); setError(null)
    if (step === 'confirm' || step === 'words' || step === 'cards' || step === 'ref') setStep('hair')
  }
  const go = (s: Step) => { setError(null); setStep(s) }

  async function startSession() {
    setBusy(true); setError(null)
    try {
      const j = await call<{ session_id: string; tries_left: number }>('/api/ai-looks/session', { method: 'POST', body: JSON.stringify({ slug, lang: 'en', consent: { adult: true, own_photo: true, processing: true } }) })
      setSessionId(j.session_id); setTriesLeft(j.tries_left)
      setStep(j.tries_left > 0 ? 'photo' : 'consent')
      if (j.tries_left <= 0) setError(errText('DAILY_LIMIT'))
    } catch (e) { setError(errText(codeOf(e))) } finally { setBusy(false) }
  }

  async function pickPhoto(source: 'camera' | 'library') {
    setError(null)
    const r = await pickPhotos(source)
    if (r.ok) setPhoto(r.uris[0])
    else if (r.reason === 'denied') Alert.alert(source === 'camera' ? 'Camera is off for noblelink' : 'Photos are off for noblelink', 'Turn access on in your phone’s Settings.')
    else if (r.reason === 'failed') setError(errText('PHOTO_INVALID'))
  }

  async function analyzePhoto() {
    setStep('hair')
    if (!sessionId || !photo) return
    setHair(null)
    try {
      const a = (await aiPost<{ analysis: PublicAnalysis }>('/api/ai-looks/analyze', { session_id: sessionId }, [{ field: 'photo', uri: photo, filename: 'photo.jpg' }])).analysis
      setHair(a)
      // Prefill only what the client hasn't chosen yet; they can change it (as on the web).
      setAnswers((cur) => ({
        ...cur,
        texture: cur.texture ?? (a.texture !== 'none' ? a.texture : undefined),
        current_top_in: cur.current_top_in ?? (!women && a.zones.top === 'none' ? 0.3 : undefined),
        density: cur.density ?? (a.zones.top !== 'normal' && a.zones.top !== 'not_visible' || a.zones.crown === 'thin' ? 'thin' : undefined),
        constraints: (a.hairline === 'receding' || a.hairline === 'bald') && !(cur.constraints ?? []).includes('thinning') ? [...(cur.constraints ?? []), 'thinning'] : cur.constraints,
      }))
    } catch { /* optional: the server checks again at generation */ }
  }

  async function addRefs() {
    const r = await pickPhotos('library', 3 - refs.length, 768, 0.8)
    if (r.ok) setRefs([...refs, ...r.uris].slice(0, 3))
    else if (r.reason === 'denied') Alert.alert('Photos are off for noblelink', 'Turn access on in your phone’s Settings.')
    else if (r.reason === 'failed') setError(errText('PHOTO_INVALID'))
  }

  async function pickWork(u: string) {
    setError(null)
    try { setRefs([await downloadAsJpeg(u)]); setRefConsent(true); setPath('reference'); setStep('ref') } catch { setError(errText('default')) }
  }

  async function interpret() {
    if (!sessionId) return
    setBusy(true); setError(null)
    try {
      const j = await call<{ ask?: string; card: CutCard }>('/api/ai-looks/interpret', { method: 'POST', body: JSON.stringify({ session_id: sessionId, text: words, answers: hairDone ? sentAnswers() : undefined }) })
      if (j.ask) { setError(j.ask); return }
      setCard(j.card); setStep('confirm')
    } catch (e) { setError(errText(codeOf(e))) } finally { setBusy(false) }
  }

  async function generate() {
    if (!sessionId || !photo || !hairDone) return
    setBusy(true); setError(null); setStep('generating')
    const base = { session_id: sessionId, answers: sentAnswers() }
    const fields = path === 'examples' ? { ...base, path, card_id: cardId, note: note || undefined }
      : path === 'words' ? { ...base, path, card } : { ...base, path, note: note || undefined }
    const files = [{ field: 'photo', uri: photo, filename: 'photo.jpg' }, ...(path === 'reference' ? refs.map((r, i) => ({ field: 'reference', uri: r, filename: `ref-${i}.jpg` })) : [])]
    try {
      const j = await aiPost<{ draft_id: string; image: string; mock: boolean; achievable: boolean; weeks_to_grow: number; cut_card_text: string; verdict?: string; tries_left?: number; analysis?: PublicAnalysis; cut_card?: CutCard }>('/api/ai-looks/generate', fields, files)
      if (typeof j.tries_left === 'number') setTriesLeft(j.tries_left)
      if (j.analysis) setHair(j.analysis)
      const shown = path === 'examples' ? cardById(cardId ?? '') : null
      const chosen = path === 'words' ? (women ? womenStyleById(styleId) : styleById(styleId)) : null
      const style = shown ? { styleImage: webAsset(`/ai-looks/${shown.catalog === 'women' ? 'women' : 'cards'}/${shown.image}.webp`), styleName: shown.name }
        : chosen ? { styleImage: webAsset(`${chosen.image}.webp`), styleName: chosen.label.en }
        : path === 'reference' && refs[0] ? { styleImage: refs[0], styleName: t.yourRef } : {}
      const next = [...results, { draftId: j.draft_id, image: j.image, mock: j.mock, achievable: j.achievable, weeks: j.weeks_to_grow, text: j.cut_card_text, keptAsIs: j.verdict === 'partial', women, styling: j.cut_card?.styling, ...style }]
      setResults(next); setPicked(next.length - 1); setStep('result')
    } catch (e) {
      const code = codeOf(e)
      setError(errText(code))
      setStep(code === 'NOT_FEASIBLE' ? (hairDone ? 'cards' : 'hair') : results.length ? 'result' : code === 'SESSION_EXPIRED' ? 'consent' : path === 'reference' ? 'ref' : path === 'words' ? 'confirm' : 'cards')
    } finally { setBusy(false) }
  }

  const current = results[picked]
  async function makeSide() {
    if (!sessionId || !photo || !current || side) return
    setSideBusy(true); setError(null)
    try { setSide({ draftId: current.draftId, image: (await aiPost<{ image: string }>('/api/ai-looks/side', { session_id: sessionId, draft_id: current.draftId }, [{ field: 'photo', uri: photo, filename: 'photo.jpg' }])).image }) }
    catch (e) { setError(errText(codeOf(e))) } finally { setSideBusy(false) }
  }

  function done(attach: boolean) {
    if (!sessionId || !current || !slug) { setChoice(null); router.back(); return }
    setChoice({ slug, sessionId, draftId: current.draftId, image: current.image, cutCardText: current.text, attach, originalUri: attach ? photo ?? undefined : undefined, sideImage: side?.draftId === current.draftId ? side.image : undefined })
    router.back()
  }

  const full = hair ? fromPublic(hair) : null
  const hairNote = !full ? null : fullyBald(full) ? t.hairNone : bareTop(full) ? t.hairBare
    : full.hairline === 'receding' || full.zones.top === 'thin' || full.zones.crown === 'thin' ? t.hairThin : null
  const errorBox = !!error && (error === t.err.NOT_FEASIBLE ? <Note text={error} /> : <Note text={error} tone="danger" />)
  const primary = { bg: accent.accent, fg: accent.onAccent }
  const seg = <K extends keyof HairAnswers>(key: K, values: readonly HairAnswers[K][], labels: Record<string, string>) => (
    <Chips>{values.map((v) => <OptionChip key={String(v)} label={labels[String(v)]} on={answers[key] === v} accent={accent} onPress={() => setAnswers({ ...answers, [key]: v })} />)}</Chips>
  )
  const titles: Record<Step, string> = { catalog: t.title, consent: t.title, photo: t.photoTitle, hair: t.hairTitle, how: t.howTitle, ref: t.refTitle, words: t.wordsTitle, confirm: t.check, cards: t.cardsTitle, generating: t.title, result: t.resultTitle }
  const backTo: Partial<Record<Step, Step>> = { hair: 'photo', how: 'hair', ref: 'how', words: 'how', confirm: 'words', cards: 'how' }

  let body: ReactNode = null
  let footer: ReactNode = null
  if (step === 'catalog') {
    body = <>
      <Text style={[s.p, { fontSize: 15, fontWeight: '600' }]}>{t.catalogTitle}</Text>
      <Text style={[s.muted, { marginTop: 4 }]}>{t.catalogSub}</Text>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
        {([['men', t.catalogMen, '/ai-looks/cards/textured-crop-mid-fade'], ['women', t.catalogWomen, '/ai-looks/women/w-lob']] as const).map(([c, label, img]) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={label} onPress={() => { setCatalog(c); setAnswers(c === 'men' ? { beard: 'keep' } : {}); go('consent') }}
            style={({ pressed }) => [s.card, { flex: 1, padding: 8 }, pressed && { borderColor: accent.accent, backgroundColor: color.surfaceHover }]}>
            {/* Illustrations are fictional people (spec 003 P10), never real clients. */}
            <Image source={{ uri: webAsset(`${img}.webp`) }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.control, backgroundColor: color.surfaceHover }} accessibilityIgnoresInvertColors />
            <Text style={{ marginTop: 8, paddingHorizontal: 4, paddingBottom: 4, fontSize: 15, fontWeight: '600', color: color.ink }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  } else if (step === 'consent') {
    body = <>
      <Text style={[s.p, { fontWeight: '600' }]}>{unlimited ? t.unlimited : t.triesNotice(tries)}</Text>
      <Text style={[s.p, { color: color.inkSecondary, marginTop: 8 }]}>{t.consentLead}</Text>
      <Disclosure title={t.policy}><Text style={[s.p, { color: color.inkSecondary }]}>{t.policyText}</Text></Disclosure>
      <View style={{ marginTop: 16, gap: 4 }}>
        <CheckRow label={t.adult} value={consent.adult} onChange={(v) => setConsent({ ...consent, adult: v })} />
        <CheckRow label={t.own} value={consent.own} onChange={(v) => setConsent({ ...consent, own: v })} />
        <CheckRow label={t.processing} value={consent.processing} onChange={(v) => setConsent({ ...consent, processing: v })} />
      </View>
      {errorBox}
    </>
    footer = <PrimaryButton title={t.next} accent={primary} busy={busy} disabled={!(consent.adult && consent.own && consent.processing)} onPress={() => void startSession()} />
  } else if (step === 'photo') {
    body = <>
      <Text style={s.muted}>{t.photoHint}</Text>
      {!!photo && <Image source={{ uri: photo }} style={{ alignSelf: 'center', marginTop: 16, width: 216, height: 288, borderRadius: radius.card }} resizeMode="cover" accessibilityIgnoresInvertColors />}
      <View style={{ marginTop: 16, gap: 8 }}>
        <BackButton title={t.takePhoto} onPress={() => void pickPhoto('camera')} />
        <BackButton title={photo ? t.change : t.choose} onPress={() => void pickPhoto('library')} />
      </View>
      {errorBox}
    </>
    footer = <PrimaryButton title={t.next} accent={primary} disabled={!photo} onPress={() => void analyzePhoto()} />
  } else if (step === 'hair') {
    body = <View style={{ gap: 20 }}>
      <Text style={s.muted}>{t.hairSub}</Text>
      {!!hairNote && <Note text={hairNote} />}
      <Field label={t.q1}>{seg('texture', ['straight', 'wavy', 'curly', 'coily'] as const, t.tex)}</Field>
      <Field label={t.q2}>{seg('density', ['thin', 'medium', 'thick'] as const, t.den)}</Field>
      {women ? <>
        <Field label={t.wq3}>{seg('length_level', [0, 1, 2, 3, 4, 5, 6, 7] as const, Object.fromEntries(t.wlen.map((l, i) => [String(i), l])))}</Field>
        <Field label={t.wq4}>{seg('cut_tolerance', ['ends', 'some', 'big'] as const, t.tol)}</Field>
      </> : <Field label={t.q3}>{seg('current_top_in', [0.3, 1, 2.5, 4] as const, t.len)}</Field>}
      <Field label={t.q4}>{seg('styling_min', [1, 5, 10] as const, t.sty)}</Field>
      <Field label={t.q5}>
        <Chips>{(['dress_code', 'sport', 'thinning'] as const).map((c) => {
          const on = (answers.constraints ?? []).includes(c)
          return <OptionChip key={c} label={t.con[c]} on={on} accent={accent} onPress={() => setAnswers({ ...answers, constraints: on ? (answers.constraints ?? []).filter((x) => x !== c) : [...(answers.constraints ?? []), c] })} />
        })}</Chips>
      </Field>
      {women
        ? <Field label={t.wq6}>{seg('bangs_now', ['none', 'have', 'growing'] as const, t.bangsNow)}</Field>
        : <Field label={t.q6}>{seg('beard', ['none', 'keep', 'trim', 'lineup'] as const, t.brd)}</Field>}
    </View>
    footer = <PrimaryButton title={t.next} accent={primary} disabled={!hairDone} onPress={() => go('how')} />
  } else if (step === 'how') {
    body = <View style={{ gap: 12 }}>
      {(women
        ? [['reference', t.wPathA, t.wPathASub, 'ref'], ['words', t.wPathB, t.wPathBSub, 'words'], ['examples', t.wPathC, t.wPathCSub, 'cards']] as const
        : [['reference', t.pathA, t.pathASub, 'ref'], ['words', t.pathB, t.pathBSub, 'words'], ['examples', t.pathC, t.pathCSub, 'cards']] as const).map(([p, title, sub, next]) => (
        <Pressable key={p} accessibilityRole="button" onPress={() => { setPath(p); go(next) }}
          style={({ pressed }) => [s.card, { padding: 16 }, pressed && { borderColor: accent.accent, backgroundColor: color.surfaceHover }]}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>{title}</Text>
          <Text style={[s.muted, { marginTop: 2 }]}>{sub}</Text>
        </Pressable>
      ))}
    </View>
  } else if (step === 'ref') {
    body = <>
      <Text style={s.muted}>{women ? t.wRefHint : t.refHint}</Text>
      <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {refs.map((r, i) => (
          <View key={r} style={{ width: 96, height: 96 }}>
            <Image source={{ uri: r }} style={{ width: 96, height: 96, borderRadius: radius.control }} accessibilityIgnoresInvertColors />
            <Pressable accessibilityRole="button" accessibilityLabel={t.remove} onPress={() => setRefs(refs.filter((_, j) => j !== i))} hitSlop={8}
              style={{ position: 'absolute', right: 4, top: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 12, color: color.ink }}>✕</Text>
            </Pressable>
          </View>
        ))}
        {refs.length < 3 && (
          <Pressable accessibilityRole="button" onPress={() => void addRefs()}
            style={{ width: 96, height: 96, borderRadius: radius.control, borderWidth: 1, borderStyle: 'dashed', borderColor: color.borderControl, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: '500', color: color.inkMuted, textAlign: 'center' }}>+ {t.refAdd}</Text>
          </Pressable>
        )}
      </View>
      <View style={{ marginTop: 16 }}><CheckRow label={women ? t.wRefConsent : t.refConsent} value={refConsent} onChange={setRefConsent} /></View>
      <NoteField value={note} onChange={setNote} />
      {errorBox}
    </>
    footer = <GenerateBar accent={primary} disabled={busy || !refs.length || !refConsent || triesLeft <= 0} onPress={() => void generate()} />
  } else if (step === 'words') {
    body = <>
      <Text style={s.label}>{t.stylesLabel}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 8 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {(women ? WOMEN_STYLES : STYLE_EXAMPLES).map((x) => <StyleTile key={x.id} s={x} width={112} on={styleId === x.id} accent={accent.accent} onPick={() => { setStyleId(x.id); setWords((w) => addStyleText(w, x.text.en)) }} />)}
      </ScrollView>
      <TextInput value={words} onChangeText={(v) => setWords(v.slice(0, 300))} placeholder={women ? t.wWordsPh : t.wordsPh} placeholderTextColor={color.inkMuted} multiline accessibilityLabel={t.wordsTitle}
        style={[s.input, { marginTop: 16, minHeight: 88, paddingTop: 12, textAlignVertical: 'top' }]} />
      <Text style={[s.label, { marginTop: 16 }]}>{t.tweaksLabel}</Text>
      <Chips>{(women ? t.wChips : t.chips).map((c) => <OptionChip key={c} label={c} on={false} accent={accent} onPress={() => setWords((w) => addStyleText(w, c.toLowerCase()))} />)}</Chips>
      {women ? <Text style={[s.small, { marginTop: 20 }]}>{t.wColourKept}</Text> : <>
        <Text style={[s.label, { marginTop: 20 }]}>{t.fadeLabel}</Text>
        <Text style={{ fontSize: 12, color: color.inkMuted }}>{t.fadeSub}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {FADE_EXPLAINERS.map((x) => <StyleTile key={x.id} s={x} width={96} on={words.toLowerCase().includes(x.text.en)} accent={accent.accent} onPick={() => setWords((w) => addStyleText(w, x.text.en))} />)}
        </View>
      </>}
      {errorBox}
    </>
    footer = <PrimaryButton title={t.check} accent={primary} busy={busy} disabled={!words.trim()} onPress={() => void interpret()} />
  } else if (step === 'confirm' && card) {
    body = <>
      <Text style={s.muted}>{t.readBack}</Text>
      <View style={[s.card, { backgroundColor: color.surfaceMuted, padding: 16, marginTop: 12 }]}>
        <Text style={s.p}>{cutCardText({ card, answers: sentAnswers(), path: 'words', achievable: true, weeks_to_grow: 0 }).split('\n').slice(0, 3).join('\n')}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => go('words')} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: color.inkMuted }}>{t.edit}</Text>
      </Pressable>
      {errorBox}
    </>
    footer = <GenerateBar accent={primary} label={t.looksRight} disabled={busy || triesLeft <= 0} onPress={() => void generate()} />
  } else if (step === 'cards' && hairDone) {
    const list: (ReturnType<typeof cardsFor>[number] & { big_change?: boolean; needs_length?: boolean })[] = women
      ? womenCardsFor(sentAnswers(), 10, full)
      : cardsFor(answers as HairAnswers, 10, status?.cards ?? null, full)
    body = <>
      {!women && !!works?.length && (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ fontSize: 12, fontWeight: '500', color: color.inkMuted, marginBottom: 8 }}>{t.worksLabel(salonName)}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {works.map((w) => (
              <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={w.caption ?? 'Salon work'} onPress={() => void pickWork(w.url)} style={[s.card, { width: 96, padding: 6 }]}>
                <Image source={{ uri: w.url }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.control, backgroundColor: color.surfaceHover }} accessibilityIgnoresInvertColors />
                {!!w.caption && <Text style={{ marginTop: 6, fontSize: 12, fontWeight: '600', color: color.ink }} numberOfLines={2}>{w.caption}</Text>}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
      {!list.length && <Note text={t.noCards} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((c) => {
          const on = cardId === c.id
          return (
            <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={c.name} onPress={() => setCardId(c.id)}
              style={[s.card, { width: '48.7%', padding: 8 }, on && { borderColor: accent.accent, borderWidth: 2, padding: 7 }]}>
              {/* Illustrations are fictional people (spec 003 P10), never real clients. */}
              <Image source={{ uri: webAsset(`/ai-looks/${women ? 'women' : 'cards'}/${c.image}.webp`) }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.control, backgroundColor: color.surfaceHover }} accessibilityIgnoresInvertColors />
              <Text style={{ marginTop: 8, paddingHorizontal: 4, fontSize: 14, fontWeight: '600', color: color.ink }}>{c.name}</Text>
              <Text style={{ marginTop: 4, paddingHorizontal: 4, fontSize: 12, color: color.inkMuted }}>{c.styling_min} {t.styling} · {t.visit(c.upkeep_weeks[0], c.upkeep_weeks[1])}</Text>
              {c.fits && <Text style={{ marginTop: 4, paddingHorizontal: 4, paddingBottom: 4, fontSize: 12, fontWeight: '600', color: accent.ink }}>{t.fits}</Text>}
              {(c.needs_length || c.big_change) && <Text style={{ marginTop: 4, paddingHorizontal: 4, paddingBottom: 4, fontSize: 12, fontWeight: '500', color: color.inkMuted }}>{c.needs_length ? t.wNeedsLength : t.wBigChange}</Text>}
            </Pressable>
          )
        })}
      </View>
      <NoteField value={note} onChange={setNote} />
      {errorBox}
    </>
    footer = <GenerateBar accent={primary} disabled={busy || !cardId || triesLeft <= 0} onPress={() => void generate()} />
  } else if (step === 'generating') {
    body = (
      <View style={{ alignItems: 'center', paddingVertical: 40 }} accessibilityLiveRegion="polite">
        {!!photo && <Image source={{ uri: photo }} style={{ width: 180, height: 240, borderRadius: radius.card, opacity: 0.7 }} accessibilityIgnoresInvertColors />}
        <ActivityIndicator style={{ marginTop: 20 }} color={accent.accent} />
        <Text style={{ marginTop: 16, fontSize: 15, fontWeight: '600', color: color.ink }}>{t.generating}</Text>
        <Text style={[s.muted, { marginTop: 4 }]}>{t.usually}</Text>
      </View>
    )
  } else if (step === 'result' && current) {
    body = <>
      {current.mock && <Note text={t.demo} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {!!photo && <Image source={{ uri: photo }} style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: radius.card }} accessibilityIgnoresInvertColors />}
        <Image source={{ uri: current.image }} style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: radius.card }} accessibilityLabel={t.resultTitle} />
      </View>
      {results.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }} accessibilityRole="radiogroup">
          {results.map((r, i) => (
            <Pressable key={r.draftId} accessibilityRole="radio" accessibilityState={{ checked: i === picked }} accessibilityLabel={`${i + 1}`} onPress={() => setPicked(i)}
              style={{ width: 56, height: 56, borderRadius: radius.control, overflow: 'hidden', borderWidth: 2, borderColor: i === picked ? accent.accent : 'transparent' }}>
              <Image source={{ uri: r.image }} style={{ width: '100%', height: '100%' }} />
            </Pressable>
          ))}
        </View>
      )}
      {side && side.draftId === current.draftId ? (
        <View style={{ marginTop: 8 }}>
          <Image source={{ uri: side.image }} style={{ width: '50%', aspectRatio: 3 / 4, borderRadius: radius.card }} accessibilityLabel={t.sideLbl} />
          <Text style={s.small}>{t.sideApprox}</Text>
        </View>
      ) : !side && photo && sessionId ? (
        <View style={{ marginTop: 12 }}>
          <BackButton title={sideBusy ? t.sideMaking : t.sideBtn} onPress={() => { if (!sideBusy) void makeSide() }} />
          <Text style={s.small}>{t.sideOnce}</Text>
        </View>
      ) : null}
      {!!current.styleImage && (
        <View style={[s.card, { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 }]}>
          <Image source={{ uri: current.styleImage }} style={{ width: 48, height: 64, borderRadius: radius.control, backgroundColor: color.surfaceHover }} />
          <View style={{ flex: 1 }}><Text style={{ fontSize: 12, color: color.inkMuted }}>{t.styleShown}</Text><Text style={{ fontSize: 14, fontWeight: '600', color: color.ink }} numberOfLines={1}>{current.styleName}</Text></View>
        </View>
      )}
      <Text style={[s.small, { marginTop: 12 }]}>{current.women ? t.wDisclaimer : t.disclaimer}</Text>
      {current.women && (current.styling === 'blowout' || current.styling === 'sleek') && (
        <Text style={s.small}>{answers.texture === 'curly' || answers.texture === 'coily' ? t.wCurlsStyled : t.wStyled}</Text>
      )}
      {!current.achievable && <Note text={current.women ? t.wNotYet(current.weeks) : t.notYet(current.weeks)} tone="warning" />}
      {current.keptAsIs && <Note text={t.keptAsIs} />}
      <Disclosure title={current.women ? t.wCutCard : t.cutCard} boxed><Text style={[s.p, { color: color.inkSecondary }]}>{current.text}</Text></Disclosure>
      <View style={{ marginTop: 16 }}>
        <BackButton title={t.save} onPress={() => void saveToPhotos(current.image).then((r) => Alert.alert(r === 'ok' ? 'Saved to Photos.' : r === 'denied' ? 'Photos are off for noblelink' : 'Could not save the photo.', r === 'denied' ? 'Turn access on in your phone’s Settings.' : undefined))} />
      </View>
      <View style={{ marginTop: 16 }}><CheckRow label={t.share(salonName)} value={share} onChange={setShare} /></View>
      {triesLeft <= 0 && <Text style={[s.muted, { marginTop: 8 }]}>{t.outOfTries}</Text>}
      {errorBox}
    </>
    footer = <View style={{ gap: 8 }}>
      <PrimaryButton title={t.attach} accent={primary} disabled={!share || !sessionId} onPress={() => done(true)} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {triesLeft > 0 && photo
          ? <LinkButton text={`${t.another} (${unlimited ? t.unlimited : t.triesLeft(triesLeft)})`} onPress={() => go(path === 'reference' ? 'ref' : path === 'words' ? 'words' : 'cards')} />
          : <View />}
        <LinkButton text={t.done} onPress={() => done(false)} />
      </View>
      {triesLeft > 0 && !!photo && <LinkButton text={t.changeWay} onPress={() => go('how')} />}
    </View>
  }

  const back = backTo[step]
  return (
    <>
      <Stack.Screen options={{
        title: titles[step],
        headerRight: sessionId ? () => <Text style={{ fontSize: 12, fontWeight: '500', color: color.inkMuted, fontVariant: ['tabular-nums'], paddingHorizontal: 8 }} accessibilityLiveRegion="polite">{unlimited ? t.unlimited : t.triesLeft(triesLeft)}</Text> : undefined,
      }} />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll as never} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {SWITCH_STEPS.includes(step) && <CatalogSwitch value={catalog} onChange={switchCatalog} />}
          {body}
          {!!back && step !== 'generating' && <View style={{ marginTop: 24 }}><BackButton onPress={() => go(back)} /></View>}
        </ScrollView>
        {!!footer && <View style={{ borderTopWidth: 1, borderTopColor: color.border, padding: 16, paddingBottom: 16 + insets.bottom }}>{footer}</View>}
      </KeyboardAvoidingView>
    </>
  )
}

// ── Pieces on the web's tokens (AiLook.tsx classes) ─────────────────────────────────────────────────────────
/** The web's Men's / Women's segmented switch: muted track, the chosen side a raised surface. Never uses a try. */
function CatalogSwitch({ value, onChange }: { value: Catalog; onChange: (c: Catalog) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t.catalogTitle} style={{ flexDirection: 'row', gap: 4, padding: 4, marginBottom: 20, borderRadius: radius.control, backgroundColor: color.surfaceMuted }}>
      {(['men', 'women'] as const).map((c) => {
        const on = value === c
        return (
          <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(c)}
            style={{ flex: 1, minHeight: 44, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color.surface : 'transparent', borderWidth: on ? 1 : 0, borderColor: color.border }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: on ? color.ink : color.inkMuted }}>{c === 'men' ? t.catalogMen : t.catalogWomen}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
function Chips({ children }: { children: ReactNode }) { return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View> }
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label}><Text style={[s.label, { marginBottom: 8 }]}>{label}</Text>{children}</View>
}
/** The web's OPTION: 44 pt, control radius, accent fill when chosen. */
function OptionChip({ label, on, onPress, accent }: { label: string; on: boolean; onPress: () => void; accent: { accent: string; onAccent: string } }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: on ? accent.accent : color.borderControl, backgroundColor: on ? accent.accent : pressed ? color.surfaceHover : color.surface })}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: on ? accent.onAccent : color.ink }}>{label}</Text>
    </Pressable>
  )
}
function StyleTile({ s: x, width, on, onPick, accent }: { s: StyleExample; width: number; on: boolean; onPick: () => void; accent: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={x.label.en} onPress={onPick}
      style={[s.card, { width, padding: 6 }, on && { borderColor: accent, borderWidth: 2, padding: 5 }]}>
      <Image source={{ uri: webAsset(`${x.image}.webp`) }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.control, backgroundColor: color.surfaceHover }} />
      <Text style={{ marginTop: 6, paddingHorizontal: 2, fontSize: 12, fontWeight: '600', color: color.ink }} numberOfLines={2}>{x.label.en}</Text>
    </Pressable>
  )
}
function Note({ text, tone }: { text: string; tone?: 'danger' | 'warning' }) {
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : 'text'} style={{ marginTop: 12, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: tone === 'danger' ? color.dangerSoft : tone === 'warning' ? color.warningSoft : color.surfaceMuted }}>
      <Text style={{ fontSize: 14, lineHeight: 20, color: tone === 'danger' ? color.danger : color.ink }}>{text}</Text>
    </View>
  )
}
/** The web's <details>: a title row that opens the text below. */
function Disclosure({ title, children, boxed }: { title: string; children: ReactNode; boxed?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={[{ marginTop: 12 }, boxed && [s.card, { padding: 12 }]]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 12, color: color.inkMuted }}>{open ? '▾' : '▸'}</Text>
        <Text style={{ fontSize: 14, fontWeight: '500', color: color.ink }}>{title}</Text>
      </Pressable>
      {open && <View style={{ marginTop: 4 }}>{children}</View>}
    </View>
  )
}
function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ marginTop: 16 }}>
      <Text nativeID="ai-note" style={[s.label, { marginBottom: 8 }]}>{t.noteLabel}</Text>
      <TextInput accessibilityLabelledBy="ai-note" value={value} onChangeText={(v) => onChange(v.slice(0, 200))} maxLength={200} style={s.input} />
    </View>
  )
}
function GenerateBar({ onPress, disabled, label, accent }: { onPress: () => void; disabled: boolean; label?: string; accent: { bg: string; fg: string } }) {
  return <View><PrimaryButton title={label ?? t.show} accent={accent} disabled={disabled} onPress={onPress} /><Text style={[s.small, { textAlign: 'center', marginTop: 8 }]}>{t.usesTry}</Text></View>
}
function LinkButton({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
      <Text style={{ fontSize: 14, fontWeight: '500', color: color.inkMuted }}>{text}</Text>
    </Pressable>
  )
}

const s = {
  p: { fontSize: 14, lineHeight: 20, color: color.ink },
  muted: { fontSize: 14, lineHeight: 20, color: color.inkMuted },
  small: { fontSize: 12, lineHeight: 16, color: color.inkMuted, marginTop: 4 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const, color: color.ink },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card },
  input: { minHeight: 48, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, borderColor: color.borderControl, backgroundColor: color.surface, fontSize: 16, color: color.ink },
}
