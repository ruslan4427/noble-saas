// Booking and account emails in the Noble style (spec 005, PR 1).
// Graphite on a cool light ground, system sans (web fonts do not load in most mail clients), no gold,
// no serif, no ✂. Client mail leads with the salon's name and ends with "Powered by Noble"; owner and
// account mail leads with Noble. Table layout and inline styles only: that is what Gmail/Outlook render.
// Every value from the database goes through escapeHtml. Each message also has a plain-text part.
import { storeLinks } from '@/lib/app-links'
import { escapeHtml } from '@/lib/html'
import { toAmPm } from '@/lib/time'
import { displayPhone } from './phone-display'

const C = {
  bg: '#f4f5f6', surface: '#ffffff', border: '#e3e5e8', ink: '#16181b', ink2: '#4b5058', muted: '#5f656e',
  btn: '#14171c', btnInk: '#ffffff', olive: '#4b6200', soft: '#eceef0',
}
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`
export const SITE = 'https://www.noblelink.app'

export interface Email { subject: string; html: string; text: string }
type Row = [label: string, value: string]

interface Layout {
  preheader: string
  /** salon = client mail (salon name on top, "Powered by Noble" below); noble = owner/account mail */
  brand: { kind: 'salon'; name: string } | { kind: 'noble' }
  title: string
  intro?: string
  rows?: Row[]
  /** rows shown struck through above the new ones (reschedule: the old time) */
  was?: string
  button?: { label: string; url: string }
  note?: string
  /** small store links under the note ("Get the Noble app"), only when store URLs are set */
  app?: { label: string; url: string }[]
}

const esc = escapeHtml

function header(b: Layout['brand']): string {
  if (b.kind === 'salon') {
    return `<td style="padding:0 0 20px 0;font:600 17px/24px ${FONT};color:${C.ink}">${esc(b.name)}</td>`
  }
  // Noble wordmark as live text plus the "held slot" as an olive block: SVG/web fonts are not reliable in mail.
  return `<td style="padding:0 0 20px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr>`
    + `<td style="vertical-align:middle;font-size:0;line-height:0"><div style="width:14px;height:10px;background:${C.olive};border-radius:4px"></div></td>`
    + `<td style="padding-left:8px;font:600 17px/24px ${FONT};color:${C.ink};letter-spacing:-0.01em">noblelink</td>`
    + `</tr></table></td>`
}

function rowsHtml(rows: Row[]): string {
  return rows.map(([k, v], i) =>
    `<tr><td style="padding:10px 0;${i ? `border-top:1px solid ${C.border};` : ''}font:400 14px/20px ${FONT};color:${C.muted};width:38%;vertical-align:top">${esc(k)}</td>`
    + `<td style="padding:10px 0;${i ? `border-top:1px solid ${C.border};` : ''}font:600 14px/20px ${FONT};color:${C.ink};vertical-align:top">${esc(v)}</td></tr>`).join('')
}

export function render(l: Layout): { html: string; text: string } {
  const footer = l.brand.kind === 'salon'
    ? `Powered by <a href="${SITE}" style="color:${C.ink2};text-decoration:none;font-weight:600">noblelink</a>`
    : `<a href="${SITE}" style="color:${C.ink2};text-decoration:none">noblelink.app</a>`
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(l.title)}</title></head>`
    + `<body style="margin:0;padding:0;background:${C.bg}">`
    + `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(l.preheader)}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:32px 16px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">`
    + `<tr>${header(l.brand)}</tr>`
    + `<tr><td style="background:${C.surface};border:1px solid ${C.border};border-radius:12px;padding:28px 24px">`
    + `<h1 style="margin:0 0 8px 0;font:600 22px/28px ${FONT};color:${C.ink};letter-spacing:-0.01em">${esc(l.title)}</h1>`
    + (l.intro ? `<p style="margin:0 0 20px 0;font:400 15px/22px ${FONT};color:${C.ink2}">${esc(l.intro)}</p>` : '')
    + (l.was ? `<p style="margin:0 0 4px 0;font:400 14px/20px ${FONT};color:${C.muted}">Was: <span style="text-decoration:line-through">${esc(l.was)}</span></p>` : '')
    + (l.rows?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 4px 0">${rowsHtml(l.rows)}</table>` : '')
    + (l.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 0 0"><tr><td style="background:${C.btn};border-radius:10px">`
      + `<a href="${esc(l.button.url)}" style="display:inline-block;padding:12px 20px;font:600 15px/20px ${FONT};color:${C.btnInk};text-decoration:none">${esc(l.button.label)}</a></td></tr></table>` : '')
    + (l.note ? `<p style="margin:20px 0 0 0;font:400 13px/19px ${FONT};color:${C.muted}">${esc(l.note)}</p>` : '')
    + (l.app?.length ? `<p style="margin:12px 0 0 0;font:400 13px/19px ${FONT};color:${C.muted}">Get the noblelink app: `
      + l.app.map((a) => `<a href="${esc(a.url)}" style="color:${C.ink2};font-weight:600">${esc(a.label)}</a>`).join(' · ') + `</p>` : '')
    + `</td></tr>`
    + `<tr><td style="padding:16px 4px 0 4px;font:400 12px/18px ${FONT};color:${C.muted};text-align:center">${footer}</td></tr>`
    + `</table></td></tr></table></body></html>`

  const text = [
    l.brand.kind === 'salon' ? l.brand.name : 'noblelink', '',
    l.title, l.intro ?? '', l.was ? `Was: ${l.was}` : '',
    ...(l.rows ?? []).map(([k, v]) => `${k}: ${v}`),
    l.button ? `\n${l.button.label}: ${l.button.url}` : '',
    l.note ? `\n${l.note}` : '',
    l.app?.length ? `Get the noblelink app: ${l.app.map((a) => `${a.label} ${a.url}`).join(' · ')}` : '',
    '', l.brand.kind === 'salon' ? 'Powered by noblelink.app' : 'noblelink.app',
  ].filter((s, i, a) => s !== '' || a[i - 1] !== '').join('\n').trim()
  return { html, text }
}

/** "2026-12-27" → "Sat, Dec 27" (the visit's own calendar day, no timezone shift). */
export function visitDate(ymd: string): string {
  return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

// ── Messages ────────────────────────────────────────────────────────────────────────────
export interface Visit {
  salonName: string
  masterName: string
  serviceName: string
  /** e.g. "Saturday, December 27, 2026" */
  date: string
  /** HH:MM (24 h, as stored) */
  time: string
  price?: number
  address?: string | null
}

const when = (v: Pick<Visit, 'date' | 'time'>) => `${v.date} at ${toAmPm(v.time)}`
const visitRows = (v: Visit): Row[] => [
  ['When', when(v)],
  ['Service', v.serviceName],
  ...(v.masterName ? [['Barber', v.masterName] as Row] : []),
  ...(typeof v.price === 'number' ? [['Price', `$${v.price}`] as Row] : []),
  ...(v.address ? [['Where', v.address] as Row] : []),
]
const manage = (url?: string | null) => (url ? { label: 'Manage booking', url } : undefined)
const manageNote = (url?: string | null) => (url
  ? 'Need to cancel or move it? Use Manage booking, no account needed.'
  : 'Need to cancel or move it? Contact the salon.')

export function clientConfirmed(v: Visit & { clientName: string; manageUrl?: string | null }): Email {
  return { subject: `Booked: ${v.serviceName}, ${when(v)} · ${v.salonName}`, ...render({
    preheader: `${when(v)} with ${v.masterName || v.salonName}.`,
    brand: { kind: 'salon', name: v.salonName },
    title: 'You’re booked', intro: `Hi ${v.clientName}, see you soon.`,
    rows: visitRows(v), button: manage(v.manageUrl), note: manageNote(v.manageUrl), app: appLinks(),
  }) }
}

function appLinks(): Layout['app'] {
  const { ios, android } = storeLinks()
  return [...(ios ? [{ label: 'App Store', url: ios }] : []), ...(android ? [{ label: 'Google Play', url: android }] : [])]
}

export function clientReminder(v: Visit & { clientName: string; manageUrl?: string | null }): Email {
  return { subject: `Reminder: ${toAmPm(v.time)} today · ${v.salonName}`, ...render({
    preheader: `Your appointment is at ${toAmPm(v.time)}.`,
    brand: { kind: 'salon', name: v.salonName },
    title: `See you at ${toAmPm(v.time)}`, intro: `Hi ${v.clientName}, a quick reminder about your appointment.`,
    rows: visitRows(v), button: manage(v.manageUrl), note: manageNote(v.manageUrl),
  }) }
}

export function clientRescheduled(v: Visit & { clientName: string; was: string; by: 'client' | 'salon'; manageUrl?: string | null }): Email {
  return { subject: `New time: ${when(v)} · ${v.salonName}`, ...render({
    preheader: `Your appointment moved to ${when(v)}.`,
    brand: { kind: 'salon', name: v.salonName },
    title: 'Your appointment has moved',
    intro: v.by === 'client' ? `Hi ${v.clientName}, done. Here is your new time.` : `Hi ${v.clientName}, the salon moved your appointment.`,
    was: v.was, rows: visitRows(v), button: manage(v.manageUrl), note: manageNote(v.manageUrl),
  }) }
}

export function clientCancelled(v: Visit & { clientName: string; by: 'client' | 'salon'; bookUrl?: string | null }): Email {
  return { subject: `Cancelled: ${when(v)} · ${v.salonName}`, ...render({
    preheader: `Your appointment on ${when(v)} is cancelled.`,
    brand: { kind: 'salon', name: v.salonName },
    title: 'Appointment cancelled',
    intro: v.by === 'client' ? `Hi ${v.clientName}, your appointment is cancelled. The time is free for others.` : `Hi ${v.clientName}, the salon cancelled your appointment.`,
    rows: visitRows({ ...v, price: undefined }),
    button: v.bookUrl ? { label: 'Book another time', url: v.bookUrl } : undefined,
  }) }
}

interface OwnerVisit extends Visit { clientName: string; clientPhone: string }
const ownerRows = (v: OwnerVisit): Row[] => [['Client', v.clientName], ['Phone', v.clientPhone && v.clientPhone !== '—' ? displayPhone(v.clientPhone) : '—'], ...visitRows({ ...v, address: null })]
const DASH = `${SITE}/dashboard`

export function ownerNewBooking(v: OwnerVisit): Email {
  return { subject: `New booking: ${v.clientName}, ${when(v)}`, ...render({
    preheader: `${v.serviceName} with ${v.masterName}.`, brand: { kind: 'noble' },
    title: 'New booking', intro: `${v.salonName} has a new booking.`,
    rows: ownerRows(v), button: { label: 'Open dashboard', url: DASH },
  }) }
}

export function ownerRescheduled(v: OwnerVisit & { was: string; by: 'client' | 'owner' }): Email {
  return { subject: `${v.by === 'client' ? 'Client rescheduled' : 'Rescheduled'}: ${v.clientName}, ${when(v)}`, ...render({
    preheader: v.was ? `Moved from ${v.was}.` : `Now ${when(v)}.`, brand: { kind: 'noble' },
    title: v.by === 'client' ? 'Client rescheduled' : 'Booking moved',
    intro: v.by === 'client' ? `${v.clientName} moved their booking at ${v.salonName}.` : `You moved a booking at ${v.salonName}. The client was told.`,
    was: v.was, rows: ownerRows(v), button: { label: 'Open dashboard', url: DASH },
  }) }
}

export function ownerCancelled(v: OwnerVisit): Email {
  return { subject: `Client cancelled: ${v.clientName}, ${when(v)}`, ...render({
    preheader: 'The slot is free again.', brand: { kind: 'noble' },
    title: 'Client cancelled', intro: `${v.clientName} cancelled their booking at ${v.salonName}. The slot is free again.`,
    rows: ownerRows(v), button: { label: 'Open dashboard', url: DASH },
  }) }
}

export function trialEnding(p: { ownerName: string; salonName: string; daysLeft: number }): Email {
  return { subject: `${p.daysLeft} days left in your noblelink trial`, ...render({
    preheader: 'Keep your booking page running.', brand: { kind: 'noble' },
    title: `${p.daysLeft} days left in your trial`,
    intro: `Hi ${p.ownerName}, the trial for ${p.salonName} ends soon. Choose a plan to keep your booking page and reminders running.`,
    button: { label: 'Choose a plan', url: `${SITE}/billing` },
  }) }
}

export function paymentSuccess(p: { ownerName: string; salonName: string; planName: string; amount: number }): Email {
  return { subject: `Payment confirmed: ${p.planName} plan`, ...render({
    preheader: 'Thanks for subscribing to noblelink.', brand: { kind: 'noble' },
    title: 'Payment confirmed', intro: `Hi ${p.ownerName}, thank you for subscribing.`,
    rows: [['Salon', p.salonName], ['Plan', p.planName], ['Amount', `$${p.amount}/mo`]],
    button: { label: 'Open dashboard', url: DASH },
  }) }
}
