#!/usr/bin/env node
// Spec 008 (c) · brand tokens for the marketing factory (noble-growth), generated from the app's own source.
// Source of truth stays src/app/globals.css (--nb-*, radii) and src/components/Logo.tsx (logo geometry).
// Never edit brand/ by hand.
//   node scripts/brand-tokens.mjs           write brand/tokens.json + brand/logo/*.svg
//   node scripts/brand-tokens.mjs --check   fail if brand/ is out of date (CI)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CSS = fs.readFileSync(path.join(ROOT, 'src/app/globals.css'), 'utf8')
const LOGO = fs.readFileSync(path.join(ROOT, 'src/components/Logo.tsx'), 'utf8')

/** Declarations of the first block whose selector matches exactly. */
function block(selector) {
  const re = new RegExp('(^|\\n)' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')
  const m = re.exec(CSS)
  if (!m) throw new Error(`block not found: ${selector}`)
  const out = {}
  for (const d of m[2].replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const i = d.indexOf(':')
    if (i < 0) continue
    const k = d.slice(0, i).trim(); const v = d.slice(i + 1).trim()
    if (k.startsWith('--')) out[k] = v
  }
  return out
}

// The primitive :root block is the one right after the "Noble design system tokens" comment.
const prim = (() => {
  const at = CSS.indexOf('Noble design system tokens')
  const sub = CSS.slice(at)
  const m = /:root\s*\{([^}]*)\}/.exec(sub)
  const out = {}
  for (const d of m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const i = d.indexOf(':'); if (i < 0) continue
    const k = d.slice(0, i).trim(); if (k.startsWith('--')) out[k] = d.slice(i + 1).trim()
  }
  return out
})()
const light = block(':root, [data-theme="light"]')
const dark = block('[data-theme="dark"]')
const theme = block('@theme inline')

function resolve(v, scope, depth = 0) {
  if (depth > 10) return v
  return v.replace(/var\((--[\w-]+)\)/g, (_, name) => (scope[name] !== undefined ? resolve(scope[name], scope, depth + 1) : `var(${name})`))
}
const strip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/^--nb-/, ''), v]))
const resolved = (o) => strip(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, resolve(v, { ...prim, ...o })])))

const radii = Object.fromEntries(Object.entries(theme).filter(([k]) => k.startsWith('--radius-')).map(([k, v]) => [k.replace('--radius-', ''), v]))

// Logo: geometry and paths copied from Logo.tsx (which copies the design-system artifact).
const grab = (name) => { const m = new RegExp(`const ${name}(?:: \\w+)? = ([^\\n]+)`).exec(LOGO); if (!m) throw new Error(`Logo.tsx: ${name}`); return m[1] }
const geo = (name) => Function(`return (${grab(name)})`)()
const str = (name) => JSON.parse(grab(name).replace(/^'/, '"').replace(/'$/, '"'))
const P = resolved(prim)
// lockup viewBox from Logo.tsx, so a new wordmark width flows into brand/ without a second edit
const LOCKUP_VB = (/const viewBox = isLockup \? '([^']+)'/.exec(LOGO) || [])[1]
if (!LOCKUP_VB) throw new Error('Logo.tsx: lockup viewBox')
const TONES = {
  dark: { line: P['paper'], slot: P['signal-400'], sub: P['fog-400'], bg: P['night-950'] },
  light: { line: P['slate-950'], slot: P['olive-700'], sub: P['slate-600'], bg: P['cloud-100'] },
}
const sign = (g, line, slot) => `<defs><mask id="m" maskUnits="userSpaceOnUse" x="-20" y="-20" width="136" height="136"><rect x="-20" y="-20" width="136" height="136" fill="#fff"/><rect x="${g.hole.x}" y="${g.hole.y}" width="${g.hole.width}" height="${g.hole.height}" rx="${g.hole.rx}" fill="#000"/></mask></defs><rect x="${g.slot.x}" y="${g.slot.y}" width="${g.slot.width}" height="${g.slot.height}" rx="${g.slot.rx}" fill="${slot}" mask="url(#m)"/><rect x="${g.link.x}" y="${g.link.y}" width="${g.link.width}" height="${g.link.height}" rx="${g.link.rx}" fill="none" stroke="${line}" stroke-width="${g.stroke}"/>`
function logos() {
  const out = {}
  for (const [tone, c] of Object.entries(TONES)) {
    out[`noble-mark-${tone}.svg`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="noblelink">${sign(geo('MARK'), c.line, c.slot)}</svg>\n`
    out[`noble-mark-small-${tone}.svg`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="noblelink">${sign(geo('SMALL'), c.line, c.slot)}</svg>\n`
    out[`noble-lockup-${tone}.svg`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOCKUP_VB}" role="img" aria-label="noblelink">${sign(geo('LOCKUP'), c.line, c.slot)}<path d="${str('WORD')}" fill="${c.line}"/></svg>\n`
    out[`noble-lockup-booking-${tone}.svg`] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOCKUP_VB}" role="img" aria-label="noblelink Booking">${sign(geo('LOCKUP'), c.line, c.slot)}<path d="${str('WORD_ABOVE_BOOKING')}" fill="${c.line}"/><path d="${str('BOOKING')}" fill="${c.sub}"/></svg>\n`
  }
  return out
}

const L = logos()
const tokens = {
  $comment: 'GENERATED by scripts/brand-tokens.mjs from src/app/globals.css and src/components/Logo.tsx. Do not edit. Spec 008 (c).',
  version: 1,
  fonts: { sans: 'Geist', mono: 'Geist Mono', numbers: 'tabular-nums', source: 'next/font/google (Geist, Geist_Mono)' },
  color: { primitive: P, light: resolved(light), dark: resolved(dark) },
  radius: radii,
  rules: [
    'Light theme by default; landing and pricing are dark.',
    'Lime (signal-400) only on dark surfaces and for small marks; never as a fill on light grounds.',
    'On light grounds the accent is graphite (slate-950), accent text is olive-700.',
    'No gold, no cream, no serif: that was the old brand.',
  ],
  logo: Object.fromEntries(Object.keys(L).map((f) => [f.replace(/\.svg$/, ''), `brand/logo/${f}`])),
}
const files = { 'brand/tokens.json': JSON.stringify(tokens, null, 2) + '\n', ...Object.fromEntries(Object.entries(L).map(([f, s]) => [`brand/logo/${f}`, s])) }

if (process.argv.includes('--check')) {
  const stale = Object.entries(files).filter(([f, s]) => !fs.existsSync(path.join(ROOT, f)) || fs.readFileSync(path.join(ROOT, f), 'utf8') !== s)
  if (stale.length) { console.error(`✗ brand/ is out of date (${stale.map(([f]) => f).join(', ')}): run node scripts/brand-tokens.mjs`); process.exit(1) }
  console.log('✓ brand/ is up to date')
} else {
  fs.mkdirSync(path.join(ROOT, 'brand/logo'), { recursive: true })
  for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(ROOT, f), s)
  console.log(`wrote ${Object.keys(files).length} files in brand/`)
}
