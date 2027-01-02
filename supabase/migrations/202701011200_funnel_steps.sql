-- Spec 009 §2: sign-up and onboarding steps in the funnel. 2027-01-01.
-- Widens the allowed event names of public.marketing_events, adds `detail` (error type from a fixed list, no PII)
-- and a view with the step counts. Needs 202612301300_marketing_events.sql (applied 2026-12-30).
-- Leaves growth_ro.* and public.marketing_funnel unchanged. Deletes no data.
-- Safe before or after the code: until this runs, inserts of the new names fail inside recordEvent and are ignored.
-- Run in Supabase SQL Editor: STEP 0 -> STEP 1 -> STEP 2.

-- ══ STEP 0 — read-only ══
-- 0a. The name check to replace (expected: 1 row, marketing_events_name_check).
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'public.marketing_events'::regclass AND contype = 'c';
-- 0b. Free names (expected: 0 rows).
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'marketing_events' AND column_name = 'detail'
UNION ALL SELECT viewname FROM pg_views WHERE schemaname = 'public' AND viewname = 'marketing_funnel_steps';
-- 0c. Names in use today (expected: only landing_view, signup_start, signup_finish, trial_start).
SELECT name, count(*) FROM public.marketing_events GROUP BY 1 ORDER BY 1;

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

ALTER TABLE public.marketing_events DROP CONSTRAINT IF EXISTS marketing_events_name_check;
ALTER TABLE public.marketing_events ADD CONSTRAINT marketing_events_name_check CHECK (name IN (
  'landing_view', 'signup_start', 'signup_finish', 'trial_start',
  'signup_submit', 'signup_error', 'code_sent', 'code_verified',
  'onboarding_step_1', 'onboarding_step_2', 'onboarding_step_3'));

ALTER TABLE public.marketing_events ADD COLUMN IF NOT EXISTS detail text
  CHECK (detail IS NULL OR detail ~ '^[a-z_0-9]{1,40}$');

-- Steps per UTC day x source x campaign. security_invoker: anon/authenticated see nothing.
CREATE OR REPLACE VIEW public.marketing_funnel_steps WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'UTC')::date                              AS day,
  COALESCE(utm_source, '(direct/unknown)')                           AS source,
  COALESCE(utm_campaign, '-')                                        AS campaign,
  count(DISTINCT visitor) FILTER (WHERE name = 'landing_view')       AS visitors,
  count(*) FILTER (WHERE name = 'signup_start')                      AS signup_opened,
  count(*) FILTER (WHERE name = 'signup_submit')                     AS signup_submitted,
  count(*) FILTER (WHERE name = 'signup_finish')                     AS account_created,
  count(*) FILTER (WHERE name = 'code_sent')                         AS code_sent,
  count(*) FILTER (WHERE name = 'code_verified')                     AS code_verified,
  count(*) FILTER (WHERE name = 'onboarding_step_1')                 AS onboarding_1,
  count(*) FILTER (WHERE name = 'onboarding_step_2')                 AS onboarding_2,
  count(*) FILTER (WHERE name = 'onboarding_step_3')                 AS onboarding_3,
  count(*) FILTER (WHERE name = 'trial_start')                       AS trial_started,
  count(*) FILTER (WHERE name = 'signup_error')                      AS errors
FROM public.marketing_events
GROUP BY 1, 2, 3;
REVOKE ALL ON public.marketing_funnel_steps FROM anon, authenticated;

COMMIT;

-- ══ STEP 2 — verify (read-only) ══
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'marketing_events_name_check';  -- 11 names
SELECT data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'marketing_events' AND column_name = 'detail';          -- text
SELECT grantee FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = 'marketing_funnel_steps' AND grantee IN ('anon', 'authenticated');  -- 0 rows
SELECT * FROM public.marketing_funnel_steps ORDER BY day DESC LIMIT 10;
-- Error types: SELECT detail, count(*) FROM marketing_events WHERE name = 'signup_error' GROUP BY 1;

-- ══ ROLLBACK (only if needed; delete new-name rows first or the old check fails) ══
-- BEGIN;
-- DROP VIEW IF EXISTS public.marketing_funnel_steps;
-- ALTER TABLE public.marketing_events DROP COLUMN IF EXISTS detail;
-- ALTER TABLE public.marketing_events DROP CONSTRAINT IF EXISTS marketing_events_name_check;
-- ALTER TABLE public.marketing_events ADD CONSTRAINT marketing_events_name_check
--   CHECK (name IN ('landing_view', 'signup_start', 'signup_finish', 'trial_start'));
-- COMMIT;
