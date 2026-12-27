// Wall-clock time in the salon's time zone ↔ UTC, for the business app (blocks, walk-ins). Same method as the
// server's localToUtcMs (src/lib/slots.ts), so a block made in the app means the same minutes to the server.

/** "YYYY-MM-DD" + minutes after midnight in `tz` → UTC ms. */
export function salonToUtcMs(date: string, minutes: number, tz: string): number {
  const h = Math.floor(minutes / 60), m = minutes % 60
  const utcMs = Date.parse(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date(utcMs))
  const get = (t: string) => parseInt(parts.find((p) => p.type === t)!.value, 10)
  const offsetMs = utcMs - Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'))
  return utcMs + offsetMs
}

/** UTC instant → { date: "YYYY-MM-DD", time: "HH:MM" } on the salon's clock. */
export function utcToSalon(ms: number, tz: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}` }
}

export const hm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/**
 * Times a walk-in can be logged for today: every `step` minutes from 12 hours ago (not before midnight)
 * up to now, latest first. The server allows the same 12 hours (OWNER_PAST_GRACE_MS).
 */
export function walkInTimes(tz: string, nowMs = Date.now(), step = 15, graceHours = 12): string[] {
  const now = utcToSalon(nowMs, tz)
  const [h, m] = now.time.split(':').map(Number)
  const nowMin = h * 60 + m
  const from = Math.max(0, nowMin - graceHours * 60)
  const out: string[] = []
  for (let t = Math.floor(nowMin / step) * step; t >= from; t -= step) out.push(hm(t))
  return out
}
