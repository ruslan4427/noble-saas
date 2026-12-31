// Lexora's Terms and Privacy moved to hrekov.dev (31.12.2026). Lexora builds 18–21 link to the old
// noblelink.app addresses, so those stay as permanent (308) redirects. Only these two paths move:
// the /lexora landing page and the APK download stay here.

export const LEXORA_LEGAL_ORIGIN = 'https://hrekov.dev'

export const LEXORA_LEGAL_PATHS = ['/lexora/terms', '/lexora/privacy'] as const

/** Redirect rules for next.config.ts. A trailing "/" is stripped by Next (308) before these run. */
export function lexoraLegalRedirects() {
  return LEXORA_LEGAL_PATHS.map((path) => ({
    source: path,
    destination: `${LEXORA_LEGAL_ORIGIN}${path}`,
    permanent: true,
  }))
}
