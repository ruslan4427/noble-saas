// Spec 006 stage A · the salon code a client types in the app to link a salon (e.g. CHOP-48).
// Not a secret and not a password: it only leads to the salon's public page data.
// Letters: from the salon name. Digits: 2–9 only, so a typed 0 or 1 in the letter part can only mean O or I
// (normalizeSalonCode maps them), and nothing in the digit part reads as a letter.
// The SQL (specs/006-client-app/sql/salon_code.sql) generates codes with the same rules.

export const SALON_CODE_RE = /^[A-Z]{2,6}-[2-9]{2,3}$/

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/

/** Hosts whose /salon/<slug> links the app accepts (pasted or scanned). */
export const SALON_LINK_HOSTS = ['www.noblelink.app', 'noblelink.app']

/** Up to 4 letters from the name; "NB" fills in when the name has fewer than 2 Latin letters. */
export function codePrefix(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '') // the SQL does the same: non-Latin letters drop out
  const p = letters.slice(0, 4)
  return p.length >= 2 ? p : (p + 'NB').slice(0, 2)
}

/** "chop48", " chop-48 ", "Chop 48" → "CHOP-48"; null when it cannot be a code. */
export function normalizeSalonCode(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/[\s_–—-]+/g, '')
  const m = /^([A-Z01]{2,6})(\d{2,3})$/.exec(s)
  if (!m) return null
  const code = `${m[1].replace(/0/g, 'O').replace(/1/g, 'I')}-${m[2]}`
  return SALON_CODE_RE.test(code) ? code : null
}

export type SalonRef = { kind: 'code'; code: string } | { kind: 'slug'; slug: string }

/** What the client pasted, scanned or typed: a salon link, a salon code or a bare slug.
 *  A value that fits both a code and a slug ("chop-48") is tried as a code first, then as a slug. */
export function parseSalonInput(raw: string): SalonRef[] {
  const input = raw.trim()
  if (!input || input.length > 300) return []
  if (/^https?:\/\//i.test(input) || /^(www\.)?noblelink\.app\//i.test(input)) {
    let url: URL
    try { url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`) } catch { return [] }
    if (!SALON_LINK_HOSTS.includes(url.hostname.toLowerCase())) return []
    const m = /^\/salon\/([^/?#]+)\/?$/.exec(url.pathname)
    const slug = m ? decodeURIComponent(m[1]).toLowerCase() : ''
    return SLUG_RE.test(slug) ? [{ kind: 'slug', slug }] : []
  }
  const out: SalonRef[] = []
  const code = normalizeSalonCode(input)
  if (code) out.push({ kind: 'code', code })
  const slug = input.toLowerCase()
  if (SLUG_RE.test(slug)) out.push({ kind: 'slug', slug })
  return out
}

/** Public card the app shows before linking ("Is this your barbershop?"). */
export interface ResolvedSalon { slug: string; name: string; address: string | null; salon_code: string | null }
