# Spec 006 · Store listing drafts (nothing submitted)

Working name **Noble Booking** (Ruslan confirms the final name). Bundle / package `app.noblelink.client`.
Home-screen label on iOS: **Noble**. Character limits are the stores' own; verify them in the console.

## App Store (iOS)
- **Name (30):** Noble Booking
- **Subtitle (30):** Your barber, booked in seconds
- **Category:** Lifestyle (secondary: Utilities)
- **Age rating:** 4+ (no user-generated public content, no web browsing)
- **Promotional text (170):** All your barbershop bookings in one place. Book again in one tap, get reminders by push, and change or cancel without calling.
- **Description:**

  Noble Booking is the app for clients of barbershops and salons that book with Noble.

  - Sign in with your phone number. No password.
  - See all your bookings, past and upcoming, across every Noble salon.
  - Book again in one tap: same service, same barber, just pick a time.
  - Get your confirmation and reminder as a push notification.
  - Change the time or cancel within the salon's rules, no phone call needed.
  - Star your favorite salons and barbers.

  Noble Booking works with salons that use Noble. Salon owners manage their shop at noblelink.app.

- **Keywords (100):** barber,barbershop,haircut,booking,appointment,salon,fade,beard,reminder,schedule
- **Support URL:** https://www.noblelink.app/legal (contact support@noblelink.app)
- **Privacy Policy URL:** https://www.noblelink.app/legal/privacy#noble-app
- **Review notes:** test phone number and fixed code from Supabase test numbers (given in App Store Connect only,
  never in the repo); a demo salon with services and free times.

### App Privacy (nutrition label) draft
Tracking: **No** (no ad SDKs, no ATT prompt). Every item is **linked to the user**, used for **App Functionality**.

| Data type | Collected | Why |
|---|---|---|
| Contact info → Phone number | yes | sign-in, matching your bookings |
| Contact info → Name | yes | the salon sees who booked |
| Contact info → Email address | optional | booking emails |
| Identifiers → Device ID | yes (push token) | confirmations and reminders |
| Purchases → Purchase history | yes (bookings: service, price, time) | your booking history |
| User content → Photos | only if saved looks ship in the app | saved AI looks |

Not collected: location, contacts, browsing history, diagnostics linked to the user, financial info.
(Crash reports via Sentry, if added to the app later, go under Diagnostics, not linked.)

## Google Play (Android)
- **App name (30):** Noble Booking
- **Short description (80):** Book your barber again in one tap. All your bookings and reminders in one place.
- **Full description:** same as the App Store description.
- **Category:** Lifestyle. **Content rating:** Everyone (questionnaire: no violence, no user interaction in public).
- **Account deletion URL:** https://www.noblelink.app/account/delete

### Data safety draft
- Data is encrypted in transit: **Yes**. Users can request deletion: **Yes** (in the app and at /account/delete).
- Data shared with third parties: **No** (service providers acting for us do not count as sharing).

| Category → type | Collected | Optional | Purpose |
|---|---|---|---|
| Personal info → Phone number | yes | no | Account management, App functionality |
| Personal info → Name | yes | yes | App functionality |
| Personal info → Email address | yes | yes | App functionality |
| Financial info → Purchase history | yes (bookings) | no | App functionality |
| Device or other IDs | yes (push token) | yes | App functionality (notifications) |
| Photos | only if saved looks ship | yes | App functionality |

## Before submitting
- Screenshots: 6.9" and 6.5" iPhone, Android phone; synthetic people only.
- Confirm the name (trademark check advised in open-questions.md §7).
- Google Play account owner (open-questions.md §8).
