import { describe, it, expect } from 'vitest'
import { currentSalon, EMPTY, linkSalon, mergeBookedSalons, salonInitials, MAX_LINKED, parseLinked, salonFromPath, salonFromReferrer, selectSalon, unlinkSalon } from './linked-salons'

const A = { slug: 'demo-barber-co', name: 'Demo Barber Co', address: '1 Main St', salon_code: 'DEMO-48' }
const B = { slug: 'fade-lab', name: 'Fade Lab', address: null, salon_code: null }
const T0 = new Date('2026-12-27T10:00:00Z'), T1 = new Date('2026-12-28T10:00:00Z')

describe('linked salons', () => {
  it('link: newest first, becomes current, no duplicates, keeps the first link date', () => {
    let s = linkSalon(EMPTY, A, T0)
    s = linkSalon(s, B, T1)
    expect(s.salons.map((x) => x.slug)).toEqual(['fade-lab', 'demo-barber-co'])
    expect(s.current).toBe('fade-lab')
    s = linkSalon(s, { ...A, name: 'Demo Barber Co.' }, T1)
    expect(s.salons.map((x) => x.slug)).toEqual(['demo-barber-co', 'fade-lab'])
    expect(s.salons[0]).toEqual({ slug: 'demo-barber-co', name: 'Demo Barber Co.', address: '1 Main St', linked_at: T0.toISOString() })
  })
  it('caps the list', () => {
    let s = EMPTY
    for (let i = 0; i < MAX_LINKED + 5; i++) s = linkSalon(s, { slug: `s-${i}`, name: `S ${i}`, address: null, salon_code: null })
    expect(s.salons).toHaveLength(MAX_LINKED)
    expect(s.salons[0].slug).toBe(`s-${MAX_LINKED + 4}`)
  })
  it('select and unlink', () => {
    let s = linkSalon(linkSalon(EMPTY, A), B)
    expect(selectSalon(s, 'nope')).toBe(s)
    s = selectSalon(s, 'demo-barber-co')
    expect(currentSalon(s)?.name).toBe('Demo Barber Co')
    s = unlinkSalon(s, 'demo-barber-co')
    expect(s).toMatchObject({ current: 'fade-lab' })
    expect(currentSalon(unlinkSalon(s, 'fade-lab'))).toBeNull()
  })
  it('parse: tolerant of junk', () => {
    expect(parseLinked(null)).toEqual(EMPTY)
    expect(parseLinked('{')).toEqual(EMPTY)
    expect(parseLinked(JSON.stringify({ salons: [{ slug: 'Bad Slug', name: 'x' }, { slug: 'ok', name: 'Ok', address: 5 }, 7], current: 'gone' })))
      .toEqual({ salons: [{ slug: 'ok', name: 'Ok', address: null, linked_at: '' }], current: 'ok' })
    const s = linkSalon(linkSalon(EMPTY, A, T0), B, T1)
    expect(parseLinked(JSON.stringify(s))).toEqual(s)
  })
  it('install referrer and link paths', () => {
    expect(salonFromReferrer('salon=demo-barber-co&utm_source=salon_page&utm_medium=get_the_app')).toBe('demo-barber-co')
    expect(salonFromReferrer('utm_source=google-play&utm_medium=organic')).toBeNull()
    expect(salonFromReferrer('salon=../etc')).toBeNull()
    expect(salonFromReferrer('')).toBeNull()
    expect(salonFromPath('/salon/demo-barber-co')).toBe('demo-barber-co')
    expect(salonFromPath('/salon/demo-barber-co/')).toBe('demo-barber-co')
    expect(salonFromPath('/b/abc')).toBeNull()
    expect(salonFromPath('/salon/a/b')).toBeNull()
  })
  it('booked salons are merged without changing the current one', () => {
    const s = linkSalon(EMPTY, A, T0)
    const m = mergeBookedSalons(s, [{ slug: 'fade-lab', name: 'Fade Lab', address: null }, { slug: 'demo-barber-co', name: 'X', address: null }, { slug: 'fade-lab', name: 'Fade Lab', address: null }], T1)
    expect(m.salons.map((x) => x.slug)).toEqual(['demo-barber-co', 'fade-lab'])
    expect(m.current).toBe('demo-barber-co')
    expect(mergeBookedSalons(m, [{ slug: 'fade-lab', name: 'Fade Lab', address: null }])).toBe(m)
    expect(mergeBookedSalons(EMPTY, [{ slug: 'fade-lab', name: 'Fade Lab', address: null }]).current).toBe('fade-lab')
  })
  it('initials like the web top bar', () => {
    expect(salonInitials('Demo Barber Co')).toBe('DB')
    expect(salonInitials('Chop')).toBe('CH')
    expect(salonInitials('  ')).toBe('N')
  })
})
