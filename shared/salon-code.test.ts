import { describe, it, expect } from 'vitest'
import { codePrefix, normalizeSalonCode, parseSalonInput, SALON_CODE_RE } from './salon-code'

describe('salon code', () => {
  it('prefix from the name, at least 2 letters', () => {
    expect(codePrefix('Chop Chop')).toBe('CHOP')
    expect(codePrefix('Demo Barber Co')).toBe('DEMO')
    expect(codePrefix('Oi')).toBe('OI')
    expect(codePrefix('Él Barbero')).toBe('LBAR')
    expect(codePrefix('123')).toBe('NB')
    expect(codePrefix('X 7')).toBe('XN')
  })
  it('normalizes what people type', () => {
    expect(normalizeSalonCode('chop48')).toBe('CHOP-48')
    expect(normalizeSalonCode(' Chop - 48 ')).toBe('CHOP-48')
    expect(normalizeSalonCode('CHOP–48')).toBe('CHOP-48')
    expect(normalizeSalonCode('CH0P-48')).toBe('CHOP-48') // a typed zero in the letters is an O
    expect(normalizeSalonCode('M1LL-48')).toBe('MILL-48')
    expect(normalizeSalonCode('CHOP-10')).toBeNull() // digits are 2–9 only
    expect(normalizeSalonCode('C-48')).toBeNull()
    expect(normalizeSalonCode('CHOP-4')).toBeNull()
    expect(SALON_CODE_RE.test('CHOP-489')).toBe(true)
  })
  it('parses links, codes and slugs', () => {
    expect(parseSalonInput('https://www.noblelink.app/salon/chop-chop')).toEqual([{ kind: 'slug', slug: 'chop-chop' }])
    expect(parseSalonInput('noblelink.app/salon/Chop-Chop/')).toEqual([{ kind: 'slug', slug: 'chop-chop' }])
    expect(parseSalonInput('https://www.noblelink.app/salon/chop-chop?utm_source=qr')).toEqual([{ kind: 'slug', slug: 'chop-chop' }])
    expect(parseSalonInput('chop-48')).toEqual([{ kind: 'code', code: 'CHOP-48' }, { kind: 'slug', slug: 'chop-48' }])
    expect(parseSalonInput('CHOP48')).toEqual([{ kind: 'code', code: 'CHOP-48' }, { kind: 'slug', slug: 'chop48' }])
    expect(parseSalonInput('demo-barber-co')).toEqual([{ kind: 'slug', slug: 'demo-barber-co' }])
  })
  it('rejects other hosts, other paths and junk', () => {
    expect(parseSalonInput('https://evil.example/salon/chop-chop')).toEqual([])
    expect(parseSalonInput('https://www.noblelink.app/b/abc')).toEqual([])
    expect(parseSalonInput('https://www.noblelink.app/salon/a/b')).toEqual([])
    expect(parseSalonInput('')).toEqual([])
    expect(parseSalonInput('hello world')).toEqual([])
    expect(parseSalonInput('x'.repeat(301))).toEqual([])
  })
})
