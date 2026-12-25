'use client'
import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'

// One-time notice about the light redesign (spec 002, decision 2). Dismissal is kept in this
// browser only (localStorage); no email, no theme switch.
const KEY = 'noble:new-look-dismissed'

const TEXT = {
  en: { title: 'New look', body: 'The dashboard is now light and easier to read. Everything is where it was.', close: 'Dismiss' },
  es: { title: 'Nuevo diseño', body: 'El panel ahora es claro y más fácil de leer. Todo sigue en su lugar.', close: 'Cerrar' },
}

export default function NewLookBanner({ lang = 'en' }: { lang?: 'en' | 'es' }) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only storage after mount
      if (localStorage.getItem(KEY) !== '1') setShow(true)
    } catch {
      /* storage blocked: do not show */
    }
  }, [])

  if (!show) return null
  const t = TEXT[lang]
  const dismiss = () => {
    setShow(false)
    try { localStorage.setItem(KEY, '1') } catch { /* ignore */ }
  }

  return (
    // Alert (info) at the top of the dashboard content, not a second full-width banner under the trial banner
    // (design system: never stack banners).
    <div className="mb-6">
    <div role="status" className="flex items-start gap-3 rounded-card border border-info/25 bg-info-soft px-4 py-3 sm:items-center">
        <Sparkles size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-info sm:mt-0" aria-hidden="true" />
        <p className="flex-1 text-sm leading-5 text-ink">
          <span className="font-semibold">{t.title}.</span> <span className="text-ink-secondary">{t.body}</span>
        </p>
        <button type="button" onClick={dismiss} aria-label={t.close}
          className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink-secondary transition-colors hover:text-ink">
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
    </div>
    </div>
  )
}
