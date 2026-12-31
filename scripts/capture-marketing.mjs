#!/usr/bin/env node
// Spec 008 (d) · clean screenshots (and optional videos) of public Noble pages for the marketing factory.
// PUBLIC pages only, GET only: landing, pricing, the demo salon page and its booking steps up to the time step.
// It never submits a form, never signs in, never uploads a photo, so it creates no bookings and no data.
// Default salon: noble-demo ("Oakline Barbers · DEMO SHOP", production demo salon created 2026-12-30): invented name,
// phone (555-01xx), address, demo barbers and services, no clients. No client names, phones or emails anywhere.
//
// Playwright is not an app dependency. One-off setup (outside the repo, no lockfile change):
//   mkdir -p /tmp/pw && npm i --prefix /tmp/pw playwright && npx --prefix /tmp/pw playwright install chromium
// Run:
//   PLAYWRIGHT_PATH=/tmp/pw/node_modules/playwright node scripts/capture-marketing.mjs \
//     [--base http://localhost:3000] [--salon noble-demo] [--out releases/media/_capture] [--video]
// Stills use prefers-reduced-motion, so the landing phone is always on its "Booked" frame; --video keeps the motion.
// Then pick the good frames, move them to releases/media/<release-id>/ and list them in the card's screenshots[].
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def }
const BASE = arg('base', 'http://localhost:3000').replace(/\/$/, '')
const SALON = arg('salon', 'noble-demo')
const FAKE_CONTACTS = SALON === 'noble-demo' // its phone and address are invented, so nothing to mask
const OUT = path.resolve(ROOT, arg('out', 'releases/media/_capture'))
const VIDEO = process.argv.includes('--video')
if (!/^[a-z0-9-]+$/.test(SALON)) throw new Error('bad --salon')

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')

const VIEWPORTS = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 } }

// Each shot: a name, a path, and optional steps (clicks by visible text) before the picture.
const SHOTS = [
  { name: 'landing', path: '/', vp: ['phone', 'desktop'] },
  { name: 'pricing', path: '/pricing', vp: ['phone', 'desktop'] },
  { name: 'salon-hero', path: `/salon/${SALON}`, vp: ['phone', 'desktop'] },
  { name: 'salon-service', path: `/salon/${SALON}`, vp: ['phone'], steps: [/Book online/i] },
  { name: 'salon-staff-or-time', path: `/salon/${SALON}`, vp: ['phone'], steps: [/Book online/i, 'first-service'] },
  { name: 'salon-ai-entry', path: `/salon/${SALON}`, vp: ['phone'], scrollTo: /AI|haircut|preview/i },
]

async function run() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch()
  const report = []
  for (const shot of SHOTS) for (const vp of shot.vp) {
    const ctx = await browser.newContext({ ...VIEWPORTS[vp], colorScheme: 'light', locale: 'en-US', reducedMotion: VIDEO ? 'no-preference' : 'reduce', ...(VIDEO ? { recordVideo: { dir: OUT, size: VIEWPORTS[vp].viewport } } : {}) })
    // Block analytics/tracking so screenshots never send events (and never count as visits).
    await ctx.route(/(_vercel\/insights|_vercel\/speed-insights|sentry|google-analytics|googletagmanager)/, (r) => r.abort())
    const page = await ctx.newPage()
    // Hard stop on anything that would write: no POST/PUT/PATCH/DELETE leaves the browser.
    await page.route('**/*', (r) => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()))
    const file = path.join(OUT, `${shot.name}-${vp}.png`)
    try {
      await page.goto(BASE + shot.path, { waitUntil: 'networkidle', timeout: 45_000 })
      for (const step of shot.steps ?? []) {
        if (step === 'first-service') await page.locator('button:has-text("$")').first().click({ timeout: 10_000 })
        else await page.getByRole('button', { name: step }).first().click({ timeout: 10_000 })
        await page.waitForTimeout(800)
      }
      if (shot.scrollTo) await page.getByText(shot.scrollTo).first().scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => {})
      await page.waitForTimeout(500)
      // Any other salon (e.g. the test salon chop-chop) may show real contacts: phone and street address are masked.
      const mask = FAKE_CONTACTS ? [] : [page.locator('a[href^="tel:"]'), page.getByText(/\d+\s.*\b(ave|avenue|st|street|rd|road|blvd|apt|suite)\b/i)]
      await page.screenshot({ path: file, fullPage: false, mask, maskColor: '#e3e5e8' })
      report.push(`✓ ${path.relative(ROOT, file)}`)
    } catch (e) {
      report.push(`✗ ${shot.name}-${vp}: ${String(e.message || e).split('\n')[0]}`)
    } finally {
      await ctx.close()
    }
  }
  await browser.close()
  console.log(report.join('\n'))
}
run()
