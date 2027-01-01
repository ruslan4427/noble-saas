import { describe, it, expect } from 'vitest'
import { TestEventSchema, cleanUnclear, testEventRow } from './test-events'
import { testSalon } from './config'
import { rejects } from './hair-analysis'

const RUN = '00000000-0000-4000-8000-000000000001'

describe('friends test (addendum-women §5)', () => {
  it('test mode needs both env vars and ends after AI_TEST_UNTIL (inclusive, UTC)', () => {
    const env = { AI_TEST_SLUGS: 'noble-demo', AI_TEST_UNTIL: '2027-01-10' }
    expect(testSalon('noble-demo', env, new Date('2027-01-10T23:00:00Z'))).toBe(true)
    expect(testSalon('NOBLE-DEMO', env, new Date('2027-01-01T00:00:00Z'))).toBe(true)
    expect(testSalon('noble-demo', env, new Date('2027-01-11T00:00:01Z'))).toBe(false)
    expect(testSalon('chop-chop', env, new Date('2027-01-05T00:00:00Z'))).toBe(false)
    expect(testSalon('noble-demo', { AI_TEST_SLUGS: 'noble-demo' })).toBe(false)
  })
  it('only allow-listed events and fields; contacts removed from free text', () => {
    expect(TestEventSchema.safeParse({ slug: 'noble-demo', run_id: RUN, event: 'hack' }).success).toBe(false)
    expect(TestEventSchema.safeParse({ slug: 'noble-demo', run_id: 'x', event: 'open' }).success).toBe(false)
    const e = TestEventSchema.parse({ slug: 'noble-demo', run_id: RUN, event: 'feedback', rating: 4, unclear: 'mail me a@b.co or +1 (312) 555-0199 http://x.y', ip: '1.2.3.4' })
    const row = testEventRow(e)
    expect(row).not.toHaveProperty('ip')
    expect(row.unclear).toBe('mail me [email] or [number] [link]')
    expect(testEventRow({ ...e, event: 'open' }).unclear).toBeNull()
    expect(cleanUnclear('   ')).toBeNull()
  })
  it('post-check rejects longer hair and a colour change', () => {
    const base = { added_hair: false, zones: [], hairline_lowered: false, beard_added: false }
    expect(rejects(base)).toBe(false)
    expect(rejects({ ...base, longer: true })).toBe(true)
    expect(rejects({ ...base, colour_changed: true })).toBe(true)
  })
})
