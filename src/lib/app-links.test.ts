import { describe, it, expect } from 'vitest'
import { appleAppSiteAssociation, assetLinks, storeLinks } from './app-links'

const FP = Array.from({ length: 32 }, () => 'ab').join(':')

describe('app links', () => {
  it('AASA: null without a valid app id, paths /salon and /b with one', () => {
    expect(appleAppSiteAssociation({})).toBeNull()
    expect(appleAppSiteAssociation({ APPLE_APP_ID: 'nope' })).toBeNull()
    const a = appleAppSiteAssociation({ APPLE_APP_ID: 'ABCDE12345.app.noblelink.client' })!
    expect(a.applinks.details[0].appIDs).toEqual(['ABCDE12345.app.noblelink.client'])
    expect(a.applinks.details[0].components).toEqual([{ '/': '/salon/*' }, { '/': '/b/*' }])
  })
  it('assetlinks: null without a valid fingerprint, default package otherwise', () => {
    expect(assetLinks({})).toBeNull()
    expect(assetLinks({ ANDROID_CERT_SHA256: 'AB:CD' })).toBeNull()
    const a = assetLinks({ ANDROID_CERT_SHA256: FP })!
    expect(a[0].target).toEqual({ namespace: 'android_app', package_name: 'app.noblelink.client', sha256_cert_fingerprints: [FP.toUpperCase()] })
  })
  it('store links: only real store https URLs', () => {
    expect(storeLinks(undefined, undefined)).toEqual({ ios: null, android: null })
    expect(storeLinks('https://evil.example/app', 'http://play.google.com/x')).toEqual({ ios: null, android: null })
    expect(storeLinks('https://apps.apple.com/app/id1', 'https://play.google.com/store/apps/details?id=app.noblelink.client'))
      .toEqual({ ios: 'https://apps.apple.com/app/id1', android: 'https://play.google.com/store/apps/details?id=app.noblelink.client' })
  })
})
