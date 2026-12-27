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

export type OwnerErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN' | 'NO_SALON' | 'NOT_FOUND' | 'INVALID_DATA' | 'UNAVAILABLE' | 'RATE_LIMITED' | 'SERVER_ERROR'

// ── Stage 2b: booking changes by the owner (/api/owner/bookings*) ────────────────────────────────────────
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const HM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

/** POST /api/owner/bookings: a walk-in or a phone booking. Price and duration come from the service. */
export const OwnerBookingCreate = z.object({
  master_id: z.string().uuid(),
  service_id: z.string().uuid(),
  date: YMD,
  time: HM,
  client_name: z.string().trim().min(2).max(100),
  client_phone: z.string().regex(/^\+[1-9]\d{6,14}$/).optional().or(z.literal('')),
  client_email: z.string().trim().email().max(254).optional().or(z.literal('')),
  /** email the client the usual confirmation (and SMS only if they agreed to SMS before) */
  notify_client: z.boolean().optional().default(true),
}).strict()
export type OwnerBookingCreate = z.infer<typeof OwnerBookingCreate>

/** PATCH /api/owner/bookings/:id: either a move (date + time [+ barber]) or a status. */
export const OwnerBookingPatch = z.union([
  z.object({ date: YMD, time: HM, master_id: z.string().uuid().optional(), notify_client: z.boolean().optional().default(true) }).strict(),
  z.object({ status: z.enum(['confirmed', 'completed', 'no_show']) }).strict(),
])
export type OwnerBookingPatch = z.infer<typeof OwnerBookingPatch>

/** POST /api/owner/bookings/:id/cancel */
export const OwnerBookingCancel = z.object({ notify_client: z.boolean().optional().default(true) }).strict()

export type OwnerBookingErrorCode =
  | OwnerErrorCode | 'NOT_FOUND' | 'NOT_ACTIVE' | 'SLOT_OCCUPIED' | 'past_slot' | 'too_far' | 'invalid_time' | string

// ── 2d: clients (GET /api/owner/clients) ──────────────────────────────────────────────────────────────────
export interface OwnerClient {
  /** p:<phone>, e:<email> or n:<name>: what the app passes back to list this client's bookings */
  key: string
  name: string
  phone: string | null
  email: string | null
  /** past visits that were not cancelled or no-show (done, or confirmed in the past) */
  visits: number
  no_shows: number
  last_visit: string | null
  next_visit: string | null
}
