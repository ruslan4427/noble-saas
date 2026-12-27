// Spec 007 · contract between the web API (/api/owner/*) and the Noble Booking Business app. Pure TS + zod.
import { z } from 'zod'

export const OWNER_EXPO_TOKEN_RE = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/

/** POST /api/owner/devices: register this phone for the salon's pushes; the three switches are optional. */
export const OwnerDeviceRegister = z.object({
  token: z.string().regex(OWNER_EXPO_TOKEN_RE),
  platform: z.enum(['ios', 'android']),
  push_new: z.boolean().optional(),
  push_cancel: z.boolean().optional(),
  push_move: z.boolean().optional(),
}).strict()
export type OwnerDeviceRegister = z.infer<typeof OwnerDeviceRegister>

export interface OwnerDevicePrefs { push_new: boolean; push_cancel: boolean; push_move: boolean }

export interface OwnerMe {
  user: { id: string; email: string | null; name: string | null }
  salon: { id: string; name: string; slug: string; timezone: string; sub_status: string | null; trial_ends_at: string | null } | null
  /** Remote switch for the US-storefront "Manage plan" link (spec 007 research §4). */
  billing_link: boolean
  /** false while the owner_devices SQL has not run (push not available yet). */
  push_available: boolean
}

export type OwnerPushKind = 'new' | 'cancel' | 'move'
/** `data` of an owner push: the app opens the booking. */
export interface OwnerPushData { kind: `owner_booking_${OwnerPushKind}`; booking_id: string; org_id: string }

export type OwnerErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN' | 'NO_SALON' | 'INVALID_DATA' | 'UNAVAILABLE' | 'RATE_LIMITED' | 'SERVER_ERROR'
