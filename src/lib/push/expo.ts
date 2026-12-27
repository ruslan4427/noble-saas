// Expo push for both Noble apps. Returns how many tickets came back ok; tokens Expo reports as
// DeviceNotRegistered are handed to `onDead` so each app can drop them from its own table.
import { logger } from '@/lib/logger'

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'

export interface ExpoMessage { title: string; body: string; data: Record<string, unknown> }

export async function sendExpo(tokens: string[], msg: ExpoMessage, onDead: (tokens: string[]) => PromiseLike<unknown>): Promise<number> {
  if (!tokens.length) return 0
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(tokens.map((to) => ({ to, title: msg.title, body: msg.body, data: msg.data, sound: 'default', priority: 'high' }))),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) { logger.warn({ event: 'push_http_failed', status: res.status }); return 0 }
    const tickets = ((await res.json()) as { data?: { status: string; details?: { error?: string } }[] }).data ?? []
    const dead = tokens.filter((_, i) => tickets[i]?.status === 'error' && tickets[i]?.details?.error === 'DeviceNotRegistered')
    if (dead.length) await onDead(dead)
    return tickets.filter((t) => t.status === 'ok').length
  } catch (err) {
    logger.warn({ event: 'push_failed', err: String(err) })
    return 0
  }
}
