import { describe, expect, it } from 'vitest'
import { AI_OWNER_TERMS_VERSION, aiFeatureOn, globalBudgetUsd, orgAiOn, subscriptionAllows } from './config'

describe('ai-looks gate', () => {
  it('is off unless AI_LOOKS_ENABLED is exactly "true"', () => {
    expect(aiFeatureOn({})).toBe(false)
    expect(aiFeatureOn({ AI_LOOKS_ENABLED: '1' })).toBe(false)
    expect(aiFeatureOn({ AI_LOOKS_ENABLED: 'TRUE' })).toBe(false)
    expect(aiFeatureOn({ AI_LOOKS_ENABLED: 'true' })).toBe(true)
  })
  it('global budget falls back to $50 on missing or bad values', () => {
    expect(globalBudgetUsd({})).toBe(50)
    expect(globalBudgetUsd({ AI_MONTHLY_BUDGET_USD: 'abc' })).toBe(50)
    expect(globalBudgetUsd({ AI_MONTHLY_BUDGET_USD: '-1' })).toBe(50)
    expect(globalBudgetUsd({ AI_MONTHLY_BUDGET_USD: '0' })).toBe(0)
    expect(globalBudgetUsd({ AI_MONTHLY_BUDGET_USD: '20' })).toBe(20)
  })
  it('org needs the toggle AND the current owner terms', () => {
    const at = '2026-12-25T00:00:00Z'
    expect(orgAiOn(null)).toBe(false)
    expect(orgAiOn({ ai_looks_enabled: true })).toBe(false)
    expect(orgAiOn({ ai_looks_enabled: true, ai_terms_accepted_at: at, ai_terms_version: 'old' })).toBe(false)
    expect(orgAiOn({ ai_looks_enabled: false, ai_terms_accepted_at: at, ai_terms_version: AI_OWNER_TERMS_VERSION })).toBe(false)
    expect(orgAiOn({ ai_looks_enabled: true, ai_terms_accepted_at: at, ai_terms_version: AI_OWNER_TERMS_VERSION })).toBe(true)
  })
  it('any active plan or a running trial is allowed', () => {
    const now = new Date('2026-12-25T00:00:00Z')
    expect(subscriptionAllows({ sub_status: 'active' }, now)).toBe(true)
    expect(subscriptionAllows({ sub_status: 'trialing', trial_ends_at: '2027-01-01T00:00:00Z' }, now)).toBe(true)
    expect(subscriptionAllows({ sub_status: 'trialing', trial_ends_at: '2026-12-01T00:00:00Z' }, now)).toBe(false)
    expect(subscriptionAllows({ sub_status: 'past_due' }, now)).toBe(false)
    expect(subscriptionAllows({ sub_status: 'canceled' }, now)).toBe(false)
    expect(subscriptionAllows({ sub_status: 'canceled', trial_ends_at: '2027-01-01T00:00:00Z' }, now)).toBe(true)
  })
})
