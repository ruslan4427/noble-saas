'use client'
// Spec 003 · Settings card: the owner turns the AI hairstyle consultant on (accepting the owner
// terms, version + time recorded) or off. Hidden entirely while the feature is off for Noble.
import { useEffect, useRef, useState } from 'react'
import { BTN_PRIMARY, BTN_SECONDARY, BTN_MD, FOCUS } from '@/components/ui'
import { ownerFetch } from '@/components/aiLooksApi'
import { EXAMPLE_CARDS } from '@/lib/ai-looks/cards'
import { toJpeg } from '@/lib/ai-looks/to-jpeg'

type Lang = 'en' | 'es'
interface State { enabled: boolean; terms_version: string | null; terms_accepted_at: string | null; usage: { generations: number; cap: number }; current_terms_version: string; tries_per_client?: number; card_ids?: string[] | null; settings_ready?: boolean }

const T = {
  en: {
    title: 'AI hairstyle consultant', sub: 'Clients can try a haircut on their own photo before booking and attach the result to the appointment. On for new salons; you can turn it off anytime.',
    on: 'On', off: 'Off', turnOn: 'Turn on', turnOff: 'Turn off', usage: (g: number, c: number) => `This month: ${g} / ${c} previews`,
    accepted: (v: string, d: string) => `Terms ${v} accepted ${d}`,
    termsTitle: 'Before you turn it on',
    terms: [
      'You offer this feature to your clients by your own choice and are responsible for its use at your business.',
      'You will get any consent your clients need under the laws where you operate. Noble shows every client a consent screen before any photo is used, but this does not replace your own obligations.',
      'You will use attached images only to serve that client\'s appointment, and won\'t download, share or publish them.',
      'Noble processes the images for you, as your service provider: a client\'s current photo is stored only if they share their look with you, unshared results are deleted within 24 hours, shared looks and photos 30 days after the visit.',
    ],
    agree: (v: string) => `I agree to the AI consultant terms (version ${v}).`, cancel: 'Cancel', error: 'Could not save. Try again.',
    optsTitle: 'Options for your clients', tries: 'Tries per client', triesHint: 'Each try makes one front preview. Up to 3.',
    styles: 'Styles in "I don\'t know what I want"', stylesHint: (n: number) => `${n} selected · at least 4`, all: 'Show all styles', saveStyles: 'Save styles', saved: 'Saved',
    needSql: 'These options need a quick database update first (ai_looks_settings.sql). Until then clients get 3 tries and all styles.',
    works: {
      title: 'Our work', sub: 'Photos of haircuts done in your salon. Clients see them in "I don\'t know what I want" and can try one on their own photo.',
      add: 'Add a photo', caption: 'Style name (optional)', confirm: 'I took this photo or own the rights to it, and the person in it agreed that it may be shown on our booking page and used as a haircut example in the AI consultant.',
      upload: 'Upload', del: 'Delete', count: (n: number, max: number) => `${n} / ${max}`,
      needSql: 'This section needs a quick database update first (salon_works.sql).', full: 'You have the maximum number of photos. Delete one to add another.', error: 'Could not upload. Try again.',
      hint: 'Use photos where the haircut is clearly visible. No client photos from AI previews.',
    },
  },
  es: {
    title: 'Asesor de peinado con IA', sub: 'Los clientes pueden probar un corte en su propia foto antes de reservar y adjuntar el resultado a la cita. Activo en salones nuevos; puedes desactivarlo cuando quieras.',
    on: 'Activado', off: 'Desactivado', turnOn: 'Activar', turnOff: 'Desactivar', usage: (g: number, c: number) => `Este mes: ${g} / ${c} vistas previas`,
    accepted: (v: string, d: string) => `Términos ${v} aceptados el ${d}`,
    termsTitle: 'Antes de activarlo',
    terms: [
      'Ofreces esta función a tus clientes por decisión propia y eres responsable de su uso en tu negocio.',
      'Obtendrás el consentimiento que tus clientes necesiten según las leyes donde operas. Noble muestra a cada cliente una pantalla de consentimiento antes de usar una foto, pero eso no sustituye tus propias obligaciones.',
      'Usarás las imágenes adjuntas solo para atender la cita de ese cliente, y no las descargarás, compartirás ni publicarás.',
      'Noble procesa las imágenes por ti, como tu proveedor de servicio: la foto actual del cliente solo se guarda si comparte su look contigo, los resultados no compartidos se borran en 24 horas y los looks y fotos compartidos 30 días después de la visita.',
    ],
    agree: (v: string) => `Acepto los términos del asesor con IA (versión ${v}).`, cancel: 'Cancelar', error: 'No se pudo guardar. Inténtalo de nuevo.',
    optsTitle: 'Opciones para tus clientes', tries: 'Intentos por cliente', triesHint: 'Cada intento crea una vista previa de frente. Hasta 3.',
    styles: 'Estilos en "No sé qué quiero"', stylesHint: (n: number) => `${n} seleccionados · al menos 4`, all: 'Mostrar todos los estilos', saveStyles: 'Guardar estilos', saved: 'Guardado',
    needSql: 'Estas opciones necesitan primero una actualización de la base de datos (ai_looks_settings.sql). Hasta entonces, 3 intentos y todos los estilos.',
    works: {
      title: 'Nuestro trabajo', sub: 'Fotos de cortes hechos en tu salón. Los clientes las ven en "No sé qué quiero" y pueden probarlas en su propia foto.',
      add: 'Agregar foto', caption: 'Nombre del estilo (opcional)', confirm: 'Tomé esta foto o tengo los derechos, y la persona que aparece aceptó que se muestre en nuestra página de reservas y se use como ejemplo de corte en el asesor con IA.',
      upload: 'Subir', del: 'Borrar', count: (n: number, max: number) => `${n} / ${max}`,
      needSql: 'Esta sección necesita primero una actualización de la base de datos (salon_works.sql).', full: 'Tienes el máximo de fotos. Borra una para agregar otra.', error: 'No se pudo subir. Inténtalo de nuevo.',
      hint: 'Usa fotos donde el corte se vea bien. No uses fotos de clientes de las vistas previas con IA.',
    },
  },
}

export function AiLooksSettings({ orgId, lang = 'en', autoAsk = false }: { orgId: string; lang?: Lang; autoAsk?: boolean }) {
  const t = T[lang] ?? T.en
  const [state, setState] = useState<State | null>(null)
  const [asking, setAsking] = useState(false)
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    ownerFetch(`/api/ai-looks/owner?org_id=${encodeURIComponent(orgId)}`).then(async (r) => { if (alive && r.ok) setState(await r.json()) }).catch(() => {})
    return () => { alive = false }
  }, [orgId])
  // From the overview banner: open the terms right away and bring the card into view.
  const needsTermsNow = !!state && (state.terms_version !== state.current_terms_version || !state.terms_accepted_at)
  useEffect(() => {
    if (!autoAsk || !needsTermsNow) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time open requested by the banner
    setAsking(true)
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [autoAsk, needsTermsNow])
  if (!state) return null

  const needsTerms = state.terms_version !== state.current_terms_version || !state.terms_accepted_at
  async function save(enabled: boolean, accept?: string) {
    setBusy(true); setError(null)
    try {
      const r = await ownerFetch('/api/ai-looks/owner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: orgId, enabled, accept_terms_version: accept }) })
      if (!r.ok) throw new Error()
      setState(await r.json()); setAsking(false); setAgree(false)
    } catch { setError(t.error) } finally { setBusy(false) }
  }

  return (
    <div id="ai-consultant" ref={box} className="bg-surface border border-border rounded-card p-6 space-y-3 scroll-mt-20">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-ink">{t.title}</h3>
          <p className="mt-1 text-sm text-ink-secondary">{t.sub}</p>
        </div>
        <span className={`flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${state.enabled ? 'bg-success-soft text-ink' : 'bg-surface-muted text-ink-muted'}`}>{state.enabled ? t.on : t.off}</span>
      </div>
      {state.enabled && <p className="text-xs text-ink-muted tabular-nums">{t.usage(state.usage.generations, state.usage.cap)}</p>}
      {state.terms_accepted_at && state.terms_version && <p className="text-xs text-ink-muted">{t.accepted(state.terms_version, new Date(state.terms_accepted_at).toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US'))}</p>}

      {asking ? (
        <div className="rounded-card border border-border bg-surface-muted p-4 text-sm text-ink">
          <p className="font-semibold">{t.termsTitle}</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-secondary">{t.terms.map((x) => <li key={x}>{x}</li>)}</ul>
          <label className="mt-3 flex min-h-[44px] items-center gap-3">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="h-5 w-5" />{t.agree(state.current_terms_version)}
          </label>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={!agree || busy} onClick={() => save(true, state.current_terms_version)} className={`${BTN_PRIMARY} ${BTN_MD}`}>{t.turnOn}</button>
            <button type="button" onClick={() => { setAsking(false); setAgree(false) }} className={`${BTN_SECONDARY} ${BTN_MD}`}>{t.cancel}</button>
          </div>
        </div>
      ) : state.enabled ? (
        <button type="button" disabled={busy} onClick={() => save(false)} className={`${BTN_SECONDARY} ${BTN_MD}`}>{t.turnOff}</button>
      ) : (
        <button type="button" disabled={busy} onClick={() => (needsTerms ? setAsking(true) : save(true))} className={`${BTN_PRIMARY} ${BTN_MD} ${FOCUS}`}>{t.turnOn}</button>
      )}
      {state.enabled && <ClientOptions t={t} orgId={orgId} state={state} onSaved={setState} />}
      {state.enabled && <OurWork t={t} orgId={orgId} />}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  )
}

// Addendum A3: tries per client (1–3) and which gallery styles clients see (at least 4, or all).
function ClientOptions({ t, orgId, state, onSaved }: { t: (typeof T)['en']; orgId: string; state: State; onSaved: (s: State) => void }) {
  const ready = state.settings_ready !== false
  const [picked, setPicked] = useState<string[] | null>(state.card_ids ?? null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const chosen = picked ?? EXAMPLE_CARDS.map((c) => c.id)
  async function send(patch: { tries_per_client?: number; card_ids?: string[] | null }) {
    setBusy(true); setMsg(null)
    try {
      const r = await ownerFetch('/api/ai-looks/owner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ org_id: orgId, ...patch }) })
      if (r.status === 409) { setMsg(t.needSql); return }
      if (!r.ok) throw new Error()
      onSaved(await r.json()); setMsg(t.saved)
    } catch { setMsg(t.error) } finally { setBusy(false) }
  }
  const toggle = (id: string) => setPicked((p) => { const cur = p ?? EXAMPLE_CARDS.map((c) => c.id); return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] })
  return (
    <div className="border-t border-border pt-4">
      <h4 className="text-sm font-semibold text-ink">{t.optsTitle}</h4>
      {!ready && <p className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-secondary">{t.needSql}</p>}
      <fieldset disabled={!ready || busy} className="mt-3 space-y-4 disabled:opacity-60">
        <div>
          <p className="text-sm text-ink">{t.tries}</p>
          <div role="radiogroup" aria-label={t.tries} className="mt-1.5 inline-flex rounded-full border border-border p-0.5">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={(state.tries_per_client ?? 3) === n} onClick={() => send({ tries_per_client: n })}
                className={`min-h-[36px] min-w-[44px] rounded-full px-3 text-sm font-semibold tabular-nums ${FOCUS} ${(state.tries_per_client ?? 3) === n ? 'bg-ink text-surface' : 'text-ink-secondary'}`}>{n}</button>
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-muted">{t.triesHint}</p>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm text-ink">{t.styles}</p>
            <p className="text-xs text-ink-muted tabular-nums">{t.stylesHint(chosen.length)}</p>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {EXAMPLE_CARDS.map((c) => {
              const on = chosen.includes(c.id)
              return (
                <label key={c.id} className={`cursor-pointer rounded-control border p-1 text-[11px] leading-tight transition-colors ${on ? 'border-ink' : 'border-border opacity-60'}`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(c.id)} className="sr-only" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/ai-looks/cards/${c.image}.webp`} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-[6px] object-cover" />
                  <span className="mt-1 block text-ink">{c.name}</span>
                </label>
              )
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" disabled={chosen.length < 4} onClick={() => send({ card_ids: chosen.length === EXAMPLE_CARDS.length ? null : chosen })} className={`${BTN_PRIMARY} ${BTN_MD}`}>{t.saveStyles}</button>
            <button type="button" onClick={() => { setPicked(null); send({ card_ids: null }) }} className={`${BTN_SECONDARY} ${BTN_MD}`}>{t.all}</button>
            {msg && <span role="status" className="text-xs text-ink-muted">{msg}</span>}
          </div>
        </div>
      </fieldset>
    </div>
  )
}

// Addendum A3 · "Our work": the salon's own haircut photos (public bucket), each with a rights confirmation.
interface Work { id: string; url: string; caption: string | null }
const MAX_WORKS = 12
function OurWork({ t, orgId }: { t: (typeof T)['en']; orgId: string }) {
  const w = t.works
  const [works, setWorks] = useState<Work[]>([])
  const [ready, setReady] = useState(true)
  const [rightsVersion, setRightsVersion] = useState('')
  const [file, setFile] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    ownerFetch(`/api/ai-looks/works?org_id=${encodeURIComponent(orgId)}`).then(async (r) => {
      if (!alive || !r.ok) return
      const j = await r.json(); setWorks(j.works ?? []); setReady(j.ready !== false); setRightsVersion(j.rights_version ?? '')
    }).catch(() => {})
    return () => { alive = false }
  }, [orgId])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function pick(f: File | undefined) {
    if (!f) return
    setMsg(null)
    try { const jpg = await toJpeg(f, 1024, 0.82); setFile(jpg); if (preview) URL.revokeObjectURL(preview); setPreview(URL.createObjectURL(jpg)) } catch { setMsg(w.error) }
  }
  async function upload() {
    if (!file || !agree) return
    setBusy(true); setMsg(null)
    const fd = new FormData()
    fd.set('fields', JSON.stringify({ org_id: orgId, caption: caption || undefined, rights_confirmed: true, rights_version: rightsVersion }))
    fd.set('photo', file, 'work.jpg')
    try {
      const r = await ownerFetch('/api/ai-looks/works', { method: 'POST', body: fd })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { setMsg(j.code === 'WORKS_NEED_SQL' ? w.needSql : j.code === 'WORKS_FULL' ? w.full : w.error); return }
      setWorks(j.works ?? []); setFile(null); setPreview(null); setCaption(''); setAgree(false)
    } catch { setMsg(w.error) } finally { setBusy(false) }
  }
  async function remove(id: string) {
    setBusy(true); setMsg(null)
    try {
      const r = await ownerFetch(`/api/ai-looks/works?org_id=${encodeURIComponent(orgId)}&id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
      setWorks((await r.json()).works ?? [])
    } catch { setMsg(w.error) } finally { setBusy(false) }
  }

  return (
    <div className="border-t border-border pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-sm font-semibold text-ink">{w.title}</h4>
        <span className="text-xs text-ink-muted tabular-nums">{w.count(works.length, MAX_WORKS)}</span>
      </div>
      <p className="mt-1 text-xs text-ink-muted">{w.sub}</p>
      {!ready && <p className="mt-2 rounded-control bg-surface-muted px-3 py-2 text-xs text-ink-secondary">{w.needSql}</p>}
      {works.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {works.map((x) => (
            <li key={x.id} className="rounded-control border border-border p-1 text-[11px] leading-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.url} alt={x.caption ?? ''} loading="lazy" className="aspect-[3/4] w-full rounded-[6px] object-cover" />
              <span className="mt-1 block truncate text-ink">{x.caption ?? ' '}</span>
              <button type="button" disabled={busy} onClick={() => remove(x.id)} className={`mt-0.5 text-xs text-danger hover:underline ${FOCUS}`}>{w.del}</button>
            </li>
          ))}
        </ul>
      )}
      {ready && works.length < MAX_WORKS && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            {preview && <img src={preview} alt="" className="h-20 w-16 rounded-[6px] object-cover" />}
            <label className={`${BTN_SECONDARY} ${BTN_MD} cursor-pointer`}>
              {w.add}<input type="file" accept="image/jpeg,image/png,image/heic,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
          </div>
          {file && (
            <>
              <input type="text" maxLength={60} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={w.caption} aria-label={w.caption}
                className={`h-11 w-full rounded-control border border-border-control bg-surface px-3 text-sm text-ink ${FOCUS}`} />
              <label className="flex items-start gap-3 text-xs text-ink-secondary">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none" />{w.confirm}
              </label>
              <p className="text-xs text-ink-muted">{w.hint}</p>
              <button type="button" disabled={!agree || busy} onClick={upload} className={`${BTN_PRIMARY} ${BTN_MD}`}>{w.upload}</button>
            </>
          )}
        </div>
      )}
      {msg && <p role="status" className="mt-2 text-xs text-ink-muted">{msg}</p>}
    </div>
  )
}
