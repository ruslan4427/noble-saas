# Spec 007 · Store listing draft (nothing submitted)

Working name **Noble Booking Business** (Ruslan decides, open-questions.md §1). Bundle / package
`app.noblelink.business`. Home-screen label: **Noble Biz**? To be decided with the name.

## App Store
- **Name (30):** Noble Booking Business
- **Subtitle (30):** Bookings for barbers
- **Category:** Business (secondary: Productivity)
- **Age rating:** 4+
- **Promotional text (170):** Your barbershop's bookings in your pocket. Get a push for every new booking, add walk-ins in seconds, and share your booking link anywhere.
- **Description:**

  Noble Booking Business is the app for barbers and salon owners who take bookings with Noble.

  - Set up your salon from your phone: services, prices, hours, barbers and photos.
  - Share your booking link in your Instagram bio, or print the QR code for the counter.
  - See today and the week at a glance. Add walk-ins and phone bookings in seconds.
  - Move or cancel a booking, and your client gets the message automatically.
  - Get a push the moment someone books, cancels or moves.
  - Keep your client list in one place.
  - Offer the AI hairstyle consultant and show your work.

  Clients book on the web, with no app and no account needed.

- **Keywords (100):** barber,barbershop,salon,booking,appointments,calendar,schedule,walk-in,clients,haircut
- **Support URL:** https://www.noblelink.app/legal (support@noblelink.app)
- **Privacy Policy URL:** https://www.noblelink.app/legal/privacy
- **Review notes:**
  - a demo owner account with a salon, services and bookings;
  - billing is on the web; US storefront only: a link to manage the plan.

### App Privacy draft
Tracking: **No**. Data is linked to the user and used for App Functionality.

| Data type | Why |
|---|---|
| Contact info: name, email, phone | owner account, salon contact |
| User content: photos | logo, barbers' photos, "Our work" |
| Identifiers: device ID (push token) | booking notifications |
| Contact info of the owner's clients (name, phone, email) | bookings the salon receives |

Purchases are not collected by the app (Stripe on the web).

## Google Play
- **App name (30):** Noble Booking Business
- **Short description (80):** Bookings for barbers: push for new bookings, walk-ins, link and QR, clients.
- **Category:** Business
- **Account deletion URL:** https://www.noblelink.app/account/delete (gets an owner section)
- **Data safety:** the same data as above. Encrypted in transit. Deletion on request.
- **Payments:** none in the app (consumption-only).
