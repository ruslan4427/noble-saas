// Marketing attribution: remembers where a visitor came from (utm_* / ref)
// so the organization created at onboarding can be credited to a channel.
// Model: last touch that carried UTM params wins; direct visits don't overwrite.

const STORAGE_KEY = 'noble_attribution'
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref'] as const

export type Attribution = Partial<Record<(typeof PARAMS)[number], string>> & {
  landing_path?: string
  captured_at?: string
}

export function captureAttribution(): void {
  if (typeof window === 'undefined') return
  try {
    const params = new URLSearchParams(window.location.search)
    const found: Attribution = {}
    for (const key of PARAMS) {
      const value = params.get(key)
      if (value) found[key] = value.slice(0, 200)
    }
    if (!Object.keys(found).length) return
    found.landing_path = window.location.pathname
    found.captured_at = new Date().toISOString()
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(found))
  } catch {
    // storage blocked (private mode etc.) — attribution is best-effort
  }
}

export function readAttribution(): Attribution | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? sanitizeAttribution(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/** Keeps only known keys with short string values. Safe on untrusted input (used server-side too). */
export function sanitizeAttribution(input: unknown): Attribution | null {
  if (!input || typeof input !== 'object') return null
  const src = input as Record<string, unknown>
  const out: Attribution = {}
  for (const key of [...PARAMS, 'landing_path', 'captured_at'] as const) {
    const value = src[key]
    if (typeof value === 'string' && value.trim()) out[key] = value.trim().slice(0, 200)
  }
  return Object.keys(out).length ? out : null
}

