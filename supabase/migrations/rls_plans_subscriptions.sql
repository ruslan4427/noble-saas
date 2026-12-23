-- RLS for plans (2026-12-22, incident aide#69) — APPLIED in production on 2026-12-22
-- Project SQL Editor: https://supabase.com/dashboard/project/ecszrloosntejjawlalv/sql
--
-- Supabase advisor "rls_disabled_in_public" (email 22.12, state 20.12).
-- secure_bookings.sql (16.12) already fixed email_otps + onboarding_progress.
-- `plans` was created outside git (initial schema) and no code in src/ or public/ writes to it.
--   plans  3 rows: pricing catalog (Starter/Pro/Business, Stripe price ids). No personal data.
--
-- What was actually applied: step 0 showed only `plans` with RLS off, so step 1 below covers
-- `plans` only. `subscriptions` already had RLS enabled in production and was NOT touched.
-- Post-check (anon key, REST): GET plans -> 200 (3 rows); PATCH/DELETE -> 401 permission denied.

-- ══ STEP 0 — read-only check (lists public tables with RLS off) ══
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
ORDER BY 1;

-- ══ STEP 1 — the fix (one transaction) ══
BEGIN;

-- plans: public read-only catalog. Writes only via service role (bypasses RLS).
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read_plans" ON public.plans;
CREATE POLICY "public_read_plans"
  ON public.plans FOR SELECT
  TO anon, authenticated
  USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.plans FROM anon, authenticated;

COMMIT;

-- subscriptions: intentionally not in this migration. RLS was already enabled in production
-- (step 0 did not list it). Its existing policies were created outside git and were not changed;
-- documenting them in the repo is a separate follow-up.

-- ══ STEP 2 — verify: should return no rows. Then re-run Advisors → Security. ══
SELECT c.relname AS table_name
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;

-- ══ ROLLBACK (only if something breaks) ══
-- BEGIN;
-- DROP POLICY IF EXISTS "public_read_plans" ON public.plans;
-- ALTER TABLE public.plans DISABLE ROW LEVEL SECURITY;
-- GRANT INSERT, UPDATE, DELETE, TRUNCATE ON public.plans TO anon, authenticated;
-- COMMIT;
