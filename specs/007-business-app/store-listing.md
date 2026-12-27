# Spec 007 · Store listing (draft, nothing submitted)

The name is decided: **Noble Booking Business**. Bundle / package: `app.noblelink.business`. Home-screen label:
**Noble Biz** (`CFBundleDisplayName`). None of this goes into App Store Connect or Play Console until Ruslan has
tested the build on his iPhone and said «так» to that step.

## App Store
- **Name (30):** Noble Booking Business
- **Subtitle (30):** Bookings for barbers
- **Category:** Business (secondary: Productivity)
- **Age rating:** 4+ (no chat between users, no web browsing, no gambling, no mature content)
- **Promotional text (170):** Your barbershop's bookings in your pocket. Get a push for every new booking, add walk-ins in seconds, and share your booking link anywhere.
- **Description:**

  Noble Booking Business is the app for barbers and salon owners who take bookings with Noble.

  - Set up your salon from your phone: services, prices, hours, barbers and photos.
  - Share your booking link in your Instagram bio, or print the QR code for the counter.
  - See today and the week at a glance. Add walk-ins and phone bookings in seconds.
  - Move or cancel a booking, and your client gets the message automatically.
  - Get a push the moment someone books, cancels or moves.
  - Block time off and vacations so nobody books them.
  - Keep your client list in one place.
  - Offer the AI hairstyle consultant and show your work.

  Clients book on the web, with no app and no account needed.

- **Keywords (100):** barber,barbershop,salon,booking,appointments,calendar,schedule,walk-in,clients,haircut
- **Support URL:** https://www.noblelink.app/legal (support@noblelink.app)
- **Privacy Policy URL:** https://www.noblelink.app/legal/privacy
- **Account deletion:** in the app (Salon → Account → Delete account) and at https://www.noblelink.app/account/delete
- **Review notes:** see `review-demo.md` (demo account and the billing explanation).
- **Sign in with Apple:** not needed. The app has only its own email + password accounts and no third-party sign-in
  (guideline 4.8).

### App Privacy answers
- **Tracking: No.** The app has no ad SDK and no analytics SDK, sells no data, and does not combine its data with
  other companies' data.
- Every data type below is **linked to the user** and **not used for tracking**. The only purpose is **App
  Functionality**.

| Apple category → type | What exactly | Required? |
|---|---|---|
| Contact Info → Name | owner name; client names the owner enters | yes |
| Contact Info → Email Address | owner sign-in email; client email the owner enters | owner yes, client optional |
| Contact Info → Phone Number | salon phone; client phone the owner enters | optional |
| User Content → Photos or Videos | photos of the owner and barbers, "Our work" photos (photos only) | optional |
| Identifiers → Device ID | Expo push token, kept only to send booking pushes | optional (push opt-in) |
| Other Data → Other Data Types | salon details, services, prices, hours, bookings | yes |

- **Not collected:**
  - location;
  - purchases (billing is on the web, through Stripe);
  - financial info;
  - health;
  - browsing or search history;
  - usage data;
  - diagnostics (the app has no crash SDK);
  - contacts from the address book.
- **Client contact info counts too.** It is about other people, but Apple asks apps to declare any data they send
  off the device, whoever it is about.

## Google Play
- **App name (30):** Noble Booking Business
- **Short description (80):** Bookings for barbers: push for new bookings, walk-ins, link and QR, clients.
- **Full description:** the same text as the App Store description.
- **Category:** Business. **Tags:** Appointments, Business.
- **Content rating (IARC):** fill in the questionnaire with category "Utility / Productivity" and "No" to every
  question. The result is Everyone.
- **Target audience:** 18+ (business owners). Not designed for children.
- **Ads:** No.
- **Account deletion URL:** https://www.noblelink.app/account/delete
- **Payments:** none in the app (consumption-only), so no Play Billing.
- **App access:** choose "All or some functionality is restricted" and give the demo account from `review-demo.md`.

### Data safety answers
- **Does the app collect or share user data?** Yes, it collects. It shares with third parties: **No**. Supabase,
  Resend, Twilio and Expo push are service providers working for us, and Google does not count that as sharing.
- **Encrypted in transit:** **Yes** (HTTPS only).
- **Users can request deletion:** **Yes**, in the app and at the URL above. The salon is switched off at once, and
  the data is deleted after 30 days.

| Google category → type | Collected | Optional? | Purpose |
|---|---|---|---|
| Personal info → Name | yes | required | Account management, App functionality |
| Personal info → Email address | yes | required (owner) | Account management, App functionality |
| Personal info → Phone number | yes | optional | App functionality |
| Photos and videos → Photos | yes | optional | App functionality |
| Device or other IDs | yes (push token) | optional | App functionality |

**Not collected:**
- location;
- financial info;
- messages;
- contacts;
- app activity;
- web browsing;
- app info and performance (no crash reporting);
- health.

## Screenshot plan (synthetic data only)
- **Source:** every screen comes from the demo salon in `review-demo.md`.
- **Content:** made-up names, no real clients and no real faces. Barber photos are synthetic, or the logo is used
  instead.
- **Look:** light theme, English, status bar at 9:41, full battery.

| # | Screen | Caption (one line) |
|---|---|---|
| 1 | Today, day view with 5–6 bookings | Your day at a glance |
| 2 | New booking (walk-in, time picker) | Add walk-ins in seconds |
| 3 | Booking details with Move / Cancel | Move or cancel, and the client is told |
| 4 | Push notification on the lock screen ("New booking: Alex, 14:30") | A push for every booking |
| 5 | QR screen with the booking link | Share your link or print the QR |
| 6 | Salon hub: services, barbers, hours | Set up your salon from your phone |
| 7 | Clients list | Your clients in one place |

**Sizes:**
- **iOS:** one 6.9" iPhone set (1320 × 2868). App Store Connect scales it down for smaller iPhones. No iPad set,
  because `supportsTablet` is false.
- **Play:**
  - 2–8 phone screenshots at 9:16 (1080 × 1920 or 1242 × 2688);
  - the **feature graphic, 1024 × 500** (required);
  - the **512 × 512 icon**.

**How to make them:**
1. Sign in with the demo account in the iOS Simulator (an iPhone of the largest Pro Max class).
2. Capture each screen with `xcrun simctl io booted screenshot`.
3. Add the captions afterwards, on a plain background in the Noble style.

Screenshot 4 has to be a composite, because the simulator cannot show a real push on demand. The agent can make
the screenshots once the demo account exists.
