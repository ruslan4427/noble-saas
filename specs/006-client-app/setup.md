# Spec 006 · Setup steps for Ruslan (prepared, nothing switched on)

Each step is a settings change or a paid service, so each needs Ruslan's "yes". None of them is needed to merge the
stage 1a code: until all are done, `/api/client/*` answers 404.

## 1. SQL (Supabase SQL Editor)
Run `specs/006-client-app/sql/client_accounts.sql` steps 0 → 1 → 2.

Step 2 expected result:
- 4 tables with `rls_on = true`;
- 0 policies;
- bucket `client-looks` private.

## 2. Twilio: may our sender send one-time codes?
1. Twilio Console → Messaging → Regulatory Compliance → A2P 10DLC → our Campaign. Look at **Use case** and
   **Sample messages**.
2. If the use case covers only appointment notifications, OTP needs either:
   - an update to the campaign (add the "2FA / account notification" use case and a sample like `Your Noble code is
     123456`), or
   - a second campaign on the same brand.

   Carrier review can take days. Small fee (verify in the console).
3. **No Twilio Verify** (decision in open-questions.md: plain SMS ≈ $0.012 per code vs Verify ≈ $0.058).

## 3. Supabase Auth: phone sign-in
Supabase Dashboard → Authentication.

**Sign In / Providers → Phone: enable.**
- SMS provider: **Twilio**: Account SID, Auth Token, Message Service SID (the existing Noble messaging service).
- Message: `Your Noble code is {{ .Code }}`.
- OTP expiry: 300 s. OTP length: 6.

**Rate limits:** SMS messages per hour; set a project-wide cap (for example 100 per hour at launch).

**Phone numbers for testing:** add one fake US number with a fixed code, for App Store and Google Play review and
for our own tests. Keep that pair out of the repo.

**Attack protection:** CAPTCHA (hCaptcha / Turnstile) may be added later if the OTP cost metric jumps.

**Do not change** email sign-in or anything owners use today.

## 4. Vercel
After 1–3, set env `CLIENT_APP_ENABLED=true`, Production first in Preview. Without it, the routes stay 404.

## 5. Stores (stage 1d, later)
**App Store Connect** (the same Apple Developer account as Lexora):
- New App: bundle id `app.noblelink.client` (proposal), name from open-questions.md §7.
- Turn on the Associated Domains capability for the App ID.
- Fill the App Privacy labels as in research.md §8.

**Google Play:** account question in stage 1d (open-questions.md §8).

Nothing is created in either store without a separate "yes".
