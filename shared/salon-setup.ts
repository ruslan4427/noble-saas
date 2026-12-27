// Spec 007 · 2c: rules for setting up a salon from the business app. Same rules as the web onboarding and
// dashboard (src/app/onboarding/page.tsx, src/app/dashboard/page.tsx, src/components/StaffSchedule.tsx).
import { isReservedSlug } from './slugs'

export const CATEGORIES = ['Barbershop', 'Hair salon', 'Nail salon', 'Spa & wellness', 'Tattoo studio', 'Other'] as const
export const TIMEZONES: { id: string; label: string }[] = [
  { id: 'America/New_York', label: 'New York (ET)' }, { id: 'America/Chicago', label: 'Chicago (CT)' },
  { id: 'America/Denver', label: 'Denver (MT)' }, { id: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { id: 'America/Phoenix', label: 'Phoenix (AZ)' }, { id: 'America/Anchorage', label: 'Anchorage (AKT)' },
  { id: 'Pacific/Honolulu', label: 'Honolulu (HT)' },
]
/** The phone's zone when it is one we support, else New York (as the web default). */
export const defaultTimezone = (deviceTz: string | undefined) => TIMEZONES.some((t) => t.id === deviceTz) ? deviceTz! : 'America/New_York'

/** "Noble Barber Shop!" → "noble-barber-shop" (web onboarding: max 24 from the name; settings allow 32). */
export function slugify(name: string, max = 32): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, max).replace(/-$/, '')
}
export function slugError(slug: string): string | null {
  if (slug.length < 2) return 'The link needs at least 2 letters or numbers.'
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Use lowercase letters, numbers and dashes.'
  if (isReservedSlug(slug)) return 'This link is not available. Please choose another one.'
  return null
}

/** "$35", "35.5" → cents; null when not a price. */
export function priceToCents(raw: string): number | null {
  const t = raw.replace(/[$\s,]/g, '')
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null
  return Math.round(parseFloat(t) * 100)
}
export const DURATIONS = [15, 30, 45, 60, 75, 90, 120] as const

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export interface DayHours { day_of_week: number; is_day_off: boolean; work_start: string; work_end: string; break_start: string | null; break_end: string | null }
export const defaultWeek = (open = '09:00', close = '18:00'): DayHours[] =>
  DAYS.map((_, i) => ({ day_of_week: i, is_day_off: false, work_start: open, work_end: close, break_start: '13:00', break_end: '14:00' }))

const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
/** The first problem in a week of hours, as the web's validateScheduleRow, or null. */
export function weekError(week: DayHours[]): string | null {
  for (const d of week) {
    if (d.is_day_off) continue
    const name = DAYS[d.day_of_week]
    if (min(d.work_end) <= min(d.work_start)) return `${name}: closing time must be after opening time.`
    if (d.break_start && d.break_end) {
      if (min(d.break_end) <= min(d.break_start)) return `${name}: break end must be after break start.`
      if (min(d.break_start) < min(d.work_start) || min(d.break_end) > min(d.work_end)) return `${name}: the break must be within working hours.`
    }
  }
  return null
}
