// Spec 006 stage C: what the "Manage booking" screen shows, shared by the web page (/b/<token>, ManageClient)
// and the client app (/b/<token> and booking/<id>). Pure: no React, no fetch.

/** The fields both the token API (/api/manage/<token>) and the client API (/api/client/bookings/<id>) return. */
export interface ManageView {
  salon: { name: string; slug: string; phone: string | null; address: string | null }
  barber: string
  service: string
  date: string
  time: string
  duration_min: number
  price_cents: number
  status: string
  active: boolean
  can_change: boolean
  window_hours: number
  org_id: string
  master_id: string
  started?: boolean
  tz?: string
  changes_close_at?: string
  /** Only the token API: the web greets the client by first name. */
  client_first_name?: string
}

/** The manage link's token, as the web checks it (src/lib/booking/manage-token.ts). */
export const MANAGE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

/** The card's overline, as on the web. */
export function manageOverline(v: Pick<ManageView, 'status' | 'active'>): 'Cancelled' | 'Your booking' | 'Past booking' {
  return v.status === 'cancelled' ? 'Cancelled' : v.active ? 'Your booking' : 'Past booking'
}

/** "11:00 AM" in the salon's time zone; adds the day when it was not the visit day. Null when unknown. */
export function closedAt(v: Pick<ManageView, 'changes_close_at' | 'tz' | 'date'>): string | null {
  if (!v.changes_close_at) return null
  const at = new Date(v.changes_close_at)
  if (Number.isNaN(at.getTime())) return null
  const tz = v.tz || 'America/New_York'
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz })
  const ymd = at.toLocaleDateString('en-CA', { timeZone: tz })
  return ymd === v.date ? time : `${time} on ${at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz })}`
}

/** The lines of the "can't change online" card, word for word as on the web. */
export function closedLines(v: Pick<ManageView, 'started' | 'window_hours' | 'changes_close_at' | 'tz' | 'date' | 'salon'>): { title: string; sub?: string; contact: string } {
  const contact = v.salon.phone ? 'To cancel or move it, call the salon.' : 'To cancel or move it, contact the salon.'
  if (v.started || v.window_hours === 0) return { title: 'This visit has started or passed, so it can’t be changed online.', contact }
  const at = closedAt(v)
  return {
    title: at ? `Online changes closed at ${at}.` : 'Online changes are closed.',
    sub: `This salon closes them ${v.window_hours} ${v.window_hours === 1 ? 'hour' : 'hours'} before the visit.`,
    contact,
  }
}

/** Service with price, as the web's Service row: "Haircut · $35". */
export function serviceLine(v: Pick<ManageView, 'service' | 'price_cents'>): string {
  return v.price_cents ? `${v.service} · $${Math.round(v.price_cents / 100)}` : v.service
}
