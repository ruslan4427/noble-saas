import { describe, it, expect, afterEach } from 'vitest'
import { GET } from './route'

const keep = { ...process.env }
afterEach(() => { process.env = { ...keep } })

describe('/api/app-config', () => {
  it('off by default, never cached', async () => {
    delete process.env.CLIENT_APP_STORE_LINKS
    const r = GET()
    expect(await r.json()).toEqual({ client_app_store_links: false, ios: null, android: null })
    expect(r.headers.get('Cache-Control')).toBe('no-store')
  })
  it('on: the flag and the store URLs', async () => {
    process.env.CLIENT_APP_STORE_LINKS = 'true'
    process.env.NEXT_PUBLIC_APP_STORE_URL = 'https://apps.apple.com/us/app/noble-booking/id1234567890'
    const j = await GET().json()
    expect(j.client_app_store_links).toBe(true)
    expect(j.ios).toContain('apps.apple.com')
  })
})
