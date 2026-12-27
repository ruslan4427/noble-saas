# Spec 007 · Research (2026-12-27)

Store rules and court decisions change. Each item marked **(verify)** must be checked again before submission.

## 1. What exists today (noble-saas)
- **Owner auth:** Supabase email + password (`signInWithPassword`). Email confirmation by our own OTP
  (`/api/auth/signup`, `/api/auth/send-otp`, `/api/auth/verify-otp`), reset through `/api/auth/send-reset`.
- **Dashboard data access:** the web dashboard writes most data **directly from the browser** through supabase-js
  and RLS. This covers:
  - organizations, staff, services, `staff_schedule`, `vacation_blocks`, `calendar_blocks`;
  - avatars in Storage;
  - bookings: status change and move (`BookingCalendar.tsx`).

  After a move, the browser calls `/api/email/reschedule` and `/api/sms/send` itself. So part of the booking logic
  lives in the client.
- **Server booking logic:** `src/lib/booking/{request,move,manage,notify}.ts`, `src/lib/slots.ts`, plus the
  `create_booking` function and an `EXCLUDE USING GIST` overlap constraint in the database. `POST /api/bookings` is
  server-only (spec 001).
- **Auth helpers:**
  - `getSessionUser(req)` accepts `Authorization: Bearer`, so the app can call the same routes.
  - `requireOrgOwner` and `requireBookingOwner` already exist.
- **Live updates:** realtime on `bookings` (spec 004, `src/lib/bookings-live.ts`).
- **Push:** `src/lib/client/push.ts` sends through Expo push. Its tokens live in `client_devices`, which has a
  foreign key to `client_accounts`.
- **Staff** have no logins. One owner per salon.

## 2. App structure: separate `mobile-business/` vs one `mobile/` with two configs
| | Separate app `mobile-business/` (recommended) | One `mobile/` with `APP_VARIANT` configs |
|---|---|---|
| Routes | its own expo-router tree | one tree, so screens of the other app must be hidden by variant at runtime |
| Bundle size and review | only owner code ships; review sees one clear purpose | both apps' code ships in each binary; reviewers may see unused flows |
| Dependencies | camera, image picker, QR, view-shot only here | the client app gets them too |
| Shared code | `shared/` (types, zod) + a small `mobile-core/` package (theme, ui, supabase session, api client, push) | shared by default |
| CI | one more job (`tsc` + `expo export`) | one job, two exports |
| Expo guidance | separate apps in a monorepo is the usual pattern; app variants are meant for dev/preview/prod of **one** app | |

**Recommendation:** a separate `mobile-business/`, plus `mobile-core/` extracted from `mobile/`. Its contents:
- `theme.ts`, `ui.tsx`, `format.ts`;
- the SecureStore supabase client;
- the session provider;
- the API client;
- push registration.

The parked client app keeps working on top of the same core.

## 3. Server: new `/api/owner/*` or reuse
- **Simple settings** (salon, hours, services, staff, blocks, vacations) stay on **supabase-js + RLS**, as on the web.
  The rules already live in RLS, and a second API for them would be duplication.
  - **Risk:** RLS must be correct for a Bearer-session client. It is the same JWT as the web browser, so nothing new.
- **Booking changes** (manual booking, move, cancel, status) move to **server routes `/api/owner/bookings*`**:
  - manual booking: reuse `slotTimes`, the `create_booking` path and the overlap constraint from `POST /api/bookings`;
  - move: reuse `move.ts` / `manage.ts`, generalised to `by: 'owner'`;
  - notifications (email, SMS, push): `notify.ts`, on the server.

  Then the **web dashboard is moved onto the same routes** (stage 2b). One logic serves both, and the browser stops
  calling `/api/email/*` and `/api/sms/send` itself.
- **Guards:** every `/api/owner/*` route runs `requireOrgOwner` / `requireBookingOwner`, rate limits through
  `rate_limit_hit`, and zod bodies in `shared/owner-api.ts`.

## 4. Payments for the subscription
**Apple, App Review Guidelines** ([developer.apple.com/app-store/review/guidelines](https://developer.apple.com/app-store/review/guidelines/), read 2026-12-27):
- 3.1.1: unlocking features or subscriptions in the app uses in-app purchase.
- 3.1.1(a): entitlements for links to other purchase methods "are not required for developers to include buttons,
  external links, or other calls to action in their United States storefront apps".
- 3.1.3: apps "cannot, within the app, encourage users to use a purchasing method other than in-app purchase, except
  for apps on the United States storefront".
- 3.1.3(b), Multiplatform: access to subscriptions bought on the web is allowed, "provided those items are also
  available as in-app purchases". This is the clause a reviewer may cite if the app has no IAP.
- 3.1.3(f), free companion apps without IAP: limited to VoIP, cloud storage, email and web hosting, so it does not
  cover us.

**Court timeline** (summary from [tiun.io](https://tiun.io/blog/ios-external-payments-us-cost-2026), a vendor blog;
verify against the court docket):
- **Apr 30, 2025:** Epic v. Apple contempt order. No commission on purchases through external links in the US.
- **Dec 11, 2025:** the Ninth Circuit upheld the contempt finding but sent the "zero commission" part back to set a
  rate.
- **Jun 30, 2026:** the Supreme Court granted certiorari.
- **Today:** the US commission is zero until a rate is set.

**Google Play** ([Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738),
[US programs](https://support.google.com/googleplay/android-developer/answer/15582165)):
- Digital subscriptions use Play billing.
- Apps "may not lead users to a payment method other than Google Play's billing system", except in the
  external-links / alternative-billing programs.
- In the US those programs exist since the Epic v. Google injunction (Oct 2025), and they carry service fees.
  Reporting and fees start in **2026–2027 (verify dates)**.
- Consumption-only apps (sign in, use what was bought elsewhere, no purchase UI and no call to action) are the
  common practice for SaaS companions. **(verify for our category)**

**Recommendation:**
- Stripe on the web stays the only checkout.
- **iOS, US storefront:** a "Manage plan" button that opens `noblelink.app/billing` in the browser.
  - Shown only when the StoreKit storefront is USA.
  - Behind a remote switch (`/api/owner/me` returns `billing_link: true|false`), so it can be removed without a
    release.
- **Everywhere else:** status only, with neutral text. No link, no price, no "subscribe".
- **No IAP in the MVP.** If Apple rejects under 3.1.3(b), the options are in open-questions.md §4.

## 5. Store names (App Store search API, US, 2026-12-27)
| Name | Exact match in the App Store | Close names | Note |
|---|---|---|---|
| Noble Business | none | NobleBank Business Mobile | free; generic |
| Noble for Barbers | none | **Noble Barber**, Noble Haircuts | too close to existing barber apps |
| Noble Pro | none | **NoblePro Firmware update** | conflicts |
| Noble Booking Business | none | none | free; pairs with the parked "Noble Booking" |
| Noble Studio | none | none | free; does not say "booking" |
| Noble Owner | none | none | free; reads odd |

Google Play search was not checked (no public API). **(verify in Play Console before creating the listing)**

**Recommendation:** "Noble Booking Business" (22 characters), or "Noble Business" with the subtitle
"Bookings for barbers".
- Bundle and package: `app.noblelink.business`.
- The parked client app keeps "Noble Booking" in App Store Connect.

## 6. Account deletion
- **Apple 5.1.1(v):** account deletion must be available in the app. Not only deactivation, and not only "email us".
  - The app may ask for confirmation.
  - It may explain consequences, for example that an active subscription is billed by Stripe and must be cancelled.
- **Google Play:** in-app deletion plus a web page to request it. `/account/delete` exists; it gets an owner section.
- **Our case:** deleting the owner removes a business that clients have booked with. Proposal: open-questions.md §5.

## 7. Libraries (Expo SDK 58; verify each with `npx expo install`)
| Feature | Library |
|---|---|
| Camera and photo library | `expo-image-picker` |
| QR code | `react-native-qrcode-svg` (+ `react-native-svg`) |
| Save QR to Photos | `react-native-view-shot` + `expo-media-library` (asks for "add photos only" permission) |
| Share sheet | React Native `Share`, or `expo-sharing` for the image |
| Push | `expo-notifications` (as in the client app) |
| Live updates | supabase-js realtime channel on `bookings` filtered by `org_id` (as the web) |
