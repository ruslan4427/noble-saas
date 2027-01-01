'use client'
// Quiet scroll motion for the landing. The server HTML is always the final, visible state:
// only elements that are still below the fold after hydration are hidden and then revealed,
// so nothing on the first screen blinks and nothing moves for prefers-reduced-motion.
import { useEffect, useRef, useState, type RefObject } from 'react'

const STEP_MS = 80
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight

/** Reveals every [data-reveal] inside `root` as it scrolls in. data-reveal="2" adds a 2-step stagger.
 *  The classes are removed after the reveal, so hover transitions on the element work as usual. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const host = root.current
    if (!host || reduced() || !('IntersectionObserver' in window)) return
    const els = Array.from(host.querySelectorAll<HTMLElement>('[data-reveal]')).filter(belowFold)
    const timers: ReturnType<typeof setTimeout>[] = []
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        const el = e.target as HTMLElement
        io.unobserve(el)
        const delay = (Number(el.dataset.reveal) || 0) * STEP_MS
        el.style.transitionDelay = `${delay}ms`
        el.classList.add('reveal-in')
        timers.push(setTimeout(() => { el.classList.remove('reveal-wait', 'reveal-in'); el.style.transitionDelay = '' }, delay + 900))
      }
    }, { rootMargin: '0px 0px -10% 0px' })
    for (const el of els) { el.classList.add('reveal-wait'); io.observe(el) }
    return () => { io.disconnect(); timers.forEach(clearTimeout) }
  }, [root])
}

/** A number that counts up once when it scrolls in. Renders the final value on the server; the box
 *  keeps the final width while counting, so nothing next to it shifts. */
export function CountUp({ value, prefix = '', className }: { value: number; prefix?: string; className?: string }) {
  const ref = useRef<HTMLElement>(null)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced() || !belowFold(el) || !('IntersectionObserver' in window)) return
    el.style.width = `${el.offsetWidth}px`
    setShown(0)
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const start = performance.now()
      const frame = (now: number) => {
        const p = Math.min(1, (now - start) / 700)
        setShown(Math.round(value * (1 - (1 - p) ** 3)))
        if (p < 1) raf = requestAnimationFrame(frame)
      }
      raf = requestAnimationFrame(frame)
    }, { rootMargin: '0px 0px -10% 0px' })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value])
  return <b ref={ref} className={`inline-block ${className ?? ''}`}>{prefix}{shown}</b>
}
