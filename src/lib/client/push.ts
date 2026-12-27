// Spec 006 · push first, SMS as the fallback (Ruslan, 2026-12-26). A client with the Noble app and push on gets
// confirmations and reminders as push; the SMS goes only if there is no enabled device, every push failed, or the
// client asked for SMS too. Dark unless CLIENT_APP_ENABLED=true and the client tables exist: then nothing changes.
import type { ClientPushData } from '@shared/client-api'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { clientAppOn } from '@/lib/client/auth'
import { sendExpo } from '@/lib/push/expo'

export { EXPO_PUSH_URL } from '@/lib/push/expo'

export interface PushMessage { title: string; body: string; data: ClientPushData }
interface Target { tokens: string[]; smsToo: boolean }

/** Enabled devices of the account with this (verified) phone; empty when the feature is dark. */
export async function pushTargets(phone: string | null): Promise<Target> {
  const none = { tokens: [], smsToo: true }
  if (!phone || !clientAppOn()) return none
  const { data: acc, error } = await db.from('client_accounts').select('id, notify_sms_too').eq('phone', phone).maybeSingle()
  if (error || !acc) return none
  const { data: devs } = await db.from('client_devices').select('expo_push_token').eq('client_id', acc.id).eq('push_enabled', true)
  return { tokens: (devs ?? []).map((d: { expo_push_token: string }) => d.expo_push_token), smsToo: !!acc.notify_sms_too }
}

/** Sends through Expo; returns how many tickets came back ok. Dead tokens are switched off. */
export function sendPush(tokens: string[], msg: PushMessage): Promise<number> {
  return sendExpo(tokens, { ...msg, data: { ...msg.data } }, (dead) => db.from('client_devices').update({ push_enabled: false }).in('expo_push_token', dead))
}

/** Push to the client's app if possible; run `sms` unless a push went out and the client did not ask for SMS too. */
export async function pushOrSms(phone: string | null, msg: PushMessage, sms: () => Promise<unknown>): Promise<'push' | 'push+sms' | 'sms'> {
  const t = await pushTargets(phone)
  const sent = await sendPush(t.tokens, msg)
  if (sent > 0 && !t.smsToo) return 'push'
  await sms()
  return sent > 0 ? 'push+sms' : 'sms'
}
