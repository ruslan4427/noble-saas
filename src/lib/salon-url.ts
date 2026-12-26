// Salon page state in the URL (2026-12-26): ?step=time&svc=<id>&staff=<id>&date=YYYY-MM-DD&time=HH:MM.
// No personal data in the URL (name/phone/email live in sessionStorage). On reload or a shared link
// we restore as far as the choices are still valid and fall back softly to the first step that
// needs a new choice. Whether the slot is still free is checked later, once slots are loaded.
import { isHm, isId, isYmd } from '@/lib/url-state'

export type SalonStep = 'hero' | 'service' | 'staff' | 'time' | 'confirm'
const ORDER: SalonStep[] = ['hero', 'service', 'staff', 'time', 'confirm']

export interface SalonQuery { step: string | null; svc: string | null; staff: string | null; date: string | null; time: string | null }
export interface SalonPlan { step: SalonStep; svc: string | null; staff: string | null; date: string | null; time: string | null }

function addDaysYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export function planRestore(q: SalonQuery, ctx: { serviceIds: string[]; staffIds: string[]; todayYmd: string; days?: number }): SalonPlan {
  const none: SalonPlan = { step: 'hero', svc: null, staff: null, date: null, time: null }
  const want = ORDER.indexOf((q.step ?? '') as SalonStep)
  if (want <= 0) return none
  if (want === 1) return { ...none, step: 'service' }

  const svc = isId(q.svc) && ctx.serviceIds.includes(q.svc) ? q.svc : null
  if (!svc) return { ...none, step: 'service' }

  const staff = ctx.staffIds.length === 1 ? ctx.staffIds[0] : isId(q.staff) && ctx.staffIds.includes(q.staff) ? q.staff : null
  if (!staff) return { ...none, step: ctx.staffIds.length ? 'staff' : 'service', svc }
  if (want === 2 && ctx.staffIds.length > 1) return { ...none, step: 'staff', svc }

  const last = addDaysYmd(ctx.todayYmd, (ctx.days ?? 14) - 1)
  const date = isYmd(q.date) && q.date >= ctx.todayYmd && q.date <= last ? q.date : null
  const time = date && isHm(q.time) ? q.time : null
  if (want === 4 && date && time) return { step: 'confirm', svc, staff, date, time }
  return { step: 'time', svc, staff, date, time }
}

/** What the URL should say for the current state (null = remove). Done and hero clear everything. */
export function stateToQuery(s: { step: string; svc?: string | null; staff?: string | null; date?: string | null; time?: string | null }): Record<string, string | null> {
  if (s.step === 'hero' || s.step === 'done') return { step: null, svc: null, staff: null, date: null, time: null }
  return { step: s.step, svc: s.svc ?? null, staff: s.staff ?? null, date: s.date ?? null, time: s.time ?? null }
}
