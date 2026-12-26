import { describe, it, expect, vi, beforeEach } from 'vitest'

const state: { row: Record<string, unknown> | null; queried: number } = { row: null, queried: 0 }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { from: () => {
  const b = { select: () => b, eq: () => b, limit: () => b, maybeSingle: async () => { state.queried++; return { data: state.row, error: null } } }
  return b
} } }))

import { newToken, hashToken, TOKEN_RE, endOfLocalDay, canChange, clampWindow, bookingIdForToken, manageUrl } from './manage-token'

beforeEach(() => { state.row = null; state.queried = 0 })

describe('manage token', () => {
  it('is 256 bits of base64url, unique, and only its sha256 is stored', () => {
    const a = newToken(), b = newToken()
    expect(a).toMatch(TOKEN_RE); expect(a).toHaveLength(43); expect(a).not.toBe(b)
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken(a)).not.toContain(a)
    expect(manageUrl(a)).toBe(`https://www.noblelink.app/b/${a}`)
  })
  it('expires at the end of the visit day in the salon timezone', () => {
    expect(new Date(endOfLocalDay('2026-12-27', 'America/Chicago')).toISOString()).toBe('2026-12-28T05:59:59.999Z')
    expect(new Date(endOfLocalDay('2026-07-04', 'America/New_York')).toISOString()).toBe('2026-07-05T03:59:59.999Z')
  })
  it('cancel window: allowed at exactly N hours before, not a minute later', () => {
    const start = Date.parse('2026-12-27T16:00:00Z')
    expect(canChange(start, 2, start - 2 * 3_600_000)).toBe(true)
    expect(canChange(start, 2, start - 2 * 3_600_000 + 60_000)).toBe(false)
    expect(canChange(start, 0, start - 1)).toBe(true)
    expect(canChange(start, 0, start)).toBe(true)
    expect(canChange(start, 0, start + 1)).toBe(false)
  })
  it('window is clamped to 0–48, default 2', () => {
    expect(clampWindow(-3)).toBe(0); expect(clampWindow(100)).toBe(48); expect(clampWindow('x')).toBe(0); expect(clampWindow(null)).toBe(0); expect(clampWindow(undefined)).toBe(0); expect(clampWindow(6)).toBe(6)
  })
  it('lookup: malformed tokens never reach the database; expired and unknown → null', async () => {
    expect(await bookingIdForToken('short')).toBeNull()
    expect(await bookingIdForToken('a'.repeat(42) + '!')).toBeNull()
    expect(state.queried).toBe(0)
    const t = newToken()
    expect(await bookingIdForToken(t)).toBeNull()
    state.row = { booking_id: 'b1', expires_at: new Date(Date.now() - 1000).toISOString() }
    expect(await bookingIdForToken(t)).toBeNull()
    state.row = { booking_id: 'b1', expires_at: new Date(Date.now() + 60_000).toISOString() }
    expect(await bookingIdForToken(t)).toBe('b1')
  })
})
