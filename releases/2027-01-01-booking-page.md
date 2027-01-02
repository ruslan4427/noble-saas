---
id: booking-page
date: "2027-01-01"
status: live
audience: owner
title: A booking page that takes bookings 24/7
one_liner: "Each salon gets its own page where clients book any time: service, barber, day and time, name and phone."
facts:
  - "Every salon gets a public booking page at noblelink.app/salon/<salon-link>, open any time of day."
  - "Clients need no app and no account: they pick a service, a barber, a day and a time, then enter name and phone."
  - "Only free times are offered: working hours, breaks, days off, vacations and blocked time are respected."
  - "If two people go for the same time, the second one is told it was just taken and picks another."
  - "Clients can book up to 14 days ahead."
  - "The new booking shows up on the owner's dashboard without a page reload."
forbidden_claims:
  - "Clients pay or leave a deposit when booking (not built)."
  - "A waitlist for full days (not built)."
  - "Clients book through Instagram or Google directly (only through the salon's link)."
screenshots:
  - releases/media/booking-page/a-01-salon.jpg
  - releases/media/booking-page/a-04-time.jpg
  - releases/media/booking-page/a-06-booked.jpg
screenshots_shows:
  - "Demo salon page (Oakline Barbers, DEMO SHOP, invented) on a 390 px phone, production, 2027-01-01."
  - "Time step: Jordan (demo), Sat Jan 2, 10:30 AM selected. Demo data."
  - "You're booked! screen for the same demo booking (invented client; the booking was deleted after the shoot)."
demo_url: /salon/noble-demo
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=booking-page"
---
The public booking page has been live since before the redesign; this card exists so the factory can state it as a
fact (asked 2027-01-01). Checked in src/app/salon/[slug]/SalonClient.tsx (DATES_14, steps), src/app/api/bookings
(server checks via src/lib/booking-validation.ts, 409 = slot taken). Live screen recording of the demo salon:
screenshots/promo-3screens/ (local, not in git).
