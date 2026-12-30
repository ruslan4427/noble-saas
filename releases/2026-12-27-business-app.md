---
id: business-app
date: "2026-12-27"
status: beta
audience: owner
title: Noble Business app for owners (beta)
one_liner: "Run your barbershop from your phone: set up the salon, hours, services and barbers, and see your calendar."
facts:
  - "In beta testing on iPhone; not in the App Store yet."
  - "Sign up and sign in with the same account as on the web."
  - "Create a salon from the phone: name and link, hours, services with price and duration, barbers with photos."
  - "The calendar and settings match the web dashboard; edits are saved only when you tap Save."
  - "Shows the salon QR code and salon code that clients use to add the salon in the client app."
forbidden_claims:
  - "Available on the App Store or Google Play / download it now."
  - "Barbers get their own logins (planned for a later stage)."
  - "Push notifications for new bookings (needs a pending database update; not confirmed working)."
screenshots:
  - specs/007-business-app/ux-audit/after2/c-calendar.jpg
  - specs/007-business-app/ux-audit/after2/c-hours.jpg
  - specs/007-business-app/ux-audit/after2/c-staff.jpg
demo_url: null
cta_url: "https://www.noblelink.app/?utm_source=instagram&utm_medium=social&utm_campaign=business-app"
---
Spec 007 (PRs #76, #90, #91 and later, 2026-12-27). Bundle app.noblelink.business has an App Store Connect id in
mobile-business/app.json; whether a TestFlight build is installed was not checked by this agent. Teaser only.
Verified in: specs/007-business-app/spec.md, mobile-business/, commit 5619de79 (QR and salon code).
