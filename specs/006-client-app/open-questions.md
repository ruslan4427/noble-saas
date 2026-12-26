# Spec 006 · Open questions for Ruslan

1. **Store name.**
   - "Noble" alone is probably taken or too generic in both stores.
   - Options: "Noble — Book your barber", "Noble Booking", "Noble: My Barber".
   - The subtitle can carry "Book your barber".
2. **Developer accounts: whose name?**
   - Apple: Lexora already has an Apple Developer membership. Should Noble be published under the same account?
     The store shows the account's seller name. If that is a personal name and Noble should show a company, an
     organization account is needed: D-U-N-S number, a legal entity, and some extra days.
   - Google Play: is there an account already? A new one costs $25 and needs identity verification. New personal
     accounts must also run a closed test with testers before production (verify the current rule).
3. **Framework.** The brief says Expo/React Native, but Lexora is Flutter.
   - Recommended: Expo, because it shares TypeScript with the web, push is simpler, and it has cloud builds and OTA
     fixes.
   - Or keep one stack for all your apps (Flutter)?
4. **History limit for past bookings:** 12 months (recommended) or 6? This protects a new owner of a recycled phone
   number.
5. **SMS together with push:** after the first push is delivered, stop SMS for that client by default (saves money),
   or keep both until the client turns SMS off?
6. **Twilio for OTP:** plain SMS (cheaper) or Twilio Verify (dearer, with fraud protection)? Recommended: Verify at
   launch.
7. **Booking for someone else** (a parent booking for a child): stage 1 or later? Recommended: later.
8. **Owner visibility:** should owners see in the dashboard that a client has the app (for example a small mark)?
   Recommended: no in stage 1.
9. **Countries:** US/Canada (+1) only at launch, as the web SMS today. OK?
10. **Supabase project:** does noble-saas share the Supabase organization or quota with other projects? Phone-auth
    users count as MAU; the free plan limits should be checked before release.
