# Spec 006 · Research

Facts were checked in this repo and in `~/lexora` (read only). Store and vendor rules and prices are as I know them
as of late 2026. Each one marked **(verify)** must be checked on the vendor's page before we pay or submit.

## 1. What exists today (noble-saas)
- **Owners:** Supabase Auth with email + password and an email OTP from our own `email_otps` table
  (`/api/auth/send-otp`, `/api/auth/verify-otp`). No phone auth is configured.
- **Clients:** no accounts.
  - A booking stores `client_name`, `client_phone` (E.164, validated by `/^\+[1-9]\d{6,14}$/`) and `client_email`.
  - SMS consent is stored per (org, phone) in `sms_consent`.
- **Manage booking (spec 005):** `/b/<token>` with hashed 256-bit tokens in `booking_links`. Server logic lives in
  `src/lib/booking/manage.ts` (`loadManaged`, `cancelByClient`, `rescheduleByClient`) and `move.ts`. The app can reuse
  these functions behind a new auth check (verified phone instead of a token).
- **Reminders:** cron `/api/cron/reminders` sends email plus SMS (Twilio REST, no SDK) about 2 h before the visit.
- **AI looks (spec 003):** stored per booking with retention rules and consent records (`ai_looks`, `ai_consents`).
- **Hosting and deploys:**
  - Vercel builds the repo root (Next.js 16).
  - `vercel.json` skips deploys when only `*.md`, `marketing_system` or `.github` change. A `mobile/` folder must be
    added to that list, so app commits do not redeploy the web.
- **The repo is public.** No keys, team IDs or personal data may go into the app code or into specs.

## 2. Lexora (how Ruslan's other app is built)
- **Lexora is Flutter, not Expo/React Native.** It uses `supabase_flutter`, Riverpod, go_router, Firebase (push) and
  Sign in with Apple + Google.
- It has an Apple developer team and App Store Connect setup, and it went through TestFlight work (its STATUS
  mentions IPA uploads and ASC settings).
- So Ruslan already has an Apple Developer membership. Whether it is an individual or an organization account
  matters for the seller name shown in the store (open question).
- **What we can reuse from Lexora:** release experience and ASC know-how. Code reuse is not possible because the
  languages differ.

## 3. Framework: Expo (React Native) vs Flutter
| | Expo / React Native | Flutter (as Lexora) |
|---|---|---|
| Shared code with the web | TypeScript: zod schemas, `time.ts`, slot helpers and API types can be shared | none (Dart) |
| Push | Expo push service (free); one API for APNs and FCM | Firebase Cloud Messaging (Lexora already has it) |
| Builds | EAS Build in the cloud, so no local Xcode is needed for routine builds | local Xcode/Gradle (Lexora's path) |
| OTA fixes | EAS Update: JS fixes without store review (within the rules) | needs a new store build |
| Ruslan's experience | new | existing |

**Recommendation: Expo.** It shares TypeScript with the web, push is simpler, cloud builds are available and fixes
can ship over the air. The Office brief also named Expo. Flutter stays the fallback if Ruslan prefers one stack for
his apps (open question).

## 4. Where the code lives
- **Option A (recommended): `mobile/` folder inside noble-saas.**
  - It has its own `package.json`. Not an npm workspace, so the Vercel root build does not change.
  - Shared code goes into `shared/` (pure TS, no Next imports): API contract types and zod schemas, time helpers.
    Metro `watchFolders` makes it available to the app. The web imports it via a tsconfig path.
  - One PR can change the API and the app together.
- **Option B: separate repo `noble-client-app`.**
  - Cleaner CI, but the API types get copied and drift.
  - Choose it only if the app ever has to be private while the web is public.

## 5. Client auth: Supabase phone OTP vs our own OTP
- **Supabase Auth phone OTP (recommended).**
  - We get sessions, refresh tokens, `auth.uid()` and `phone_confirmed_at` for free. Supabase has documented
    support for Twilio / Twilio Verify as the SMS provider.
  - Needs a dashboard setting (phone provider + Twilio credentials), which Ruslan sets. Agents do not touch
    Supabase settings.
  - Client users live in the same `auth.users` as owners. Guard: a client account has `app_metadata.role =
    'client'` (set by our server after the first sign-in), and the owner checks (`requireOrgOwner`) already require
    owning an org.
  - Extra guard: the dashboard rejects sessions without an org, as it does today.
- **Our own OTP (like `email_otps`).** Full control, but we would have to issue and verify our own JWTs, refresh
  tokens and revocation. More code, more risk. Not recommended.
- **SMS pumping / toll fraud is the main OTP risk.**
  - Allow +1 numbers only.
  - Rate limit per phone (3 per hour) and per IP/device (10 per hour), using our `rate_limit_hit`.
  - Decision (2026-12-26): OTP through **Twilio Verify**, ≈ $0.05 per successful verification plus the SMS channel
    fee. Our Sole Proprietor 10DLC campaign has no OTP use case and cannot get one without a resubmission; Verify needs
    no campaign. Verify Fraud Guard and Geo permissions (US/CA) on. Details in open-questions.md.
  - Watch the cost metric in spec.md.

## 6. Push
- **Expo push service:** free; the app registers an Expo push token per device. The server sends through
  `https://exp.host/--/api/v2/push/send` (verify the current endpoint and limits).
- **Consent:** iOS asks the system permission after sign-in, with our own explainer screen first ("We'll remind you
  2 hours before your visit"). Android 13+ needs the runtime permission too.
- **Types:** transactional only (confirmation, change, reminder). No marketing push in stage 1, so no
  marketing-consent flow is needed.
- **Quiet hours:**
  - Reminders always go, because they are tied to the visit time.
  - Any non-urgent push (for example "your look was saved") is held between 21:00 and 08:00 in the salon's time zone.
- **SMS fallback:** if the push ticket or receipt says `DeviceNotRegistered` or an error, drop the token and send
  the SMS, under today's SMS consent rules.

## 7. Deep links
- **iOS universal links:** `https://www.noblelink.app/.well-known/apple-app-site-association` (a Next route
  handler, `application/json`) lists `/salon/*` and `/b/*` for the app ID. The app has the Associated Domains
  entitlement `applinks:www.noblelink.app`.
- **Android App Links:** `/.well-known/assetlinks.json` with the app's SHA-256 certificate fingerprint, from Play
  App Signing. The intent filter uses `autoVerify`.
- **In the app:**
  - `/salon/<slug>` opens the salon screen.
  - `/b/<token>` opens the booking. The app calls the spec 005 API with the token, so it works even when the
    client is not signed in.
- **Not installed:** the website opens as today, with nothing in between.

## 8. Store rules (verify each before submission)
- **Apple guideline 4.2 (minimum functionality):** an app that only wraps the website is rejected. Ours has native
  sign-in, push reminders, favorites and cross-salon history, and is not a WebView of the booking page. Booking
  screens are native and use the API.
- **Apple guideline 4.8 (Login services):** Sign in with Apple (or an equivalent) is required only when the app
  offers third-party or social login. Phone-number OTP only does not trigger it.
- **Apple guideline 5.1.1(v):** an app that creates accounts must let the user delete the account in the app.
- **App Privacy labels (App Store Connect):** phone number, name, (optional) email, user content (AI look photos),
  identifiers (push token), purchase history (bookings). Linked to the user, not used for tracking. No ad SDKs, so
  no ATT prompt.
- **Google Play:**
  - Data safety form with the same data.
  - Account deletion in the app **and** a web URL to request deletion.
  - Target API level must be current (verify the 2027 requirement).
- **Review:** both stores need a demo login.
  - A test phone number with a fixed OTP, configured in Supabase test numbers (verify the feature).
  - A demo salon with bookings.

## 9. Cost (verify current prices)
| Item | Cost | Note |
|---|---|---|
| Apple Developer Program | $99 / year | Lexora's membership may cover it if the seller name fits (open question) |
| Google Play developer account | $25 once | new identity verification can take days |
| Expo EAS | free tier: a limited number of builds per month and an OTA update quota (verify numbers); paid Production plan if we outgrow it | start free |
| Expo push | free | |
| SMS OTP | Twilio Verify ≈ $0.05 per successful verification + SMS channel fee (≈ $0.0083, verify) | one OTP per sign-in, sessions last long; plain SMS (≈ $0.012) only after a Standard brand + OTP campaign |
| SMS saved | each push reminder replaces one SMS (about $0.01 with carrier fees, verify) | metric in spec.md |
| Universal-link hosting | none (Vercel route handlers) | |

## 10. Legal
- **Noble becomes a controller** for client-account data: account phone, name, devices, favorites, saved looks.
  Booking data stays with the salon. Noble processes it for the salon as today.
- Privacy Policy and Terms get a "Noble app" section:
  - what is collected and why;
  - retention: until the account is deleted, push tokens until invalid;
  - deletion, in the app and on the web;
  - US-only at launch;
  - no sale or sharing of data, no ads;
  - children: 13+ for the app (the web booking terms already apply to the booking).
- The SMS consent text is not changed. Push consent is the OS permission plus our explainer.
- AI looks saved to the account need their own tick and their own retention line. They are deleted with the account.
  The spec 003 BIPA notes still apply to the salon's copy.
- This is not legal advice. Ruslan reviews the texts before release.
