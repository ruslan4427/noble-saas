// Spec 003 · limits, versions and the feature gate. Server and client safe (no secrets here).
import type { OrgAiFields } from './types'

export const AI_LIMITS = {
  /** Tries per client (decision 5): said up front, counter shown. */
  triesPerClient: 3,
  /** Per device cookie / IP per day, so a new session does not reset the 3 tries. */
  triesPerDevicePerDay: 3,
  /** Generations per salon per calendar month (P2). */
  perSalonPerMonth: 150,
  /** Global Noble budget per month in USD, overridable by AI_MONTHLY_BUDGET_USD (P2). */
  globalMonthlyBudgetUsd: 50,
  /** Cost of one generation in USD, kept on the safe side. Stage 0 measured $0.038–0.058 with nano-banana-3
   *  (list $0.0336 per 1K image, plus input and thinking tokens, plus the interpreter on paths A/B). */
  estCostPerImageUsd: 0.06,
  sessionTtlMinutes: 120,
  draftTtlHours: 24,
  keepAfterVisitDays: 30,
  maxPhotoBytes: 1_500_000,
  maxReferences: 3,
  maxNoteChars: 200,
} as const

/** Bump when the client consent text changes (privacy.md §Consent text). */
export const AI_CONSENT_VERSION = '2026-12-26.2' // consent names the hair check of the photo (hair-guard fix)
/** Bump when the owner terms change (specs/003-ai-hairstyle/terms-owner.md). */
import { AI_OWNER_TERMS_VERSION } from '@shared/ai-terms' // spec 007: one value for the web and the business app
export { AI_OWNER_TERMS_VERSION }

type Env = Record<string, string | undefined>

/** Kill switch: the feature exists only when AI_LOOKS_ENABLED is exactly "true". Default OFF. */
export function aiFeatureOn(env: Env = process.env): boolean {
  return env.AI_LOOKS_ENABLED === 'true'
}

/** Test salons with no per-client, per-device/IP or salon monthly limits (AI_UNLIMITED_SLUGS="chop-chop,…").
 *  The global Noble budget and the kill switch still apply. */
export function unlimitedSalon(slug: string | null | undefined, env: Env = process.env): boolean {
  if (!slug) return false
  return (env.AI_UNLIMITED_SLUGS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(slug.toLowerCase())
}
/** Friends test (addendum-women §5): AI_TEST_SLUGS="noble-demo" and AI_TEST_UNTIL="2027-01-10" (inclusive, UTC).
 *  Both must be set; after the date the salon is a normal salon again. Limits below replace the normal ones. */
export const AI_TEST_LIMITS = {
  /** Front tries per device per 24 h (sessions are cleaned up after 24 h) + 1 side view per session as usual. */
  triesPerDevice: 5,
  /** Friends may share one Wi-Fi. */
  triesPerIpPerDay: 15,
  /** All images of the test salon this month (cost / estCostPerImageUsd), then "test limit reached". */
  images: 100,
} as const

export function testSalon(slug: string | null | undefined, env: Env = process.env, now = new Date()): boolean {
  if (!slug) return false
  const until = (env.AI_TEST_UNTIL ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return false
  const end = Date.parse(`${until}T23:59:59Z`)
  if (!Number.isFinite(end) || now.getTime() > end) return false
  return (env.AI_TEST_SLUGS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(slug.toLowerCase())
}

/** What the UI and the session report as tries left in test mode. */
export const UNLIMITED_TRIES = 99

export function globalBudgetUsd(env: Env = process.env): number {
  const v = Number(env.AI_MONTHLY_BUDGET_USD)
  return Number.isFinite(v) && v >= 0 ? v : AI_LIMITS.globalMonthlyBudgetUsd
}

/** The salon has turned the consultant on AND accepted the current owner terms. */
export function orgAiOn(org: Partial<OrgAiFields> | null | undefined): boolean {
  return !!org?.ai_looks_enabled && !!org.ai_terms_accepted_at && org.ai_terms_version === AI_OWNER_TERMS_VERSION
}

/** Subscription states that may use the feature: any active plan, incl. trial (decision 10). */
export function subscriptionAllows(sub: { sub_status?: string | null; trial_ends_at?: string | null }, now = new Date()): boolean {
  if (sub.sub_status === 'active') return true
  // Same rule as src/middleware.ts: trial running, or canceled but still inside the paid period.
  if (sub.sub_status === 'trialing' || sub.sub_status === 'canceled') return !!sub.trial_ends_at && new Date(sub.trial_ends_at) > now
  return false
}
