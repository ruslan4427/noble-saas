# mobile-core

Code shared by the two Noble Expo apps: `mobile/` (client app, spec 006, parked) and `mobile-business/` (barbers and
salons, spec 007). Theme and UI kit, formatting, Supabase client with a SecureStore session, session provider,
JSON calls to the web API with the Bearer token, push permission and token.

- No `node_modules` here: every package is resolved from the app that imports this folder
  (`metro.shared.js` for Metro, `tsconfig.typecheck.json` paths for `tsc`).
- Apps import it as `@core/*`. Keep it free of app-specific routes and API calls.
