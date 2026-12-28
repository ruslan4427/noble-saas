import { describe, it, expect } from 'vitest'
import { qrMatrix, qrPath } from './SalonQr'

describe('SalonQr', () => {
  it('encodes the booking link with a 4-module quiet zone', () => {
    const link = 'https://www.noblelink.app/salon/demo-barber-co'
    const q = qrMatrix(link)
    const { d, n } = qrPath(link)
    expect(n).toBe(q.size + 8)
    // Finder pattern: top-left module is dark, and the path starts inside the quiet zone.
    expect(q.dark(0, 0)).toBe(true)
    expect(d.startsWith('M4 4h1v1h-1z')).toBe(true)
    let dark = 0
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) dark++
    expect(d.match(/M/g)?.length).toBe(dark)
  })
  it('a different link gives a different code', () => {
    expect(qrPath('https://www.noblelink.app/salon/a').d).not.toBe(qrPath('https://www.noblelink.app/salon/b').d)
  })
})
