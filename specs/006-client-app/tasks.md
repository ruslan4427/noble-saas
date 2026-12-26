# Spec 006 · Tasks (stage 1). Nothing starts before the spec is approved.

## 1a · API and data
- [ ] `shared/`: booking and salon types, zod schemas for `/api/client/*`, `salonNow`/`toAmPm` moved here (web re-exports; frozen SalonClient functions untouched)
- [ ] `sql/client_accounts.sql` final review → Ruslan runs it
- [ ] `src/lib/client-auth.ts`: session from the bearer token; verified phone; `role = client`; 404 when tables are missing
- [ ] `/api/client/me` GET/PATCH/DELETE (deletion removes devices, favorites, looks and files, auth user; bookings keep salon data)
- [ ] `/api/client/bookings`: by verified phone, last 12 months, all salons; fields as in the client's own messages
- [ ] cancel/reschedule via `manage.ts` with the phone-ownership check; same notifications
- [ ] `POST /api/bookings` accepts `client_account_id` only from a valid client session
- [ ] rate limits: OTP 3/h per phone, 10/h per IP; API 60/min per account
- [ ] tests: ownership (another phone gets 404), 12-month limit, deletion, no tables → 404, role guard (an owner session cannot use client routes and the reverse)

## 1b · App skeleton
- [ ] `mobile/` Expo app (TypeScript, expo-router), EAS config without secrets; Vercel ignore for `mobile/`
- [ ] sign-in: phone (+1) → code → name; session in SecureStore
- [ ] My bookings (upcoming/past), booking detail, cancel/reschedule with confirmation
- [ ] Settings: notifications, change phone (new OTP), privacy, terms, **delete account**
- [ ] accessibility: Dynamic Type, VoiceOver labels, 48 px targets, contrast as in the design system

## 1c · Booking and push
- [x] salon screen and native slot picker (`/api/availability`), Book again with the same service and barber
- [x] favorites (salon, barber)
- [x] push permission explainer → register the Expo token → `/api/client/devices`
- [x] `src/lib/client/push.ts` (`pushOrSms`, done in #63); reminders cron and confirmations use it; SMS fallback on push error; tests
- [ ] quiet hours for non-urgent pushes: deferred, today every push is transactional (confirmation, reminder) and goes out at once

## 1d · Links, legal, stores
- [ ] `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` (values from env vars)
- [ ] app handles `/salon/<slug>` and `/b/<token>`
- [ ] "Get the Noble app" on "You're booked!", in the confirmation email and on `/b/` (hidden until store URLs are set)
- [ ] saved AI looks (tick, private bucket, delete)
- [ ] Privacy and Terms: "Noble app" section; web `/account/delete` (OTP)
- [ ] store listings, screenshots (synthetic data), App Privacy labels, Data safety, review demo account
- [ ] TestFlight and Play internal testing → Ruslan checks on his phone

## 1e · Release
- [ ] review fixes → release with Ruslan's "yes" → metrics dashboard (installs after booking, repeat bookings in the app, SMS saved)
