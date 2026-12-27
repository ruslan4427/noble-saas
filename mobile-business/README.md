# Noble Booking Business (spec 007)

The app for barbers and salon owners: `specs/007-business-app/`. Expo SDK 58, expo-router.

```
npm ci                       # with legacy-peer-deps (.npmrc)
npm run typecheck
npx expo start
```

- Shared code: `../shared` (API contracts, also used by the web) and `../mobile-core` (`@core/*`).
- Public config only: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, optional `EXPO_PUBLIC_API_BASE`.
  Never a service key.
- No EAS project yet: `eas init` here needs Ruslan's "yes" (a new project in his Expo account).
