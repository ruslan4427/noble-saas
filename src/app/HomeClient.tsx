'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { Bell, CalendarDays, Check, Link2, ListChecks, Mail, Users, type LucideIcon } from 'lucide-react'
import Logo from '@/components/Logo'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS, NAV_LINK, H2 as H2_BASE } from '@/components/ui'
import PhoneFlow from '@/components/landing/PhoneFlow'
import Stardust from '@/components/landing/Stardust'
import { CountUp, HeaderVeil, RiseWords, headerCls, useReveal, useScrolled } from '@/components/landing/motion'

const H2 = `text-center ${H2_BASE}`
/** Landing buttons lift 1px on hover (the shared button already animates translate and scale). */
const LIFT = 'hover:-translate-y-px'

const ICONS: Record<string, LucideIcon> = { calendar: CalendarDays, users: Users, list: ListChecks, mail: Mail, bell: Bell, link: Link2 }



const T = {
  en: {
    nav: { pricing: 'Pricing', login: 'Log in', trial: 'Start free trial →' },
    hero: {
      // Spec 009: the reels' own figures (noble-growth W53: $40 a cut, one cancellation a week ≈ $1,920 a year).
      h1a: 'A no-show is',
      h1b: 'a $40 empty chair',
      sub: 'One a week is about $1,920 a year (example: $40 a cut). noblelink reminds clients before the visit, and the reminder has a link to reschedule or cancel on their own, no account needed.',
      cta: 'Create your salon →',
      pricing: 'See pricing',
      justBooked: 'Just booked · Sat 10:30 AM',
    },
    steps: {
      title: 'Online in 3 steps',
      items: [
        { step: '01', title: 'Create your salon', desc: 'Sign up, enter your salon name, add staff and services. Takes 5 minutes.' },
        { step: '02', title: 'Share your link', desc: 'Get a unique booking link at noblelink.app/salon/your-name. Share it anywhere.' },
        { step: '03', title: 'Clients book online', desc: 'Clients choose a master, service and time. You get an instant email notification.' },
      ],
    },
    features: {
      title: 'Everything your barbershop needs',
      items: [
        { icon: 'calendar', title: 'Online booking', desc: 'Clients book 24/7 without calling you. Pick master, service, and time.' },
        { icon: 'users', title: 'Staff management', desc: 'Add barbers with their own schedule. Clients choose who they want.' },
        { icon: 'list', title: 'Services catalog', desc: 'Set service names, prices and durations. Display them on your booking page.' },
        { icon: 'mail', title: 'Email notifications', desc: 'Instant email when someone books. Client gets a confirmation too.' },
        { icon: 'bell', title: 'Reminders', desc: 'Email reminder before the appointment when the client leaves an email, plus SMS when they opt in. Each one has a link to reschedule or cancel.' },
        { icon: 'link', title: 'Your own link', desc: 'Clean booking URL at noblelink.app/salon/your-name. Share on Instagram, WhatsApp.' },
      ],
    },
    pricing: {
      title: 'Simple pricing',
      sub: '14-day free trial, no credit card required. Cancel anytime.',
      popular: 'Most popular',
      plans: [
        { plan: 'Starter', price: '$15', desc: '5 staff, unlimited bookings' },
      ],
      cta: 'See full pricing →',
      mo: '/mo',
    },
    cta: {
      title: 'Ready to go online?',
      sub: 'Join barbershops already using noblelink. Free trial, no credit card.',
      btn: 'Start free trial →',
    },
    footer: { privacy: 'Privacy Policy', terms: 'Terms & Conditions', legal: 'Legal', copy: `© ${new Date().getFullYear()} noblelink. All rights reserved.` },
  },
  es: {
    nav: { pricing: 'Precios', login: 'Iniciar sesión', trial: 'Prueba gratis →' },
    hero: {
      h1a: 'Una ausencia es',
      h1b: 'una silla vacía de $40',
      sub: 'Una por semana son unos $1,920 al año (ejemplo: corte de $40). noblelink recuerda la cita a tus clientes, y el recordatorio trae un enlace para reprogramar o cancelar por su cuenta, sin crear cuenta.',
      cta: 'Crea tu salón →',
      pricing: 'Ver precios',
      justBooked: 'Reservado · sáb 10:30 AM',
    },
    steps: {
      title: 'En línea en 3 pasos',
      items: [
        { step: '01', title: 'Crea tu salón', desc: 'Regístrate, ingresa el nombre de tu salón, agrega personal y servicios. Tarda 5 minutos.' },
        { step: '02', title: 'Comparte tu enlace', desc: 'Obtén un enlace único en noblelink.app/salon/tu-nombre. Compártelo en cualquier lugar.' },
        { step: '03', title: 'Clientes reservan en línea', desc: 'Los clientes eligen especialista, servicio y horario. Recibes una notificación instantánea.' },
      ],
    },
    features: {
      title: 'Todo lo que tu barbería necesita',
      items: [
        { icon: 'calendar', title: 'Reservas en línea', desc: 'Los clientes reservan 24/7 sin llamarte. Eligen especialista, servicio y hora.' },
        { icon: 'users', title: 'Gestión de personal', desc: 'Agrega barberos con su propio horario. Los clientes eligen con quién quieren.' },
        { icon: 'list', title: 'Catálogo de servicios', desc: 'Establece nombres, precios y duraciones. Muéstralos en tu página de reservas.' },
        { icon: 'mail', title: 'Notificaciones por email', desc: 'Email instantáneo cuando alguien reserva. El cliente también recibe confirmación.' },
        { icon: 'bell', title: 'Recordatorios', desc: 'Recordatorio por email antes de la cita si el cliente deja su email, y por SMS si lo acepta. Cada uno trae un enlace para reprogramar o cancelar.' },
        { icon: 'link', title: 'Tu propio enlace', desc: 'URL de reservas en noblelink.app/salon/tu-nombre. Comparte en Instagram, WhatsApp.' },
      ],
    },
    pricing: {
      title: 'Precios simples',
      sub: 'Prueba de 14 días, sin tarjeta de crédito. Cancela cuando quieras.',
      popular: 'Más popular',
      plans: [
        { plan: 'Starter', price: '$15', desc: '5 empleados, reservas ilimitadas' },
      ],
      cta: 'Ver precios completos →',
      mo: '/mes',
    },
    cta: {
      title: '¿Listo para estar en línea?',
      sub: 'Únete a las barberías que ya usan noblelink. Prueba gratis, sin tarjeta de crédito.',
      btn: 'Comenzar prueba gratis →',
    },
    footer: { privacy: 'Política de privacidad', terms: 'Términos y condiciones', legal: 'Legal', copy: `© ${new Date().getFullYear()} noblelink. Todos los derechos reservados.` },
  },
}

export default function HomeClient() {
  const [lang, setLang] = useState<Lang>('en')
  const [menuOpen, setMenuOpen] = useState(false)
  const scrolled = useScrolled()
  const t = T[lang]
  const contentRef = useRef<HTMLDivElement>(null)
  useReveal(contentRef)
  const footerRef = useRef<HTMLElement>(null)
  useReveal(footerRef)

  return (
    <main id="main" data-theme="dark" className="min-h-screen bg-bg text-ink">
      <a href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-accent focus:text-on-accent focus:px-4 focus:py-2 focus:rounded-control text-sm font-semibold">
        Skip to content
      </a>

      <nav aria-label="Main navigation" className={`sticky top-0 z-50 border-b ${headerCls(scrolled || menuOpen)}`}>
        <HeaderVeil solid={scrolled || menuOpen} />
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-6">
          <Link href="/" className={`inline-flex items-center rounded-control ${FOCUS}`} aria-label="noblelink — home"><Logo height={26} title="" /></Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            <LangToggle lang={lang} onChange={setLang} animated />
            <Link href="/pricing" className={NAV_LINK}>{t.nav.pricing}</Link>
            <Link href="/login" className={NAV_LINK}>{t.nav.login}</Link>
            <Link href="/signup" className={`${BTN_PRIMARY} ml-2 h-11 px-4 text-sm`}>{t.nav.trial}</Link>
          </div>

          {/* Mobile: lang toggle + burger */}
          <div className="flex md:hidden items-center gap-3">
            <LangToggle lang={lang} onChange={setLang} animated />
            <button
              onClick={() => setMenuOpen(o => !o)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className={`flex h-11 w-11 flex-col items-center justify-center gap-[5px] rounded-control ${FOCUS}`}
            >
              <span className={`block h-[2px] w-6 bg-ink transition-all duration-200 ${menuOpen ? 'rotate-45 translate-y-[7px]' : ''}`} />
              <span className={`block h-[2px] w-6 bg-ink transition-all duration-200 ${menuOpen ? 'opacity-0' : ''}`} />
              <span className={`block h-[2px] w-6 bg-ink transition-all duration-200 ${menuOpen ? '-rotate-45 -translate-y-[7px]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <div className="nb-drop md:hidden flex flex-col gap-1 border-t border-border bg-bg px-6 py-4">
            <Link href="/pricing" onClick={() => setMenuOpen(false)}
              className="border-b border-border py-3 text-base text-ink-secondary hover:text-ink transition-colors">{t.nav.pricing}</Link>
            <Link href="/login" onClick={() => setMenuOpen(false)}
              className="border-b border-border py-3 text-base text-ink-secondary hover:text-ink transition-colors">{t.nav.login}</Link>
            <Link href="/signup" onClick={() => setMenuOpen(false)}
              className={`${BTN_PRIMARY} mt-3 h-[52px] text-base`}>{t.nav.trial}</Link>
          </div>
        )}
      </nav>

      <div id="main-content" ref={contentRef}>
        {/* overflow-x-clip: the glow behind the phone reaches past the viewport sides without a scrollbar. */}
        {/* The hero starts under the sticky header (-65px = its height + line; the padding adds it back, so the
            content sits where it did) and the glow and star dust show through the see-through header. */}
        <section className="relative -mt-[65px] overflow-x-clip px-6 pb-16 pt-[129px] md:pb-12 md:pt-[113px]">
          <Stardust variant="hero" />
          <div className="relative z-[1] mx-auto grid max-w-[1200px] items-center gap-16 md:gap-12 md:grid-cols-[1.1fr_0.9fr]">
            <div className="text-center md:text-left">
              <h1 className="mb-4 text-[40px] font-semibold leading-[44px] tracking-[-0.035em] md:text-[56px] md:leading-[60px]">
                <RiseWords key={`a-${lang}`} text={t.hero.h1a} /><br />
                <span className="text-accent-ink"><RiseWords key={`b-${lang}`} text={t.hero.h1b} start={t.hero.h1a.split(' ').length * 70} /></span>
              </h1>
              <p className="nb-follow mx-auto mb-8 max-w-[480px] text-[17px] leading-[26px] text-ink-secondary md:mx-0" style={{ animationDelay: '550ms' }}>{t.hero.sub}</p>
              <div className="nb-follow flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start" style={{ animationDelay: '680ms' }}>
                <Link href="/signup" className={`${BTN_PRIMARY} ${LIFT} nb-shimmer h-[52px] w-full px-6 text-[15px] sm:w-auto`}>{t.hero.cta}</Link>
                <Link href="/pricing" className={`${BTN_SECONDARY} ${LIFT} h-[52px] w-full px-6 text-[15px] sm:w-auto`}>{t.hero.pricing}</Link>
              </div>
            </div>

            {/* A picture of a device, not a working control: the demo salon's booking page playing a short
                client flow (service → barber → time → booked). The lime chip is the brand signal. */}
            <PhoneFlow lang={lang} bookedChip={
              <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-signal-400 py-2 pl-2.5 pr-3.5 text-xs font-semibold text-night-950 shadow-overlay">
                <Check size={14} strokeWidth={2.5} />{t.hero.justBooked}
              </div>
            } />
          </div>
        </section>

        <section className="border-t border-border px-6 py-20" aria-labelledby="how-it-works">
          <div className="mx-auto max-w-5xl">
            <h2 id="how-it-works" data-reveal className={`${H2} mb-12`}>{t.steps.title}</h2>
            <ol className="relative grid grid-cols-1 gap-8 md:grid-cols-3">
              {/* one thin line through the three step numbers (desktop), drawn left to right as it scrolls in */}
              <span aria-hidden="true" data-reveal="1" className="reveal-line absolute left-[16.67%] right-[16.67%] top-[18px] hidden h-px bg-border md:block" />
              {t.steps.items.map((item, i) => (
                <li key={item.step} data-reveal={i + 1} className="relative text-center">
                  <div className="mb-3 text-[32px] font-semibold leading-9 tracking-[-0.02em] text-accent-ink"><span className="bg-bg px-3">{item.step}</span></div>
                  <h3 className="mb-2 text-[17px] font-semibold leading-6 text-ink">{item.title}</h3>
                  <p className="text-sm leading-5 text-ink-secondary">{item.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y border-border bg-surface px-6 py-20" aria-labelledby="features">
          <div className="mx-auto max-w-5xl">
            <h2 id="features" data-reveal className={`${H2} mb-12`}>{t.features.title}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {t.features.items.map((f, i) => {
                const Icon = ICONS[f.icon]
                return (
                  <div key={f.title} data-reveal={i % 3}
                    className="group rounded-card border border-border bg-bg p-5 transition-[border-color,translate] duration-200 hover:-translate-y-0.5 hover:border-border-control">
                    <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true">
                      <span className="nb-pop grid place-items-center"><span className="grid place-items-center transition-transform duration-200 group-hover:scale-110">
                      <Icon size={20} strokeWidth={1.75} />
                      </span></span>
                    </div>
                    <h3 className="text-[17px] font-semibold leading-6 text-ink">{f.title}</h3>
                    <p className="mt-1 text-sm leading-5 text-ink-secondary">{f.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-surface px-6 py-20" aria-labelledby="pricing-preview">
          <div className="mx-auto max-w-3xl text-center">
            <h2 id="pricing-preview" data-reveal className={`${H2} mb-4`}>{t.pricing.title}</h2>
            <p data-reveal="1" className="mb-8 text-ink-secondary">{t.pricing.sub}</p>
            <div className="flex flex-wrap justify-center gap-4">
              {t.pricing.plans.map(p => (
                <div key={p.plan} data-reveal="2" className="w-full max-w-[280px] rounded-card border-[1.5px] border-accent bg-bg p-6 text-left transition-[translate] duration-200 hover:-translate-y-0.5">
                  <div className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-ink">{p.plan}</div>
                  <div className="my-2 flex items-baseline gap-1">
                    <CountUp value={Number(p.price.replace(/\D/g, ''))} prefix="$" className="text-[44px] font-semibold leading-[48px] tracking-[-0.03em] text-ink" />
                    <span className="text-sm text-ink-muted">{t.pricing.mo}</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm text-ink-secondary"><span className="nb-pop mt-0.5 shrink-0"><Check size={16} strokeWidth={1.75} className="text-accent-ink" aria-hidden="true" /></span>{p.desc}</div>
                </div>
              ))}
            </div>
            <Link href="/pricing" className={`${BTN_SECONDARY} ${LIFT} mt-8 h-11 px-5 text-sm`}>
              {t.pricing.cta}
            </Link>
          </div>
        </section>

        <section className="relative overflow-hidden px-6 py-28 text-center">
          {/* lime haze along the same diagonal as the star band */}
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[260px] w-[1100px] -translate-x-1/2 -translate-y-1/2 -rotate-[24deg] rounded-full opacity-[0.16]"
            style={{ background: 'radial-gradient(closest-side, var(--nb-signal-400), transparent)' }} />
          <Stardust variant="cta" />
          <div className="relative z-[1] mx-auto max-w-[640px]">
          <h2 data-reveal className="mb-4 text-[36px] font-semibold leading-[42px] tracking-[-0.03em] text-ink">{t.cta.title}</h2>
          <p data-reveal="1" className="mb-8 text-ink-secondary">{t.cta.sub}</p>
          <Link href="/signup" data-reveal="2" data-stardust-focus className={`${BTN_PRIMARY} ${LIFT} nb-shimmer h-[52px] px-8 text-[15px]`}>
            {t.cta.btn}
          </Link>
          </div>
        </section>
      </div>

      <footer ref={footerRef} className="border-t border-border px-6 py-8 text-center">
        <div data-reveal className="flex justify-center pb-4"><Logo booking height={36} /></div>
        <div data-reveal="1" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Link href="/legal/privacy" className="text-xs text-ink-muted underline-offset-4 decoration-border transition-colors hover:text-ink hover:underline">{t.footer.privacy}</Link>
          <span className="text-xs text-ink-muted" aria-hidden="true">·</span>
          <Link href="/legal/terms" className="text-xs text-ink-muted underline-offset-4 decoration-border transition-colors hover:text-ink hover:underline">{t.footer.terms}</Link>
          <span className="text-xs text-ink-muted" aria-hidden="true">·</span>
          <Link href="/legal" className="text-xs text-ink-muted underline-offset-4 decoration-border transition-colors hover:text-ink hover:underline">{t.footer.legal}</Link>
        </div>
        <p data-reveal="2" className="mt-3 text-xs text-ink-muted">{t.footer.copy}</p>
      </footer>
    </main>
  )
}
