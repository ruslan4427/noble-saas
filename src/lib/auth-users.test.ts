import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn(), listUsers = vi.fn(), del = vi.fn()
vi.mock('@/lib/supabase-server', () => ({
  supabaseAdmin: {
    rpc: (...a: unknown[]) => rpc(...a),
    auth: { admin: { listUsers: (...a: unknown[]) => listUsers(...a) } },
    from: () => ({ delete: () => ({ eq: async (...a: unknown[]) => { del(...a); return { error: null } } }) }),
  },
}))
import { findUserIdByEmail, registerOtpFailure } from './auth-users'

beforeEach(() => { rpc.mockReset(); listUsers.mockReset(); del.mockReset() })

describe('findUserIdByEmail', () => {
  it('uses the RPC when present', async () => {
    rpc.mockResolvedValue({ data: 'u1', error: null })
    expect(await findUserIdByEmail('a@b.c')).toBe('u1')
    expect(listUsers).not.toHaveBeenCalled()
  })
  it('falls back to paging, case-insensitive, beyond the first 1000', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
    const page1 = Array.from({ length: 1000 }, (_, i) => ({ id: `x${i}`, email: `x${i}@b.c` }))
    listUsers.mockResolvedValueOnce({ data: { users: page1 }, error: null })
             .mockResolvedValueOnce({ data: { users: [{ id: 'u2', email: 'A@B.C' }] }, error: null })
    expect(await findUserIdByEmail('a@b.c')).toBe('u2')
  })
})

describe('registerOtpFailure', () => {
  it('returns attempts left from the RPC', async () => {
    rpc.mockResolvedValue({ data: 3, error: null })
    expect(await registerOtpFailure('a@b.c')).toBe(3)
    expect(del).not.toHaveBeenCalled()
  })
  it('without the RPC the code is burned', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
    expect(await registerOtpFailure('a@b.c')).toBe(0)
    expect(del).toHaveBeenCalled()
  })
})
