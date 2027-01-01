'use client'
// Landing hero phone: a picture of the booking page that plays a short client flow
// (service → barber → day and time → booked) in a loop. It is a drawing of a device, not a working
// control (aria-hidden, no pointer events). The screens copy the real salon page (SalonClient.tsx)
// in the default Noble style, with the invented demo salon "Oakline Barbers" (never a real salon).
//
// The device itself is a 3D body (stacked translateZ layers for thickness, side buttons, a 114deg gloss):
// it glides in from depth on first paint (CSS), then sways slowly while the flow plays, turns toward the
// viewer on "Booked", and on desktop leans after the cursor (≤6deg, eased). Two Noble cards float beside it.
//
// Performance: the server renders the final "Booked" frame, so the phone is complete on first paint
// and nothing moves before the window load event. Only transform and opacity animate. The loop pauses
// while the phone is off screen or the tab is hidden, and never starts with prefers-reduced-motion.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarCheck, Check, UserPlus } from 'lucide-react'
import type { Lang } from '@/components/LangToggle'
import { CUES, DONE_CUE, type Cue, type Target } from './phone-flow-cues'

const SALON = 'Oakline Barbers'
const BARBERS = ['Alex', 'Jordan', 'Sam']
const SERVICES = [
  { key: 'haircut', price: 35, min: 45 },
  { key: 'beard', price: 25, min: 30 },
  { key: 'combo', price: 50, min: 60 },
  { key: 'kids', price: 25, min: 30 },
] as const
const DAYS = [
  { d: 8, today: true }, { d: 9 }, { d: 10, off: true }, { d: 11 }, { d: 12 }, { d: 13 },
] as { d: number; today?: boolean; off?: boolean }[]
const SLOTS = ['9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM']
const TAKEN = '10:00 AM'
/** One easing for the whole piece: soft in, soft out. */
const EASE = 'ease-[cubic-bezier(0.45,0,0.55,1)]'
/** Thickness of the body: layers behind the screen (px), lit bands near the front and middle. */
const BODY = [-2, -4, -6, -8, -10, -12, -14, -16, -18]
const LIT = new Set([-2, -4, -10])

const COPY = {
  en: {
    steps: ['Service', 'Barber', 'Time', 'Confirm'],
    chooseService: 'Choose a service', serviceSub: 'What can we do for you today?',
    services: { haircut: 'Haircut', beard: 'Beard trim', combo: 'Haircut and beard', kids: 'Kids haircut' },
    chooseBarber: 'Choose a specialist', barberSub: "Pick who you'd like to work with", role: 'Barber',
    pickTime: 'Pick a date & time', with: (n: string) => `with ${n}`,
    days: ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'], today: 'Today', openings: '8 openings available',
    unavailable: 'Unavailable', back: '← Back', cont: 'Continue →', min: 'min',
    booked: "You're booked!", lookForward: 'We look forward to seeing you',
    specialist: 'Specialist', service: 'Service', date: 'Date', time: 'Time', price: 'Price',
    dateLong: 'Sat, January 9', dateShort: 'Jan 9', at: 'at', powered: 'Powered by',
    newBooking: 'New booking', newBookingSub: 'Jordan · 10:30 AM', newClient: '+1 client', newClientSub: 'This week',
  },
  es: {
    steps: ['Servicio', 'Barbero', 'Hora', 'Confirmar'],
    chooseService: 'Elige un servicio', serviceSub: '¿Qué podemos hacer por ti hoy?',
    services: { haircut: 'Corte', beard: 'Arreglo de barba', combo: 'Corte y barba', kids: 'Corte infantil' },
    chooseBarber: 'Elige un especialista', barberSub: 'Selecciona con quién te gustaría trabajar', role: 'Barbero',
    pickTime: 'Elige fecha y hora', with: (n: string) => `con ${n}`,
    days: ['vie', 'sáb', 'dom', 'lun', 'mar', 'mié'], today: 'Hoy', openings: '8 horarios disponibles',
    unavailable: 'No disponible', back: '← Atrás', cont: 'Continuar →', min: 'min',
    booked: '¡Reservado!', lookForward: 'Esperamos verte pronto',
    specialist: 'Especialista', service: 'Servicio', date: 'Fecha', time: 'Hora', price: 'Precio',
    dateLong: 'sáb, 9 de enero', dateShort: '9 ene', at: 'a las', powered: 'Powered by',
    newBooking: 'Nueva reserva', newBookingSub: 'Jordan · 10:30 AM', newClient: '+1 cliente', newClientSub: 'Esta semana',
  },
}

/** Sum of offsets up to the 390px screen root. Offsets ignore CSS transforms, so the finger lands on
 *  the layout position even while the screen is still sliding in. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0, y = 0
  let n: HTMLElement | null = el
  while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null }
  return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2 }
}

export default function PhoneFlow({ lang, bookedChip }: { lang: Lang; bookedChip: ReactNode }) {
  const t = COPY[lang]
  const [cue, setCue] = useState<Cue>(DONE_CUE)
  const [finger, setFinger] = useState({ x: 195, y: 700 })
  const rootRef = useRef<HTMLDivElement>(null)
  const figRef = useRef<HTMLElement>(null)
  const tiltRef = useRef<HTMLDivElement>(null)

  // Driver: plays CUES in order, pauses off screen / hidden tab, starts after window load.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let i = -1
    let timer: ReturnType<typeof setTimeout> | undefined
    let loaded = false, visible = false
    const running = () => loaded && visible && document.visibilityState === 'visible'
    const next = () => {
      i = (i + 1) % CUES.length
      setCue(CUES[i])
      timer = setTimeout(tick, CUES[i].hold)
    }
    const tick = () => { timer = undefined; if (running()) next() }
    const sync = () => {
      if (figRef.current) figRef.current.dataset.run = running() ? '1' : '0'
      if (running() && !timer) timer = setTimeout(tick, i < 0 ? 720 : CUES[i].hold)
      if (!running() && timer) { clearTimeout(timer); timer = undefined }
    }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() }, { threshold: 0.25 })
    if (figRef.current) io.observe(figRef.current)
    const onLoad = () => { loaded = true; sync() }
    sync()
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad, { once: true })
    document.addEventListener('visibilitychange', sync)
    return () => {
      io.disconnect()
      window.removeEventListener('load', onLoad)
      document.removeEventListener('visibilitychange', sync)
      if (timer) clearTimeout(timer)
    }
  }, [])

  // Desktop only: the phone leans after the cursor (≤6deg), eased toward the target every frame.
  useEffect(() => {
    const el = tiltRef.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let raf = 0, x = 0, y = 0, tx = 0, ty = 0
    const step = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08
      el.style.transform = `rotateX(${y.toFixed(2)}deg) rotateY(${x.toFixed(2)}deg)`
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.01 ? requestAnimationFrame(step) : 0
    }
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      if (r.bottom < 0 || r.top > window.innerHeight) return
      const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)))
      const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)))
      tx = nx * 6; ty = -ny * 6
      if (!raf) raf = requestAnimationFrame(step)
    }
    const onLeave = () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(step) }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => { window.removeEventListener('pointermove', onMove); document.documentElement.removeEventListener('pointerleave', onLeave); cancelAnimationFrame(raf) }
  }, [])

  useLayoutEffect(() => {
    const root = rootRef.current
    const el = cue.tap && root?.querySelector<HTMLElement>(`[data-target="${cue.tap}"]`)
    if (el && root) setFinger(offsetIn(el, root))
  }, [cue.tap])

  const pressed = (k: Target) => cue.tap === k && cue.press
  const screenCls = (s: Cue['screen']) => {
    const order = ['service', 'staff', 'time', 'done'] as const
    const d = order.indexOf(s) - order.indexOf(cue.screen)
    return `absolute inset-0 transition-[translate,opacity] duration-[560ms] ${EASE} ${
      d === 0 ? 'translate-x-0 opacity-100'
        : d < 0 ? '-translate-x-4 opacity-0'
          // back to the start of the loop: "Booked" fades out in place instead of sliding away
          : s === 'done' && cue.screen === 'service' ? 'translate-x-0 opacity-0' : 'translate-x-4 opacity-0'}`
  }
  const svcName = t.services.haircut
  const dateTime = `${t.dateShort} ${t.at} 10:30 AM`

  const stepper = (current: number) => (
    <ol className="mb-7 flex items-center gap-2">
      {t.steps.map((label, i) => (
        <li key={label} className="contents">
          {i > 0 && <span className={`h-0.5 min-w-3 flex-1 rounded-full ${i <= current ? 'bg-salon-accent' : 'bg-border'}`} />}
          <span className={`flex items-center gap-1.5 whitespace-nowrap text-[13px] leading-[18px] ${i === current ? 'font-semibold text-ink' : 'font-medium text-ink-muted'}`}>
            <span className={`grid h-6 w-6 place-items-center rounded-full border-[1.5px] text-xs font-semibold ${
              i === current ? 'border-salon-accent bg-salon-accent text-salon-on-accent'
                : i < current ? 'border-salon-accent-ink bg-salon-accent-soft text-salon-accent-ink' : 'border-border-control bg-surface text-ink-muted'}`}>
              {i < current ? <Check size={14} strokeWidth={2.5} /> : i + 1}
            </span>
            {i === current && <span>{label}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
  const summary = (staff: boolean, time: boolean) => (
    <div className="mb-5 flex flex-wrap gap-x-3 gap-y-1 rounded-card border border-border bg-surface px-4 py-3 text-sm">
      <span className="font-semibold text-ink">{svcName}</span>
      <span className="font-semibold text-salon-accent-ink">$35</span>
      {staff && <span className="text-ink-muted">· Jordan</span>}
      <span className={`text-ink-muted transition-opacity duration-[400ms] ${time ? 'opacity-100' : 'opacity-0'}`}>· <strong className="font-semibold text-ink">{dateTime}</strong></span>
    </div>
  )
  const option = (k: Target | null) =>
    `w-full rounded-card border bg-surface transition-[border-color,background-color,scale] duration-[240ms] ${EASE} ${k && pressed(k) ? 'scale-[0.97] border-salon-accent bg-surface-hover' : 'border-border'}`

  return (
    <figure ref={figRef} aria-hidden="true" className="nb-phone3d pointer-events-none relative mx-auto select-none [perspective:1800px] md:mx-0 md:justify-self-center">
      {/* Lime glow behind the phone: radial gradients (no blur filter), moved only by transform and opacity.
          Outer layer: weaker on mobile; middle: a touch brighter on Booked (peak 0.18 vs 0.15). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 opacity-[0.67] md:opacity-100">
        <div className={`absolute inset-0 transition-opacity duration-[1120ms] ${EASE} ${cue.screen === 'done' ? 'opacity-100' : 'opacity-[0.833]'}`}>
          <div className="nb-glow-a absolute left-1/2 top-1/2 -ml-[210px] -mt-[340px] h-[680px] w-[420px] rounded-full md:-ml-[290px] md:-mt-[460px] md:h-[920px] md:w-[580px]"
            style={{ background: 'radial-gradient(closest-side, var(--nb-signal-400), transparent)' }} />
          <div className="nb-glow-b absolute left-1/2 top-1/2 -ml-[60px] -mt-[120px] h-[300px] w-[300px] rounded-full md:-ml-[40px] md:-mt-[80px] md:h-[420px] md:w-[420px]"
            style={{ background: 'radial-gradient(closest-side, var(--nb-signal-400), transparent)' }} />
        </div>
      </div>

      {/* tilt (cursor) → enter (first paint) → sway (loop) → face (turns to viewer on Booked) → body */}
      <div ref={tiltRef} className="relative z-[1] [transform-style:preserve-3d]">
      <div className="nb-phone-enter [transform-style:preserve-3d]">
      <div className="nb-phone-sway [transform-style:preserve-3d]">
      <div className={`nb-phone-pose [transform-style:preserve-3d] transition-transform duration-[1120ms] ${EASE}`}
        style={{ transform: cue.screen === 'done' ? 'rotateY(13deg) rotateX(-2deg)' : 'rotateY(0deg) rotateX(0deg)' }}>
      <div className="nb-phone-pose relative [transform-style:preserve-3d]" style={{ transform: 'rotateY(-17deg) rotateX(4deg)' }}>
        {/* thickness: graphite layers behind the screen, the back one carries the cast shadow */}
        {BODY.map(z => (
          <div key={z} className="absolute inset-0 rounded-[48px] md:rounded-[52px]"
            style={{
              transform: `translateZ(${z}px)`,
              background: LIT.has(z)
                ? 'linear-gradient(180deg, var(--nb-fog-400) 0%, var(--nb-night-700) 10%, var(--nb-night-500) 45%, var(--nb-night-700) 80%, var(--nb-fog-400) 100%)'
                : 'linear-gradient(180deg, var(--nb-night-500) 0%, var(--nb-night-850) 12%, var(--nb-night-700) 50%, var(--nb-night-850) 88%, var(--nb-night-500) 100%)',
              boxShadow: z === BODY[BODY.length - 1] ? '40px 40px 70px rgba(0,0,0,.55), 12px 14px 24px rgba(0,0,0,.35)' : undefined,
            }} />
        ))}
        {/* side buttons: right power, left volume */}
        <span className="absolute right-0 top-[26%] h-[16%] w-[10px] rounded-full" style={{ transform: 'translateX(6px) translateZ(-10px) rotateY(90deg)', background: 'linear-gradient(90deg, var(--nb-night-850), var(--nb-fog-400) 50%, var(--nb-night-850))' }} />
        <span className="absolute left-0 top-[22%] h-[9%] w-[10px] rounded-full" style={{ transform: 'translateX(-6px) translateZ(-10px) rotateY(-90deg)', background: 'linear-gradient(90deg, var(--nb-night-850), var(--nb-fog-400) 50%, var(--nb-night-850))' }} />
        <span className="absolute left-0 top-[33%] h-[9%] w-[10px] rounded-full" style={{ transform: 'translateX(-6px) translateZ(-10px) rotateY(-90deg)', background: 'linear-gradient(90deg, var(--nb-night-850), var(--nb-fog-400) 50%, var(--nb-night-850))' }} />
      <div className="relative w-[288px] rounded-[48px] border border-night-700 bg-night-850 p-[10px] md:w-[348px] md:rounded-[52px]">
        <div className="relative h-[576px] w-[266px] overflow-hidden rounded-[38px] bg-white md:h-[706px] md:w-[326px] md:rounded-[42px]">
          {/* Drawn at a real phone size (390×844) and scaled down, so type and spacing match the salon page. */}
          <div ref={rootRef} data-theme="light" className="nb-salon relative h-[844px] w-[390px] origin-top-left scale-[0.6821] bg-bg text-ink md:scale-[0.8359]">
            <div className="relative flex h-[54px] items-center bg-surface px-9 text-[17px] font-semibold text-night-950">
              <span>9:41</span>
              <span className="absolute left-1/2 top-[11px] h-[32px] w-[124px] -translate-x-1/2 rounded-full bg-night-950" />
            </div>
            <div className="flex min-h-[64px] items-center gap-2 border-b border-border bg-surface px-4">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="ml-1 mr-2 text-ink-secondary"><polyline points="15 18 9 12 15 6" /></svg>
              <span className="grid h-8 w-8 place-items-center rounded-slot bg-salon-accent text-xs font-semibold text-salon-on-accent">OB</span>
              <span className="font-semibold text-ink">{SALON}</span>
            </div>

            <div className="relative h-[680px] overflow-hidden">
              {/* Service */}
              <section className={`${screenCls('service')} px-4 py-6`}>
                {stepper(0)}
                <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.01em]">{t.chooseService}</h2>
                <p className="mb-5 mt-1 text-sm text-ink-muted">{t.serviceSub}</p>
                <div className="space-y-2">
                  {SERVICES.map(s => (
                    <div key={s.key} data-target={s.key === 'haircut' ? 'haircut' : undefined}
                      className={`${option(s.key === 'haircut' ? 'haircut' : null)} flex min-h-[64px] items-center justify-between px-4 py-3.5`}>
                      <div>
                        <div className="text-[15px] font-medium">{t.services[s.key]}</div>
                        <div className="mt-0.5 text-sm text-ink-muted">{s.min} {t.min}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-semibold">${s.price}</span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="text-ink-muted"><polyline points="9 18 15 12 9 6" /></svg>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Barber */}
              <section className={`${screenCls('staff')} px-4 py-6`}>
                {stepper(1)}
                {summary(false, false)}
                <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.01em]">{t.chooseBarber}</h2>
                <p className="mb-5 mt-1 text-sm text-ink-muted">{t.barberSub}</p>
                <div className="space-y-2">
                  {BARBERS.map(n => (
                    <div key={n} data-target={n === 'Jordan' ? 'jordan' : undefined}
                      className={`${option(n === 'Jordan' ? 'jordan' : null)} flex items-center gap-4 px-4 py-3`}>
                      <span className="grid h-14 w-14 flex-none place-items-center rounded-full border border-border bg-surface-muted text-ink-muted">
                        <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                      </span>
                      <div className="flex-1">
                        <div className="text-[15px] font-medium">{n}</div>
                        <div className="mt-0.5 text-sm text-ink-muted">{t.role}</div>
                      </div>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="text-ink-muted"><polyline points="9 18 15 12 9 6" /></svg>
                    </div>
                  ))}
                </div>
              </section>

              {/* Day and time */}
              <section className={`${screenCls('time')} px-4 py-6`}>
                {stepper(2)}
                {summary(true, cue.time)}
                <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.01em]">{t.pickTime}</h2>
                <p className="mb-5 mt-1 text-sm text-ink-muted">{t.with('Jordan')}</p>
                <div className="mb-5 flex gap-2">
                  {DAYS.map((day, i) => {
                    const sel = cue.date && day.d === 9
                    return (
                      <div key={day.d} data-target={day.d === 9 ? 'sat' : undefined}
                        className={`flex min-h-[64px] min-w-[56px] flex-none flex-col items-center justify-center rounded-control border px-3 py-2 transition-[background-color,border-color,color,scale] duration-[240ms] ${EASE} ${
                          pressed('sat') && day.d === 9 ? 'scale-[0.97]' : ''} ${
                          day.off ? 'border-transparent bg-surface-muted text-ink-muted' : sel ? 'border-salon-accent bg-salon-accent text-salon-on-accent' : 'border-border bg-surface text-ink'}`}>
                        <span className={`text-[11px] font-medium uppercase tracking-[0.04em] ${sel ? 'text-salon-on-accent' : 'text-ink-muted'}`}>{t.days[i]}</span>
                        <span className={`mt-0.5 text-base font-semibold leading-5 ${day.off ? 'line-through' : ''}`}>{day.d}</span>
                        {day.today && <span className="mt-0.5 text-[10px] font-semibold leading-3 text-salon-accent-ink">{t.today}</span>}
                      </div>
                    )
                  })}
                </div>
                <div className={`transition-[opacity,translate] duration-[400ms] ${EASE} ${cue.date ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}>
                  <p className="mb-3 text-sm text-ink-muted">{t.openings}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {SLOTS.map(s => s === TAKEN ? (
                      <div key={s} className="slot-booked flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-slot border py-2 text-sm font-medium">
                        <span>{s}</span><span className="text-[10px] font-normal leading-none">{t.unavailable}</span>
                      </div>
                    ) : (
                      <div key={s} data-target={s === '10:30 AM' ? 'slot' : undefined}
                        className={`flex min-h-[52px] items-center justify-center rounded-slot border py-2 text-sm font-medium transition-[background-color,border-color,color,scale] duration-[240ms] ${EASE} ${
                          s === '10:30 AM' && pressed('slot') ? 'scale-[0.97]' : ''} ${
                          s === '10:30 AM' && cue.time ? 'border-salon-accent bg-salon-accent font-semibold text-salon-on-accent' : 'border-border bg-surface text-ink'}`}>
                        {s}
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 flex items-center justify-between">
                    <span className="px-1 py-2 text-sm font-medium text-ink-muted">{t.back}</span>
                    <span data-target="continue"
                      className={`inline-flex h-12 items-center rounded-control bg-salon-accent px-7 text-[15px] font-semibold text-salon-on-accent transition-[opacity,scale] duration-[400ms] ${EASE} ${
                        cue.time ? 'opacity-100' : 'opacity-0'} ${pressed('continue') ? 'scale-[0.97]' : ''}`}>{t.cont}</span>
                  </div>
                </div>
              </section>

              {/* Booked */}
              <section className={`${screenCls('done')} flex items-start justify-center px-4 pt-10`}>
                <div className="w-full max-w-sm rounded-card border border-border bg-surface p-6 text-center">
                  <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success transition-[scale,opacity] delay-[160ms] duration-[560ms] ease-[cubic-bezier(0.34,1.3,0.64,1)] ${cue.screen === 'done' ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}>
                    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12" /></svg>
                  </div>
                  <h2 className="mb-1 text-2xl font-semibold tracking-[-0.01em]">{t.booked}</h2>
                  <p className="mb-6 text-sm text-ink-muted">{t.lookForward}</p>
                  <div className="space-y-3 rounded-card bg-surface-muted p-5 text-left text-sm">
                    <Row k={t.specialist} v="Jordan" />
                    <Row k={t.service} v={svcName} />
                    <div className="h-px bg-border" />
                    <Row k={t.date} v={t.dateLong} />
                    <Row k={t.time} v={<span className="text-base text-salon-accent-ink">10:30 AM</span>} />
                    <Row k={t.price} v="$35" />
                  </div>
                </div>
              </section>
            </div>

            <div className="absolute inset-x-0 bottom-0 flex h-[46px] items-center justify-center border-t border-border bg-surface text-xs text-ink-muted">
              {t.powered}&nbsp;<span className="font-semibold">Noble</span>
            </div>

            {/* Finger: a soft dot that moves to each target and presses it. */}
            {/* x and y move on separate layers with different easing, so the path is a soft curve */}
            <span className={`absolute left-0 top-0 transition-transform duration-[640ms] ${EASE}`} style={{ transform: `translateX(${finger.x - 22}px)` }}>
              <span className="block transition-transform duration-[640ms] ease-[cubic-bezier(0.25,0.1,0.25,1)]" style={{ transform: `translateY(${finger.y - 22}px)` }}>
                <span className={`block h-11 w-11 rounded-full border-2 border-white/80 bg-night-950/25 transition-[scale,opacity] duration-[240ms] ${EASE} ${cue.tap ? 'opacity-100' : 'opacity-0'} ${cue.press ? 'scale-[0.82]' : 'scale-100'}`} />
              </span>
            </span>
          </div>
          {/* gloss over the glass */}
          <div className="pointer-events-none absolute inset-0 rounded-[38px] md:rounded-[42px]" style={{ background: 'linear-gradient(114deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.05) 22%, rgba(255,255,255,0) 34%), linear-gradient(114deg, rgba(255,255,255,0) 58%, rgba(255,255,255,.08) 63%, rgba(255,255,255,0) 70%)' }} />
        </div>
      </div>
      </div>
      </div>
      </div>
      </div>
      </div>

      {/* floating Noble cards, each on its own float phase */}
      <div className="nb-float-a absolute z-[2] -left-10 -top-12 md:-left-36 md:top-[14%]">
        <FloatCard icon={<CalendarCheck size={19} strokeWidth={1.75} />} title={t.newBooking} sub={t.newBookingSub} />
      </div>
      <div className="nb-float-b absolute z-[2] -right-8 bottom-[1%] md:-right-24 md:bottom-auto md:top-[68%]">
        <FloatCard icon={<UserPlus size={19} strokeWidth={1.75} />} title={t.newClient} sub={t.newClientSub} />
      </div>

      <div className={`absolute z-[2] bottom-[13%] left-1/2 -translate-x-1/2 transition-[opacity,translate] duration-[560ms] ${EASE} ${cue.screen === 'done' ? 'translate-y-0 opacity-100 delay-[400ms]' : 'translate-y-4 opacity-0'}`}>
        {bookedChip}
      </div>
    </figure>
  )
}

function FloatCard({ icon, title, sub }: { icon: ReactNode; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 whitespace-nowrap rounded-card border border-border bg-surface-raised py-3 pl-3 pr-[19px] shadow-overlay">
      <span className="grid h-[38px] w-[38px] place-items-center rounded-full bg-accent-soft text-accent-ink">{icon}</span>
      <span className="flex flex-col">
        <span className="text-[15.5px] font-semibold leading-[19px] text-ink">{title}</span>
        <span className="text-[14.5px] leading-[19px] text-ink-muted">{sub}</span>
      </span>
    </div>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-muted">{k}</span>
      <span className="font-semibold text-ink">{v}</span>
    </div>
  )
}
