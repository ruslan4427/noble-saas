#!/usr/bin/env node
// Spec 003 · stage 0 spike harness. LOCAL ONLY: not imported by the app, not deployed.
// Usage (from this folder):
//   node spike.mjs dry                 build cut cards + prompts for cases.json, no API calls, no key needed
//   node spike.mjs faces [N]           make N synthetic portraits (people who don't exist) → photos/synthetic/
//   node spike.mjs run [caseId...]     run cases through Gemini → out/<run>/ + report.html
// Key: GEMINI_API_KEY from ../../../.env.local (git-ignored). Never printed.
// Data rules: only synthetic faces or Ruslan's own photo. No real clients. photos/ and out/ are git-ignored.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')
const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const API_REVISION = '2026-05-20'                      // from the AI Studio docs, checked 2026-12-25
const IMAGE_MODEL = process.env.SPIKE_IMAGE_MODEL || 'gemini-nano-banana-3'
const TEXT_MODEL = process.env.SPIKE_TEXT_MODEL || 'gemini-3.1-flash-lite'
const PRICE_PER_IMAGE = Number(process.env.SPIKE_PRICE_PER_IMAGE || 0.0336) // 1K output, paid tier, 2026-12-25
const MAX_CALLS = Number(process.env.SPIKE_MAX_CALLS || 40)                  // hard stop per run (cost guard)
const GROWTH_IN_PER_MONTH = 0.5                                              // common figure, to confirm (research.md §4)

const GUARD_MM = { '#0': 'no guard', '#1': '3 mm (1/8")', '#2': '6 mm (1/4")', '#3': '10 mm (3/8")', '#4': '13 mm (1/2")',
  '#5': '16 mm (5/8")', '#6': '19 mm (3/4")', '#7': '22 mm (7/8")', '#8': '25 mm (1")' }

// ── cut card → prompt (prompt.md §b, §c) ──────────────────────────────────────────────
export function achievable(card, answers) {
  const current = Number(answers.current_top_in ?? 0)
  const top = Math.min(card.target_top_in, Math.max(current, 0.1))
  if (current >= card.min_top_in) return { ok: true, top_in: top, weeks: 0 }
  const weeks = Math.ceil(((card.min_top_in - current) / GROWTH_IN_PER_MONTH) * 4.3)
  return { ok: false, top_in: Math.max(current, 0.1), weeks }
}

function g(guard) { return guard ? `${guard} (${GUARD_MM[guard] ?? guard})` : '' }

export function sidesText(s) {
  if (!s) return 'blend naturally'
  const to = s.to === 'skin' ? 'skin' : g(s.to)
  if (s.type === 'fade') return `${s.height ?? 'mid'} ${s.to === 'skin' ? 'skin ' : ''}fade, from a ${g(s.from_guard)} down to ${to}`
  if (s.type === 'taper') return `${s.height ?? 'low'} taper at the sideburns and nape, from a ${g(s.from_guard)} down to ${to}`
  if (s.type === 'scissor') return `scissor-over-comb sides, soft and natural, about the length of a ${g(s.from_guard)}`
  return `clipper cut, ${g(s.from_guard)} on the sides${s.to ? ` tapering to ${to} at the neckline` : ''}`
}

const NEGATIVE = `Do not: change facial features or face shape; smooth or retouch skin; make the person younger,
older, thinner or more muscular; change skin tone, ethnicity or eye colour; add makeup, beauty
filter, glow or bokeh; add or remove glasses, piercings, tattoos or facial hair (unless the beard
line above says so); add hair density or lower the hairline; change the background, clothing,
pose or crop; add text, logos, watermarks or extra people; produce a cartoon, illustration or
studio-model look.`

export function cleanNote(text) {
  if (!text) return ''
  let t = String(text).replace(/[\u0000-\u001f]/g, ' ').replace(/https?:\/\/\S+/g, '').trim().slice(0, 200)
  const blocked = /\b(nude|naked|sex|kill|blood|younger|older|thinner|skin|face|eyes|lips|nose|makeup)\b/i
  if (blocked.test(t)) return ''
  return t.replace(/"/g, "'")
}

export function buildImagePrompt({ card, answers, note, withReference }) {
  const a = achievable(card, answers)
  const beardLine = answers.beard === 'trim' ? '- Beard: short neat trim, clean cheek and neck lines.'
    : answers.beard === 'lineup' ? '- Beard: keep the length, sharp line-up on cheeks and neck.' : ''
  const constraints = []
  if (answers.density === 'thin' || (answers.constraints || []).includes('thinning'))
    constraints.push('- Keep the hairline and hair density exactly as in the photo.')
  const ref = withReference ? `Image 1 is the client. Image 2 is a HAIRCUT REFERENCE ONLY.
Use image 2 ONLY for the haircut shape and length. Do NOT copy any face, skin, age, beard, expression,
clothing or background from image 2. The person must remain exactly the person in image 1.
${a.ok ? '' : 'The client\'s hair is shorter than in the reference: show the closest version possible with the current length.'}
` : ''
  const lines = [
    ref + `Edit this photo. Change ONLY the hairstyle${beardLine ? ' and the beard' : ''}. This is a realistic barbershop preview.`,
    '',
    `Haircut: ${card.name}${a.ok ? '' : ' (closest version possible with the current length)'}.`,
    `- Top: about ${a.top_in} inches long, ${card.finish}.`,
    `- Sides and back: ${sidesText(card.sides)}.`,
    `- Neckline: ${card.back}.${card.lineup ? ' Sharp natural line-up at the front hairline.' : ''}`,
    card.part && card.part !== 'none' ? `- Part: ${card.part}.` : '',
    card.sideburns ? `- Sideburns: ${card.sideburns}.` : '',
    `- Hair texture: keep the person's own ${answers.texture} ${answers.density} hair. Do not change curl pattern or colour.`,
    beardLine,
    ...constraints,
    note ? `Client note (hair only): "${note}"` : '',
    '',
    `Keep exactly the same: face, facial features, expression, age, skin tone and texture, ethnicity,
eye colour, ears, glasses, clothing, background, lighting, camera angle, framing and image size.
Photorealistic, like a phone photo taken right after the haircut. Natural hair, real strands,
believable for this person's hair type and density.`,
    '',
    NEGATIVE,
  ]
  return { prompt: lines.filter((l) => l !== '').join('\n').replace(/\n(?=Keep exactly|Do not:)/g, '\n\n'), achievable: a }
}

export function cutCardText(card, answers, a) {
  const s = card.sides || {}
  const sides = s.type === 'fade' ? `${s.height} ${s.to === 'skin' ? 'skin ' : ''}fade · ${s.from_guard} (${GUARD_MM[s.from_guard] ?? ''}) → ${s.to}`
    : s.type === 'taper' ? `${s.height} taper · ${s.from_guard} → ${s.to}` : s.type === 'scissor' ? 'scissor-over-comb sides' : `clipper ${s.from_guard}`
  return [
    `${card.name}`,
    `${sides} · ${a.top_in}" on top, ${card.finish}`,
    `${card.back} neckline · ${card.lineup ? 'line-up' : 'no line-up'} · sideburns: ${card.sideburns} · beard: ${answers.beard ?? 'keep'}`,
    `Client says: ${answers.texture} · ${answers.density} · now ~${answers.current_top_in}" on top · ${answers.styling_min} min styling`,
    a.ok ? '' : `Not achievable today: grow about ${a.weeks} weeks for the full look.`,
    'Check in person: cowlicks/crown, hairline, density. Guard sizes vary by clipper.',
  ].filter(Boolean).join('\n')
}

// ── interpreter (paths A/B, prompt.md §b2) ────────────────────────────────────────────
const CARD_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' }, top_in: { type: 'number' }, min_top_in: { type: 'number' },
    sides: { type: 'object', properties: {
      type: { type: 'string', enum: ['taper', 'fade', 'scissor', 'clipper'] },
      height: { type: 'string', enum: ['low', 'mid', 'high', 'none'] },
      from_guard: { type: 'string' }, to: { type: 'string' } }, required: ['type'] },
    back: { type: 'string', enum: ['tapered', 'block', 'rounded'] },
    fringe: { type: 'string', enum: ['forward', 'up', 'side', 'none'] },
    part: { type: 'string', enum: ['left', 'right', 'middle', 'none'] },
    sideburns: { type: 'string', enum: ['short', 'mid-ear', 'long', 'faded'] },
    lineup: { type: 'boolean' }, finish: { type: 'string' },
    notes: { type: 'string' }, confidence: { type: 'number' },
  },
  required: ['name', 'top_in', 'min_top_in', 'sides', 'back', 'finish', 'confidence'],
}

const INTERPRETER = `You convert a client's haircut wish into a barber's cut card (JSON, schema given).
Use US barber terms. Guards: #1=3mm(1/8"), #2=6mm(1/4"), #3≈10mm(3/8"), #4=13mm(1/2") … #8=25mm(1").
Describe HAIR ONLY: length on top in inches, sides/back, fade or taper and height, neckline, fringe,
part, sideburns, texture/finish. Never describe or mention a face, skin, age, ethnicity,
body or identity. Never identify anyone in an image, and never output a person's name.
If the text names a person, describe the haircut in barber terms only if it is a widely known style;
otherwise return confidence < 0.5 and ask for a reference photo in "notes".
Vibes: "classic" → side part or taper with scissor-over-comb; "1930s" → short tapered sides, longer
slicked or side-parted top, clean neckline; "clean" → low taper or mid fade, short top.
min_top_in = the shortest top length at which this cut still works.
If the wish is unclear or not about hair, return confidence < 0.5 and a one-line question in "notes".`

// ── Gemini calls ──────────────────────────────────────────────────────────────────────
function loadKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY
  const f = path.join(ROOT, '.env.local')
  if (!fs.existsSync(f)) return null
  const m = fs.readFileSync(f, 'utf8').match(/^GEMINI_API_KEY=(.+)$/m)
  return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : null
}

let calls = 0
async function interact(body) {
  if (++calls > MAX_CALLS) throw new Error(`SPIKE_MAX_CALLS=${MAX_CALLS} reached, stopping (cost guard)`)
  const key = loadKey()
  if (!key) throw new Error('GEMINI_API_KEY not found (see specs/003-ai-hairstyle/gemini-key.md)')
  const t0 = Date.now()
  const res = await fetch(API, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': API_REVISION }, body: JSON.stringify(body) })
  const ms = Date.now() - t0
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json).slice(0, 300)}`)
  return { json, ms }
}

function outputs(json, type) {
  const out = []
  for (const step of json.steps || []) if (step.type === 'model_output') for (const c of step.content || []) if (c.type === type) out.push(c)
  return out
}

const img = (p) => ({ type: 'image', mime_type: p.endsWith('.png') ? 'image/png' : 'image/jpeg', data: fs.readFileSync(path.resolve(HERE, p)).toString('base64') })

async function interpret({ text, references }) {
  const input = [{ type: 'text', text: `${INTERPRETER}\n\nClient wish: "${cleanNote(text) || '(see reference image)'}"` }]
  for (const r of references || []) input.push(img(r))
  const { json, ms } = await interact({ model: TEXT_MODEL, input, response_format: { type: 'text', mime_type: 'application/json', schema: CARD_SCHEMA } })
  const raw = json.output_text ?? outputs(json, 'text').map((c) => c.text).join('')
  const card = JSON.parse(raw)
  card.textures = []; card.id = 'interpreted'
  if (card.sides?.height === 'none') card.sides.height = null
  card.target_top_in = card.top_in
  card.notes = String(card.notes || '').replace(/\b[A-Z][a-z]+ [A-Z][a-z]+\b/g, '[name removed]')  // no names in the card
  return { card, ms }
}

async function generate({ photo, prompt, references }) {
  const input = [{ type: 'text', text: prompt }, img(photo), ...(references || []).map(img)]
  const { json, ms } = await interact({ model: IMAGE_MODEL, input, response_format: { type: 'image', mime_type: 'image/jpeg' } })
  const im = outputs(json, 'image')[0]
  if (!im) throw new Error('no image in response: ' + JSON.stringify(json).slice(0, 300))
  return { data: Buffer.from(im.data, 'base64'), ms }
}

// ── commands ──────────────────────────────────────────────────────────────────────────
const cards = JSON.parse(fs.readFileSync(path.join(HERE, 'cards.json'), 'utf8'))
function loadCases() {
  const f = fs.existsSync(path.join(HERE, 'cases.json')) ? 'cases.json' : 'cases.example.json'
  return JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8')).cases
}

async function dry() {
  for (const c of loadCases()) {
    console.log(`\n══ ${c.id} · path ${c.path}`)
    if (c.path === 'C') {
      const card = cards.find((x) => x.id === c.card)
      const { prompt, achievable: a } = buildImagePrompt({ card, answers: c.answers, note: cleanNote(c.text) })
      console.log(prompt); console.log('\n── cut card\n' + cutCardText(card, c.answers, a))
    } else {
      console.log(`(interpreter call on ${c.path === 'A' ? 'reference image(s)' : `text: "${cleanNote(c.text)}"`} → cut card JSON → same template${c.path === 'A' ? ' + reference rules' : ''})`)
    }
  }
}

async function faces(n = 6) {
  const dir = path.join(HERE, 'photos/synthetic'); fs.mkdirSync(dir, { recursive: true })
  const people = ['man in his 20s with straight dark hair', 'man in his 30s with thick curly hair', 'man in his 40s with fine wavy hair and slight temple recession',
    'man in his 20s with short coily afro-textured hair', 'man in his 30s with straight red hair and a short beard', 'man in his 50s with grey wavy hair']
  for (let i = 0; i < n; i++) {
    const who = people[i % people.length]
    const { json } = await interact({ model: IMAGE_MODEL, input: [{ type: 'text', text: `A photorealistic front-facing phone selfie of a fictional ${who}, a person who does not exist, neutral background, even daylight, hair fully visible, no hat, no sunglasses. Not a celebrity, not a look-alike of any real person.` }], response_format: { type: 'image', mime_type: 'image/jpeg' } })
    const im = outputs(json, 'image')[0]
    if (im) { const f = path.join(dir, `face-${String(i + 1).padStart(2, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(im.data, 'base64')); console.log('saved', path.relative(HERE, f)) }
  }
}

async function run(ids) {
  const runDir = path.join(HERE, 'out', new Date().toISOString().replace(/[:.]/g, '-')); fs.mkdirSync(runDir, { recursive: true })
  const rows = []
  for (const c of loadCases().filter((x) => !ids.length || ids.includes(x.id))) {
    const row = { id: c.id, path: c.path }
    try {
      let card, interpMs = 0
      if (c.path === 'C') card = cards.find((x) => x.id === c.card)
      else ({ card, ms: interpMs } = await interpret({ text: c.text, references: c.path === 'A' ? c.references : [] }))
      if (card.confidence !== undefined && card.confidence < 0.5) { Object.assign(row, { status: 'ask-back', notes: card.notes }); rows.push(row); continue }
      const { prompt, achievable: a } = buildImagePrompt({ card, answers: c.answers, note: c.path === 'C' ? cleanNote(c.text) : '', withReference: c.path === 'A' })
      const { data, ms } = await generate({ photo: c.photo, prompt, references: c.path === 'A' ? c.references.slice(0, 1) : [] })
      fs.writeFileSync(path.join(runDir, `${c.id}.jpg`), data)
      Object.assign(row, { status: 'ok', interp_ms: interpMs, gen_ms: ms, est_cost: PRICE_PER_IMAGE, achievable: a, card: cutCardText(card, c.answers, a), prompt, photo: c.photo })
    } catch (e) { Object.assign(row, { status: 'error', error: String(e.message || e) }) }
    rows.push(row); console.log(row.id, row.status, row.gen_ms ?? '', row.error ?? '')
  }
  fs.writeFileSync(path.join(runDir, 'results.json'), JSON.stringify(rows, null, 2))
  const esc = (s) => String(s ?? '').replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))
  const html = `<!doctype html><meta charset=utf-8><title>spike 003</title><style>body{font:14px system-ui;margin:24px}td{vertical-align:top;padding:8px;border-top:1px solid #ddd}img{width:260px}pre{white-space:pre-wrap;max-width:420px}</style>
<p>Score each row: same person? (y/n) · hair matches the card (1–5) · drift: skin tone / age / features (y/n) · reference face leaked? (A only, y/n)</p><table>` +
    rows.map((r) => `<tr><td><b>${esc(r.id)}</b> · ${esc(r.path)}<br>${esc(r.status)}<br>${r.gen_ms ? `${r.gen_ms} ms` : ''}</td><td>${r.photo ? `<img src="../../${esc(r.photo)}">` : ''}</td><td>${r.status === 'ok' ? `<img src="${esc(r.id)}.jpg">` : esc(r.error || r.notes)}</td><td><pre>${esc(r.card)}</pre></td></tr>`).join('') + '</table>'
  fs.writeFileSync(path.join(runDir, 'report.html'), html)
  const ok = rows.filter((r) => r.status === 'ok')
  const p = (q) => { const v = ok.map((r) => r.gen_ms).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(q * v.length))] : '-' }
  console.log(`\n${ok.length}/${rows.length} ok · p50 ${p(0.5)} ms · p95 ${p(0.95)} ms · est. cost $${(ok.length * PRICE_PER_IMAGE).toFixed(2)} · report: ${path.relative(HERE, runDir)}/report.html`)
}

const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'dry') await dry()
else if (cmd === 'faces') await faces(Number(args[0] || 6))
else if (cmd === 'run') await run(args)
else console.log('usage: node spike.mjs dry | faces [N] | run [caseId...]')
