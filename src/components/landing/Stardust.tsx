'use client'
// "Star dust" behind a landing section: thousands of 1–2px points, white with ~20% lime, gathered into
// a cloud (hero: around the phone; cta: a diagonal band from bottom-left to top-right) and thinning out
// to the sides. Decoration only.
//
// Motion: every point circles its own anchor on a loop stretched along the diagonal (8–20 px/s, nearer
// points faster), and a travelling wave runs along the diagonal like a current. Points twinkle 0.3 <-> 1.
// Under the cursor (or a finger) points within ~140px move aside and brighten up to 1.5x, then spring back
// with a little overshoot. Desktop also gets a parallax of ≤10px from the cursor and from scroll.
//
// One 2D canvas per section, no libraries. It starts after the window load event (LCP and CLS untouched),
// caps DPR at 2, stops while off screen or in a hidden tab, and finds the points near the cursor through a
// grid (spatial hash), not a scan of all of them. With prefers-reduced-motion it draws one still frame and
// does not react. Text stays on a clean dark background: points over [data-stardust-avoid] are rarer and
// dimmer, easing back to full outside it. [data-stardust-focus] marks the centre of the hero cloud.
import { useEffect, useRef } from 'react'

type Variant = 'hero' | 'cta'
type Star = {
  ax: number; ay: number // anchor
  rx: number; ry: number; om: number; th: number // orbit radii (along / across the diagonal), rad/s, phase
  dx: number; dy: number; vx: number; vy: number // spring offset from the cursor push and its velocity
  z: number; s: number; a: number; ph: number; sp: number; b: number; lime: boolean
  cx: number; cy: number // base position this frame (orbit + current, no push, no parallax)
}

const COUNT: Record<Variant, number> = { hero: 512, cta: 768 } // desktop; mobile gets 40%
const PARALLAX = 10 // px, for the nearest points
export const RADIUS = 140 // cursor reach, px
const CELL = RADIUS
// The diagonal (bottom-left → top-right) that the orbits and the current follow.
const DIR = { x: Math.cos(-0.42), y: Math.sin(-0.42) }
const PERP = { x: -DIR.y, y: DIR.x }

const gauss = (d2: number) => Math.exp(-d2 / 2)
const smooth = (u: number) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c) }
const EDGE = 90 // px: fade-in of density and brightness outside a [data-stardust-avoid] block

export function weightFn(variant: Variant, w: number, h: number, focus: { x: number; y: number }) {
  if (variant === 'hero') {
    const sx = Math.max(240, w * 0.22), sy = Math.max(300, h * 0.42)
    return (x: number, y: number) => {
      const dx = (x - focus.x) / sx, dy = (y - focus.y) / sy
      // a faint band through the phone, rising to the right
      const band = ((x - focus.x) * 0.5 + (y - focus.y) * 0.866) / Math.max(160, w * 0.1)
      // fairly even across the hero (no empty patches): a wide floor, a mild lift at the phone
      return 0.8 + 0.25 * gauss(dx * dx + dy * dy) + 0.08 * gauss(band * band)
    }
  }
  // cta: a galaxy band on the diagonal (bottom-left → top-right) with a brighter core in the middle
  const x0 = w * 0.1, y0 = h, x1 = w * 0.9, y1 = 0
  const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len
  const sigma = Math.max(70, h * 0.2)
  return (x: number, y: number) => {
    const d = ((x - x0) * nx + (y - y0) * ny) / sigma
    const along = ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (len * len) - 0.5
    return 0.18 + gauss(d * d) * (0.55 + 0.45 * gauss((along / 0.22) ** 2))
  }
}

/** Push away from the cursor within RADIUS, in px/s². */
export function push(dist: number) {
  if (dist >= RADIUS) return 0
  const k = 1 - dist / RADIUS
  return 5200 * k * k
}

/** One spring step toward the anchor: slightly underdamped, so points overshoot a touch and settle. */
export function springStep(s: { dx: number; dy: number; vx: number; vy: number }, fx: number, fy: number, dt: number) {
  const K = 26, C = 6.5
  s.vx += (fx - K * s.dx - C * s.vx) * dt
  s.vy += (fy - K * s.dy - C * s.vy) * dt
  s.dx += s.vx * dt
  s.dy += s.vy * dt
}

/** avoidTop: px at the top of the section that sit under the sticky header (thinned like text). */
export default function Stardust({ variant, avoidTop = 0 }: { variant: Variant; avoidTop?: number }) {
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
    let cur: { x: number; y: number } | null = null // cursor / finger in viewport coords
    let touchTimer: ReturnType<typeof setTimeout> | undefined
    let cols = 0, rows = 0, head = new Int32Array(0), next = new Int32Array(0), near = new Uint8Array(0)
    const LIME = getComputedStyle(host).getPropertyValue('--nb-signal-400').trim() || '#c8f04a'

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
      // data-stardust-avoid="0.5" keeps 50% of the points over that text (default 0.25), and they are
      // dimmer; both ease back to full over EDGE px outside it, so there is no visible border.
      const avoid = [...host.querySelectorAll<HTMLElement>('[data-stardust-avoid]')].map(el => ({ ...rel(el)!, k: parseFloat(el.dataset.stardustAvoid || '') || 0.25 }))
      // a band at the top that sits under the see-through header (logo, menu, button)
      if (avoidTop) avoid.push({ l: -1e4, t: -1e4, r: 1e4, b: avoidTop, k: 0.25 })
      const avoidT = (x: number, y: number) => {
        let k = 1, t = 1
        for (const a of avoid) {
          const d = Math.hypot(Math.max(a.l - x, 0, x - a.r), Math.max(a.t - y, 0, y - a.b))
          const e = smooth(d / EDGE)
          if (e < t) { t = e; k = a.k + (1 - a.k) * e }
        }
        return { k, t }
      }
      const weight = weightFn(variant, w, h, focus)
      let max = 0
      for (let i = 0; i < 400; i++) max = Math.max(max, weight(Math.random() * w, Math.random() * h))
      max = Math.max(max, weight(focus.x, focus.y), 1)
      stars = []
      for (let tries = 0; stars.length < n && tries < n * 60; tries++) {
        const x = Math.random() * w, y = Math.random() * h
        const { k, t: edge } = avoidT(x, y)
        if (Math.random() * max > weight(x, y) * k) continue
        const z = 0.2 + Math.random() * 0.8 // depth: 1 = nearest
        const speed = 8 + 12 * z // px/s along the orbit
        const rx = 14 + 36 * z, ry = rx * (0.3 + Math.random() * 0.3)
        stars.push({
          ax: x, ay: y, rx, ry, om: (speed / ((rx + ry) / 2)) * (Math.random() < 0.5 ? 1 : -1), th: Math.random() * Math.PI * 2,
          dx: 0, dy: 0, vx: 0, vy: 0,
          z, s: (Math.random() < 0.82 ? 1 : 1.6) * (0.75 + z * 0.35),
          a: (0.35 + Math.random() * 0.55) * (0.5 + 0.5 * edge),
          ph: Math.random() * Math.PI * 2, sp: 0.4 + Math.random() * 1.2, b: 1,
          lime: Math.random() < 0.2, cx: x, cy: y,
        })
      }
      cols = Math.ceil((w + 2 * CELL) / CELL); rows = Math.ceil((h + 2 * CELL) / CELL)
      head = new Int32Array(cols * rows); next = new Int32Array(stars.length); near = new Uint8Array(stars.length)
    }

    const draw = (t: number, dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const r = host.getBoundingClientRect()
      px += (tpx - px) * 0.06; py += (tpy - py) * 0.06
      const sy = fine && !reduced ? Math.max(-1, Math.min(1, (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight)) : 0
      const moving = !reduced && dt > 0

      // 1) base positions: orbit + the current along the diagonal; bucket them into the grid
      head.fill(-1)
      for (let i = 0; i < stars.length; i++) {
        const p = stars[i]
        let x = p.ax, y = p.ay
        if (!reduced) {
          const a = p.th + p.om * t
          const ox = Math.cos(a) * p.rx, oy = Math.sin(a) * p.ry
          const wave = Math.sin((p.ax * DIR.x + p.ay * DIR.y) * 0.009 - t * 1.1) * (6 + 10 * p.z)
          x += ox * DIR.x + (oy + wave) * PERP.x
          y += ox * DIR.y + (oy + wave) * PERP.y
        }
        p.cx = x; p.cy = y
        const c = Math.floor((x + CELL) / CELL), rw = Math.floor((y + CELL) / CELL)
        if (c >= 0 && c < cols && rw >= 0 && rw < rows) { const k = rw * cols + c; next[i] = head[k]; head[k] = i }
      }

      // 2) the cursor reaches only the points in the 3x3 cells around it
      const mx = cur ? cur.x - r.left : -1e4, my = cur ? cur.y - r.top : -1e4
      const hits: number[] = []
      if (moving && cur && mx > -RADIUS && mx < w + RADIUS && my > -RADIUS && my < h + RADIUS) {
        const c0 = Math.floor((mx + CELL) / CELL), r0 = Math.floor((my + CELL) / CELL)
        for (let rr = r0 - 1; rr <= r0 + 1; rr++) for (let cc = c0 - 1; cc <= c0 + 1; cc++) {
          if (cc < 0 || cc >= cols || rr < 0 || rr >= rows) continue
          for (let i = head[rr * cols + cc]; i !== -1; i = next[i]) { near[i] = 1; hits.push(i) }
        }
      }

      for (const pass of [false, true]) {
        ctx.fillStyle = pass ? LIME : '#fff'
        for (let i = 0; i < stars.length; i++) {
          const p = stars[i]
          if (p.lime !== pass) continue
          if (moving) {
            let fx = 0, fy = 0, bt = 1
            if (near[i]) {
              const ux = p.cx + p.dx - mx, uy = p.cy + p.dy - my
              const d = Math.hypot(ux, uy) || 1
              const f = push(d) * (0.6 + 0.4 * p.z)
              fx = (ux / d) * f; fy = (uy / d) * f
              if (d < RADIUS) bt = 1 + 0.5 * (1 - d / RADIUS)
            }
            if (fx || fy || Math.abs(p.dx) + Math.abs(p.dy) + Math.abs(p.vx) + Math.abs(p.vy) > 0.02) springStep(p, fx, fy, dt)
            p.b += (bt - p.b) * Math.min(1, dt * 8)
          }
          const tw = reduced ? 0.65 : 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph))
          const ox = Math.max(-PARALLAX, Math.min(PARALLAX, px * 0.7 * PARALLAX * p.z))
          const oy = Math.max(-PARALLAX, Math.min(PARALLAX, (py * 0.4 + sy * 0.6) * PARALLAX * p.z))
          ctx.globalAlpha = Math.min(1, p.a * tw * p.b)
          ctx.fillRect(p.cx + p.dx + ox, p.cy + p.dy + oy, p.s, p.s)
        }
      }
      for (const i of hits) near[i] = 0
      ctx.globalAlpha = 1
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 0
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
      draw(performance.now() / 1000, 0)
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

    // Mouse moves drive the push and (desktop) the parallax; a touch or swipe pushes briefly.
    // All listeners are passive, so scrolling is never held up.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      cur = { x: e.clientX, y: e.clientY }
      tpx = (e.clientX / window.innerWidth) * 2 - 1
      tpy = (e.clientY / window.innerHeight) * 2 - 1
    }
    const onLeave = () => { cur = null }
    const onTouch = (e: TouchEvent) => {
      const tt = e.touches[0]
      if (!tt) return
      cur = { x: tt.clientX, y: tt.clientY }
      clearTimeout(touchTimer)
      touchTimer = setTimeout(onLeave, 450)
    }
    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true })
      document.documentElement.addEventListener('pointerleave', onLeave)
      window.addEventListener('touchstart', onTouch, { passive: true })
      window.addEventListener('touchmove', onTouch, { passive: true })
    }
    document.addEventListener('visibilitychange', sync)
    const onLoad = () => setTimeout(start, 0)
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad, { once: true })

    return () => {
      io.disconnect(); ro.disconnect(); clearTimeout(resizeTimer); clearTimeout(touchTimer)
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('touchstart', onTouch)
      window.removeEventListener('touchmove', onTouch)
      window.removeEventListener('load', onLoad)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [variant, avoidTop])

  return (
    <canvas ref={ref} aria-hidden="true"
      className="nb-stardust pointer-events-none absolute inset-0 z-0 h-full w-full opacity-0 transition-opacity duration-[1200ms] data-[on='1']:opacity-100" />
  )
}
