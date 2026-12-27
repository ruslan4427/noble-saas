# Spec 006 · Setup steps for Ruslan (prepared, nothing switched on)

Each step is a settings change or a paid service, so each needs Ruslan's "yes". None of them is needed to merge the
stage 1a code: until all are done, `/api/client/*` answers 404.

## 1. SQL (Supabase SQL Editor)
Run `specs/006-client-app/sql/client_accounts.sql` steps 0 → 1 → 2.

Step 2 expected result:
- 4 tables with `rls_on = true`;
- 0 policies;
- bucket `client-looks` private.

## 2. Twilio Verify (codes for sign-in)
No change to our A2P 10DLC campaign: it is Sole Proprietor (one campaign, no OTP), and changing it would stop
appointment SMS during the review. Verify sends from Twilio's own registered senders.
1. Twilio Console → Verify → Services → **Create new**: name **Noble**, code length **6**, channel **SMS only**
   (turn off voice, email, WhatsApp). Save the **Service SID** (starts with `VA`). It goes into Supabase in step 3,
   not into the repo.
2. Twilio Console → Verify → **Geo permissions**: allow **United States** and **Canada** only.
3. Verify → Service "Noble" → **Fraud Guard**: on (standard protection).
4. Cost: ≈ $0.05 per successful verification plus the SMS channel fee (verify on twilio.com/verify/pricing).
   Failed or abandoned attempts pay only the SMS fee.

## 3. Supabase Auth: phone sign-in
Supabase Dashboard → Authentication.

**Sign In / Providers → Phone: enable.**
- SMS provider: **Twilio Verify**: Account SID, Auth Token, Verify Service SID (from step 2). Ruslan types them in.
- The code and its message come from Twilio Verify (6 digits, Verify's default expiry); Supabase's message template
  is not used with this provider.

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
