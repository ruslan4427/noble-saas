'use client'
export const dynamic = 'force-dynamic'
import { useState } from 'react'
import Link from 'next/link'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { Check } from 'lucide-react'
import Logo from '@/components/Logo'
import { BTN_PRIMARY, BTN_LG, CARD, FOCUS, NAV_LINK } from '@/components/ui'

const T = {
  en: {
    title: 'Simple, transparent pricing',
    sub: 'Start with a 14-day free trial. No credit card required.',
    monthly: 'Monthly', yearly: 'Yearly',
    everythingIncluded: 'Everything included',
    planName: 'Starter', planDesc: 'Perfect for small salons',
    cta: 'Start free trial →',
    staffNote: '5 staff · Unlimited bookings',
    fine: '14-day free trial · No credit card required · Cancel anytime',
    features: ['Online booking page', 'Up to 5 staff members', 'Calendar & reschedule', 'Email notifications', 'SMS reminders', 'Custom subdomain'],
    faq: [
      { q: 'Do I need a credit card to start?', a: 'No. Your 14-day free trial starts immediately with no payment required.' },
      { q: 'What happens after the trial?', a: "You'll be charged $15/month. Your data is never deleted if you cancel." },
      { q: 'Is there a contract?', a: 'No contracts. Cancel anytime from your billing dashboard.' },
    ],
    login: 'Log in',
  },
  es: {
    title: 'Precios simples y transparentes',
    sub: 'Comienza con una prueba gratuita de 14 días. Sin tarjeta de crédito.',
    monthly: 'Mensual', yearly: 'Anual',
    everythingIncluded: 'Todo incluido',
    planName: 'Starter', planDesc: 'Perfecto para salones pequeños',
    cta: 'Prueba gratis →',
    staffNote: '5 empleados · Reservas ilimitadas',
    fine: 'Prueba de 14 días · Sin tarjeta de crédito · Cancela cuando quieras',
    features: ['Página de reservas online', 'Hasta 5 empleados', 'Calendario y reagendamiento', 'Notificaciones por email', 'Recordatorios SMS', 'Subdominio personalizado'],
    faq: [
      { q: '¿Necesito tarjeta de crédito para empezar?', a: 'No. Tu prueba gratuita de 14 días comienza de inmediato sin pago.' },
      { q: '¿Qué pasa después de la prueba?', a: 'Se te cobrará $15/mes. Tus datos nunca se eliminan si cancelas.' },
      { q: '¿Hay contrato?', a: 'Sin contratos. Cancela cuando quieras desde tu panel de facturación.' },
    ],
    login: 'Iniciar sesión',
  },
}

export default function Pricing() {
  const [lang, setLang] = useState<Lang>('en')
  const t = T[lang]
  const [yearly, setYearly] = useState(false)

  return (
    <main data-theme="dark" className="min-h-screen bg-bg text-ink">
      <nav className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-6">
          <Link href="/" className={`inline-flex shrink-0 items-center rounded-control ${FOCUS}`} aria-label="Noble — home">
            <Logo variant="mark" height={32} title="" className="sm:hidden" />
            <Logo height={26} title="" className="hidden sm:block" />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <LangToggle lang={lang} onChange={setLang} />
            <Link href="/login" className={`${NAV_LINK} whitespace-nowrap`}>{t.login}</Link>
            <Link href="/signup" className={`${BTN_PRIMARY} h-11 px-4 text-sm`}>{t.cta}</Link>
          </div>
        </div>
      </nav>

      <section className="px-6 py-16 text-center">
        <h1 className="mb-4 text-[36px] font-semibold leading-[42px] tracking-[-0.03em] md:text-[48px] md:leading-[52px]">{t.title}</h1>
        <p className="mb-8 text-[17px] leading-[26px] text-ink-secondary">{t.sub}</p>
        <div className="inline-flex items-center gap-3 rounded-full border border-border bg-surface px-4 py-2">
          <span className={`text-sm ${!yearly ? 'text-ink' : 'text-ink-muted'}`}>{t.monthly}</span>
          <button type="button" role="switch" aria-checked={yearly} aria-label={`${t.monthly} / ${t.yearly}`} onClick={() => setYearly(y => !y)}
            className={`relative h-6 w-11 rounded-full transition-colors duration-150 ${FOCUS} ${yearly ? 'bg-accent' : 'bg-surface-muted border border-border-control'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full transition-transform duration-150 ${yearly ? 'translate-x-5 bg-on-accent' : 'translate-x-0.5 bg-ink'}`} />
          </button>
          <span className={`text-sm ${yearly ? 'text-ink' : 'text-ink-muted'}`}>
            {t.yearly} <span className="text-xs font-semibold text-accent-ink">−17%</span>
          </span>
        </div>
      </section>

      <section className="mx-auto max-w-sm px-6 pb-20">
        <div className="flex flex-col gap-4 rounded-card border-[1.5px] border-accent bg-surface p-6">
          <div className="text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-accent-ink">{t.everythingIncluded}</div>
          <div>
            <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.015em]">{t.planName}</h2>
            <p className="mt-1 text-sm text-ink-secondary">{t.planDesc}</p>
            <div className="mt-4 flex items-baseline gap-1">
              <b className="text-[44px] font-semibold leading-[48px] tracking-[-0.03em]">${yearly ? 12 : 15}</b>
              <span className="text-sm text-ink-muted">/mo</span>
            </div>
            {yearly && <div className="mt-1 text-xs text-ink-muted">Billed $150/year</div>}
          </div>
          <Link href="/signup" className={`${BTN_PRIMARY} ${BTN_LG} w-full`}>
            {t.cta}
          </Link>
          <div className="text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-ink-muted">{t.staffNote}</div>
          <ul className="flex flex-col gap-2 text-sm leading-5 text-ink-secondary">
            {t.features.map(f => (
              <li key={f} className="flex items-start gap-2">
                <Check size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-ink" aria-hidden="true" /> {f}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-xs text-ink-muted">{t.fine}</p>
        </div>

        <div className="mt-12 space-y-3">
          {t.faq.map(item => (
            <div key={item.q} className={`${CARD} p-5`}>
              <h3 className="mb-2 text-sm font-semibold text-ink">{item.q}</h3>
              <p className="text-sm leading-5 text-ink-secondary">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
