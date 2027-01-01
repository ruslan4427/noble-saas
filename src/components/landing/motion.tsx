'use client'
// Quiet scroll motion for the landing. The server HTML is always the final, visible state:
// only elements that are still below the fold after hydration are hidden and then revealed,
// so nothing on the first screen blinks and nothing moves for prefers-reduced-motion.
import { Fragment, useEffect, useId, useRef, useState, type RefObject } from 'react'

const STEP_MS = 80
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight

/** True once the page is scrolled past `threshold` px (marketing header: see-through at the top). */
export function useScrolled(threshold = 16) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [threshold])
  return scrolled
}

/** Classes for the marketing header: at the top no flat fill and no line, only <HeaderVeil> (a vertical
 *  gradient of the header colour, 0.70 at the top edge -> 0 at the bottom edge) under a 12px blur; after
 *  ~16px of scroll the usual solid header. 250 ms, colours only (no size change, no layout shift); reduced
 *  motion drops the transition through the global rule. */
export const headerCls = (solid: boolean) =>
  `transition-[background-color,border-color] duration-[250ms] ease-out ${solid ? 'border-border bg-bg/95 backdrop-blur' : 'border-transparent bg-transparent backdrop-blur-[12px]'}`

/** The see-through header's fill: the header colour at 0.70 on the top edge fading to fully
 *  transparent on the bottom edge. Put it first inside the (positioned) header; it fades out when the header turns solid. */
export function HeaderVeil({ solid }: { solid: boolean }) {
  return (
    <span aria-hidden="true"
      className={`pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-bg/70 to-transparent transition-opacity duration-[250ms] ease-out ${solid ? 'opacity-0' : 'opacity-100'}`} />
  )
}

/** Reveals every [data-reveal] inside `root` as it scrolls in. data-reveal="2" adds a 2-step stagger.
 *  The classes are removed after the reveal, so hover transitions on the element work as usual.
 *  Decoration only — content can never stay hidden: elements already on screen are never hidden, the
 *  observer fires on the first visible pixel (threshold 0, no negative margin: the old -10% bottom margin
 *  left the footer, which sits in the last 10% of the viewport at the end of the page, invisible), reaching
 *  the end of the page shows everything, and after load or an anchor jump anything already on screen is
 *  shown at once. Content further down still rises in as it is scrolled to. Without JS or with reduced
 *  motion nothing is hidden at all. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = root.current
    if (!host || reduced() || !('IntersectionObserver' in window)) return
    const els = Array.from(host.querySelectorAll<HTMLElement>('[data-reveal]')).filter(belowFold)
    const timers: ReturnType<typeof setTimeout>[] = []
    const show = (el: HTMLElement, stagger = true) => {
      if (!el.classList.contains('reveal-wait') || el.classList.contains('reveal-in')) return
      io.unobserve(el)
      const delay = stagger ? (Number(el.dataset.reveal) || 0) * STEP_MS : 0
      el.style.transitionDelay = `${delay}ms`
      el.classList.add('reveal-in')
      timers.push(setTimeout(() => { el.classList.remove('reveal-wait', 'reveal-in'); el.style.transitionDelay = '' }, delay + 900))
    }
    const showAll = () => els.forEach(el => show(el))
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) show(e.target as HTMLElement)
    }, { threshold: 0, rootMargin: '0px 0px 80px 0px' })
    for (const el of els) { el.classList.add('reveal-wait'); io.observe(el) }
    const atEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
    const onScroll = () => { if (atEnd()) showAll() }
    window.addEventListener('scroll', onScroll, { passive: true })
    // safety net for what is already on screen (after load, or after jumping to an #anchor)
    const showVisible = () => { for (const el of els) { const b = el.getBoundingClientRect(); if (b.top < window.innerHeight && b.bottom > 0) show(el) } }
    const arm = () => requestAnimationFrame(showVisible)
    if (document.readyState === 'complete') arm(); else window.addEventListener('load', arm, { once: true })
    window.addEventListener('hashchange', arm)
    return () => {
      io.disconnect(); timers.forEach(clearTimeout)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('load', arm)
      window.removeEventListener('hashchange', arm)
    }
  }, [root])
}

/** A number that counts up. Renders the final value on the server; the box keeps its first width while
 *  counting, so nothing next to it shifts. Below the fold it counts from 0 when it scrolls in; with
 *  `onMount` it counts from 0 right after hydration; later changes of `value` count from the old value. */
export function CountUp({ value, prefix = '', className, onMount = false }: { value: number; prefix?: string; className?: string; onMount?: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const [shown, setShown] = useState(value)
  const from = useRef<number | null>(null)
  const raf = useRef(0)
  const run = (a: number, b: number) => {
    cancelAnimationFrame(raf.current)
    const start = performance.now()
    const frame = (now: number) => {
      const p = Math.min(1, (now - start) / 700)
      setShown(Math.round(a + (b - a) * (1 - (1 - p) ** 3)))
      if (p < 1) raf.current = requestAnimationFrame(frame)
    }
    raf.current = requestAnimationFrame(frame)
  }
  // first appearance
  useEffect(() => {
    const el = ref.current
    from.current = value
    if (!el || reduced() || !('IntersectionObserver' in window)) return
    if (!onMount && !belowFold(el)) return
    el.style.minWidth = `${el.offsetWidth}px`
    setShown(0)
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(0, value) } }, { rootMargin: '0px 0px -10% 0px' })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // later value changes (e.g. monthly ↔ yearly)
  useEffect(() => {
    const prev = from.current
    from.current = value
    if (prev === null || prev === value) return
    if (reduced()) raf.current = requestAnimationFrame(() => setShown(value))
    else run(prev, value)
  }, [value])
  return <b ref={ref} className={`inline-block ${className ?? ''}`}>{prefix}{shown}</b>
}

/** Hero headline: words rise out of a mask one after another (CSS only, so it also plays without JS and
 *  ends visible). The text is in the HTML from the start; reduced motion shows it still. */
export function RiseWords({ text, start = 0, step = 70, className }: { text: string; start?: number; step?: number; className?: string }) {
  const words = text.split(' ')
  return (
    <span className={className}>
      {words.map((w, i) => (
        <Fragment key={`${w}-${i}`}>
          <span className="nb-rise-mask"><span className="nb-rise" style={{ animationDelay: `${start + i * step}ms` }}>{w}</span></span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  )
}

/** Accordion item: height animates with the grid 0fr → 1fr trick, text fades in. */
export function Accordion({ q, a, className }: { q: string; a: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}
        className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring">
        <span>{q}</span>
        <span aria-hidden="true" className={`grid h-6 w-6 flex-none place-items-center rounded-full border border-border text-ink-muted transition-transform duration-300 ease-[cubic-bezier(0.45,0,0.55,1)] ${open ? 'rotate-45' : ''}`}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
        </span>
      </button>
      <div id={id} role="region" className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.45,0,0.55,1)] ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden"><p className="pt-2 text-sm leading-5 text-ink-secondary">{a}</p></div>
      </div>
    </div>
  )
}
