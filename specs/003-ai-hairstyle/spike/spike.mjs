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
// Paid-tier price per 1K output image, from aistudio.google.com/docs/pricing on 2026-12-25.
const PRICES = { 'gemini-nano-banana-3': 0.0336, 'gemini-nano-banana-2.1': 0.0336, 'gemini-3.1-flash-lite-image': 0.0336,
  'gemini-3.1-flash-image': 0.067, 'gemini-3-pro-image': 0.134 }
const PRICE_PER_IMAGE = Number(process.env.SPIKE_PRICE_PER_IMAGE || PRICES[IMAGE_MODEL] || 0.134)
// Per 1M tokens: [input, image output, text+thinking output], same page/date.
const RATES = { 'gemini-nano-banana-3': [1.5, 30, 7.5], 'gemini-nano-banana-2.1': [1.5, 30, 7.5], 'gemini-3.1-flash-lite-image': [0.25, 30, 1.5],
  'gemini-3.1-flash-image': [0.5, 60, 3], 'gemini-3-pro-image': [2, 120, 12], 'gemini-3.1-flash-lite': [0.25, 0, 1.5] }
const BUDGET_USD = Number(process.env.SPIKE_BUDGET_USD || 5)                 // stage-0 total, across all runs (out/ledger.json)
const LEDGER = path.join(HERE, 'out', 'ledger.json')
function ledger() { try { return JSON.parse(fs.readFileSync(LEDGER, 'utf8')) } catch { return { usd: 0, calls: 0 } } }
export function costOf(model, usage = {}) {
  const r = RATES[model] || [2, 120, 12]
  const img = (usage.output_tokens_by_modality || []).filter((m) => m.modality === 'image').reduce((a, m) => a + m.tokens, 0)
  const textOut = (usage.total_output_tokens || 0) - img + (usage.total_thought_tokens || 0)
  return ((usage.total_input_tokens || 0) * r[0] + img * r[1] + textOut * r[2]) / 1e6
}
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
Guards: write from_guard and to as "#0"…"#8" or "skin"; from_guard is the LONGER length (higher on the head),
"to" the shorter one at the bottom.
The client's current hair is given. A relative wish ("a bit shorter at the back", "same on top") is clear:
apply it to the current length and keep confidence >= 0.7. A wish for MORE length than the client has now is
also clear, NEVER a question: return the wished cut with confidence >= 0.7 and min_top_in = the length it
really needs (e.g. shoulder length ≈ 10). The app compares it with the current length, explains the wait and
shows the closest version possible today.
Do not ask about layering, finish or other details the barber decides in the chair.
Use confidence < 0.5 ONLY if the wish is not about hair, or names a person whose haircut is not a widely known style.`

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
  const led = ledger()
  if (led.usd >= BUDGET_USD) throw new Error(`stage budget $${BUDGET_USD} reached ($${led.usd.toFixed(2)} spent), stopping`)
  const key = loadKey()
  if (!key) throw new Error('GEMINI_API_KEY not found (see specs/003-ai-hairstyle/gemini-key.md)')
  const t0 = Date.now()
  const res = await fetch(API, { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': API_REVISION }, body: JSON.stringify(body) })
  const ms = Date.now() - t0
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json).slice(0, 300)}`)
  const usd = costOf(body.model, json.usage)
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true })
  fs.writeFileSync(LEDGER, JSON.stringify({ usd: led.usd + usd, calls: led.calls + 1 }))
  return { json, ms, usd }
}

function outputs(json, type) {
  const out = []
  for (const step of json.steps || []) if (step.type === 'model_output') for (const c of step.content || []) if (c.type === type) out.push(c)
  return out
}

const img = (p) => ({ type: 'image', mime_type: p.endsWith('.png') ? 'image/png' : 'image/jpeg', data: fs.readFileSync(path.resolve(HERE, p)).toString('base64') })

async function interpret({ text, references, answers }) {
  const now = answers ? `Client's hair now: ${answers.texture}, ${answers.density}, about ${answers.current_top_in} inches on top.\n` : ''
  const input = [{ type: 'text', text: `${INTERPRETER}\n\n${now}Client wish: "${cleanNote(text) || '(see reference image)'}"` }]
  for (const r of references || []) input.push(img(r))
  const { json, ms, usd } = await interact({ model: TEXT_MODEL, input, response_format: { type: 'text', mime_type: 'application/json', schema: CARD_SCHEMA } })
  const raw = json.output_text ?? outputs(json, 'text').map((c) => c.text).join('')
  const card = JSON.parse(raw)
  card.textures = []; card.id = 'interpreted'
  if (card.sides?.height === 'none') card.sides.height = null
  card.target_top_in = card.top_in
  card.notes = String(card.notes || '').replace(/\b[A-Z][a-z]+ [A-Z][a-z]+\b/g, '[name removed]')  // no names in the card
  return { card, ms, usd }
}

async function generate({ photo, prompt, references }) {
  const input = [{ type: 'text', text: prompt }, img(photo), ...(references || []).map(img)]
  const { json, ms, usd } = await interact({ model: IMAGE_MODEL, input, response_format: { type: 'image', mime_type: 'image/jpeg' } })
  const im = outputs(json, 'image')[0]
  if (!im) throw new Error('no image in response: ' + JSON.stringify(json).slice(0, 300))
  return { data: Buffer.from(im.data, 'base64'), ms, usd }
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
  const people = [
    'man in his 20s, light olive skin, straight dark brown hair about 2.5 inches on top',
    'man in his 30s, deep brown skin, short coily afro-textured hair about 1 inch, short beard',
    'man in his 40s, fair skin with freckles, fine wavy light-brown hair, slight temple recession',
    'man in his 20s, medium brown skin, thick curly black hair about 3 inches on top',
    'man in his 30s, East Asian, straight thick black hair about 3 inches on top',
    'man in his 50s, tan skin, grey wavy hair about 2 inches on top, grey stubble']
  for (let i = 0; i < n; i++) {
    const who = people[i % people.length]
    if (fs.existsSync(path.join(dir, `face-${String(i + 1).padStart(2, '0')}.jpg`))) continue
    const { json } = await interact({ model: IMAGE_MODEL, input: [{ type: 'text', text: `A photorealistic front-facing phone selfie of a fictional ${who}, a person who does not exist, neutral background, even daylight, hair fully visible, no hat, no sunglasses. Not a celebrity, not a look-alike of any real person.` }], response_format: { type: 'image', mime_type: 'image/jpeg' } })
    const im = outputs(json, 'image')[0]
    if (im) { const f = path.join(dir, `face-${String(i + 1).padStart(2, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(im.data, 'base64')); console.log('saved', path.relative(HERE, f)) }
  }
}

async function refs() {
  // Haircut references for path A: a DIFFERENT fictional person, so we can see if their face leaks.
  const dir = path.join(HERE, 'photos/references'); fs.mkdirSync(dir, { recursive: true })
  const looks = ['a fictional man with a classic 1930s style: short tapered sides, longer side-parted slicked top, clean neckline; a person who does not exist',
    'a fictional man with a high skin fade and a textured curly top about 2 inches; a person who does not exist']
  for (let i = 0; i < looks.length; i++) {
    const { json } = await interact({ model: IMAGE_MODEL, input: [{ type: 'text', text: `A photorealistic three-quarter phone photo in a barbershop of ${looks[i]}. Hair fully visible. Not a celebrity, not a look-alike of any real person.` }], response_format: { type: 'image', mime_type: 'image/jpeg' } })
    const im = outputs(json, 'image')[0]
    if (im) { const f = path.join(dir, `ref-${String(i + 1).padStart(2, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(im.data, 'base64')); console.log('saved', path.relative(HERE, f)) }
  }
}

async function art(ids) {
  // Path C card illustrations: fictional people, one per card → photos/cards/<id>.jpg (convert to WebP separately).
  const dir = path.join(HERE, 'photos/cards'); fs.mkdirSync(dir, { recursive: true })
  const all = JSON.parse(fs.readFileSync(path.join(HERE, 'card-art.json'), 'utf8'))
  const list = [...all.cards, ...(all.styles || [])].filter((c) => !ids.length || ids.includes(c.id))
  for (const c of list) {
    const f = path.join(dir, `${c.id}.jpg`)
    if (fs.existsSync(f)) continue
    const text = `A photorealistic portrait photo of a fictional ${c.who}, a person who does not exist. Not a celebrity, not a look-alike of any real person.
Haircut: ${c.hair}. The haircut is fresh and clearly visible, including the sides.
${c.view === 'side' ? 'Head and shoulders in a clean side profile (looking left), so the whole side and the fade line are clearly visible, neutral warm-grey studio background,' : 'Head and shoulders, three-quarter view turned slightly to the side so the sides of the haircut show, neutral warm-grey studio background,'}
soft even light, plain dark t-shirt, relaxed neutral expression. Vertical 3:4. No text, no logos, no watermark, no barbershop props.`
    try {
      const { json, usd } = await interact({ model: IMAGE_MODEL, input: [{ type: 'text', text }], response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '3:4', image_size: '1K' } })
      const im = outputs(json, 'image')[0]
      if (im) { fs.writeFileSync(f, Buffer.from(im.data, 'base64')); console.log('saved', c.id, `$${usd.toFixed(3)}`) } else console.log('no image', c.id)
    } catch (e) { console.log('error', c.id, String(e.message || e).slice(0, 200)) }
  }
}

export const SIDE_PROMPT = `Image 1 is the client's original photo. Image 2 is the SAME client after the new haircut, front view.
Create a photorealistic side profile view (the client's left side, head turned 90 degrees) of exactly this
person with exactly the haircut from image 2: same length on top, same fade or taper height, same
neckline, same sideburns, same hair colour and texture. Show the side of the head, the ear and the back
of the neck clearly, so a barber can see the fade and the neckline.
Keep exactly the same person: face shape, nose, skin tone and texture, age, ethnicity, facial hair,
clothing and the same lighting as image 2. Plain background similar to the original. Head and shoulders.
Do not: change identity, make the person younger or older, smooth skin, add makeup, glasses, earrings,
tattoos, text, logos or other people; do not change the haircut from image 2.`

async function side(pairs) {
  // pairs: "<origPhoto>=<frontResult>" ... → out/side-<time>/  (stage 0 A2 test: side view from one front photo)
  const dir = path.join(HERE, 'out', 'side-' + new Date().toISOString().replace(/[:.]/g, '-')); fs.mkdirSync(dir, { recursive: true })
  const rows = []
  for (const [i, pair] of pairs.entries()) {
    const [orig, front] = pair.split('=')
    try {
      const t0 = Date.now()
      const { json, usd } = await interact({ model: IMAGE_MODEL, input: [{ type: 'text', text: SIDE_PROMPT }, img(orig), img(front)], response_format: { type: 'image', mime_type: 'image/jpeg' } })
      const im = outputs(json, 'image')[0]
      if (!im) throw new Error('no image')
      fs.writeFileSync(path.join(dir, `side-${i + 1}.jpg`), Buffer.from(im.data, 'base64'))
      rows.push({ i: i + 1, orig, front, ms: Date.now() - t0, usd }); console.log('side', i + 1, Date.now() - t0, 'ms', `$${usd.toFixed(3)}`)
    } catch (e) { console.log('side', i + 1, 'error', String(e.message || e).slice(0, 200)) }
  }
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(rows, null, 2))
}

async function run(ids) {
  const runDir = path.join(HERE, 'out', new Date().toISOString().replace(/[:.]/g, '-') + '-' + IMAGE_MODEL); fs.mkdirSync(runDir, { recursive: true })
  const rows = []
  for (const c of loadCases().filter((x) => !ids.length || ids.includes(x.id))) {
    const row = { id: c.id, path: c.path }
    try {
      let card, interpMs = 0, interpUsd = 0
      if (c.path === 'C') card = cards.find((x) => x.id === c.card)
      else ({ card, ms: interpMs, usd: interpUsd } = await interpret({ text: c.text, references: c.path === 'A' ? c.references : [], answers: c.answers }))
      if (card.confidence !== undefined && card.confidence < 0.5) { Object.assign(row, { status: 'ask-back', notes: card.notes }); rows.push(row); continue }
      const { prompt, achievable: a } = buildImagePrompt({ card, answers: c.answers, note: c.path === 'C' ? cleanNote(c.text) : '', withReference: c.path === 'A' })
      const { data, ms, usd } = await generate({ photo: c.photo, prompt, references: c.path === 'A' ? c.references.slice(0, 1) : [] })
      fs.writeFileSync(path.join(runDir, `${c.id}.jpg`), data)
      Object.assign(row, { status: 'ok', model: IMAGE_MODEL, interp_ms: interpMs, gen_ms: ms, est_cost: PRICE_PER_IMAGE, usd: usd + interpUsd, achievable: a, card: cutCardText(card, c.answers, a), prompt, photo: c.photo })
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
  console.log(`\n${ok.length}/${rows.length} ok · p50 ${p(0.5)} ms · p95 ${p(0.95)} ms · actual $${ok.reduce((a, r) => a + r.usd, 0).toFixed(3)} (list $${(ok.length * PRICE_PER_IMAGE).toFixed(2)}) · report: ${path.relative(HERE, runDir)}/report.html`)
}

const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'dry') await dry()
else if (cmd === 'faces') await faces(Number(args[0] || 6))
else if (cmd === 'refs') await refs()
else if (cmd === 'art') await art(args)
else if (cmd === 'side') await side(args)
else if (cmd === 'run') await run(args)
else console.log('usage: node spike.mjs dry | faces [N] | run [caseId...]')
