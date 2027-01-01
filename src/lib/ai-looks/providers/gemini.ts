// Spec 003 · GeminiProvider (PAID tier of the Gemini API only, spec decision 11).
// Skeleton: not active until AI_PROVIDER=gemini and GEMINI_API_KEY are set (later, with Ruslan's yes).
// Request shape from the AI Studio docs (Interactions API, Api-Revision 2026-05-20), checked 2026-12-25;
// verify with the spike before turning it on. Bodies with photos are never logged.
import type { ImageProvider, GenerateInput, GenerateOutput, InterpretInput } from '../provider'
import { ProviderError } from '../provider'
import type { CutCard } from '../types'
import { INTERPRETER_PROMPT, INTERPRETER_PROMPT_WOMEN, WOMEN_CARD_JSON_SCHEMA, hairNowLine, stripNames, womenCardFromInterp } from '../prompts'
import { HAIR_ANALYSIS_PROMPT, HAIR_COMPARE_JSON_SCHEMA, HAIR_COMPARE_PROMPT, HAIR_JSON_SCHEMA, HairAnalysisSchema, HairCompareSchema, LENGTH_COLOUR_JSON_SCHEMA, LENGTH_COLOUR_PROMPT, LengthColourSchema, type HairAnalysis, type HairCompare, type LengthColour } from '../hair-analysis'

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const API_REVISION = '2026-05-20'
const IMAGE_MODEL = 'gemini-nano-banana-3'
const TEXT_MODEL = 'gemini-3.1-flash-lite'
// Path A runs interpret + generate in one request: 15 s + 38 s stays below the route's maxDuration (60 s),
// so a slow call ends as a refunded try, not a cut-off function. Stage 0: generate p50 ≈ 9 s, max 19 s.
const IMAGE_TIMEOUT_MS = 38_000
const TEXT_TIMEOUT_MS = 15_000
export const ANALYSIS_TIMEOUT_MS = 10_000

/** JSON schema for the interpreter output, so the reply parses into CutCardSchema (same as the stage 0 spike). */
const GUARDS = ['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8']
export const CARD_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' }, top_in: { type: 'number' }, min_top_in: { type: 'number' },
    sides: { type: 'object', properties: {
      type: { type: 'string', enum: ['taper', 'fade', 'scissor', 'clipper'] },
      height: { type: 'string', enum: ['low', 'mid', 'high'] },
      from_guard: { type: 'string', enum: GUARDS }, to: { type: 'string', enum: [...GUARDS, 'skin'] } }, required: ['type'] },
    back: { type: 'string', enum: ['tapered', 'block', 'rounded'] },
    fringe: { type: 'string', enum: ['forward', 'up', 'side', 'none'] },
    part: { type: 'string', enum: ['left', 'right', 'middle', 'none'] },
    sideburns: { type: 'string', enum: ['short', 'mid-ear', 'long', 'faded'] },
    lineup: { type: 'boolean' }, finish: { type: 'string' }, notes: { type: 'string' }, confidence: { type: 'number' },
  },
  required: ['name', 'top_in', 'min_top_in', 'sides', 'back', 'finish', 'confidence'],
}

type Content = { type: string; text?: string; data?: string }
type Interaction = { steps?: { type: string; content?: Content[] }[]; output_text?: string }

const img = (b: Buffer) => ({ type: 'image', mime_type: 'image/jpeg', data: b.toString('base64') })

export class GeminiProvider implements ImageProvider {
  readonly name = 'gemini' as const
  constructor(private key: string) {}

  private async call(body: unknown, timeoutMs: number): Promise<Interaction> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(API, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'x-goog-api-key': this.key, 'Content-Type': 'application/json', 'Api-Revision': API_REVISION },
        body: JSON.stringify(body),
      })
      if (res.status === 400 || res.status === 422) throw new ProviderError('blocked', `gemini ${res.status}`)
      // 402 = prepaid credits used up (seen 2026-12-26): a Noble billing problem, not the client's photo.
      if (res.status === 402) throw new ProviderError('billing', 'gemini 402')
      if (!res.ok) throw new ProviderError('unavailable', `gemini ${res.status}`)
      return (await res.json()) as Interaction
    } catch (e) {
      if (e instanceof ProviderError) throw e
      throw new ProviderError((e as Error).name === 'AbortError' ? 'timeout' : 'unavailable')
    } finally { clearTimeout(timer) }
  }

  private static outputs(json: Interaction, type: string): Content[] {
    return (json.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => (s.content ?? []).filter((c) => c.type === type))
  }

  async generate(input: GenerateInput): Promise<GenerateOutput> {
    const t0 = Date.now()
    const json = await this.call({
      model: IMAGE_MODEL,
      input: [{ type: 'text', text: input.prompt }, img(input.photo), ...input.references.slice(0, 1).map(img)],
      response_format: { type: 'image', mime_type: 'image/jpeg' },
    }, Math.min(input.timeoutMs ?? IMAGE_TIMEOUT_MS, IMAGE_TIMEOUT_MS))
    const out = GeminiProvider.outputs(json, 'image')[0]
    if (!out?.data) throw new ProviderError('blocked', 'no image in response')
    return { image: Buffer.from(out.data, 'base64'), mime: 'image/jpeg', ms: Date.now() - t0, mock: false }
  }

  private async structured<T>(text: string, images: Buffer[], schema: unknown, check: { safeParse(v: unknown): { success: true; data: T } | { success: false } }, timeoutMs: number): Promise<T> {
    const json = await this.call({
      model: TEXT_MODEL,
      input: [{ type: 'text', text }, ...images.map(img)],
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }, Math.min(timeoutMs, ANALYSIS_TIMEOUT_MS))
    const raw = json.output_text ?? GeminiProvider.outputs(json, 'text').map((c) => c.text ?? '').join('')
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch { throw new ProviderError('bad_output', 'non-JSON') }
    const r = check.safeParse(parsed)
    if (!r.success) throw new ProviderError('bad_output', 'does not match the schema')
    return r.data
  }

  analyzeHair(photo: Buffer, timeoutMs = ANALYSIS_TIMEOUT_MS): Promise<HairAnalysis> {
    return this.structured(HAIR_ANALYSIS_PROMPT, [photo], HAIR_JSON_SCHEMA, HairAnalysisSchema, timeoutMs)
  }

  compareHair(original: Buffer, result: Buffer, timeoutMs = ANALYSIS_TIMEOUT_MS): Promise<HairCompare> {
    return this.structured(HAIR_COMPARE_PROMPT, [original, result], HAIR_COMPARE_JSON_SCHEMA, HairCompareSchema, timeoutMs)
  }

  compareLengthColour(original: Buffer, result: Buffer, timeoutMs = ANALYSIS_TIMEOUT_MS): Promise<LengthColour> {
    return this.structured(LENGTH_COLOUR_PROMPT, [original, result], LENGTH_COLOUR_JSON_SCHEMA, LengthColourSchema, timeoutMs)
  }

  async interpret(input: InterpretInput): Promise<CutCard> {
    const women = input.hair?.catalog === 'women'
    const json = await this.call({
      model: TEXT_MODEL,
      input: [{ type: 'text', text: `${women ? INTERPRETER_PROMPT_WOMEN : INTERPRETER_PROMPT}\n\n${hairNowLine(input.hair)}Client wish: "${input.text || '(see reference image)'}"` }, ...input.references.map(img)],
      response_format: { type: 'text', mime_type: 'application/json', schema: women ? WOMEN_CARD_JSON_SCHEMA : CARD_JSON_SCHEMA },
    }, TEXT_TIMEOUT_MS)
    const raw = json.output_text ?? GeminiProvider.outputs(json, 'text').map((c) => c.text ?? '').join('')
    try {
      if (women) return womenCardFromInterp(JSON.parse(raw) as Record<string, unknown>)
      const card = JSON.parse(raw) as CutCard
      if (card.notes) card.notes = stripNames(card.notes)
      return card
    } catch { throw new ProviderError('bad_output', 'interpreter returned non-JSON') }
  }
}
