import { describe, expect, it } from 'vitest'
import { salonSettingsUpdate, settingsSlug, type SalonSettingsForm } from './salon-settings'

const base: SalonSettingsForm = {
  name: ' Demo Barber Co ', slug: 'demo-barber-co', phone: ' ', address: '300 E 17th Ave ', owner_name: '', owner_avatar_url: null,
  instagram: 'https://instagram.com/demo', facebook: '', tiktok: ' ', work_start: '09:00', work_end: '19:00', cancel_window_hours: null,
}

describe('settingsSlug', () => {
  it('is the web rule', () => {
    expect(settingsSlug('Chop  Chop!')).toBe('chop-chop')
    expect(settingsSlug('--A_b--')).toBe('a-b')
    expect(settingsSlug('x'.repeat(40))).toHaveLength(32)
  })
})

describe('salonSettingsUpdate', () => {
  it('trims and turns empty optional fields into null', () => {
    const r = salonSettingsUpdate(base)
    expect(r).toEqual({ ok: true, update: {
      name: 'Demo Barber Co', slug: 'demo-barber-co', phone: null, address: '300 E 17th Ave', owner_name: null, owner_avatar_url: null,
      instagram: 'https://instagram.com/demo', facebook: null, tiktok: null, work_start: '09:00', work_end: '19:00',
    } })
  })
  it('saves the client-change window only when the column exists', () => {
    const r = salonSettingsUpdate({ ...base, cancel_window_hours: 0 })
    expect(r.ok && r.update.cancel_window_hours).toBe(0)
  })
  it('refuses an empty name, an empty link and a reserved link', () => {
    expect(salonSettingsUpdate({ ...base, name: '  ' })).toEqual({ ok: false, error: 'name_required' })
    expect(salonSettingsUpdate({ ...base, slug: ' ' })).toEqual({ ok: false, error: 'slug_required' })
    expect(salonSettingsUpdate({ ...base, slug: '!!!' })).toEqual({ ok: false, error: 'slug_required' })
    expect(salonSettingsUpdate({ ...base, slug: 'dashboard' })).toEqual({ ok: false, error: 'slug_reserved' })
  })
})
