// Spec 003 · addendum-women §5: usability events of the friends test. Table ai_test_events
// (specs/003-ai-hairstyle/sql/women_test_mode.sql). No photos, IPs, user agents, device ids, names or contacts:
// `run_id` is a random id for one opening of the sheet, made in the tab and never stored on the device.
import { z } from 'zod'

export const TEST_EVENTS = [
  'open', 'test_ok', 'catalog_pick', 'consent_ok', 'photo_ok', 'hair_done', 'path_pick', 'style_pick',
  'generate_start', 'generate_done', 'like', 'dislike', 'try_again', 'side_view', 'save', 'attach', 'feedback', 'close',
] as const
export type TestEvent = (typeof TEST_EVENTS)[number]
export const TEST_OUTCOMES = ['shown', 'not_feasible', 'rejected', 'error', 'timeout', 'limit'] as const

const ms = z.number().int().min(0).max(3_600_000)
export const TestEventSchema = z.object({
  slug: z.string().min(1).max(80),
  run_id: z.string().uuid(),
  wave: z.string().regex(/^[a-z0-9-]{1,20}$/).optional(),
  event: z.enum(TEST_EVENTS),
  catalog: z.enum(['men', 'women']).optional(),
  path: z.enum(['reference', 'words', 'examples']).optional(),
  card_id: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  at_step: z.string().regex(/^[a-z_]{1,20}$/).optional(),
  ms_in_step: ms.optional(),
  ms_since_open: ms.optional(),
  outcome: z.enum(TEST_OUTCOMES).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  unclear: z.string().max(300).optional(),
  device: z.enum(['phone', 'tablet', 'desktop']).optional(),
  lang: z.enum(['en', 'es']).optional(),
})
export type TestEventInput = z.infer<typeof TestEventSchema>

/** Free text without contacts: emails, phone numbers, links and control characters are removed. */
export function cleanUnclear(text: string | undefined): string | null {
  if (!text) return null
  const t = text
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '[link]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\+?\d[\d\s().-]{5,}\d/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  return t || null
}

/** Row for ai_test_events: only allow-listed fields. */
export function testEventRow(e: TestEventInput) {
  return {
    run_id: e.run_id, wave: e.wave ?? null, slug: e.slug.toLowerCase(), event: e.event, catalog: e.catalog ?? null, path: e.path ?? null,
    card_id: e.card_id ?? null, at_step: e.at_step ?? null, ms_in_step: e.ms_in_step ?? null, ms_since_open: e.ms_since_open ?? null,
    outcome: e.outcome ?? null, rating: e.rating ?? null, unclear: e.event === 'feedback' ? cleanUnclear(e.unclear) : null,
    device: e.device ?? null, lang: e.lang ?? null,
  }
}
