// Spec 006 · stage 1d: links between the web and the Noble client app. Everything here is driven by env vars, so
// nothing appears (and /.well-known/* answers 404) until Ruslan creates the store apps and sets them.

const BUNDLE_ID = 'app.noblelink.client'
/** Paths the app opens itself (the rest of the site stays in the browser). */
export const APP_PATHS = ['/salon/*', '/b/*'] as const

/** iOS universal links. APPLE_APP_ID = "<TEAMID>.app.noblelink.client" (several: comma-separated). */
export function appleAppSiteAssociation(env: Record<string, string | undefined> = process.env) {
  const ids = (env.APPLE_APP_ID ?? '').split(',').map((s) => s.trim()).filter((s) => /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/.test(s))
  if (!ids.length) return null
  return {
    applinks: { details: [{ appIDs: ids, components: APP_PATHS.map((p) => ({ '/': p })) }] },
    webcredentials: { apps: ids },
  }
}

/** Android App Links. ANDROID_CERT_SHA256 = signing certificate fingerprint(s), comma-separated "AB:CD:…". */
export function assetLinks(env: Record<string, string | undefined> = process.env) {
  const prints = (env.ANDROID_CERT_SHA256 ?? '').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s))
  if (!prints.length) return null
  const pkg = env.ANDROID_PACKAGE?.trim() || BUNDLE_ID
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: prints } }]
}

export interface StoreLinks { ios: string | null; android: string | null }

/** Public store pages; only real App Store / Google Play https URLs count. Empty → the "Get the app" link stays hidden. */
export function storeLinks(ios = process.env.NEXT_PUBLIC_APP_STORE_URL, android = process.env.NEXT_PUBLIC_PLAY_STORE_URL): StoreLinks {
  const ok = (u: string | undefined, host: string) => {
    try { const x = new URL(u ?? ''); return x.protocol === 'https:' && x.hostname === host ? x.toString() : null } catch { return null }
  }
  return { ios: ok(ios, 'apps.apple.com'), android: ok(android, 'play.google.com') }
}
