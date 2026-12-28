import { describe, it, expect } from 'vitest'
import { appConfig, clientAppStoreLinksOn, playUrlWithReferrer, salonAppLink } from './app-links'

const IOS = 'https://apps.apple.com/us/app/noble-booking/id1234567890'
const PLAY = 'https://play.google.com/store/apps/details?id=app.noblelink.client'

describe('CLIENT_APP_STORE_LINKS', () => {
  it('off unless exactly "true"', () => {
    expect(clientAppStoreLinksOn({})).toBe(false)
    expect(clientAppStoreLinksOn({ CLIENT_APP_STORE_LINKS: '1' })).toBe(false)
    expect(clientAppStoreLinksOn({ CLIENT_APP_STORE_LINKS: 'true' })).toBe(true)
  })
  it('app config: no store URLs while the flag is off, even when they are set', () => {
    expect(appConfig({ NEXT_PUBLIC_APP_STORE_URL: IOS, NEXT_PUBLIC_PLAY_STORE_URL: PLAY })).toEqual({ client_app_store_links: false, ios: null, android: null })
    expect(appConfig({ CLIENT_APP_STORE_LINKS: 'true', NEXT_PUBLIC_APP_STORE_URL: IOS, NEXT_PUBLIC_PLAY_STORE_URL: PLAY })).toEqual({ client_app_store_links: true, ios: IOS, android: PLAY })
    expect(appConfig({ CLIENT_APP_STORE_LINKS: 'true', NEXT_PUBLIC_APP_STORE_URL: 'https://evil.example/app' })).toEqual({ client_app_store_links: true, ios: null, android: null })
  })
  it('Play link carries the salon as the install referrer', () => {
    const u = new URL(playUrlWithReferrer(PLAY, 'demo-barber-co'))
    expect(u.searchParams.get('id')).toBe('app.noblelink.client')
    const ref = new URLSearchParams(u.searchParams.get('referrer')!)
    expect(ref.get('salon')).toBe('demo-barber-co')
    expect(ref.get('utm_source')).toBe('salon_page')
  })
  it('salon link is always the canonical host', () => {
    expect(salonAppLink('demo-barber-co')).toBe('https://www.noblelink.app/salon/demo-barber-co')
  })
})
