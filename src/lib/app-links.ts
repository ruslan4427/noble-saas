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

/** Spec 006 stage A: CLIENT_APP_STORE_LINKS=true once the client app is live in the stores. Off by default: until then
 *  the salon page shows no "Get the app" button and owners see no salon code (it would point to an app that does
 *  not exist yet). The QR code (a plain booking link) does not depend on it. */
export function clientAppStoreLinksOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.CLIENT_APP_STORE_LINKS === 'true'
}

export interface AppConfig { client_app_store_links: boolean; ios: string | null; android: string | null }

/** Public config for the dashboard and the business app (GET /api/app-config). Store URLs only when the flag is on. */
export function appConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const on = clientAppStoreLinksOn(env)
  const s = storeLinks(env.NEXT_PUBLIC_APP_STORE_URL, env.NEXT_PUBLIC_PLAY_STORE_URL)
  return { client_app_store_links: on, ios: on ? s.ios : null, android: on ? s.android : null }
}

/** The canonical salon link the client app accepts (shared/salon-code.ts SALON_LINK_HOSTS), whatever host served the page. */
export const salonAppLink = (slug: string) => `https://www.noblelink.app/salon/${slug}`

/** Google Play link that hands the salon to the app on first launch (Play Install Referrer API). */
export function playUrlWithReferrer(playUrl: string, slug: string): string {
  const u = new URL(playUrl)
  u.searchParams.set('referrer', new URLSearchParams({ salon: slug, utm_source: 'salon_page', utm_medium: 'get_the_app' }).toString())
  return u.toString()
}
