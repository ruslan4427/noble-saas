// Spec 006 · the contract between the Noble client app and /api/client/*. Pure TypeScript + zod: no Next.js,
// no Node, no secrets. Imported by the web (via @shared/*) and by the Expo app in mobile/ (Metro watchFolders).
import { z } from 'zod'

/** Stage 1 accepts US/Canada numbers only (+1 and 10 digits). */
export const CLIENT_PHONE_RE = /^\+1\d{10}$/
/** Past bookings older than this are not shown (a recycled number must not reveal much). */
export const HISTORY_MONTHS = 12

export const MePatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
}).strict()
export type MePatch = z.infer<typeof MePatch>

export const BookingAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel') }),
  z.object({
    action: z.literal('reschedule'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
])
export type BookingAction = z.infer<typeof BookingAction>

export interface ClientMe {
  id: string
  phone: string
  name: string | null
  email: string | null
}

/** One booking as the app shows it. Only what the client already got in their own messages. */
export interface ClientBooking {
  id: string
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
  started: boolean
  window_hours: number
  changes_close_at: string
  tz: string
  org_id: string
  master_id: string
}

export interface ClientBookingsResponse { upcoming: ClientBooking[]; past: ClientBooking[] }

export type ClientErrorCode =
  | 'UNAVAILABLE' | 'UNAUTHORIZED' | 'PHONE_NOT_VERIFIED' | 'PHONE_NOT_SUPPORTED' | 'NOT_FOUND'
  | 'INVALID_DATA' | 'NOT_ACTIVE' | 'TOO_LATE' | 'SLOT_OCCUPIED' | 'TOO_MANY' | 'SERVER_ERROR'

/** Expo push token as issued by expo-notifications. */
export const EXPO_TOKEN_RE = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/
export const DeviceRegister = z.object({
  token: z.string().regex(EXPO_TOKEN_RE),
  platform: z.enum(['ios', 'android']),
}).strict()
export type DeviceRegister = z.infer<typeof DeviceRegister>

export const FavoriteBody = z.object({
  org_id: z.string().uuid(),
  staff_id: z.string().uuid().nullable().optional(),
}).strict()
export type FavoriteBody = z.infer<typeof FavoriteBody>

export interface ClientFavorite {
  org_id: string
  salon: { name: string; slug: string }
  staff_id: string | null
  barber: string | null
}

/** What a push carries for the app to open (no personal data beyond what the message text shows). */
export interface ClientPushData { kind: 'booking_confirmed' | 'booking_reminder' | 'booking_moved' | 'booking_cancelled'; booking_id: string }

/** A salon as the app shows it (the same public data as the salon page). */
export interface ClientSalon {
  id: string
  name: string
  slug: string
  phone: string | null
  address: string | null
  timezone: string
  services: { id: string; name: string; price_cents: number; duration_min: number }[]
  staff: { id: string; name: string; role: string | null; avatar_url: string | null }[]
  favorite: boolean
  favorite_staff: string[]
  /** The salon's colour (#rrggbb) as on the salon page; null = the Noble default. Older servers leave it out. */
  brand_color?: string | null
}

/** Exactly the consent the salon page shows (spec: the SMS consent text is never changed). */
export const SMS_CONSENT_TEXT = 'I agree to receive SMS reminders about my appointment. Reply STOP to opt out.'

/** Body of POST /api/bookings (the web's public booking endpoint; the app adds its Bearer session). */
export interface BookingCreate {
  org_id: string
  master_id: string
  service_id: string
  date: string
  time: string
  client_name: string
  client_phone: string
  client_email?: string | null
  sms_consent: boolean
}
