#!/usr/bin/env node
// Spec 008 (b) · release feed for marketing (read by ~/noble-saas-growth / noble-growth).
// THE CONTRACT: releases/YYYY-MM-DD-<slug>.md with YAML frontmatter. Do not change fields without agreeing it with
// the noble-growth agent (specs/008-marketing-sync/spec.md §B). releases/schema.json is generated from RELEASE below.
//   node scripts/releases.mjs            validate every card + check schema.json is current (CI)
//   node scripts/releases.mjs --write    regenerate releases/schema.json
//   node scripts/releases.mjs --json     print all cards as one JSON array (for the factory)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'
import { z } from 'zod'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.join(ROOT, 'releases')
const SCHEMA_FILE = path.join(DIR, 'schema.json')
const FILE_RE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/
const APP = 'https://www.noblelink.app'

const english = (max) => z.string().min(3).max(max).regex(/^[\x20-\x7E\u2013\u2014\u2019\u201C\u201D\u2026]+$/, 'English / plain ASCII text only')

export const RELEASE = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).describe('Same as <slug> in the file name; used as utm_campaign'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Release date YYYY-MM-DD, same as the file name'),
  status: z.enum(['live', 'beta', 'soon']).describe('live = anyone can use it in production; beta = testers only; soon = not shipped'),
  audience: z.enum(['owner', 'barber', 'client']).describe('Who the post talks to (main audience)'),
  title: english(60),
  one_liner: english(120).describe('One sentence, English, <= 120 characters'),
  facts: z.array(english(240)).min(1).max(12).describe('Exact claims checked against the code; the factory may only state these'),
  forbidden_claims: z.array(english(240)).min(1).describe('Things the factory must NOT say or imply'),
  screenshots: z.array(z.string().regex(/^[\w./-]+\.(png|jpe?g|webp)$/)).describe('Repo-relative image paths; each must exist'),
  demo_url: z.string().regex(/^\/[\w\-./]*$/).nullable().describe('Path on www.noblelink.app to show in a video, or null'),
  cta_url: z.string().url().describe('Full URL with utm_source=instagram&utm_medium=social&utm_campaign=<id>'),
  // Optional (agreed with noble-growth 2026-12-31, their spec 007 §B3). Old cards without them stay valid.
  screenshots_shows: z.array(english(200)).optional().describe('Optional. One caption per screenshot, same order and length as screenshots: what the image shows'),
  marketing_hook: english(80).optional().describe('Optional. Suggested opening line for a post, English, <= 80 characters; must not go beyond facts'),
  not_before: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Optional. Do not post about this release before this date (YYYY-MM-DD, US Eastern)'),
}).strict()

function parseCard(file) {
  const raw = fs.readFileSync(path.join(DIR, file), 'utf8')
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!m) throw new Error('no YAML frontmatter (--- … ---)')
  const data = yaml.load(m[1], { schema: yaml.JSON_SCHEMA }) // JSON_SCHEMA: dates stay strings
  return { data, body: m[2].trim() }
}

export function checkCard(file) {
  const errors = []
  const fm = FILE_RE.exec(file)
  if (!fm) return { errors: ['file name must be YYYY-MM-DD-<slug>.md'] }
  let parsed
  try { parsed = parseCard(file) } catch (e) { return { errors: [String(e.message || e)] } }
  const r = RELEASE.safeParse(parsed.data)
  if (!r.success) return { errors: r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) }
  const c = r.data
  if (c.date !== fm[1]) errors.push(`date ${c.date} differs from file name ${fm[1]}`)
  if (c.id !== fm[2]) errors.push(`id ${c.id} differs from file name slug ${fm[2]}`)
  const u = new URL(c.cta_url)
  if (u.origin !== APP) errors.push(`cta_url must start with ${APP}`)
  const want = { utm_source: 'instagram', utm_medium: 'social', utm_campaign: c.id }
  for (const [k, v] of Object.entries(want)) if (u.searchParams.get(k) !== v) errors.push(`cta_url ${k} must be "${v}"`)
  for (const s of c.screenshots) if (!fs.existsSync(path.join(ROOT, s))) errors.push(`screenshot missing: ${s}`)
  if (c.screenshots_shows && c.screenshots_shows.length !== c.screenshots.length) errors.push(`screenshots_shows has ${c.screenshots_shows.length} item(s), screenshots has ${c.screenshots.length}: same length and order`)
  if (c.not_before && Number.isNaN(Date.parse(c.not_before))) errors.push(`not_before ${c.not_before} is not a real date`)
  if (!parsed.body) errors.push('body (short description) is empty')
  const warnings = c.status === 'live' && c.screenshots.length === 0 ? ['live card without screenshots (run scripts/capture-marketing.mjs)'] : []
  return { errors, warnings, card: { ...c, body: parsed.body, file: `releases/${file}` } }
}

const cardFiles = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md').sort()
const schemaText = () => JSON.stringify({ $id: `${APP}/releases/schema.json`, title: 'Noble release card (frontmatter)', ...z.toJSONSchema(RELEASE) }, null, 2) + '\n'

function main() {
  const args = process.argv.slice(2)
  if (args.includes('--write')) { fs.writeFileSync(SCHEMA_FILE, schemaText()); console.log('wrote releases/schema.json'); return }
  const results = cardFiles().map((f) => ({ f, ...checkCard(f) }))
  if (args.includes('--json')) { console.log(JSON.stringify(results.filter((r) => r.card).map((r) => r.card), null, 2)); return }
  let bad = 0
  for (const r of results) {
    if (r.errors.length) { bad++; console.error(`✗ ${r.f}\n  - ${r.errors.join('\n  - ')}`) } else console.log(`✓ ${r.f}${r.warnings?.length ? `  (warning: ${r.warnings.join('; ')})` : ''}`)
  }
  const ids = results.map((r) => r.card?.id).filter(Boolean)
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
  if (dup.length) { bad++; console.error(`✗ duplicate ids: ${dup.join(', ')}`) }
  if (!fs.existsSync(SCHEMA_FILE) || fs.readFileSync(SCHEMA_FILE, 'utf8') !== schemaText()) {
    bad++; console.error('✗ releases/schema.json is out of date: run node scripts/releases.mjs --write')
  }
  if (bad) process.exit(1)
  console.log(`${results.length} release card(s) OK`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
