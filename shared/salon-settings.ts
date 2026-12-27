// Salon settings (web /dashboard → Settings and the business app's Settings tab): one set of rules for both.
import { isReservedSlug } from './slugs'

/** Hours a client may still change or cancel before the visit (spec 005); 0 = until the visit starts. */
export const CANCEL_WINDOW_OPTIONS = [0, 1, 2, 3, 4, 6, 12, 24, 48]

/** The web's booking-URL rule: lowercase, letters and numbers, single dashes, at most 32 characters. */
export function settingsSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 32)
}

export interface SalonSettingsForm {
  name: string; slug: string; phone: string; address: string
  owner_name: string; owner_avatar_url: string | null
  instagram: string; facebook: string; tiktok: string
  work_start: string; work_end: string
  /** null while organizations.cancel_window_hours does not exist (its SQL not run): then it is not saved. */
  cancel_window_hours: number | null
}

export interface SalonSettingsUpdate {
  name: string; slug: string; phone: string | null; address: string | null
  owner_name: string | null; owner_avatar_url: string | null
  instagram: string | null; facebook: string | null; tiktok: string | null
  work_start: string; work_end: string
  cancel_window_hours?: number
}

export type SalonSettingsError = 'name_required' | 'slug_required' | 'slug_reserved'

/** What "Save" writes to organizations, or why it cannot. Empty optional fields become null. */
export function salonSettingsUpdate(f: SalonSettingsForm): { ok: true; update: SalonSettingsUpdate } | { ok: false; error: SalonSettingsError } {
  if (!f.name.trim()) return { ok: false, error: 'name_required' }
  if (!f.slug.trim()) return { ok: false, error: 'slug_required' }
  const slug = settingsSlug(f.slug)
  if (!slug) return { ok: false, error: 'slug_required' }
  if (isReservedSlug(slug)) return { ok: false, error: 'slug_reserved' }
  const opt = (v: string) => v.trim() || null
  return {
    ok: true,
    update: {
      name: f.name.trim(), slug,
      phone: opt(f.phone), address: opt(f.address),
      owner_name: opt(f.owner_name), owner_avatar_url: f.owner_avatar_url || null,
      instagram: opt(f.instagram), facebook: opt(f.facebook), tiktok: opt(f.tiktok),
      work_start: f.work_start, work_end: f.work_end,
      ...(f.cancel_window_hours !== null ? { cancel_window_hours: f.cancel_window_hours } : {}),
    },
  }
}
