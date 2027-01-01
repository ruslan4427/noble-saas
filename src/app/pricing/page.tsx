'use client'
export const dynamic = 'force-dynamic'
import { useRef, useState } from 'react'
import Link from 'next/link'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { Check } from 'lucide-react'
import Logo from '@/components/Logo'
import { BTN_PRIMARY, BTN_LG, CARD, FOCUS, NAV_LINK, SEG_TRACK, seg } from '@/components/ui'
import { Accordion, CountUp, HeaderVeil, RiseWords, headerCls, useReveal, useScrolled } from '@/components/landing/motion'

const T = {
  en: {
    title: 'Simple, transparent pricing',
    sub: 'Start with a 14-day free trial. No credit card required.',
    monthly: 'Monthly', yearly: 'Yearly',
    everythingIncluded: 'Everything included',
    planName: 'Starter', planDesc: 'Perfect for small salons',
    cta: 'Start free trial →', ctaShort: 'Free trial',
    staffNote: '5 staff · Unlimited bookings',
    fine: '14-day free trial · No credit card required · Cancel anytime',
    features: ['Online booking page', 'Up to 5 staff members', 'Calendar & reschedule', 'Email notifications', 'Email reminders + SMS (client opt-in)', 'Custom subdomain'],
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
    cta: 'Prueba gratis →', ctaShort: 'Prueba gratis',
    staffNote: '5 empleados · Reservas ilimitadas',
    fine: 'Prueba de 14 días · Sin tarjeta de crédito · Cancela cuando quieras',
    features: ['Página de reservas online', 'Hasta 5 empleados', 'Calendario y reagendamiento', 'Notificaciones por email', 'Recordatorios por email + SMS (si el cliente acepta)', 'Subdominio personalizado'],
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
  const scrolled = useScrolled()
  const rootRef = useRef<HTMLElement>(null)
  useReveal(rootRef)

  return (
    <main ref={rootRef} data-theme="dark" className="min-h-screen bg-bg text-ink">
      <nav className={`relative z-50 border-b ${headerCls(scrolled)}`}>
        <HeaderVeil solid={scrolled} />
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-6">
          <Link href="/" className={`inline-flex shrink-0 items-center rounded-control ${FOCUS}`} aria-label="noblelink — home">
            <Logo variant="mark" height={32} title="" className="sm:hidden" />
            <Logo height={26} title="" className="hidden sm:block" />
          </Link>
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <LangToggle lang={lang} onChange={setLang} animated />
            <Link href="/login" className={`${NAV_LINK} whitespace-nowrap`}>{t.login}</Link>
            <Link href="/signup" className={`${BTN_PRIMARY} h-11 px-3 text-[13px] sm:px-4 sm:text-sm`}><span className="sm:hidden">{t.ctaShort}</span><span className="hidden sm:inline">{t.cta}</span></Link>
          </div>
        </div>
      </nav>

      <section className="px-6 py-16 text-center">
        <h1 className="mb-4 text-[36px] font-semibold leading-[42px] tracking-[-0.03em] md:text-[48px] md:leading-[52px]"><RiseWords key={lang} text={t.title} /></h1>
        <p style={{ animationDelay: '450ms' }} className="nb-follow mb-8 text-[17px] leading-[26px] text-ink-secondary">{t.sub}</p>
        {/* SegmentedControl (design system: billing period on pricing), not a Switch. */}
        <div role="group" aria-label={`${t.monthly} / ${t.yearly}`} style={{ animationDelay: '560ms' }} className={`nb-follow ${SEG_TRACK}`}>
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)} className={seg(!yearly)}>{t.monthly}</button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)} className={seg(yearly)}>
            {t.yearly} <span className="ml-1 text-xs font-semibold text-accent-ink">−17%</span>
          </button>
        </div>
      </section>

      <section className="mx-auto max-w-sm px-6 pb-20">
        <div style={{ animationDelay: '650ms' }} className="nb-follow flex flex-col gap-4 rounded-card border-[1.5px] border-accent bg-surface p-6 transition-[translate] duration-200 hover:-translate-y-0.5">
          <div className="text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-accent-ink">{t.everythingIncluded}</div>
          <div>
            <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.015em]">{t.planName}</h2>
            <p className="mt-1 text-sm text-ink-secondary">{t.planDesc}</p>
            <div className="mt-4 flex items-baseline gap-1">
              <CountUp onMount value={yearly ? 12 : 15} prefix="$" className="text-[44px] font-semibold leading-[48px] tracking-[-0.03em]" />
              <span className="text-sm text-ink-muted">/mo</span>
            </div>
            {yearly && <div className="mt-1 text-xs text-ink-muted">Billed $150/year</div>}
          </div>
          <Link href="/signup" className={`${BTN_PRIMARY} ${BTN_LG} nb-shimmer w-full hover:-translate-y-px`}>
            {t.cta}
          </Link>
          <div className="text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-ink-muted">{t.staffNote}</div>
          <ul className="flex flex-col gap-2 text-sm leading-5 text-ink-secondary">
            {t.features.map((f, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="nb-follow mt-0.5 shrink-0" style={{ animationDelay: `${800 + i * 60}ms` }}><Check size={16} strokeWidth={1.75} className="text-accent-ink" aria-hidden="true" /></span> {f}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-xs text-ink-muted">{t.fine}</p>
        </div>

        <div className="mt-12 space-y-3">
          {t.faq.map((item, i) => (
            <div key={item.q} data-reveal={i}>
              <Accordion q={item.q} a={item.a} className={`${CARD} p-5 transition-colors duration-200 hover:border-border-control`} />
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
