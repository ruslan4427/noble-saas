'use client'
// "Star dust" behind a landing section: thousands of 1–2px points, white with ~20% lime, gathered into
// a cloud (hero: around the phone; cta: a diagonal band from bottom-left to top-right) and thinning out
// to the sides. They twinkle 0.3 <-> 1 in random phases and drift very slowly; on desktop nearer points
// shift a little more with the cursor and with scroll (parallax, ≤10px). Decoration only.
//
// One 2D canvas per section, no libraries. It starts after the window load event (LCP and CLS untouched),
// caps DPR at 2, draws at ~30 fps, stops while off screen or in a hidden tab, and with
// prefers-reduced-motion draws a single still frame. Text stays on a clean dark background: points inside
// [data-stardust-avoid] are rarer and dimmer. [data-stardust-focus] marks the centre of the hero cloud.
import { useEffect, useRef } from 'react'

type Variant = 'hero' | 'cta'
type Star = { x: number; y: number; s: number; z: number; a: number; ph: number; sp: number; vx: number; vy: number; lime: boolean }

const COUNT: Record<Variant, number> = { hero: 1600, cta: 2400 } // desktop; mobile gets 40%
const PARALLAX = 10 // px, for the nearest points
const FRAME_MS = 33

const gauss = (d2: number) => Math.exp(-d2 / 2)

export function weightFn(variant: Variant, w: number, h: number, focus: { x: number; y: number }) {
  if (variant === 'hero') {
    const sx = Math.max(240, w * 0.22), sy = Math.max(300, h * 0.42)
    return (x: number, y: number) => {
      const dx = (x - focus.x) / sx, dy = (y - focus.y) / sy
      // a faint band through the phone, rising to the right
      const band = ((x - focus.x) * 0.5 + (y - focus.y) * 0.866) / Math.max(160, w * 0.1)
      return 0.05 + gauss(dx * dx + dy * dy) + 0.35 * gauss(band * band)
    }
  }
  // cta: a galaxy band on the diagonal (bottom-left → top-right) with a brighter core in the middle
  const x0 = w * 0.1, y0 = h, x1 = w * 0.9, y1 = 0
  const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len
  const sigma = Math.max(70, h * 0.2)
  return (x: number, y: number) => {
    const d = ((x - x0) * nx + (y - y0) * ny) / sigma
    const along = ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (len * len) - 0.5
    return 0.04 + gauss(d * d) * (0.55 + 0.45 * gauss((along / 0.22) ** 2))
  }
}

export default function Stardust({ variant }: { variant: Variant }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !host || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    let stars: Star[] = [], w = 0, h = 0, dpr = 1
    let raf = 0, last = 0, visible = false, started = false
    let px = 0, py = 0, tpx = 0, tpy = 0 // pointer parallax (-1..1), eased
    const styles = getComputedStyle(host)
    const LIME = styles.getPropertyValue('--nb-signal-400').trim() || '#c8f04a'

    const build = () => {
      const r = host.getBoundingClientRect()
      w = Math.round(r.width); h = Math.round(r.height)
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      const mobile = !fine || w < 768
      const n = Math.round(COUNT[variant] * (mobile ? 0.4 : 1))
      const rel = (el: Element | null) => {
        if (!el) return null
        const b = el.getBoundingClientRect()
        return { l: b.left - r.left, t: b.top - r.top, r: b.right - r.left, b: b.bottom - r.top }
      }
      const f = rel(host.querySelector('[data-stardust-focus]'))
      const focus = f ? { x: (f.l + f.r) / 2, y: (f.t + f.b) / 2 } : { x: w / 2, y: h / 2 }
      // data-stardust-avoid="0.35" keeps 35% of the points there (default 12%); they are dimmer too
      const avoid = [...host.querySelectorAll<HTMLElement>('[data-stardust-avoid]')].map(el => ({ ...rel(el)!, k: parseFloat(el.dataset.stardustAvoid || '') || 0.12 }))
      const avoidK = (x: number, y: number) => avoid.find(a => x > a.l - 32 && x < a.r + 32 && y > a.t - 32 && y < a.b + 32)?.k ?? 1
      const weight = weightFn(variant, w, h, focus)
      let max = 0
      for (let i = 0; i < 400; i++) max = Math.max(max, weight(Math.random() * w, Math.random() * h))
      max = Math.max(max, weight(focus.x, focus.y), 1)
      stars = []
      for (let tries = 0; stars.length < n && tries < n * 60; tries++) {
        const x = Math.random() * w, y = Math.random() * h
        const k = avoidK(x, y)
        if (Math.random() * max > weight(x, y) * k) continue
        const z = 0.2 + Math.random() * 0.8 // depth: 1 = nearest
        stars.push({
          x, y, z,
          s: (Math.random() < 0.82 ? 1 : 1.6) * (0.75 + z * 0.35),
          a: (0.35 + Math.random() * 0.55) * (k < 1 ? 0.35 : 1),
          ph: Math.random() * Math.PI * 2,
          sp: 0.4 + Math.random() * 1.2,
          vx: (Math.random() - 0.5) * 3 * z, vy: (-0.5 - Math.random()) * 2 * z,
          lime: Math.random() < 0.2,
        })
      }
    }

    const draw = (t: number, dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      px += (tpx - px) * 0.06; py += (tpy - py) * 0.06
      let sy = 0
      if (fine && !reduced) {
        const r = host.getBoundingClientRect()
        sy = Math.max(-1, Math.min(1, (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight))
      }
      for (const pass of [false, true]) {
        ctx.fillStyle = pass ? LIME : '#fff'
        for (const p of stars) {
          if (p.lime !== pass) continue
          if (dt) {
            p.x += p.vx * dt; p.y += p.vy * dt
            if (p.x < -4) p.x += w + 8; else if (p.x > w + 4) p.x -= w + 8
            if (p.y < -4) p.y += h + 8; else if (p.y > h + 4) p.y -= h + 8
          }
          const tw = reduced ? 0.65 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph))
          const ox = Math.max(-PARALLAX, Math.min(PARALLAX, (px * 0.7) * PARALLAX * p.z))
          const oy = Math.max(-PARALLAX, Math.min(PARALLAX, (py * 0.4 + sy * 0.6) * PARALLAX * p.z))
          ctx.globalAlpha = p.a * tw
          ctx.fillRect(p.x + ox, p.y + oy, p.s, p.s)
        }
      }
      ctx.globalAlpha = 1
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < FRAME_MS) return
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      draw(now / 1000, dt)
    }
    const running = () => started && visible && document.visibilityState === 'visible' && !reduced
    const sync = () => {
      if (running() && !raf) { last = 0; raf = requestAnimationFrame(loop) }
      if (!running() && raf) { cancelAnimationFrame(raf); raf = 0 }
    }
    const start = () => {
      started = true
      build()
      draw(0, 0)
      canvas.dataset.on = '1'
      sync()
    }

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() })
    io.observe(host)
    let resizeTimer: ReturnType<typeof setTimeout> | undefined
    const ro = new ResizeObserver(() => {
      if (!started) return
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => { build(); draw(performance.now() / 1000, 0) }, 150)
    })
    ro.observe(host)
    const onMove = (e: PointerEvent) => {
      tpx = (e.clientX / window.innerWidth) * 2 - 1
      tpy = (e.clientY / window.innerHeight) * 2 - 1
    }
    if (fine && !reduced) window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', sync)
    const onLoad = () => setTimeout(start, 0)
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad, { once: true })

    return () => {
      io.disconnect(); ro.disconnect(); clearTimeout(resizeTimer)
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('load', onLoad)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [variant])

  return (
    <canvas ref={ref} aria-hidden="true"
      className="nb-stardust pointer-events-none absolute inset-0 z-0 h-full w-full opacity-0 transition-opacity duration-[1200ms] data-[on='1']:opacity-100" />
  )
}
