-- Spec 006 · rollback of client_accounts.sql. Only if Ruslan decides to remove the client app's tables.
-- Not run by the agent. First set CLIENT_APP_ENABLED off in Vercel (the routes then answer 404).
-- Deletes client-app data only (accounts, devices, favorites, saved looks); bookings keep every row,
-- only the link column bookings.client_account_id goes. Client auth users (role 'client') stay in auth.users:
-- delete them in Supabase → Authentication → Users if needed (owners are not touched).

-- ══ STEP 0 — read-only: how much would go ══
SELECT (SELECT count(*) FROM public.client_accounts) AS accounts,
       (SELECT count(*) FROM public.client_devices) AS devices,
       (SELECT count(*) FROM public.client_favorites) AS favorites,
       (SELECT count(*) FROM public.client_saved_looks) AS saved_looks,
       (SELECT count(*) FROM storage.objects WHERE bucket_id = 'client-looks') AS look_files;

-- ══ STEP 1 — the rollback ══
BEGIN;
DROP INDEX IF EXISTS public.bookings_client_phone_created_idx;
ALTER TABLE public.bookings DROP COLUMN IF EXISTS client_account_id;
DROP TABLE IF EXISTS public.client_saved_looks;
DROP TABLE IF EXISTS public.client_favorites;
DROP TABLE IF EXISTS public.client_devices;
DROP TABLE IF EXISTS public.client_accounts;
COMMIT;
-- The bucket: Supabase blocks deleting storage rows from SQL. Dashboard → Storage → client-looks → select all files
-- → Delete, then the bucket menu (⋯) → Delete bucket.

-- ══ STEP 2 — check (expected: 0 rows, then 0) ══
SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  AND tablename IN ('client_accounts', 'client_devices', 'client_favorites', 'client_saved_looks');
SELECT count(*) FROM information_schema.columns WHERE table_name = 'bookings' AND column_name = 'client_account_id';
