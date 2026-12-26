import { describe, it, expect } from 'vitest'
import { planRestore, stateToQuery } from './salon-url'
import { withParams } from './url-state'

const ctx = { serviceIds: ['v1', 'v2'], staffIds: ['s1', 's2'], todayYmd: '2026-12-26' }
const q = (o: Partial<Record<'step' | 'svc' | 'staff' | 'date' | 'time', string>>) => ({ step: null, svc: null, staff: null, date: null, time: null, ...o })

describe('salon URL restore', () => {
  it('full confirm link restores everything', () => {
    expect(planRestore(q({ step: 'confirm', svc: 'v1', staff: 's2', date: '2026-12-28', time: '10:30' }), ctx))
      .toEqual({ step: 'confirm', svc: 'v1', staff: 's2', date: '2026-12-28', time: '10:30' })
  })
  it('service gone → back to service step, nothing else kept', () => {
    expect(planRestore(q({ step: 'confirm', svc: 'deleted', staff: 's1', date: '2026-12-28', time: '10:30' }), ctx)).toMatchObject({ step: 'service', svc: null, staff: null })
  })
  it('barber gone → staff step with the service kept', () => {
    expect(planRestore(q({ step: 'time', svc: 'v2', staff: 'gone' }), ctx)).toEqual({ step: 'staff', svc: 'v2', staff: null, date: null, time: null })
  })
  it('a past or too-far date → time step without date/time', () => {
    expect(planRestore(q({ step: 'confirm', svc: 'v1', staff: 's1', date: '2026-12-25', time: '10:00' }), ctx)).toMatchObject({ step: 'time', date: null, time: null })
    expect(planRestore(q({ step: 'confirm', svc: 'v1', staff: 's1', date: '2027-01-09', time: '10:00' }), ctx)).toMatchObject({ step: 'time', date: null })
    expect(planRestore(q({ step: 'time', svc: 'v1', staff: 's1', date: '2027-01-08' }), ctx)).toMatchObject({ step: 'time', date: '2027-01-08' })
  })
  it('one barber is picked automatically; garbage and done are ignored', () => {
    expect(planRestore(q({ step: 'time', svc: 'v1' }), { ...ctx, staffIds: ['only'] })).toMatchObject({ step: 'time', staff: 'only' })
    expect(planRestore(q({ step: 'done', svc: 'v1' }), ctx).step).toBe('hero')
    expect(planRestore(q({ step: 'confirm', svc: 'v1', staff: 's1', date: '2026-12-28', time: '25:99' }), ctx)).toMatchObject({ step: 'time', time: null })
    expect(planRestore(q({ step: 'time', svc: "v1'><script>", staff: 's1' }), ctx).step).toBe('service')
  })
  it('the URL never carries personal data and is cleared on done', () => {
    const qs = stateToQuery({ step: 'confirm', svc: 'v1', staff: 's1', date: '2026-12-28', time: '10:30' })
    expect(Object.keys(qs).sort()).toEqual(['date', 'staff', 'step', 'svc', 'time'])
    expect(withParams('?step=confirm&svc=v1&utm_source=ig', stateToQuery({ step: 'done' }))).toBe('?utm_source=ig')
  })
})
