// Convert 24h "HH:MM" to 12h "H:MM AM/PM"
export function toAmPm(time: string): string {
  if (!time || !time.includes(':')) return time
  const [h, m] = time.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, '0')} ${period}`
}

/** The salon's wall clock now: its calendar day (YYYY-MM-DD) and minutes since midnight. */
export function salonNow(tz?: string | null, at: Date = new Date()): { ymd: string; minutes: number } {
  let p: Record<string, string> = {}
  try {
    p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(at).map(x => [x.type, x.value]))
  } catch { return salonNow(undefined, at) } // unknown timezone → the browser's
  return { ymd: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}
