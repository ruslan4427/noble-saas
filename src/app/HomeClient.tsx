'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Bell, CalendarDays, Check, Link2, ListChecks, Mail, Users, type LucideIcon } from 'lucide-react'
import Logo from '@/components/Logo'
import LangToggle, { type Lang } from '@/components/LangToggle'
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS, NAV_LINK, H2 as H2_BASE } from '@/components/ui'

const H2 = `text-center ${H2_BASE}`

const ICONS: Record<string, LucideIcon> = { calendar: CalendarDays, users: Users, list: ListChecks, mail: Mail, bell: Bell, link: Link2 }



const T = {
  en: {
    nav: { pricing: 'Pricing', login: 'Log in', trial: 'Start free trial →' },
    hero: {
      h1a: 'Your barbershop —',
      h1b: 'online in 5 minutes',
      sub: 'Booking page, staff schedule, client management — all under your own link.',
      cta: 'Create your salon →',
      pricing: 'See pricing',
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
        { icon: 'bell', title: 'Reminders', desc: 'Automatic email reminder 2 hours before the appointment. Reduce no-shows.' },
        { icon: 'link', title: 'Your own link', desc: 'Clean booking URL at noblelink.app/salon/your-name. Share on Instagram, WhatsApp.' },
      ],
    },
    testimonials: {
      title: 'Trusted by barbershops',
      items: [
        { name: 'Alex Johnson', salon: 'Sharp Cuts Barbershop', text: 'Set up my booking page in 10 minutes. Now clients book online and I get notified instantly.' },
        { name: 'Maria Garcia', salon: 'Style Studio', text: 'My clients love being able to book anytime. No more back-and-forth messages to schedule appointments.' },
        { name: 'David Kim', salon: 'The Fade Factory', text: 'The reminder emails alone are worth it. No-shows dropped by half since I started using Noble.' },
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
      sub: 'Join barbershops already using Noble. Free trial, no credit card.',
      btn: 'Start free trial →',
    },
    footer: { privacy: 'Privacy Policy', terms: 'Terms & Conditions', legal: 'Legal', copy: `© ${new Date().getFullYear()} Noble. All rights reserved.` },
  },
  es: {
    nav: { pricing: 'Precios', login: 'Iniciar sesión', trial: 'Prueba gratis →' },
    hero: {
      h1a: 'Tu barbería —',
      h1b: 'en línea en 5 minutos',
      sub: 'Página de reservas, horario del personal, gestión de clientes — todo bajo tu propio enlace.',
      cta: 'Crea tu salón →',
      pricing: 'Ver precios',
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
        { icon: 'bell', title: 'Recordatorios', desc: 'Recordatorio automático 2 horas antes de la cita. Reduce las ausencias.' },
        { icon: 'link', title: 'Tu propio enlace', desc: 'URL de reservas en noblelink.app/salon/tu-nombre. Comparte en Instagram, WhatsApp.' },
      ],
    },
    testimonials: {
      title: 'Barbershops que confían en nosotros',
      items: [
        { name: 'Alex Johnson', salon: 'Sharp Cuts Barbershop', text: 'Configuré mi página de reservas en 10 minutos. Ahora los clientes reservan en línea y recibo notificaciones al instante.' },
        { name: 'Maria Garcia', salon: 'Style Studio', text: 'Mis clientes adoran poder reservar en cualquier momento. Sin más mensajes de ida y vuelta para programar citas.' },
        { name: 'David Kim', salon: 'The Fade Factory', text: 'Solo los recordatorios por email ya valen la pena. Las ausencias se redujeron a la mitad desde que uso Noble.' },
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
      sub: 'Únete a las barberías que ya usan Noble. Prueba gratis, sin tarjeta de crédito.',
      btn: 'Comenzar prueba gratis →',
    },
    footer: { privacy: 'Política de privacidad', terms: 'Términos y condiciones', legal: 'Legal', copy: `© ${new Date().getFullYear()} Noble. Todos los derechos reservados.` },
  },
}

export default function HomeClient() {
  const [lang, setLang] = useState<Lang>('en')
  const [menuOpen, setMenuOpen] = useState(false)
  const t = T[lang]

  return (
    <main id="main" data-theme="dark" className="min-h-screen bg-bg text-ink">
      <a href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-accent focus:text-on-accent focus:px-4 focus:py-2 focus:rounded-control text-sm font-semibold">
        Skip to content
      </a>

      <nav aria-label="Main navigation" className="sticky top-0 z-50 border-b border-border bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-6">
          <Link href="/" className={`inline-flex items-center rounded-control ${FOCUS}`} aria-label="Noble — home"><Logo height={26} title="" /></Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            <LangToggle lang={lang} onChange={setLang} />
            <Link href="/pricing" className={NAV_LINK}>{t.nav.pricing}</Link>
            <Link href="/login" className={NAV_LINK}>{t.nav.login}</Link>
            <Link href="/signup" className={`${BTN_PRIMARY} ml-2 h-11 px-4 text-sm`}>{t.nav.trial}</Link>
          </div>

          {/* Mobile: lang toggle + burger */}
          <div className="flex md:hidden items-center gap-3">
            <LangToggle lang={lang} onChange={setLang} />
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
          <div className="md:hidden flex flex-col gap-1 border-t border-border bg-bg px-6 py-4">
            <Link href="/pricing" onClick={() => setMenuOpen(false)}
              className="border-b border-border py-3 text-base text-ink-secondary hover:text-ink transition-colors">{t.nav.pricing}</Link>
            <Link href="/login" onClick={() => setMenuOpen(false)}
              className="border-b border-border py-3 text-base text-ink-secondary hover:text-ink transition-colors">{t.nav.login}</Link>
            <Link href="/signup" onClick={() => setMenuOpen(false)}
              className={`${BTN_PRIMARY} mt-3 h-[52px] text-base`}>{t.nav.trial}</Link>
          </div>
        )}
      </nav>

      <div id="main-content">
        <section className="px-6 py-16 md:py-24">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 md:grid-cols-[1.1fr_0.9fr]">
            <div className="text-center md:text-left">
              <h1 className="mb-4 text-[40px] font-semibold leading-[44px] tracking-[-0.035em] md:text-[56px] md:leading-[60px]">
                {t.hero.h1a}<br />
                <span className="text-accent-ink">{t.hero.h1b}</span>
              </h1>
              <p className="mx-auto mb-8 max-w-[480px] text-[17px] leading-[26px] text-ink-secondary md:mx-0">{t.hero.sub}</p>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start">
                <Link href="/signup" className={`${BTN_PRIMARY} h-[52px] w-full px-6 text-[15px] sm:w-auto`}>{t.hero.cta}</Link>
                <Link href="/pricing" className={`${BTN_SECONDARY} h-[52px] w-full px-6 text-[15px] sm:w-auto`}>{t.hero.pricing}</Link>
              </div>
            </div>

            {/* Two layers: a salon's own booking page in the salon's colour, powered by Noble. Decorative. */}
            <div aria-hidden="true" data-theme="light"
              className="justify-self-center w-[280px] rounded-[28px] border border-border bg-bg p-4 text-ink shadow-dialog"
              style={{ '--nb-salon-accent': '#c9a84c', '--nb-salon-on-accent': '#16181b', '--nb-salon-accent-ink': '#8c6c00', '--nb-salon-accent-soft': '#f9f5ea' } as React.CSSProperties}>
              <div className="mb-1 text-xl font-semibold leading-[26px] tracking-[-0.02em]">Chop Chop</div>
              <div className="mb-3 text-xs text-ink-muted">Wed, Dec 25 · Marco</div>
              <div className="grid grid-cols-3 gap-2">
                {[['9:00', 0], ['9:30', 1], ['10:30', 2], ['11:00', 0], ['11:30', 1], ['1:00', 0]].map(([time, st]) => (
                  <div key={time} className={`flex h-11 items-center justify-center rounded-slot text-sm ${
                    st === 1 ? 'bg-surface-muted font-medium text-ink-muted line-through'
                      : st === 2 ? 'bg-salon-accent font-semibold text-salon-on-accent'
                      : 'border border-border bg-surface font-semibold text-ink'}`}>{time}</div>
                ))}
              </div>
              <div className="mt-3 flex h-11 items-center justify-center rounded-control bg-salon-accent text-sm font-semibold text-salon-on-accent">Confirm 10:30 AM</div>
              <div className="pt-3 text-center text-xs font-medium text-ink-muted">Powered by <b className="font-semibold text-ink-secondary">Noble</b></div>
            </div>
          </div>
        </section>

        <section className="border-t border-border px-6 py-20" aria-labelledby="how-it-works">
          <div className="mx-auto max-w-5xl">
            <h2 id="how-it-works" className={`${H2} mb-12`}>{t.steps.title}</h2>
            <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {t.steps.items.map(item => (
                <li key={item.step} className="text-center">
                  <div className="mb-3 text-[32px] font-semibold leading-9 tracking-[-0.02em] text-accent-ink">{item.step}</div>
                  <h3 className="mb-2 text-[17px] font-semibold leading-6 text-ink">{item.title}</h3>
                  <p className="text-sm leading-5 text-ink-secondary">{item.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y border-border bg-surface px-6 py-20" aria-labelledby="features">
          <div className="mx-auto max-w-5xl">
            <h2 id="features" className={`${H2} mb-12`}>{t.features.title}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {t.features.items.map(f => {
                const Icon = ICONS[f.icon]
                return (
                  <div key={f.title} className="rounded-card border border-border bg-bg p-5">
                    <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent-ink" aria-hidden="true">
                      <Icon size={20} strokeWidth={1.75} />
                    </div>
                    <h3 className="text-[17px] font-semibold leading-6 text-ink">{f.title}</h3>
                    <p className="mt-1 text-sm leading-5 text-ink-secondary">{f.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="px-6 py-20" aria-labelledby="testimonials">
          <div className="mx-auto max-w-5xl">
            <h2 id="testimonials" className={`${H2} mb-12`}>{t.testimonials.title}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {t.testimonials.items.map(item => (
                <figure key={item.name} className="rounded-card border border-border bg-surface p-5">
                  <blockquote>
                    <p className="mb-4 text-sm leading-[22px] text-ink-secondary">&ldquo;{item.text}&rdquo;</p>
                  </blockquote>
                  <figcaption>
                    <div className="text-sm font-semibold text-ink">{item.name}</div>
                    <div className="text-xs text-ink-muted">{item.salon}</div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-surface px-6 py-20" aria-labelledby="pricing-preview">
          <div className="mx-auto max-w-3xl text-center">
            <h2 id="pricing-preview" className={`${H2} mb-4`}>{t.pricing.title}</h2>
            <p className="mb-8 text-ink-secondary">{t.pricing.sub}</p>
            <div className="flex flex-wrap justify-center gap-4">
              {t.pricing.plans.map(p => (
                <div key={p.plan} className="w-full max-w-[280px] rounded-card border-[1.5px] border-accent bg-bg p-6 text-left">
                  <div className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-ink">{p.plan}</div>
                  <div className="my-2 flex items-baseline gap-1">
                    <b className="text-[44px] font-semibold leading-[48px] tracking-[-0.03em] text-ink">{p.price}</b>
                    <span className="text-sm text-ink-muted">{t.pricing.mo}</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm text-ink-secondary"><Check size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-accent-ink" aria-hidden="true" />{p.desc}</div>
                </div>
              ))}
            </div>
            <Link href="/pricing" className={`${BTN_SECONDARY} mt-8 h-11 px-5 text-sm`}>
              {t.pricing.cta}
            </Link>
          </div>
        </section>

        <section className="px-6 py-20 text-center">
          <h2 className="mb-4 text-[36px] font-semibold leading-[42px] tracking-[-0.03em] text-ink">{t.cta.title}</h2>
          <p className="mb-8 text-ink-secondary">{t.cta.sub}</p>
          <Link href="/signup" className={`${BTN_PRIMARY} h-[52px] px-8 text-[15px]`}>
            {t.cta.btn}
          </Link>
        </section>
      </div>

      <footer className="border-t border-border px-6 py-8 text-center">
        <div className="flex justify-center pb-4"><Logo booking height={36} /></div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Link href="/legal/privacy" className="text-xs text-ink-muted hover:text-ink transition-colors">{t.footer.privacy}</Link>
          <span className="text-xs text-ink-muted" aria-hidden="true">·</span>
          <Link href="/legal/terms" className="text-xs text-ink-muted hover:text-ink transition-colors">{t.footer.terms}</Link>
          <span className="text-xs text-ink-muted" aria-hidden="true">·</span>
          <Link href="/legal" className="text-xs text-ink-muted hover:text-ink transition-colors">{t.footer.legal}</Link>
        </div>
        <p className="mt-3 text-xs text-ink-muted">{t.footer.copy}</p>
      </footer>
    </main>
  )
}
