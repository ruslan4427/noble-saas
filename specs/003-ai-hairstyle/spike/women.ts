// Spec 003 · addendum-women §4 smoke test. LOCAL ONLY (not imported by the app, not deployed).
// Synthetic women who don't exist → the REAL app code (GeminiProvider.analyzeHair/generate/compareHair,
// buildImagePrompt, postCheckFails), same loop as the generate route: 1 try + 1 stricter retry if the post-check fails.
// Also makes the women's card and vibe illustrations (women-art.json) → public/ai-looks/women/*.webp (via cwebp).
// Build + run (from the repo root):
//   npx esbuild specs/003-ai-hairstyle/spike/women.ts --bundle --platform=node --format=esm \
//     --tsconfig=tsconfig.json --outfile=specs/003-ai-hairstyle/spike/out/women.mjs
//   node specs/003-ai-hairstyle/spike/out/women.mjs art | faces | run
// Key from .env.local (never printed). Costs go to out/ledger.json; stops at SPIKE_BUDGET_USD.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { GeminiProvider } from '@/lib/ai-looks/providers/gemini'
import { buildImagePrompt } from '@/lib/ai-looks/prompts'
import { postCheckFails, type HairCompare } from '@/lib/ai-looks/hair-analysis'
import { cardById } from '@/lib/ai-looks/cards'
import { fullCheck } from '@/lib/ai-looks/check'
import type { HairAnswers } from '@/lib/ai-looks/types'

const HERE = path.resolve('specs/003-ai-hairstyle/spike')
const LEDGER = path.join(HERE, 'out', 'ledger.json')
const OUT = path.join(HERE, 'out', 'women')
const FACES = path.join(HERE, 'photos', 'women')
const ART_JPG = path.join(HERE, 'photos', 'women-art')
const PUBLIC = path.resolve('public/ai-looks/women')
const BUDGET = Number(process.env.SPIKE_BUDGET_USD || 10)
const RATES: Record<string, [number, number, number]> = { 'gemini-nano-banana-3': [1.5, 30, 7.5], 'gemini-3.1-flash-lite': [0.25, 0, 1.5] }
const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'

type Usage = { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number; output_tokens_by_modality?: { modality: string; tokens: number }[] }
const ledger = (): { usd: number; calls: number } => { try { return JSON.parse(fs.readFileSync(LEDGER, 'utf8')) } catch { return { usd: 0, calls: 0 } } }
function cost(model: string, u: Usage = {}) {
  const r = RATES[model] ?? [2, 120, 12]
  const img = (u.output_tokens_by_modality ?? []).filter((m) => m.modality === 'image').reduce((a, m) => a + m.tokens, 0)
  return ((u.total_input_tokens ?? 0) * r[0] + img * r[1] + ((u.total_output_tokens ?? 0) - img + (u.total_thought_tokens ?? 0)) * r[2]) / 1e6
}
let runUsd = 0
const realFetch = globalThis.fetch
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const led = ledger()
  if (led.usd >= BUDGET) throw new Error(`budget $${BUDGET} reached ($${led.usd.toFixed(2)})`)
  const res = await realFetch(url, init)
  const body = await res.clone().json().catch(() => ({}))
  const model = JSON.parse(String(init?.body ?? '{}')).model as string
  const usd = cost(model, body.usage)
  runUsd += usd
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true })
  fs.writeFileSync(LEDGER, JSON.stringify({ usd: led.usd + usd, calls: led.calls + 1 }))
  return res
}) as typeof fetch

function key(): string {
  const m = fs.readFileSync('.env.local', 'utf8').match(/^GEMINI_API_KEY=(.+)$/m)
  if (!m) throw new Error('GEMINI_API_KEY missing in .env.local')
  return m[1].trim().replace(/^['"]|['"]$/g, '')
}
const provider = new GeminiProvider(key())

async function image(text: string, ratio = '3:4'): Promise<Buffer> {
  const res = await fetch(API, {
    method: 'POST', headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({ model: 'gemini-nano-banana-3', input: [{ type: 'text', text }], response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: ratio, image_size: '1K' } }),
  })
  const j = await res.json() as { steps?: { type: string; content?: { type: string; data?: string }[] }[] }
  const im = (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).find((c) => c.type === 'image')
  if (!im?.data) throw new Error(`no image (HTTP ${res.status})`)
  return Buffer.from(im.data, 'base64')
}

// ── Illustrations ──────────────────────────────────────────────────────────────────────
async function art(ids: string[]) {
  const spec = JSON.parse(fs.readFileSync(path.join(HERE, 'women-art.json'), 'utf8')) as { items: { id: string; who: string; hair: string }[] }
  fs.mkdirSync(ART_JPG, { recursive: true }); fs.mkdirSync(PUBLIC, { recursive: true })
  for (const c of spec.items.filter((x) => !ids.length || ids.includes(x.id))) {
    const jpg = path.join(ART_JPG, `${c.id}.jpg`)
    if (!fs.existsSync(jpg)) {
      const text = `A photorealistic portrait photo of a fictional ${c.who}, a person who does not exist. Not a celebrity, not a look-alike of any real person.
Hairstyle: ${c.hair}. The haircut is fresh and the whole length of the hair is clearly visible.
Head and shoulders, three-quarter view turned slightly to the side, neutral warm-grey studio background, soft even light, plain dark top,
natural minimal makeup, relaxed neutral expression. Vertical 3:4. No text, no logos, no watermark, no salon props.`
      try { fs.writeFileSync(jpg, await image(text)); console.log('art', c.id) } catch (e) { console.log('art error', c.id, (e as Error).message); continue }
    }
    execFileSync('cwebp', ['-quiet', '-q', '62', '-resize', '480', '640', jpg, '-o', path.join(PUBLIC, `${c.id}.webp`)])
  }
}

// ── Test people (synthetic) and cases: 8 photos × 2 styles = 16 ─────────────────────────
const base = (texture: HairAnswers['texture'], level: number, density: HairAnswers['density'] = 'medium'): HairAnswers =>
  ({ texture, density, current_top_in: 4, styling_min: 5, catalog: 'women', length_level: level, cut_tolerance: 'big' })
const PEOPLE: Record<string, { who: string; answers: HairAnswers; cards: [string, string] }> = {
  f1: { who: 'woman in her 20s, fair skin, straight dark-brown hair in a chin-length bob', answers: base('straight', 2), cards: ['w-pixie-textured', 'w-long-layers-curtain'] },
  f2: { who: 'woman in her 30s, light olive skin, straight hair a few inches below the shoulders, brown with clearly visible honey-blonde balayage on the lengths', answers: base('straight', 5), cards: ['w-lob', 'w-one-length-long'] },
  f3: { who: 'woman in her 40s, light skin with freckles, wavy light-brown hair to the chin', answers: base('wavy', 2), cards: ['w-bixie', 'w-shag'] },
  f4: { who: 'woman in her 20s, fair skin, long wavy copper-red hair to the mid-back, hair worn down in front of the shoulders', answers: base('wavy', 6, 'thick'), cards: ['w-french-bob', 'w-fresh-ends'] },
  f5: { who: 'woman in her 30s, medium brown skin, curly dark hair to the chin', answers: base('curly', 2), cards: ['w-tapered-natural', 'w-curly-round'] },
  f6: { who: 'woman in her 50s, light tan skin, curly dark-blonde hair below the shoulders, a few grey strands', answers: base('curly', 5), cards: ['w-curly-round', 'w-long-layers-curtain'] },
  f7: { who: 'woman in her 20s, deep brown skin, very short natural coily hair about 1 inch (a short afro)', answers: base('coily', 0), cards: ['w-tapered-natural', 'w-curly-round'] },
  f8: { who: 'woman in her 40s, dark brown skin, shoulder-length natural coily hair, black', answers: base('coily', 4, 'thick'), cards: ['w-blunt-bob', 'w-curly-round'] },
}

async function face(id: string): Promise<Buffer> {
  const f = path.join(FACES, `${id}.jpg`)
  if (fs.existsSync(f)) return fs.readFileSync(f)
  fs.mkdirSync(FACES, { recursive: true })
  const buf = await image(`A photorealistic front-facing phone selfie of a fictional ${PEOPLE[id].who}, a person who does not exist. Not a celebrity.
Neutral indoor background, even daylight, head and shoulders and the whole length of the hair visible, hair down, no hat, no sunglasses. Natural look, no text.`)
  fs.writeFileSync(f, buf)
  return buf
}

const flags = (c: HairCompare) => [c.added_hair || c.zones.length ? `added:${c.zones.join(',') || 'yes'}` : '', c.hairline_lowered ? 'hairline' : '', c.beard_added ? 'beard' : '',
  c.longer ? 'LONGER' : '', c.colour_changed ? 'COLOUR' : ''].filter(Boolean).join(' ') || 'ok'

async function run(only: string[]) {
  fs.mkdirSync(OUT, { recursive: true })
  const rows: Record<string, unknown>[] = []
  for (const id of Object.keys(PEOPLE).filter((x) => !only.length || only.includes(x))) {
    const photo = await face(id)
    const before = await provider.analyzeHair(photo)
    for (const cardId of PEOPLE[id].cards) {
      const card = cardById(cardId)!
      const tag = `${id}-${cardId}`
      const row: Record<string, unknown> = { tag, tied_up: before.tied_up ?? false, usable: before.usable, attempts: [] as string[] }
      for (const strict of [false, true]) {
        const built = buildImagePrompt({ card, answers: PEOPLE[id].answers, trustedName: true, analysis: before, strict })
        row.achievable = built.achievable.ok; row.verdict = built.feasibility?.verdict
        if (built.feasibility?.verdict === 'not_feasible') { row.result = 'not_feasible'; break }
        const t0 = Date.now()
        const out = await provider.generate({ photo, references: [], prompt: built.prompt }).catch((e: Error) => { (row.attempts as string[]).push(`error ${e.message}`); return null })
        if (!out) { row.result = 'error'; break }
        const [check, after] = await Promise.all([fullCheck(provider, photo, out.image), provider.analyzeHair(out.image)])
        const bad = postCheckFails(before, after, check)
        fs.writeFileSync(path.join(OUT, `${tag}-${strict ? 2 : 1}.jpg`), out.image)
        ;(row.attempts as string[]).push(`${strict ? 2 : 1}: ${flags(check)} ${Date.now() - t0}ms`)
        if (!bad) { row.result = `shown (attempt ${strict ? 2 : 1})`; row.shown = `${tag}-${strict ? 2 : 1}.jpg`; break }
        row.result = 'rejected'
      }
      rows.push(row); console.log(tag, row.result, (row.attempts as string[]).join(' | '))
    }
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(rows, null, 2))
  const shown = rows.filter((r) => String(r.result).startsWith('shown')).length
  console.log(`\nshown ${shown}/${rows.length} · run $${runUsd.toFixed(3)} · ledger $${ledger().usd.toFixed(2)}`)
}

// Re-check saved pairs after a post-check prompt change (args: "<original>=<result>:<expected added|ok>").
async function calib(pairs: string[]) {
  let agree = 0
  for (const p of pairs) {
    const [files, expected] = p.split(':')
    const [o, r] = files.split('=').map((f) => fs.readFileSync(f))
    const [c, before, after] = await Promise.all([fullCheck(provider, o, r), provider.analyzeHair(o), provider.analyzeHair(r)])
    const got = postCheckFails(before, after, c) ? 'added' : 'ok'
    if (got === expected) agree++
    console.log(`${path.basename(files.split('=')[1])}: check=${got} (${flags(c)}) · person=${expected}`)
  }
  console.log(`agree ${agree}/${pairs.length}`)
}

const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'art') await art(args)
else if (cmd === 'faces') { for (const id of Object.keys(PEOPLE)) { await face(id); console.log('face', id) } }
else if (cmd === 'run') await run(args)
else if (cmd === 'calib') await calib(args)
else console.log('usage: node out/women.mjs art [id...] | faces | run [f1 ...]')
