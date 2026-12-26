# Noble client app (spec 006)

Expo / React Native. Stage 1b: sign-in by phone (OTP), my bookings, booking detail with cancel and reschedule,
settings with account deletion, push registration. Talks only to `/api/client/*` on the web (no direct database
access). The API contract is `../shared/client-api.ts`, shared with the web.

## Run
```sh
cd mobile
npm ci
EXPO_PUBLIC_SUPABASE_URL=… EXPO_PUBLIC_SUPABASE_ANON_KEY=… npx expo start
```
The two values are the public Supabase URL and anon key (the same ones the website ships). They are not
committed. `extra.apiBase` in `app.json` points at production. For a local web server use
`EXPO_PUBLIC_API_BASE=http://<your-lan-ip>:3000`.

Nothing works end to end until the setup in `specs/006-client-app/setup.md` is done: SQL, Supabase phone auth,
and `CLIENT_APP_ENABLED`. Until then the API answers 404 and the app shows "Not available yet".

## Not yet
- EAS project id (push tokens need it). `npx eas-cli init` runs under Ruslan's Expo account, with his "yes".
- Store icons and splash screen (the template ones are still in `assets/`). Comes in stage 1d.
- Book again, salon screen, favorites UI (stage 1c), and deep links (stage 1d).
