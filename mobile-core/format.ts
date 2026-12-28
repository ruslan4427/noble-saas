/** "14:30" → "2:30 PM" (same as the web's toAmPm). */
export function amPm(t: string): string {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
export const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
export const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
export const price = (cents: number) => (cents ? `$${Math.round(cents / 100)}` : '')
/** Today in the salon's time zone, YYYY-MM-DD. */
export const todayIn = (tz: string) => new Date().toLocaleDateString('en-CA', { timeZone: tz })
export function nextDays(n: number, from: string): string[] {
  const [y, m, d] = from.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10))
}
// The web's formatter (#57): "+1 (303) 210-1850" also for numbers stored without + or the 1.
export { displayPhone, telHref } from '@shared/phone-display'
