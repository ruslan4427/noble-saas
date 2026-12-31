import { describe, it, expect } from 'vitest'
import { lexoraLegalRedirects } from './lexora-legal'

describe('lexora legal redirects', () => {
  it('sends terms and privacy permanently to hrekov.dev', () => {
    expect(lexoraLegalRedirects()).toEqual([
      { source: '/lexora/terms', destination: 'https://hrekov.dev/lexora/terms', permanent: true },
      { source: '/lexora/privacy', destination: 'https://hrekov.dev/lexora/privacy', permanent: true },
    ])
  })
  it('leaves the /lexora landing page alone', () => {
    expect(lexoraLegalRedirects().some((r) => (r.source as string) === '/lexora')).toBe(false)
  })
})
