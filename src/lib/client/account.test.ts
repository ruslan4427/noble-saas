import { describe, it, expect, vi, beforeEach } from 'vitest'

const st = { removed: [] as string[], deletedRows: [] as string[], deletedUsers: [] as string[], files: [{ name: 'a.jpg' }, { name: 'b.jpg' }] }
vi.mock('@/lib/supabase-server', () => ({ supabaseAdmin: {
  storage: { from: () => ({ list: async () => ({ data: st.files }), remove: async (p: string[]) => { st.removed.push(...p); return {} } }) },
  from: () => ({ delete: () => ({ eq: async (_k: string, v: string) => { st.deletedRows.push(v); return { error: null } } }) }),
  auth: { admin: { deleteUser: async (id: string) => { st.deletedUsers.push(id); return { error: null } } } },
} }))

import { deleteClientAccount } from './account'

beforeEach(() => { st.removed = []; st.deletedRows = []; st.deletedUsers = [] })

describe('client account deletion', () => {
  it('removes saved look files, the account row (cascade) and the auth user', async () => {
    expect(await deleteClientAccount('u1')).toBe(true)
    expect(st.removed).toEqual(['u1/a.jpg', 'u1/b.jpg'])
    expect(st.deletedRows).toEqual(['u1'])
    expect(st.deletedUsers).toEqual(['u1'])
  })
})
