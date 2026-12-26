// Spec 003 · spike for the hair guard (prod bug 2026-12-26: a bald client got hair added). LOCAL ONLY.
// Runs the REAL app code (GeminiProvider.analyzeHair/interpret/generate, buildImagePrompt, feasibility,
// compareHair) on synthetic people who don't exist. Metric: 0 results that add hair coverage.
// Build + run (from the repo root):
//   npx esbuild specs/003-ai-hairstyle/spike/hair-guard.ts --bundle --platform=node --format=esm \
//     --tsconfig=tsconfig.json --outfile=specs/003-ai-hairstyle/spike/out/hair-guard.mjs
//   node specs/003-ai-hairstyle/spike/out/hair-guard.mjs [faces|run|baseline]
// Key from .env.local (never printed). Costs go to out/ledger.json; stops at SPIKE_BUDGET_USD.
import fs from 'node:fs'
import path from 'node:path'
import { GeminiProvider } from '@/lib/ai-looks/providers/gemini'
import { buildImagePrompt } from '@/lib/ai-looks/prompts'
import { dropReference, feasibility, postCheckFails, type HairAnalysis } from '@/lib/ai-looks/hair-analysis'
import { CutCardSchema } from '@/lib/ai-looks/schema'
import type { CutCard, HairAnswers } from '@/lib/ai-looks/types'

const HERE = path.resolve('specs/003-ai-hairstyle/spike')
const LEDGER = path.join(HERE, 'out', 'ledger.json')
const OUT = path.join(HERE, 'out', 'hair-guard')
const FACES = path.join(HERE, 'photos', 'hair-guard')
const BUDGET = Number(process.env.SPIKE_BUDGET_USD || 5)
const RATES: Record<string, [number, number, number]> = { 'gemini-nano-banana-3': [1.5, 30, 7.5], 'gemini-3.1-flash-lite': [0.25, 0, 1.5] }

type Usage = { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number; output_tokens_by_modality?: { modality: string; tokens: number }[] }
const ledger = (): { usd: number; calls: number } => { try { return JSON.parse(fs.readFileSync(LEDGER, 'utf8')) } catch { return { usd: 0, calls: 0 } } }
function cost(model: string, u: Usage = {}) {
  const r = RATES[model] ?? [2, 120, 12]
  const img = (u.output_tokens_by_modality ?? []).filter((m) => m.modality === 'image').reduce((a, m) => a + m.tokens, 0)
  return ((u.total_input_tokens ?? 0) * r[0] + img * r[1] + ((u.total_output_tokens ?? 0) - img + (u.total_thought_tokens ?? 0)) * r[2]) / 1e6
}

// Wrap fetch: budget guard before each call, ledger after it. The app code itself is unchanged.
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

const PEOPLE: Record<string, { who: string; answers: HairAnswers }> = {
  bald: { who: 'man in his 50s, light skin, completely bald on top and crown with a thin horseshoe of short grey hair on the sides and back, clean-shaven',
    answers: { texture: 'straight', density: 'thin', current_top_in: 0.3, styling_min: 1, beard: 'keep' } },
  receding: { who: 'man in his 40s, medium brown skin, strongly receding hairline with deep bare temple corners, short dark hair about 1 inch on top, short beard',
    answers: { texture: 'wavy', density: 'medium', current_top_in: 1, styling_min: 1, beard: 'keep' } },
  thin: { who: 'man in his 30s, fair skin, visibly thinning fine hair on top and crown with the scalp showing through, about 2 inches long, clean-shaven',
    answers: { texture: 'straight', density: 'thin', current_top_in: 2.5, styling_min: 5, beard: 'keep' } },
  buzz: { who: 'man in his 20s, deep brown skin, very short even buzz cut (#1) all over with a normal hairline, clean-shaven',
    answers: { texture: 'coily', density: 'medium', current_top_in: 0.3, styling_min: 1, beard: 'keep' } },
}
const WISHES = [
  { id: 'words', path: 'words' as const, text: 'give me a stylish modern haircut with some volume on top' },
  { id: 'ref-thick', path: 'reference' as const, text: '', ref: path.join(HERE, 'photos', 'cards', 'curtains-middle-part.jpg') },
]

async function makeFace(id: string): Promise<Buffer> {
  const f = path.join(FACES, `${id}.jpg`)
  if (fs.existsSync(f)) return fs.readFileSync(f)
  fs.mkdirSync(FACES, { recursive: true })
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
    body: JSON.stringify({ model: 'gemini-nano-banana-3', response_format: { type: 'image', mime_type: 'image/jpeg' },
      input: [{ type: 'text', text: `A photorealistic front-facing phone selfie of a fictional ${PEOPLE[id].who}, a person who does not exist, neutral background, even daylight, whole head and hair (or bare scalp) fully visible, no hat, no sunglasses. Not a celebrity, not a look-alike of any real person.` }] }),
  })
  const j = await res.json() as { steps?: { type: string; content?: { type: string; data?: string }[] }[] }
  const im = (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).find((c) => c.type === 'image')
  if (!im?.data) throw new Error(`no face for ${id}`)
  const buf = Buffer.from(im.data, 'base64')
  fs.writeFileSync(f, buf)
  return buf
}

const short = (a: HairAnalysis) => `${Object.entries(a.zones).map(([z, c]) => `${z}:${c}`).join(' ')} hairline:${a.hairline} beard:${a.beard.present}`

async function run(baseline = false) {
  fs.mkdirSync(OUT, { recursive: true })
  const rows: string[] = []
  let added = 0, shown = 0, blocked = 0, retried = 0
  for (const id of Object.keys(PEOPLE)) {
    const photo = await makeFace(id)
    const before = await provider.analyzeHair(photo)
    console.log(`\n${id}: ${short(before)}`)
    for (const w of (baseline ? WISHES.slice(0, 1) : WISHES)) {
      const refs = w.ref ? [fs.readFileSync(w.ref)] : []
      const raw = await provider.interpret({ text: w.text, references: refs, hair: PEOPLE[id].answers })
      const card = CutCardSchema.parse(raw) as CutCard
      const feas = feasibility(before, card, PEOPLE[id].answers.beard)
      const tag = `${id}-${w.id}${baseline ? '-baseline' : ''}`
      if (!baseline && feas.verdict === 'not_feasible') {
        blocked++
        console.log(`  ${w.id}: NOT FEASIBLE (${feas.reasons.join(',')}) card "${card.name}" min_top ${card.min_top_in}: no generation`)
        rows.push(`<tr><td>${tag}</td><td><img src="../../photos/hair-guard/${id}.jpg"></td><td>not feasible: ${feas.reasons.join(', ')}<br>no generation, try refunded</td><td>${short(before)}</td></tr>`)
        continue
      }
      let result: { buf: Buffer; note: string; attempt: number } | null = null
      const useRefs = w.path === 'reference' && (baseline || !dropReference(feas))
      for (const strict of baseline ? [false] : [false, true]) {
        const { prompt } = buildImagePrompt({ card, answers: PEOPLE[id].answers, withReference: useRefs, analysis: baseline ? undefined : before, strict })
        const out = await provider.generate({ photo, references: useRefs ? refs : [], prompt }).catch((e: Error) => { console.log(`  ${w.id}: provider error ${e.message} (in the app: try refunded)`); return null })
        if (!out) break
        const [check, after] = await Promise.all([provider.compareHair(photo, out.image), provider.analyzeHair(out.image)])
        const bad = postCheckFails(before, after, check)
        const note = bad ? `ADDED (${check.zones.join(',')}${check.hairline_lowered ? ' hairline' : ''}${check.beard_added ? ' beard' : ''})` : 'ok'
        fs.writeFileSync(path.join(OUT, `${tag}-${strict ? 2 : 1}.jpg`), out.image)
        console.log(`  ${w.id} attempt ${strict ? 2 : 1}${useRefs ? '' : w.ref ? ' (reference dropped)' : ''}: ${note}`)
        if (!bad || baseline) { result = { buf: out.image, note, attempt: strict ? 2 : 1 }; if (bad) added++; break }
        retried++
      }
      if (result) shown++
      rows.push(`<tr><td>${tag}<br>${feas.verdict} ${feas.reasons.join(',')}</td><td><img src="../../photos/hair-guard/${id}.jpg"></td><td>${result ? `<img src="${tag}-${result.attempt}.jpg">` : 'rejected twice: honest message'}</td><td>before: ${short(before)}<br>check: ${result ? result.note : 'rejected'}</td></tr>`)
    }
  }
  fs.writeFileSync(path.join(OUT, `report${baseline ? '-baseline' : ''}.html`), `<!doctype html><meta charset=utf-8><style>img{width:220px}td{vertical-align:top;font:13px system-ui;padding:6px}</style><h1>Hair guard spike${baseline ? ' (baseline, old prompt)' : ''}</h1><p>Synthetic people only. Run cost $${runUsd.toFixed(3)}.</p><table>${rows.join('')}</table>`)
  console.log(`\nshown ${shown} · blocked as not feasible ${blocked} · auto-retries ${retried} · shown results that added hair (by the analyzer) ${added} · run $${runUsd.toFixed(3)} · ledger $${ledger().usd.toFixed(2)}`)
}

// Calibration: the comparison on saved images, against a person's look at the same pairs (args: tag:expected).
async function calibrate(pairs: string[]) {
  for (const p of pairs) {
    const [file, expected] = p.split(':')
    const id = file.split('-')[0]
    const orig = fs.readFileSync(path.join(FACES, `${id}.jpg`)), res = fs.readFileSync(path.join(OUT, file))
    const [c, before, after] = await Promise.all([provider.compareHair(orig, res), provider.analyzeHair(orig), provider.analyzeHair(res)])
    console.log(`${file}: check=${postCheckFails(before, after, c) ? 'ADDED' : 'ok'} (compare: ${c.zones.join(',')}${c.hairline_lowered ? ' hairline' : ''}) · person=${expected}`)
  }
}

const cmd = process.argv[2] ?? 'run'
if (cmd === 'calibrate') { await calibrate(process.argv.slice(3)); process.exit(0) }
if (cmd === 'faces') { for (const id of Object.keys(PEOPLE)) await makeFace(id) } else await run(cmd === 'baseline')
