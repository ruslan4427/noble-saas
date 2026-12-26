// Spec 003 · image provider interface. The app talks only to this; the vendor is one file.
import type { CutCard, HairAnswers } from './types'
import { MockProvider } from './providers/mock'
import { GeminiProvider } from './providers/gemini'

export interface GenerateInput {
  /** Client's own photo, JPEG, ≤1024px. Kept in memory only, never stored or logged. */
  photo: Buffer
  /** Haircut references (path A), JPEG. Memory only. */
  references: Buffer[]
  prompt: string
}
export interface GenerateOutput { image: Buffer; mime: 'image/jpeg' | 'image/png'; ms: number; mock: boolean }

export interface InterpretInput {
  text: string
  references: Buffer[]
  /** The client's hair now (from the hair step), so relative and longer-than-now wishes are clear. */
  hair?: Pick<HairAnswers, 'texture' | 'density' | 'current_top_in'>
}

export interface ImageProvider {
  readonly name: 'mock' | 'gemini'
  generate(input: GenerateInput): Promise<GenerateOutput>
  /** Wish (words and/or reference hair) → cut card JSON. Never receives the client's own photo. */
  interpret(input: InterpretInput): Promise<CutCard>
}

export class ProviderError extends Error {
  constructor(public code: 'blocked' | 'timeout' | 'unavailable' | 'bad_output', message?: string) { super(message ?? code) }
}

type Env = Record<string, string | undefined>

/** Mock by default. Gemini only when AI_PROVIDER=gemini AND GEMINI_API_KEY is set (later, with Ruslan's yes). */
export function getProvider(env: Env = process.env): ImageProvider {
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) return new GeminiProvider(env.GEMINI_API_KEY)
  return new MockProvider(Number(env.AI_MOCK_DELAY_MS ?? 1500))
}
