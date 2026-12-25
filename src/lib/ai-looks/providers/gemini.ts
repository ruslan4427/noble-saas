// Spec 003 · GeminiProvider (PAID tier of the Gemini API only, spec decision 11).
// Skeleton: not active until AI_PROVIDER=gemini and GEMINI_API_KEY are set (later, with Ruslan's yes).
// Request shape from the AI Studio docs (Interactions API, Api-Revision 2026-05-20), checked 2026-12-25;
// verify with the spike before turning it on. Bodies with photos are never logged.
import type { ImageProvider, GenerateInput, GenerateOutput, InterpretInput } from '../provider'
import { ProviderError } from '../provider'
import type { CutCard } from '../types'
import { INTERPRETER_PROMPT, stripNames } from '../prompts'

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const API_REVISION = '2026-05-20'
const IMAGE_MODEL = 'gemini-nano-banana-3'
const TEXT_MODEL = 'gemini-3.1-flash-lite'
const TIMEOUT_MS = 90_000

type Content = { type: string; text?: string; data?: string }
type Interaction = { steps?: { type: string; content?: Content[] }[]; output_text?: string }

const img = (b: Buffer) => ({ type: 'image', mime_type: 'image/jpeg', data: b.toString('base64') })

export class GeminiProvider implements ImageProvider {
  readonly name = 'gemini' as const
  constructor(private key: string) {}

  private async call(body: unknown): Promise<Interaction> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(API, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'x-goog-api-key': this.key, 'Content-Type': 'application/json', 'Api-Revision': API_REVISION },
        body: JSON.stringify(body),
      })
      if (res.status === 400 || res.status === 422) throw new ProviderError('blocked', `gemini ${res.status}`)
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
    })
    const out = GeminiProvider.outputs(json, 'image')[0]
    if (!out?.data) throw new ProviderError('blocked', 'no image in response')
    return { image: Buffer.from(out.data, 'base64'), mime: 'image/jpeg', ms: Date.now() - t0, mock: false }
  }

  async interpret(input: InterpretInput): Promise<CutCard> {
    const json = await this.call({
      model: TEXT_MODEL,
      input: [{ type: 'text', text: `${INTERPRETER_PROMPT}\n\nClient wish: "${input.text || '(see reference image)'}"` }, ...input.references.map(img)],
      response_format: { type: 'text', mime_type: 'application/json' },
    })
    const raw = json.output_text ?? GeminiProvider.outputs(json, 'text').map((c) => c.text ?? '').join('')
    try {
      const card = JSON.parse(raw) as CutCard
      if (card.notes) card.notes = stripNames(card.notes)
      return card
    } catch { throw new ProviderError('bad_output', 'interpreter returned non-JSON') }
  }
}
