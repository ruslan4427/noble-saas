// Spec 003 · the full post-check of one result: coverage (hair-guard.md) + length and colour (addendum-women §3),
// two calls in parallel merged into one verdict for postCheckFails. Memory only.
import type { ImageProvider } from './provider'
import type { HairCompare } from './hair-analysis'

export async function fullCheck(p: Pick<ImageProvider, 'compareHair' | 'compareLengthColour'>, original: Buffer, result: Buffer, timeoutMs?: number): Promise<HairCompare> {
  const [c, lc] = await Promise.all([p.compareHair(original, result, timeoutMs), p.compareLengthColour ? p.compareLengthColour(original, result, timeoutMs) : null])
  return { ...c, longer: !!lc?.longer, colour_changed: !!lc?.colour_changed }
}
