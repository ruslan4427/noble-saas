# Spec 007 · Metrics: what we can measure today and what is missing

The targets come from `spec.md` § Success metrics. This file says how each metric is measured. Nothing here has been
run on production.

## Today (no new code)
The queries below are **read-only**. Ruslan runs them in the Supabase SQL Editor when he wants a number.

| Metric | Measurable now? | How |
|---|---|---|
| Share of new salons created from the phone (target 40%) | **No**, only a proxy | Nothing marks where a salon was created. Proxy: the owner registered a push device within an hour of the salon being created. This misses owners who never turn push on. |
| Weekly active owners in the app (target 60%) | **No** | `owner_devices.last_seen_at` is written only when push is turned on, not when the app is opened. |
| Push opt-in rate (target 80%) | Roughly | Salons with at least one `owner_devices` row ÷ salons whose owner uses the app. The denominator is unknown for the same reason. |
| Install → working booking link in under 10 min | **No** | The install time is not known on the server. |
| Manual bookings per salon per week | **No** | Bookings carry no "made by owner" marker. |
| Crash-free sessions ≥ 99.5% | Partly | App Store Connect → Analytics → Crashes and Play Console → Android vitals. These show crash counts but not a clean crash-free rate. The app has no crash SDK. |

Proxy query for the first metric (read-only):

```sql
-- Salons created in the last 30 days, and how many have an app device registered within 1 hour of creation.
SELECT count(*) AS new_salons,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM public.owner_devices d
         WHERE d.org_id = o.id AND d.created_at <= o.created_at + interval '1 hour')) AS with_app_device_1h
FROM public.organizations o
WHERE o.created_at > now() - interval '30 days' AND o.deleted_at IS NULL;
```

`deleted_at` exists only after `sql/owner_deletion.sql` has been run. Before that, drop that condition.

## Proposal: small instrumentation (needs SQL and «так»)
There are no third-party analytics, so the App Privacy and Data safety answers stay unchanged. Everything is written
to our own tables.

1. **`organizations.created_via`** (`'web' | 'ios' | 'android'`, nullable).
   - The app sets it on insert in `createSalon`.
   - The web leaves it NULL, which means web.
   - Gives the first metric exactly.
2. **`owner_devices` → `owner_app_seen`** (`user_id`, `org_id`, `platform`, `last_seen_at`, one row per
   owner + platform).
   - Written by `GET /api/owner/me` when the request comes from the app, marked by the header
     `X-Noble-Client: business/<platform>`.
   - At most one write per hour.
   - Weekly active owners = rows with `last_seen_at > now() - 7 days` ÷ active salons. Also gives the opt-in
     denominator.
3. **`bookings.created_by`** (`'client' | 'owner'`, default `'client'`).
   - `createByOwner` sets `'owner'`.
   - Gives manual bookings per salon per week.
   - Touches the bookings table, so it goes in the same reviewed SQL file with step 0 / 1 / 2 and a rollback,
     like the other files in `sql/`.
4. **Install → link time:** the app stores its first launch time locally and sends it once with `created_via` as
   `first_open_at`. If that is too much for the MVP, skip it.

Code that relies on the new columns must work without them, as with the other spec 007 SQL: a missing column is
ignored, never a 500. Proposed order: after Ruslan's iPhone test and before the store submission, so the numbers
start on release day.
