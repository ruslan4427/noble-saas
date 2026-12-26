# Spec 006 · Questions and decisions

The spec was approved by Ruslan on 2026-12-26, via the Office.

## Decided by Ruslan
- **Framework:** Expo / React Native.
- **Push instead of SMS.** SMS is only the fallback: used when push is off, there is no device, or the push failed.
  Email stays.
- **Apple:** publish under the same Apple Developer account as Lexora.

## Defaults taken (Ruslan may change any of them)
1. **History of past bookings: 12 months.**
2. **OTP over plain Twilio SMS, not Twilio Verify.**
   - Cost per OTP:

     | Option | Per OTP | 1,000 sign-ins / month |
     |---|---|---|
     | Twilio Verify | $0.05 per successful verification + $0.0083 per SMS ≈ **$0.058** | ≈ $58 |
     | Plain Programmable SMS | $0.0083 + US carrier fee (about $0.003–0.005, verify) ≈ **$0.012** | ≈ $12 |

     Verify costs about 5× more.
   - Verify's main extra is fraud protection against SMS pumping, which mostly targets premium international numbers.
     We allow **+1 numbers only**, and add our own limits:
     - 3 codes per phone per hour;
     - 10 per IP per hour;
     - a daily cap on total OTPs, with an alert.

     So plain SMS is cheaper and, with these limits, safe enough.
   - **Revisit** if OTP spend exceeds 2× the expected amount in any week, or we open non-+1 countries.
   - **Condition:** Noble's Twilio sender must be allowed to send one-time codes. If the current A2P 10DLC campaign
     covers only appointment messages, it needs an update or a second campaign. Ruslan checks this in Twilio; it is a
     settings change and needs his "yes".
   - Sources: Twilio Verify pricing (twilio.com/verify/pricing), Twilio SMS pricing (twilio.com/sms/pricing/us).
3. **SMS fallback rule:**
   - The default for `notify_sms_too` becomes **false**: once a client has an enabled push device, SMS is used only
     when the push fails.
4. **Booking for someone else:** later, not in stage 1.
5. **Owner sees "has the app":** not in stage 1.
6. **Countries:** +1 (US/Canada) only.

## To decide before stage 1d (store listings)
7. **Store name.** Checked in the US App Store and Google Play search on 2026-12-26.
   - Already taken:
     - "Noble" (several apps on both stores).
     - "Noble Barber" (an existing barbershop app, Noble Barber LLC).
     - "Noblelink" (another company's app).
     - "Book your barber™" (a trademark of another app).
   - Not taken (no exact or near match found):
     - **Noble Booking**: matches the product name and the web.
     - **Noble Chair**: echoes the promise "Your chair stays booked".
     - **Noble Appointments**: plain, but long.
   - The subtitle can say "Book your barber again in one tap".
   - Ruslan decides. A trademark search is advised before release.
8. **Google Play account:** do we already have one, and whose name is on it? To ask in stage 1d. New personal accounts
   must run a closed test before production (verify the current rule).
9. **Supabase plan limits:** phone-auth users count as MAU. Check the plan limits before release (stage 1d).
