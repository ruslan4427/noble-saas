import { describe, it, expect } from 'vitest'
import { apkRedirects, apkUrl, releaseAssetUrl } from './apk-downloads'

describe('apk downloads', () => {
  it('defaults to the GitHub Release asset URL', () => {
    expect(apkUrl('lexora', {})).toBe('https://github.com/ruslan4427/noble-saas/releases/download/lexora-apk-b15/lexora.apk')
    expect(apkUrl('fieldmark', {})).toBe('https://github.com/ruslan4427/noble-saas/releases/download/fieldmark-apk-1.0.3/fieldmark.apk')
  })
  it('env override wins only for https URLs', () => {
    expect(apkUrl('lexora', { APK_URL_LEXORA: ' https://example.com/l.apk ' })).toBe('https://example.com/l.apk')
    expect(apkUrl('lexora', { APK_URL_LEXORA: 'http://example.com/l.apk' })).toMatch(/^https:\/\/github\.com\//)
    expect(apkUrl('lexora', { APK_URL_LEXORA: 'javascript:alert(1)' })).toMatch(/^https:\/\/github\.com\//)
  })
  it('encodes tag and asset', () => {
    expect(releaseAssetUrl('a b', 'x/y.apk', 'o/r')).toBe('https://github.com/o/r/releases/download/a%20b/x%2Fy.apk')
  })
  it('builds temporary redirects for both paths', () => {
    const r = apkRedirects({})
    expect(r.map((x) => x.source).sort()).toEqual(['/downloads/fieldmark.apk', '/downloads/lexora.apk'])
    expect(r.every((x) => x.permanent === false)).toBe(true)
  })
})
