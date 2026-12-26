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

const T = {
  en: {
    entryTitle: 'Not sure what you want?', entrySub: 'Try a haircut on your photo with AI. Optional.', entryCta: 'Try it with AI',
    attached: 'Look attached', saved: 'AI look ready', remove: 'Remove', view: 'View',
    title: 'AI hairstyle preview', close: 'Close', back: 'Back', next: 'Continue',
    unlimited: 'Test mode · unlimited',
    triesNotice: (n: number) => `You have ${n} ${n === 1 ? 'try' : 'tries'}.`, triesLeft: (n: number) => `${n} ${n === 1 ? 'try' : 'tries'} left`,
    consentLead: 'To create a preview, we send your photo to our AI provider (Google) to check where your hair grows (hair only) and to draw a new hairstyle on it. We don\'t keep your photo: it is deleted as soon as the preview is made, unless you choose to share it with the salon. We don\'t use it to identify you or to train AI. If you share a preview with the salon, they see it and your current photo until 30 days after your appointment.',
    policy: 'AI Photo Policy',
    policyText: "We delete the photo you upload as soon as your preview is created, unless you choose to share your look with the salon. Reference photos are deleted right away. Previews you do not share are deleted within 24 hours. If you share a look with the salon, we keep the preview, its side view if you made one, and your current photo (without location data) so your barber can see the work before your visit, and delete them 30 days after your appointment, or right away if the appointment is cancelled. We never use your photos to identify you, to build face templates or to train AI. The salon decided to offer this feature and is responsible for its use.",
    adult: 'I am 18 or older.', own: 'This is a photo of me.', processing: 'I agree to the processing described above.',
    photoTitle: 'Your photo', photoHint: 'Face the camera, good light, hair visible. No hat or sunglasses.',
    upload: 'Upload photo', takePhoto: 'Take a photo', choose: 'Choose from library', change: 'Change photo',
    hairTitle: 'About your hair', hairSub: 'Your own description. We also check your photo for where hair grows, so the preview stays real.',
    hairBare: "Your photo shows little or no hair on top. A haircut can't add hair, so we only show what really works: short sides, a clean shave or a beard line-up.",
    hairNone: 'We see no hair to cut on your photo. We can show a clean shaved look or a beard line-up.',
    hairThin: "Your hair is thinner on top or the hairline is higher. We keep it exactly as it is and show styles that suit it.",
    keptAsIs: "Kept as it is on your photo: a haircut only removes hair, it can't add it.",
    noCards: "None of this salon's example styles fit the hair on your photo. You can describe what you want, or ask your barber.",
    q1: 'Your hair is…', q2: 'How thick is it?', q3: 'Length on top now?', q4: 'Time to style each morning?', q5: 'Anything to keep in mind?', q6: 'Beard?',
    tex: { straight: 'Straight', wavy: 'Wavy', curly: 'Curly', coily: 'Coily (afro)' },
    den: { thin: 'Thin', medium: 'Medium', thick: 'Thick' },
    len: { 0.3: 'Very short', 1: 'About 1"', 2.5: '2–3"', 4: '4"+' } as Record<number, string>,
    sty: { 1: '0–1 min', 5: '~5 min', 10: '10+ min' } as Record<number, string>,
    con: { dress_code: 'Work dress code', sport: 'Sport / helmet', thinning: 'Thinning or receding' },
    brd: { none: 'None', keep: 'Keep as is', trim: 'Trim', lineup: 'Line-up' },
    howTitle: 'How do you want to choose?',
    pathA: 'I have a reference', pathASub: 'Like an actor or athlete: upload 1–3 photos of the haircut.',
    pathB: "I'll describe it", pathBSub: 'In words or a vibe: "classic", "1930s", "shorter at the back".',
    pathC: "I don't know what I want", pathCSub: '10 ideas for your hair type. Browsing is free.',
    refTitle: 'Haircut reference', refHint: 'Only the hair is used. The face in the reference is ignored and the photo is deleted right away.',
    refAdd: 'Add reference', refConsent: "I'll use these only to show my barber the haircut.",
    wordsTitle: 'Describe it', wordsPh: 'e.g. something classic, shorter on the sides, sideburns to mid-ear',
    chips: ['Shorter at the back', 'Shorter on the sides', 'Keep length on top', 'Short sideburns', 'Sideburns to mid-ear', 'No line-up'],
    stylesLabel: 'Popular styles · tap to use', tweaksLabel: 'Fine-tune', fadeLabel: 'What does a fade look like?', fadeSub: 'Where the short part starts on the side.', styleShown: 'Style', yourRef: 'Your reference',
    check: 'Check the cut', readBack: 'This is how we read it:', looksRight: 'Looks right · Show me', edit: 'Edit',
    worksLabel: (s: string) => `Done at ${s} · tap to try on your photo`,
    cardsTitle: 'Ideas for your hair', fits: 'Fits your hair', styling: 'min styling', visit: (a: number, b: number) => `every ${a}–${b} wks`,
    noteLabel: 'Anything else? (optional)', show: 'Show me', usesTry: 'Uses 1 try',
    generating: 'Creating your preview…', usually: 'Usually 10–30 seconds.',
    resultTitle: 'Your preview', demo: 'Demo preview (AI is not connected yet)',
    disclaimer: 'AI preview to help you talk with your barber. Your real result depends on your hair.',
    notYet: (w: number) => `With your current length this is what's possible today. For the full look, grow it about ${w} weeks.`,
    cutCard: 'Cut card for your barber', save: 'Save to my phone', share: (s: string) => `Share with ${s} for my appointment: they'll see my current photo and this look. Deleted 30 days after my visit or if I cancel.`,
    sideBtn: 'See it from the side', sideMaking: 'Making the side view…', sideApprox: 'Side view is approximate: the side of your head is drawn by AI.', sideOnce: 'One side view per visit, for the look you pick.', front: 'Front', sideLbl: 'Side',
    attach: 'Attach to my booking', another: 'Try another', changeWay: 'Change the way I choose', done: 'Done',
    outOfTries: "That's all your tries. Pick the one you like, or book without it.",
    err: {
      PHOTO_NOT_USABLE: "We couldn't use this photo. Try a clear selfie of just you.",
      NOT_FEASIBLE: "This style needs hair where it doesn't grow on your photo, so we didn't use a try. Here are styles that really work for you.",
      LOOK_ADDED_HAIR: "The AI kept adding hair that isn't on your photo, so we didn't show it. Your try was not used. Try a shorter style.",
      REFERENCE_UNCLEAR: "We couldn't read the haircut in the reference. Try another photo or describe it.",
      TRIES_USED: "That's all your tries. Pick the one you like, or book without it.",
      DAILY_LIMIT: "You've used today's tries on this device. You can still book.",
      SESSION_EXPIRED: 'Your session expired. Please start again.',
      UNAVAILABLE: 'AI preview is resting for now. You can still book.',
      PHOTO_INVALID: 'Please use a JPG or PNG photo up to 10 MB.',
      default: 'Something went wrong. Try again.',
    } as Record<string, string>,
  },
  es: {
    entryTitle: '¿No sabes qué quieres?', entrySub: 'Prueba un corte en tu foto con IA. Opcional.', entryCta: 'Probar con IA',
    attached: 'Look adjunto', saved: 'Look de IA listo', remove: 'Quitar', view: 'Ver',
    title: 'Vista previa de peinado con IA', close: 'Cerrar', back: 'Atrás', next: 'Continuar',
    unlimited: 'Modo de prueba · ilimitado',
    triesNotice: (n: number) => `Tienes ${n} ${n === 1 ? 'intento' : 'intentos'}.`, triesLeft: (n: number) => `${n} ${n === 1 ? 'intento' : 'intentos'} restantes`,
    consentLead: 'Para crear la vista previa, enviamos tu foto a nuestro proveedor de IA (Google) para ver dónde crece tu pelo (solo el pelo) y dibujar un nuevo peinado. No guardamos tu foto: se borra en cuanto se crea la vista previa, salvo que decidas compartirla con el salón. No la usamos para identificarte ni para entrenar IA. Si compartes una vista previa con el salón, verá la vista previa y tu foto actual hasta 30 días después de tu cita.',
    policy: 'Política de fotos con IA',
    policyText: 'Borramos la foto que subes en cuanto se crea la vista previa, salvo que decidas compartir tu look con el salón. Las fotos de referencia se borran enseguida. Las vistas previas que no compartas se borran en 24 horas. Si compartes un look con el salón, guardamos la vista previa, su vista lateral si la creaste y tu foto actual (sin datos de ubicación) para que tu barbero vea el trabajo antes de la visita, y los borramos 30 días después de la cita, o de inmediato si se cancela. Nunca usamos tus fotos para identificarte, crear plantillas faciales ni entrenar IA. El salón decidió ofrecer esta función y es responsable de su uso.',
    adult: 'Tengo 18 años o más.', own: 'Esta es una foto mía.', processing: 'Acepto el procesamiento descrito arriba.',
    photoTitle: 'Tu foto', photoHint: 'De frente, buena luz, cabello visible. Sin gorra ni gafas de sol.',
    upload: 'Subir foto', takePhoto: 'Tomar foto', choose: 'Elegir de la galería', change: 'Cambiar foto',
    hairTitle: 'Sobre tu cabello', hairSub: 'Tu propia descripción. También revisamos en tu foto dónde crece el pelo, para que la vista previa sea realista.',
    hairBare: 'Tu foto muestra poco o nada de pelo arriba. Un corte no puede agregar pelo, así que solo mostramos lo que de verdad funciona: lados cortos, cabeza rapada o perfilado de barba.',
    hairNone: 'No vemos pelo que cortar en tu foto. Podemos mostrar un look rapado o un perfilado de barba.',
    hairThin: 'Tu pelo es más fino arriba o la línea del pelo está más atrás. Lo mantenemos tal cual y mostramos estilos que te quedan.',
    keptAsIs: 'Se mantiene como en tu foto: un corte solo quita pelo, no puede agregarlo.',
    noCards: 'Ninguno de los estilos de ejemplo de este salón encaja con el pelo de tu foto. Puedes describir lo que quieres o preguntarle a tu barbero.',
    q1: 'Tu cabello es…', q2: '¿Qué tan abundante es?', q3: '¿Largo arriba ahora?', q4: '¿Tiempo para peinarte cada mañana?', q5: '¿Algo a tener en cuenta?', q6: '¿Barba?',
    tex: { straight: 'Lacio', wavy: 'Ondulado', curly: 'Rizado', coily: 'Afro' },
    den: { thin: 'Fino', medium: 'Medio', thick: 'Grueso' },
    len: { 0.3: 'Muy corto', 1: '~2.5 cm', 2.5: '5–8 cm', 4: '10 cm+' } as Record<number, string>,
    sty: { 1: '0–1 min', 5: '~5 min', 10: '10+ min' } as Record<number, string>,
    con: { dress_code: 'Código de vestimenta', sport: 'Deporte / casco', thinning: 'Entradas o poco cabello' },
    brd: { none: 'No', keep: 'Igual', trim: 'Recortar', lineup: 'Perfilar' },
    howTitle: '¿Cómo quieres elegir?',
    pathA: 'Tengo una referencia', pathASub: 'Como un actor o deportista: sube 1–3 fotos del corte.',
    pathB: 'Lo describo', pathBSub: 'Con palabras o un estilo: "clásico", "años 30", "más corto atrás".',
    pathC: 'No sé qué quiero', pathCSub: '10 ideas para tu tipo de cabello. Mirar es gratis.',
    refTitle: 'Referencia del corte', refHint: 'Solo se usa el cabello. La cara de la referencia se ignora y la foto se borra enseguida.',
    refAdd: 'Añadir referencia', refConsent: 'Usaré estas fotos solo para mostrarle el corte a mi barbero.',
    wordsTitle: 'Descríbelo', wordsPh: 'p. ej. algo clásico, más corto a los lados, patillas medias',
    chips: ['Más corto atrás', 'Más corto a los lados', 'Mantener largo arriba', 'Patillas cortas', 'Patillas medias', 'Sin perfilado'],
    stylesLabel: 'Estilos populares · toca para usar', tweaksLabel: 'Ajustes', fadeLabel: '¿Cómo se ve un degradado?', fadeSub: 'Dónde empieza la parte corta en el lado.', styleShown: 'Estilo', yourRef: 'Tu referencia',
    check: 'Revisa el corte', readBack: 'Así lo entendimos:', looksRight: 'Está bien · Mostrar', edit: 'Editar',
    worksLabel: (s: string) => `Hecho en ${s} · toca para probarlo en tu foto`,
    cardsTitle: 'Ideas para tu cabello', fits: 'Va con tu cabello', styling: 'min de peinado', visit: (a: number, b: number) => `cada ${a}–${b} sem`,
    noteLabel: '¿Algo más? (opcional)', show: 'Mostrar', usesTry: 'Usa 1 intento',
    generating: 'Creando tu vista previa…', usually: 'Normalmente 10–30 segundos.',
    resultTitle: 'Tu vista previa', demo: 'Vista previa de demostración (la IA aún no está conectada)',
    disclaimer: 'Vista previa con IA para hablar con tu barbero. El resultado real depende de tu cabello.',
    notYet: (w: number) => `Con tu largo actual, esto es lo posible hoy. Para el look completo, deja crecer unas ${w} semanas.`,
    cutCard: 'Ficha del corte para tu barbero', save: 'Guardar en mi teléfono', share: (s: string) => `Compartir con ${s} para mi cita: verá mi foto actual y este look. Se borra 30 días después de mi visita o si cancelo.`,
    sideBtn: 'Verlo de lado', sideMaking: 'Creando la vista lateral…', sideApprox: 'La vista lateral es aproximada: la IA dibuja el lado de tu cabeza.', sideOnce: 'Una vista lateral por visita, para el look que elijas.', front: 'Frente', sideLbl: 'Lado',
    attach: 'Adjuntar a mi cita', another: 'Probar otro', changeWay: 'Cambiar cómo elijo', done: 'Listo',
    outOfTries: 'Ya usaste todos tus intentos. Elige el que te guste o reserva sin él.',
    err: {
      PHOTO_NOT_USABLE: 'No pudimos usar esta foto. Prueba un selfie claro solo tuyo.',
      NOT_FEASIBLE: 'Este estilo necesita pelo donde no crece en tu foto, así que no usamos un intento. Aquí tienes estilos que sí funcionan para ti.',
      LOOK_ADDED_HAIR: 'La IA seguía agregando pelo que no está en tu foto, así que no lo mostramos. No se usó tu intento. Prueba un estilo más corto.',
      REFERENCE_UNCLEAR: 'No pudimos leer el corte en la referencia. Prueba otra foto o descríbelo.',
      TRIES_USED: 'Ya usaste todos tus intentos. Elige el que te guste o reserva sin él.',
      DAILY_LIMIT: 'Ya usaste los intentos de hoy en este dispositivo. Puedes reservar igual.',
      SESSION_EXPIRED: 'Tu sesión expiró. Empieza de nuevo.',
      UNAVAILABLE: 'La vista previa con IA está en pausa. Puedes reservar igual.',
      PHOTO_INVALID: 'Usa una foto JPG o PNG de hasta 10 MB.',
      default: 'Algo salió mal. Inténtalo de nuevo.',
    } as Record<string, string>,
  },
}
type Dict = typeof T.en


interface Result { draftId: string; image: string; mock: boolean; achievable: boolean; weeks: number; text: string; styleImage?: string; styleName?: string; keptAsIs?: boolean }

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
  const [prefs, setPrefs] = useState<{ tries: number; cards: string[] | null; unlimited: boolean }>({ tries: 3, cards: null, unlimited: false })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let alive = true
    fetch(`/api/ai-looks/status?slug=${encodeURIComponent(slug)}`).then((r) => r.json()).then((j) => { if (!alive) return; setAvailable(!!j.available); setPrefs({ tries: Number(j.tries_per_client) || 3, cards: Array.isArray(j.card_ids) ? j.card_ids : null, unlimited: j.unlimited === true }) }).catch(() => {})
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
        onClose={() => setOpen(false)} onDone={(v) => { onChange(v); setOpen(false) }} />}
    </>
  )
}

// ── The sheet ────────────────────────────────────────────────────────────────────────
type Step = 'consent' | 'photo' | 'hair' | 'how' | 'ref' | 'words' | 'confirm' | 'cards' | 'generating' | 'result'

function AiLookSheet({ t, slug, salonName, lang, initial, tries, allowedCards, unlimited, onClose, onDone }: {
  t: Dict; slug: string; salonName: string; lang: Lang; initial: AiLookChoice | null; tries: number; allowedCards: string[] | null; unlimited: boolean
  onClose: () => void; onDone: (v: AiLookChoice | null) => void
}) {
  const [step, setStep] = useState<Step>(initial ? 'result' : 'consent')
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
  const hairDone = !!(answers.texture && answers.density && answers.current_top_in && answers.styling_min)

  const startSession = useCallback(async () => {
    setBusy(true); setError(null)
    try {
      const r = await fetch('/api/ai-looks/session', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, lang, consent: { adult: true, own_photo: true, processing: true } }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.code ?? 'default')
      setSessionId(j.session_id); setTriesLeft(j.tries_left)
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
    setStep('hair')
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
        current_top_in: cur.current_top_in ?? (a.zones.top === 'none' ? 0.3 : undefined),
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
      const r = await fetch('/api/ai-looks/interpret', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sessionId, text: words, answers: hairDone ? answers : undefined }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.code ?? 'default')
      if (j.ask) { setError(j.ask); return }
      setCard(j.card); setStep('confirm')
    } catch (e) { setError(errText((e as Error).message)) } finally { setBusy(false) }
  }

  async function generate() {
    if (!sessionId || !photo || !hairDone) return
    setBusy(true); setError(null); setStep('generating')
    const fd = new FormData()
    const base = { session_id: sessionId, answers }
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
      const shown = path === 'examples' ? cardById(cardId ?? '') : null
      const chosen = path === 'words' ? styleById(styleId) : null
      const style = shown ? { styleImage: `/ai-looks/cards/${shown.image}.webp`, styleName: shown.name }
        : chosen ? { styleImage: `${chosen.image}.webp`, styleName: chosen.label[lang] }
        : path === 'reference' && refs[0] ? { styleImage: await blobToDataUrl(refs[0]).catch(() => undefined), styleName: t.yourRef }
        : {}
      const next = [...results, { draftId: j.draft_id, image: j.image, mock: j.mock, achievable: j.achievable, weeks: j.weeks_to_grow, text: j.cut_card_text, keptAsIs: j.verdict === 'partial', ...style }]
      setResults(next); setPicked(next.length - 1); setStep('result')
    } catch (e) {
      const code = (e as Error).message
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
      setSide({ draftId: current.draftId, image: j.image })
    } catch (e) { setError(errText((e as Error).message)) } finally { setSideBusy(false) }
  }

  const current = results[picked]
  const header = (title: string, backTo?: Step) => (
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
  if (step === 'consent') body = (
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
        <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q3}</legend>{seg('current_top_in', [0.3, 1, 2.5, 4] as const, t.len)}</fieldset>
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
        <fieldset><legend className="mb-2 text-sm font-medium text-ink">{t.q6}</legend>{seg('beard', ['none', 'keep', 'trim', 'lineup'] as const, t.brd)}</fieldset>
      </div>
      <div className="border-t border-border p-4">
        <button type="button" disabled={!hairDone} onClick={() => setStep('how')} className={`${BTN_PRIMARY} w-full`}>{t.next}</button>
      </div>
    </>
  )
  else if (step === 'how') body = (
    <>
      {header(t.howTitle, 'hair')}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5">
        {([['reference', t.pathA, t.pathASub, 'ref'], ['words', t.pathB, t.pathBSub, 'words'], ['examples', t.pathC, t.pathCSub, 'cards']] as const).map(([p, title, sub, next]) => (
          <button key={p} type="button" onClick={() => { setPath(p); setError(null); setStep(next) }}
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
        <p className="text-sm text-ink-muted">{t.refHint}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {refs.map((r, i) => <RefThumb key={i} blob={r} onRemove={() => setRefs(refs.filter((_, j) => j !== i))} label={t.remove} />)}
          {refs.length < 3 && (
            <label className={`flex h-24 w-24 cursor-pointer items-center justify-center rounded-control border border-dashed border-border-control text-center text-xs font-medium text-ink-muted hover:bg-surface-hover ${FOCUS}`}>
              + {t.refAdd}<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addRefs(e.target.files)} />
            </label>
          )}
        </div>
        <label className="mt-4 flex min-h-[44px] items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={refConsent} onChange={(e) => setRefConsent(e.target.checked)} className="h-5 w-5" />{t.refConsent}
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
          {STYLE_EXAMPLES.map((s) => (
            <StyleTile key={s.id} s={s} lang={lang} size="md" on={styleId === s.id}
              onPick={() => { setStyleId(s.id); setWords((w) => addStyleText(w, s.text[lang])) }} />
          ))}
        </div>
        <textarea value={words} onChange={(e) => setWords(e.target.value.slice(0, 300))} placeholder={t.wordsPh} rows={3}
          className="mt-4 w-full rounded-control border border-border-control bg-surface px-4 py-3 text-[15px] text-ink placeholder:text-ink-muted outline-none focus:border-salon-accent-ink" />
        <p className="mt-4 text-sm font-semibold text-ink">{t.tweaksLabel}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {t.chips.map((c) => <button key={c} type="button" className={OPTION(false)} onClick={() => setWords((w) => addStyleText(w, c.toLowerCase()))}>{c}</button>)}
        </div>
        <p className="mt-5 text-sm font-semibold text-ink">{t.fadeLabel}</p>
        <p className="text-xs text-ink-muted">{t.fadeSub}</p>
        <div className="mt-2 flex gap-2">
          {FADE_EXPLAINERS.map((s) => (
            <StyleTile key={s.id} s={s} lang={lang} size="sm" on={words.toLowerCase().includes(s.text[lang])}
              onPick={() => setWords((w) => addStyleText(w, s.text[lang]))} />
          ))}
        </div>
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
          {cutCardText({ card, answers: answers as HairAnswers, path: 'words', achievable: true, weeks_to_grow: 0 }).split('\n').slice(0, 3).join('\n')}
        </pre>
        <button type="button" onClick={() => setStep('words')} className={`mt-2 ${LINK}`}>{t.edit}</button>
        {errorBox}
      </div>
      <GenerateBar t={t} label={t.looksRight} disabled={busy || triesLeft <= 0} onClick={generate} />
    </>
  )
  else if (step === 'cards' && hairDone) {
    const list = cardsFor(answers as HairAnswers, 10, allowedCards, full)
    body = (
      <>
        {header(t.cardsTitle, 'how')}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          {!!works?.length && (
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
              <button key={c.id} type="button" aria-pressed={cardId === c.id} onClick={() => setCardId(c.id)}
                className={`flex flex-col rounded-card border p-2 text-left transition-colors ${FOCUS} ${cardId === c.id ? 'border-salon-accent ring-1 ring-salon-accent' : 'border-border hover:bg-surface-hover'}`}>
                {/* Illustrations are fictional people (spec 003 P10), never real clients. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/ai-looks/cards/${c.image}.webp`} alt="" width={480} height={640} loading="lazy" decoding="async"
                  className="aspect-[3/4] w-full rounded-control bg-surface-hover object-cover" />
                <span className="mt-2 px-1 text-sm font-semibold text-ink">{c.name}</span>
                <span className="mt-1 px-1 text-xs text-ink-muted">{c.styling_min} {t.styling} · {t.visit(c.upkeep_weeks[0], c.upkeep_weeks[1])}</span>
                {c.fits && <span className="mt-1 px-1 pb-1 text-xs font-semibold text-salon-accent-ink">{t.fits}</span>}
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
        <p className="mt-3 text-xs text-ink-muted">{t.disclaimer}</p>
        {!current.achievable && <p className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-ink">{t.notYet(current.weeks)}</p>}
        {current.keptAsIs && <p className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">{t.keptAsIs}</p>}
        <details className="mt-3 rounded-card border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink">{t.cutCard}</summary>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-ink-secondary">{current.text}</pre>
        </details>
        <a href={current.image} download="noble-ai-look.jpg" className={`${BTN_SECONDARY} mt-4 w-full`}>{t.save}</a>
        <label className="mt-4 flex min-h-[44px] items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="h-5 w-5" />{t.share(salonName)}
        </label>
        {triesLeft <= 0 && <p className="mt-2 text-sm text-ink-muted">{t.outOfTries}</p>}
        {errorBox}
      </div>
      <div className="flex flex-col gap-2 border-t border-border p-4">
        <button type="button" disabled={!share || !sessionId} onClick={() => onDone({ sessionId: sessionId!, draftId: current.draftId, image: current.image, cutCardText: current.text, attach: true, original: photo ?? undefined, sideImage: side?.draftId === current.draftId ? side.image : undefined })} className={`${BTN_PRIMARY} w-full`}>{t.attach}</button>
        <div className="flex items-center justify-between">
          {triesLeft > 0 && photo
            ? <button type="button" onClick={() => setStep(path === 'reference' ? 'ref' : path === 'words' ? 'words' : 'cards')} className={LINK}>{t.another} ({unlimited ? t.unlimited : t.triesLeft(triesLeft)})</button>
            : <span />}
          <button type="button" onClick={() => onDone(sessionId ? { sessionId, draftId: current.draftId, image: current.image, cutCardText: current.text, attach: false, sideImage: side?.draftId === current.draftId ? side.image : undefined } : null)} className={LINK}>{t.done}</button>
        </div>
        {triesLeft > 0 && photo && <button type="button" onClick={() => setStep('how')} className={`${LINK} self-start`}>{t.changeWay}</button>}
      </div>
    </>
  )

  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/40 lg:items-center lg:p-6" role="dialog" aria-modal="true" aria-label={t.title}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panel} tabIndex={-1} className="flex h-[100dvh] w-full flex-col bg-surface outline-none lg:h-auto lg:max-h-[90vh] lg:max-w-[560px] lg:rounded-card lg:shadow-overlay">
        {body}
      </div>
    </div>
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
