import { describe, expect, it, vi } from 'vitest'
import { changedKeys, draft, same } from './draft'

const saved = { name: 'Demo Barber Co', phone: '+13125550100', owner_avatar_url: null as string | null, hours: ['09:00', '19:00'] }

describe('edit drafts (business app): nothing is written without Save', () => {
  it('changes stay local until commit', async () => {
    const write = vi.fn(async () => {})
    let d = draft(saved)
    d = d.set({ name: 'New name' }).set({ owner_avatar_url: 'https://x/avatars/managers/o1.jpg?t=1' }).set({ hours: ['10:00', '19:00'] })
    expect(write).not.toHaveBeenCalled()
    expect(d.dirty).toBe(true)
    expect(d.saved).toEqual(saved)
    expect(changedKeys(d.saved, d.value).sort()).toEqual(['hours', 'name', 'owner_avatar_url'])
  })
  it('discard goes back to what is saved, still without writing', () => {
    const d = draft(saved).set({ phone: '' }).discard()
    expect(d.dirty).toBe(false)
    expect(d.value).toEqual(saved)
  })
  it('Save writes once with the whole draft and the draft is clean after', async () => {
    const write = vi.fn(async (_v: typeof saved) => {})
    const d = await draft(saved).set({ name: 'X' }).commit(write)
    expect(write).toHaveBeenCalledTimes(1)
    expect(write.mock.calls[0][0].name).toBe('X')
    expect(d.dirty).toBe(false)
    expect(d.saved.name).toBe('X')
  })
  it('a failed save keeps the draft (and its changes)', async () => {
    const d0 = draft(saved).set({ name: 'X' })
    await expect(d0.commit(async () => { throw new Error('offline') })).rejects.toThrow('offline')
    expect(d0.dirty).toBe(true)
  })
  it('setting a field back to its saved value is not a change', () => {
    expect(draft(saved).set({ name: 'X' }).set({ name: 'Demo Barber Co' }).dirty).toBe(false)
    expect(same(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(same({ a: 1 }, { a: 1, b: 2 })).toBe(false)
  })
})
