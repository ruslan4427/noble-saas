-- Spec 007 · 2d: owner account deletion ("the salon is switched off at once, data deleted after 30 days").
-- Ruslan runs this in Supabase → SQL Editor, one step at a time (0 → 1 → 2). Until step 1 is done,
-- DELETE /api/owner/account answers 503 and the app shows "write to support"; nothing else changes.

-- ── Step 0 (read-only): what references organizations.owner_id, and do the columns exist yet? ──────────
SELECT tc.constraint_name, ccu.table_schema || '.' || ccu.table_name AS references_table, rc.delete_rule
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name
JOIN information_schema.referential_constraints rc ON rc.constraint_name = tc.constraint_name
WHERE tc.table_schema = 'public' AND tc.table_name = 'organizations' AND kcu.column_name = 'owner_id';
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name IN ('deleted_at', 'purge_after', 'deleted_slug');

-- ── Step 1: the three columns (nullable; existing salons are unaffected) ─────────────────────────────────
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS deleted_at   timestamptz,
  ADD COLUMN IF NOT EXISTS purge_after  timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_slug text;
CREATE INDEX IF NOT EXISTS organizations_purge_after_idx ON public.organizations (purge_after) WHERE deleted_at IS NOT NULL;

-- ── Step 2 (read-only): expect 3 columns and 0 deleted salons ────────────────────────────────────────────
SELECT
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'organizations'
     AND column_name IN ('deleted_at', 'purge_after', 'deleted_slug')) AS columns_expect_3,
  (SELECT count(*) FROM public.organizations WHERE deleted_at IS NOT NULL) AS deleted_salons_expect_0;

-- Rollback (only while no salon is marked deleted):
-- DROP INDEX IF EXISTS public.organizations_purge_after_idx;
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS deleted_at, DROP COLUMN IF EXISTS purge_after, DROP COLUMN IF EXISTS deleted_slug;
--
-- Restore a salon on request (before purge_after): set slug back from deleted_slug, clear the three columns,
-- switch staff and services back on (is_active = true), and lift the login ban in Authentication → Users.
