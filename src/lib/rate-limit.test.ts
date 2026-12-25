import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn()
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: { rpc: (...a: unknown[]) => rpc(...a) } }))
import { allow, clientIp, limitKey } from './rate-limit'

beforeEach(() => rpc.mockReset())

describe('rate limit', () => {
  it('keys are hashed and case-insensitive, never the raw value', () => {
    const k = limitKey('otp:email', 'Owner@Example.com')
    expect(k).toBe(limitKey('otp:email', 'owner@example.com'))
    expect(k).not.toContain('example')
    expect(k.startsWith('otp:email:')).toBe(true)
  })
  it('client ip from x-forwarded-for first hop', () => {
    expect(clientIp(new Request('http://x', { headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' } }))).toBe('203.0.113.5')
    expect(clientIp(new Request('http://x'))).toBe('unknown')
  })
  it('denies when any rule is over the limit', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null })
    expect(await allow([
      { scope: 'a', value: '1', limit: 1, windowSeconds: 60 },
      { scope: 'b', value: '2', limit: 1, windowSeconds: 60 },
    ])).toBe(false)
  })
  it('fails open when the RPC is missing', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
    expect(await allow([{ scope: 'a', value: '1', limit: 1, windowSeconds: 60 }])).toBe(true)
  })
})
