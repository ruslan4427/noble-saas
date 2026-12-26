'use client'
// Spec 003 A2 · existing salons: the AI consultant turns on only after the owner accepts its terms.
// Shown on the overview while the current terms version is not accepted. "Keep it off" keeps it off and
// hides the notice in this browser. Hidden entirely while the feature is off for Noble (API 404).
import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { ownerFetch } from '@/components/aiLooksApi'

const KEY = (orgId: string) => `noble:ai-banner-off:${orgId}`

const TEXT = {
  en: { title: 'AI hairstyle consultant is ready', body: 'Clients can try a haircut on their photo before booking and share it with you. Review the terms to turn it on.', review: 'Review and turn on', off: 'Keep it off' },
  es: { title: 'El asesor de peinado con IA está listo', body: 'Tus clientes pueden probar un corte en su foto antes de reservar y compartirlo contigo. Revisa los términos para activarlo.', review: 'Revisar y activar', off: 'Dejar desactivado' },
}

export default function AiLooksBanner({ orgId, lang = 'en', onReview }: { orgId: string; lang?: 'en' | 'es'; onReview: () => void }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let alive = true
    try { if (localStorage.getItem(KEY(orgId)) === '1') return } catch { return }
    ownerFetch(`/api/ai-looks/owner?org_id=${encodeURIComponent(orgId)}`).then(async (r) => {
      if (!alive || !r.ok) return
      const s = await r.json() as { enabled: boolean; terms_version: string | null; current_terms_version: string }
      setShow(!s.enabled && s.terms_version !== s.current_terms_version)
    }).catch(() => {})
    return () => { alive = false }
  }, [orgId])
  if (!show) return null
  const t = TEXT[lang]
  const keepOff = () => { setShow(false); try { localStorage.setItem(KEY(orgId), '1') } catch { /* ignore */ } }
  return (
    <div className="mb-6">
      <div role="status" className="flex flex-col gap-3 rounded-card border border-info/25 bg-info-soft px-4 py-3 sm:flex-row sm:items-center">
        <Sparkles size={18} strokeWidth={1.75} className="hidden shrink-0 text-info sm:block" aria-hidden="true" />
        <p className="flex-1 text-sm leading-5 text-ink"><span className="font-semibold">{t.title}.</span> <span className="text-ink-secondary">{t.body}</span></p>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => { setShow(false); onReview() }} className="min-h-[40px] rounded-control bg-accent px-3 text-sm font-semibold text-on-accent hover:bg-accent-hover">{t.review}</button>
          <button type="button" onClick={keepOff} className="min-h-[40px] rounded-control px-3 text-sm font-medium text-ink-secondary hover:text-ink">{t.off}</button>
        </div>
      </div>
    </div>
  )
}
