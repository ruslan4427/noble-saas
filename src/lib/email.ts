import { Resend } from 'resend'
import * as T from '@/lib/email-templates'

// Lazy: constructing Resend without a key throws, and `next build` imports every route.
let _resend: Resend | null = null
const resend = { emails: { send: (...a: Parameters<Resend['emails']['send']>) => (_resend ??= new Resend(process.env.RESEND_API_KEY)).emails.send(...a) } }
const FROM = 'noblelink <notifications@noblelink.app>'
const NOREPLY = 'noblelink <noreply@noblelink.app>'

// Templates live in email-templates.ts (spec 005: Noble style, text part included).
const send = (from: string, to: string, e: T.Email) => resend.emails.send({ from, to, subject: e.subject, html: e.html, text: e.text })

type VisitIn = { salonName: string; masterName: string; serviceName: string; date: string; time: string; address?: string | null }

export async function sendBookingConfirmation(p: VisitIn & { to: string; clientName: string; price: number; manageUrl?: string | null }) {
  return send(FROM, p.to, T.clientConfirmed(p))
}

export async function sendBookingNotification(p: VisitIn & { to: string; clientName: string; clientPhone: string; price: number }) {
  return send(FROM, p.to, T.ownerNewBooking(p))
}

export async function sendBookingReminder(p: VisitIn & { to: string; clientName: string; manageUrl?: string | null }) {
  return send(NOREPLY, p.to, T.clientReminder(p))
}

export async function sendClientRescheduled(p: VisitIn & { to: string; clientName: string; was: string; by: 'client' | 'salon'; manageUrl?: string | null }) {
  return send(FROM, p.to, T.clientRescheduled(p))
}

export async function sendOwnerRescheduled(p: VisitIn & { to: string; clientName: string; clientPhone: string; was: string; by: 'client' | 'owner' }) {
  return send(FROM, p.to, T.ownerRescheduled(p))
}

export async function sendClientCancelled(p: VisitIn & { to: string; clientName: string; by: 'client' | 'salon'; bookUrl?: string | null }) {
  return send(FROM, p.to, T.clientCancelled(p))
}

export async function sendOwnerCancelled(p: VisitIn & { to: string; clientName: string; clientPhone: string }) {
  return send(FROM, p.to, T.ownerCancelled(p))
}

export async function sendTrialEnding(p: { to: string; ownerName: string; salonName: string; daysLeft: number }) {
  return send(FROM, p.to, T.trialEnding(p))
}

export async function sendPaymentSuccess(p: { to: string; ownerName: string; salonName: string; planName: string; amount: number }) {
  return send(FROM, p.to, T.paymentSuccess(p))
}
