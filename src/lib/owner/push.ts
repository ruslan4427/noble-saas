// Spec 007 · push to the salon owner's phones (Noble Booking Business) on a new booking, a cancellation or a move
// by the client. In addition to the owner email, never instead of it. Nothing happens while the owner_devices SQL
// has not run or no phone is registered. Best effort: errors are logged, never thrown.
import type { OwnerPushData, OwnerPushKind } from '@shared/owner-api'
import { supabaseAdmin as db } from '@/lib/supabase-server'
import { sendExpo } from '@/lib/push/expo'
import { logger } from '@/lib/logger'
import { toAmPm } from '@/lib/time'

const PREF: Record<OwnerPushKind, 'push_new' | 'push_cancel' | 'push_move'> = { new: 'push_new', cancel: 'push_cancel', move: 'push_move' }
const TITLE: Record<OwnerPushKind, string> = { new: 'New booking', cancel: 'Booking cancelled', move: 'Booking moved' }

export interface OwnerPushVisit { bookingId: string; orgId: string; clientName: string; serviceName: string; date: string; time: string; masterName?: string | null }

/** "Riley · Haircut · Sat, Dec 27 at 4:00 PM · Marco" (date already formatted by the caller). */
export function ownerPushBody(v: OwnerPushVisit): string {
  return [v.clientName, v.serviceName, `${v.date} at ${toAmPm(v.time)}`, v.masterName].filter(Boolean).join(' · ')
}

export async function pushOwner(kind: OwnerPushKind, v: OwnerPushVisit): Promise<number> {
  try {
    const { data, error } = await db.from('owner_devices').select('expo_push_token').eq('org_id', v.orgId).eq(PREF[kind], true)
    if (error || !data?.length) return 0
    const tokens = (data as { expo_push_token: string }[]).map((d) => d.expo_push_token)
    const payload: OwnerPushData = { kind: `owner_booking_${kind}`, booking_id: v.bookingId, org_id: v.orgId }
    return await sendExpo(tokens, { title: TITLE[kind], body: ownerPushBody(v), data: { ...payload } },
      (dead) => db.from('owner_devices').delete().in('expo_push_token', dead))
  } catch (err) {
    logger.warn({ event: 'owner_push_failed', kind, err: String(err) })
    return 0
  }
}
