# Spec 007 · Plan

## Repository
```
shared/                 types and zod: client-api.ts (006), owner-api.ts (new)
mobile-core/            extracted from mobile/: theme, ui, format, supabase (SecureStore), session, api, push
mobile/                 client app (parked, spec 006), moves onto mobile-core
mobile-business/        new: Expo SDK 58, expo-router, bundle app.noblelink.business
src/app/api/owner/*     new server routes for booking changes and the owner profile
```
- Metro `watchFolders`: `../shared`, `../mobile-core`.
- tsconfig paths `@shared/*`, `@core/*`.
- CI gets one more job, `mobile-business`: `npm ci`, `tsc`, `expo export` for iOS and Android.
- `vercel.json` ignores `mobile-business` and `mobile-core`.

## Auth
- The app uses supabase-js with the anon key and a SecureStore session, as in the client app.
- **Sign up:** `POST /api/auth/signup`, then the email OTP (`send-otp` / `verify-otp`), then `signInWithPassword`.
  Same routes as the web, with no changes expected (verify they do not depend on cookies).
- Every `/api/owner/*` request carries `Authorization: Bearer`. `requireOrgOwner` already accepts it.
- An account with `app_metadata.role = 'client'` (spec 006) is refused by `/api/owner/*`, and it cannot create a
  salon. One check, added to `requireOrgOwner`.

## Data
- **Settings (salon, hours, services, staff, blocks, vacations, logo, photos):** supabase-js + RLS, exactly like the
  web. An RLS review is part of 2a, with no policy changes expected.
- **New table `owner_devices`.** It is separate from `client_devices` because:
  1. `client_devices.client_id` references `client_accounts`, and owners are not client accounts;
  2. owner tokens need `org_id`, and later `staff_id`, for routing pushes;
  3. the two apps have different privacy and deletion paths.

  ```
  owner_devices(id, user_id → auth.users ON DELETE CASCADE, org_id → organizations ON DELETE CASCADE,
                expo_push_token UNIQUE, platform, push_new bool, push_cancel bool, push_move bool,
                last_seen_at)
  RLS on, no policies (server only)
  ```
- **Push sender:** `src/lib/client/push.ts` → `src/lib/push/expo.ts`, which both apps use. The client-specific
  `pushOrSms` stays in `client/`.
- SQL file: `specs/007-business-app/sql/owner_devices.sql`, steps 0 → 1 → 2. Ruslan runs it. Routes answer 404
  while the table is missing.

## Server routes (`/api/owner/*`, behind `BUSINESS_APP_ENABLED` for the app-only parts)
| Route | What | Reuses |
|---|---|---|
| `GET /api/owner/me` | user, org, subscription status, `billing_link` switch | `requireOrgOwner`, organizations |
| `POST /api/owner/bookings` | manual booking (walk-in / call) | `BookingRequest`, `slotTimes`, `create_booking`, overlap constraint, `notify.ts` |
| `PATCH /api/owner/bookings/:id` | move / status (done, no-show) | `move.ts`, `manage.ts` generalised to `by: 'owner'` |
| `POST /api/owner/bookings/:id/cancel` | cancel with client message | `notify.ts` |
| `POST/DELETE /api/owner/devices` | push tokens | new |
| `GET /api/owner/clients` | distinct clients by phone with counts | bookings of the org |
| `DELETE /api/owner/account` | deletion flow (open-questions.md §5) | Stripe cancel, `supabaseAdmin` |

- **Web dashboard migration (2b):** `BookingCalendar.tsx` stops writing bookings directly and stops calling
  `/api/email/reschedule` and `/api/sms/send`. It calls `/api/owner/bookings*`. RLS write access on bookings for
  owners can then be narrowed (separate SQL, later).
- **Push to owner:** in `notify.ts`, next to the owner email, for new / cancel / move by client. Quiet hours do not
  apply here, because these pushes are operational.

## App screens (expo-router)
```
(auth)/sign-in, sign-up, verify, reset
(onboarding)/salon, hours, services, barbers, done (link + QR)
(tabs)/today, week, clients, salon (settings), account
booking/[id], booking/new, block/new, qr, ai, works, billing, delete-account
```

## Testing
- vitest for every `/api/owner/*` route: owner, non-owner, client role, missing table → 404, slot taken → 409,
  notify called.
- Dashboard regression: the existing BookingCalendar flows, on mock Supabase with Playwright, as in earlier stages.
- App: `tsc` and `expo export` in CI. Each stage ends with an internal TestFlight build on Ruslan's iPhone.

## Risks
- **Apple review under 3.1.3(b)** (no IAP). Mitigation: no purchase UI outside the US, a remote switch for the US
  link, and IAP as a fallback (open-questions.md §4).
- **Moving the dashboard onto server routes** can break owner flows. Mitigation: route by route, behind tests,
  with the frozen SalonClient untouched.
- **Image uploads from phones** (size, HEIC). Mitigation: `expo-image-picker` with `quality` and resize, JPEG.
