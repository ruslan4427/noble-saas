import { describe, it, expect } from 'vitest'
import * as T from './email-templates'

const visit = { salonName: 'Chop <Chop>', masterName: 'Marco', serviceName: 'Haircut', date: 'Sat, Dec 27', time: '16:00', price: 35 }
const all = (): [string, T.Email][] => [
  ['clientConfirmed', T.clientConfirmed({ ...visit, clientName: 'Riley', manageUrl: 'https://www.noblelink.app/b/abc' })],
  ['clientReminder', T.clientReminder({ ...visit, clientName: 'Riley' })],
  ['clientRescheduled', T.clientRescheduled({ ...visit, clientName: 'Riley', was: 'Fri, Dec 26 at 10:00 AM', by: 'client' })],
  ['clientCancelled', T.clientCancelled({ ...visit, clientName: 'Riley', by: 'client' })],
  ['ownerNewBooking', T.ownerNewBooking({ ...visit, clientName: 'Riley', clientPhone: '+13125550111' })],
  ['ownerRescheduled', T.ownerRescheduled({ ...visit, clientName: 'Riley', clientPhone: '+1', was: '', by: 'owner' })],
  ['ownerCancelled', T.ownerCancelled({ ...visit, clientName: 'Riley', clientPhone: '+1' })],
  ['trialEnding', T.trialEnding({ ownerName: 'Dana', salonName: 'Chop', daysLeft: 3 })],
  ['paymentSuccess', T.paymentSuccess({ ownerName: 'Dana', salonName: 'Chop', planName: 'Starter', amount: 15 })],
]

describe('Noble emails', () => {
  it('no old barbershop style: no serif, no gold, no scissors', () => {
    for (const [name, e] of all()) {
      const s = e.html + e.subject + e.text
      expect(s, name).not.toMatch(/Georgia|Times|[^-]serif|#C9A84C|✂/i)
    }
  })
  it('escapes values from the database', () => {
    const e = T.clientConfirmed({ ...visit, clientName: '<img src=x onerror=alert(1)>' })
    expect(e.html).not.toContain('<img src=x')
    expect(e.html).toContain('Chop &lt;Chop&gt;')
  })
  it('the manage button appears only with a link, and the note says how to change', () => {
    const withLink = T.clientConfirmed({ ...visit, clientName: 'R', manageUrl: 'https://www.noblelink.app/b/tok' })
    const without = T.clientConfirmed({ ...visit, clientName: 'R' })
    expect(withLink.html).toContain('href="https://www.noblelink.app/b/tok"')
    expect(withLink.text).toContain('Manage booking: https://www.noblelink.app/b/tok')
    expect(without.html).not.toContain('Manage booking')
    expect(without.text).toContain('Contact the salon')
  })
  it('client mail leads with the salon and ends with Powered by noblelink; owner mail leads with noblelink', () => {
    const c = T.clientReminder({ ...visit, clientName: 'R' })
    expect(c.text.split('\n')[0]).toBe('Chop <Chop>')
    expect(c.text).toContain('Powered by noblelink')
    const o = T.ownerCancelled({ ...visit, clientName: 'R', clientPhone: '+1' })
    expect(o.text.split('\n')[0]).toBe('noblelink')
    expect(o.subject).toBe('Client cancelled: R, Sat, Dec 27 at 4:00 PM')
  })
  it('reschedule shows the old time struck through', () => {
    const e = T.clientRescheduled({ ...visit, clientName: 'R', was: 'Fri, Dec 26 at 10:00 AM', by: 'salon' })
    expect(e.html).toMatch(/line-through">Fri, Dec 26 at 10:00 AM/)
    expect(e.text).toContain('Was: Fri, Dec 26 at 10:00 AM')
  })
  it('every message has a subject, html and text', () => {
    for (const [name, e] of all()) {
      expect(e.subject.length, name).toBeGreaterThan(5)
      expect(e.html.startsWith('<!doctype html>'), name).toBe(true)
      expect(e.text.length, name).toBeGreaterThan(20)
    }
  })
})

describe('Get the noblelink app (spec 006)', () => {
  const v = { ...visit, clientName: 'R' }
  it('hidden while store URLs are unset, shown in the confirmation when set', () => {
    expect(T.clientConfirmed(v).text).not.toContain('Get the noblelink app')
    process.env.NEXT_PUBLIC_APP_STORE_URL = 'https://apps.apple.com/app/id1'
    try {
      const e = T.clientConfirmed(v)
      expect(e.text).toContain('Get the noblelink app: App Store https://apps.apple.com/app/id1')
      expect(e.html).toContain('href="https://apps.apple.com/app/id1"')
      expect(T.clientReminder(v).text).not.toContain('Get the noblelink app')
    } finally { delete process.env.NEXT_PUBLIC_APP_STORE_URL }
  })
})
