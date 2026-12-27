import { describe, expect, it } from 'vitest'
import { avatarPublicUrl, ownerAvatarPath, staffAvatarPath } from './avatars'

describe('avatars shared by web and app', () => {
  it('same paths for staff and owner', () => {
    expect(staffAvatarPath('s1')).toBe('staff/s1')
    expect(ownerAvatarPath('o1')).toBe('managers/o1')
  })
  it('public URL in the avatars bucket with a cache-buster', () => {
    expect(avatarPublicUrl('https://x.supabase.co/', 'staff/s1.jpg', 5)).toBe('https://x.supabase.co/storage/v1/object/public/avatars/staff/s1.jpg?t=5')
  })
})
