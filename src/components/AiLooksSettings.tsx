'use client'
// Spec 003 · Settings card: the owner turns the AI hairstyle consultant on (accepting the owner
// terms, version + time recorded) or off. Hidden entirely while the feature is off for Noble.
import { useEffect, useRef, useState } from 'react'
import { BTN_PRIMARY, BTN_SECONDARY, BTN_MD, FOCUS } from '@/components/ui'
import { ownerFetch } from '@/components/aiLooksApi'

type Lang = 'en' | 'es'
interface State { enabled: boolean; terms_version: string | null; terms_accepted_at: string | null; usage: { generations: number; cap: number }; current_terms_version: string }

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
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  )
}
