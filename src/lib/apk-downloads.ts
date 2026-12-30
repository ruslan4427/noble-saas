// Android APKs for the side apps (Lexora, FieldMark) are no longer shipped in public/downloads: every Vercel
// deploy carried ~117 MB of them. /downloads/<name>.apk now redirects (307, so the target can change) to an
// asset of a GitHub Release in the public ruslan4427/noble-saas repo. Not Supabase Storage: that org is near
// its 1 GB limit and serves both apps.
//
// To ship a new build: create a release with a new tag, upload the APK as <name>.apk, bump the tag below
// (or set APK_URL_<NAME> in Vercel to override without a code change), redeploy.

export const APK_RELEASES_REPO = 'ruslan4427/noble-saas'

export const APK_RELEASES = {
  lexora: { tag: 'lexora-apk-b15', asset: 'lexora.apk', envKey: 'APK_URL_LEXORA' },
  fieldmark: { tag: 'fieldmark-apk-1.0.3', asset: 'fieldmark.apk', envKey: 'APK_URL_FIELDMARK' },
} as const

export type ApkName = keyof typeof APK_RELEASES

export function releaseAssetUrl(tag: string, asset: string, repo = APK_RELEASES_REPO): string {
  return `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(asset)}`
}

/** Where /downloads/<name>.apk points. An env override counts only if it is an https URL. */
export function apkUrl(name: ApkName, env: Record<string, string | undefined> = process.env): string {
  const r = APK_RELEASES[name]
  const override = env[r.envKey]?.trim()
  if (override && /^https:\/\/\S+$/.test(override)) return override
  return releaseAssetUrl(r.tag, r.asset)
}

/** Redirect rules for next.config.ts. */
export function apkRedirects(env: Record<string, string | undefined> = process.env) {
  return (Object.keys(APK_RELEASES) as ApkName[]).map((name) => ({
    source: `/downloads/${APK_RELEASES[name].asset}`,
    destination: apkUrl(name, env),
    permanent: false,
  }))
}
