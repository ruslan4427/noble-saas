// Spec 006 stage B · the salons a client linked on this device (by QR, link, salon code or install referrer).
// Pure list logic; the app keeps the list in SecureStore (mobile/src/lib/linked-salons.tsx).
import type { ResolvedSalon } from './salon-code'

export const MAX_LINKED = 20

export interface LinkedSalon { slug: string; name: string; address: string | null; linked_at: string }
export interface LinkedState { salons: LinkedSalon[]; current: string | null }

export const EMPTY: LinkedState = { salons: [], current: null }

/** Link a salon (or refresh its name/address) and make it the current one. Newest first, at most MAX_LINKED. */
export function linkSalon(s: LinkedState, salon: ResolvedSalon | LinkedSalon, now = new Date()): LinkedState {
  const prev = s.salons.find((x) => x.slug === salon.slug)
  const entry: LinkedSalon = { slug: salon.slug, name: salon.name, address: salon.address ?? null, linked_at: prev?.linked_at ?? now.toISOString() }
  const rest = s.salons.filter((x) => x.slug !== salon.slug)
  return { salons: [entry, ...rest].slice(0, MAX_LINKED), current: salon.slug }
}

/** Salons the client already booked in (web or app, verified phone, 12 months) are linked too, without changing
 *  the current salon. Returns the same object when nothing is new. */
export function mergeBookedSalons(s: LinkedState, booked: { slug: string; name: string; address: string | null }[], now = new Date()): LinkedState {
  const have = new Set(s.salons.map((x) => x.slug))
  const add: LinkedSalon[] = []
  for (const b of booked) {
    if (have.has(b.slug) || !SLUG_RE.test(b.slug)) continue
    have.add(b.slug)
    add.push({ slug: b.slug, name: b.name, address: b.address ?? null, linked_at: now.toISOString() })
  }
  if (!add.length) return s
  const salons = [...s.salons, ...add].slice(0, MAX_LINKED)
  return { salons, current: s.current ?? salons[0]?.slug ?? null }
}

/** Two-letter badge, the same rule as the web salon page's SalonMark: "Demo Barber Co" → "DB", "Chop" → "CH". */
export function salonInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '').slice(0, 2)).toUpperCase() || 'N'
}

export function selectSalon(s: LinkedState, slug: string): LinkedState {
  return s.salons.some((x) => x.slug === slug) ? { ...s, current: slug } : s
}

export function unlinkSalon(s: LinkedState, slug: string): LinkedState {
  const salons = s.salons.filter((x) => x.slug !== slug)
  return { salons, current: s.current === slug ? salons[0]?.slug ?? null : s.current }
}

export function currentSalon(s: LinkedState): LinkedSalon | null {
  return s.salons.find((x) => x.slug === s.current) ?? s.salons[0] ?? null
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/

/** Stored JSON → state; anything malformed is dropped instead of crashing the app on launch. */
export function parseLinked(raw: string | null | undefined): LinkedState {
  if (!raw) return EMPTY
  try {
    const j = JSON.parse(raw) as { salons?: unknown; current?: unknown }
    const salons = (Array.isArray(j.salons) ? j.salons : [])
      .filter((x): x is LinkedSalon => !!x && typeof x === 'object' && typeof (x as LinkedSalon).slug === 'string' && SLUG_RE.test((x as LinkedSalon).slug) && typeof (x as LinkedSalon).name === 'string')
      .map((x) => ({ slug: x.slug, name: x.name.slice(0, 120), address: typeof x.address === 'string' ? x.address.slice(0, 200) : null, linked_at: typeof x.linked_at === 'string' ? x.linked_at : '' }))
      .slice(0, MAX_LINKED)
    const current = typeof j.current === 'string' && salons.some((x) => x.slug === j.current) ? j.current : salons[0]?.slug ?? null
    return { salons, current }
  } catch { return EMPTY }
}

/** Google Play install referrer ("salon=chop-chop&utm_source=salon_page…") → the salon slug, or null. */
export function salonFromReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null
  let slug: string | null = null
  try { slug = new URLSearchParams(referrer).get('salon') } catch { return null }
  slug = slug?.trim().toLowerCase() ?? null
  return slug && SLUG_RE.test(slug) ? slug : null
}

/** "/salon/<slug>" (a universal link / App Link path) → slug, or null. */
export function salonFromPath(path: string): string | null {
  const m = /^\/salon\/([a-z0-9-]{1,80})\/?$/.exec(path)
  return m && SLUG_RE.test(m[1]) ? m[1] : null
}
