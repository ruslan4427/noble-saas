import { describe, it, expect, vi, beforeEach } from 'vitest'
import { unlimitedSalon } from './config'

// Supabase mock for capsLeft/availability: this month's usage and one salon row.
const db = vi.hoisted(() => ({ usage: [] as { org_id: string; generations: number; cost_cents: number }[], org: {} as Record<string, unknown> }))
vi.mock('@/lib/supabase-server', () => {
  const q = (table: string) => {
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: () => b, eq: () => (table === 'ai_usage' ? Promise.resolve({ data: db.usage, error: null }) : b),
      maybeSingle: async () => ({ data: table === 'organizations' ? db.org : null, error: table === 'organizations' ? null : { code: '42703' } }),
    })
    return b
  }
  return { supabaseAdmin: { from: q, storage: { from: () => ({}) } } }
})
import { availability, capsLeft } from './service'

const env = { AI_LOOKS_ENABLED: 'true', AI_MONTHLY_BUDGET_USD: '10', AI_UNLIMITED_SLUGS: ' chop-chop , other ' } as unknown as NodeJS.ProcessEnv
beforeEach(() => {
  db.usage = [{ org_id: 'o1', generations: 500, cost_cents: 100 }]
  db.org = { id: 'o1', name: 'Chop Chop', slug: 'chop-chop', sub_status: 'active', trial_ends_at: null, ai_looks_enabled: true, ai_terms_version: '2026-12-26.1', ai_terms_accepted_at: '2026-12-26T00:00:00Z' }
})

describe('AI_UNLIMITED_SLUGS (test salons)', () => {
  it('parses a comma list, case and spaces ignored', () => {
    expect(unlimitedSalon('chop-chop', env)).toBe(true)
    expect(unlimitedSalon('Other', env)).toBe(true)
    expect(unlimitedSalon('someone-else', env)).toBe(false)
    expect(unlimitedSalon('chop-chop', {})).toBe(false)
    expect(unlimitedSalon(null, env)).toBe(false)
  })
  it('skips the salon monthly cap but never the global budget', async () => {
    expect(await capsLeft('o1', env)).toEqual({ ok: false, reason: 'salon_cap' })
    expect(await capsLeft('o1', env, true)).toEqual({ ok: true })
    db.usage = [{ org_id: 'o1', generations: 500, cost_cents: 999 }]
    expect(await capsLeft('o1', env, true)).toEqual({ ok: false, reason: 'budget' })
  })
  it('availability marks the listed salon unlimited and lets it past its salon cap', async () => {
    const a = await availability({ slug: 'chop-chop' }, env)
    expect(a.ok && a.org.unlimited).toBe(true)
    db.org = { ...db.org, slug: 'regular' }
    expect(await availability({ slug: 'regular' }, env)).toEqual({ ok: false, reason: 'salon_cap' })
  })
})
