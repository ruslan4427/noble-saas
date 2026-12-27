# Spec 006 · Questions and decisions

The spec was approved by Ruslan on 2026-12-26, via the Office.

## Decided by Ruslan
- **Framework:** Expo / React Native.
- **Push instead of SMS.** SMS is only the fallback: used when push is off, there is no device, or the push failed.
  Email stays.
- **Apple:** publish under the same Apple Developer account as Lexora.

## Defaults taken (Ruslan may change any of them)
1. **History of past bookings: 12 months.**
2. **OTP through Twilio Verify** (changed by Ruslan on 2026-12-26; earlier default was plain SMS).
   - Why: our A2P 10DLC brand is **Sole Proprietor**, which allows one campaign, and its description has no OTP.
     Changing it means deleting and resubmitting the campaign, and appointment SMS to salons' clients would stop for
     the whole review. Verify sends from Twilio's own registered senders, so no campaign of ours is needed.
   - Cost per sign-in:

     | Option | Per OTP | 1,000 sign-ins / month |
     |---|---|---|
     | **Twilio Verify (chosen)** | ≈ **$0.05 per successful verification** + SMS channel fee (≈ $0.0083 per message, verify) | ≈ $50–58 |
     | Plain Programmable SMS (not used) | $0.0083 + US carrier fee ≈ $0.012 | ≈ $12, but needs an OTP campaign |

   - Settings (Ruslan, in Twilio): Verify Service "Noble", 6 digits, SMS channel only; Verify Geo permissions US and
     Canada only; Fraud Guard on. Our own limits stay: +1 numbers only, 3 codes per phone per hour, 10 per IP per hour,
     Supabase project-wide SMS cap.
   - The app does not change: Supabase `signInWithOtp` / `verifyOtp` with `phone` work the same with the "Twilio
     Verify" provider.
   - **Future note:** when volume grows, move to a **Standard brand** (needs an EIN). Ruslan has an EIN, but for
     another company (transport). Decision through the accountant: a separate LLC, or a DBA "Noble" under the existing
     company. With a Standard brand we could add an OTP campaign and go back to plain SMS (≈ 4× cheaper per code).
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
