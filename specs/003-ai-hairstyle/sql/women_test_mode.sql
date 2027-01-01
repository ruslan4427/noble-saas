-- Spec 003 addendum-women: catalogue default per salon + the friends test (events table, AI on the demo salon).
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Safe before or after the code release: without the column the app uses "men" (and "ask" for the test salon);
-- without the table the test events are silently dropped. Changes no existing data except the demo salon
-- (noble-demo, our own fictional salon): AI on, owner terms accepted for it, catalogue "ask". Deletes nothing.
-- ai_test_events keeps NO photos, IPs, user agents, device ids, names or contacts (addendum-women §5).

-- ══ STEP 0 — read-only ══
-- Expected: 0 rows (names are free).
SELECT 'column' AS kind, column_name AS name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'ai_catalog_default'
UNION ALL SELECT 'table', tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = 'ai_test_events';
-- Expected: 1 row, slug noble-demo, a trial that runs past 2027-01-10.
SELECT slug, name, sub_status, trial_ends_at, ai_looks_enabled, ai_terms_version FROM public.organizations WHERE slug = 'noble-demo';

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;

ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS ai_catalog_default text NOT NULL DEFAULT 'men';
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_ai_catalog_default_check;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_ai_catalog_default_check
  CHECK (ai_catalog_default IN ('men', 'women', 'ask'));

CREATE TABLE IF NOT EXISTS public.ai_test_events (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at    timestamptz NOT NULL DEFAULT now(),
  run_id        uuid NOT NULL,          -- one opening of the helper; random, made in the browser tab, not stored on the device
  wave          text CHECK (wave ~ '^[a-z0-9-]{1,20}$'),
  slug          text NOT NULL,
  event         text NOT NULL CHECK (event IN ('open','test_ok','catalog_pick','consent_ok','photo_ok','hair_done','path_pick','style_pick',
                  'generate_start','generate_done','like','dislike','try_again','side_view','save','attach','feedback','close')),
  catalog       text CHECK (catalog IN ('men', 'women')),
  path          text CHECK (path IN ('reference', 'words', 'examples')),
  card_id       text CHECK (length(card_id) <= 60),
  at_step       text CHECK (length(at_step) <= 20),
  ms_in_step    integer CHECK (ms_in_step BETWEEN 0 AND 3600000),
  ms_since_open integer CHECK (ms_since_open BETWEEN 0 AND 3600000),
  outcome       text CHECK (outcome IN ('shown', 'not_feasible', 'rejected', 'error', 'timeout', 'limit')),
  rating        smallint CHECK (rating BETWEEN 1 AND 5),
  unclear       text CHECK (length(unclear) <= 300),   -- cleaned of emails, phone numbers and links by the server
  device        text CHECK (device IN ('phone', 'tablet', 'desktop')),
  lang          text CHECK (lang IN ('en', 'es'))
);
CREATE INDEX IF NOT EXISTS ai_test_events_run_idx ON public.ai_test_events (run_id, created_at);
ALTER TABLE public.ai_test_events ENABLE ROW LEVEL SECURITY;  -- no policies: server (service role) / SQL editor only
REVOKE ALL ON public.ai_test_events FROM anon, authenticated;

-- Demo salon for the test: AI on with the current owner terms (shared/ai-terms.ts), the client picks the catalogue.
UPDATE public.organizations
SET ai_looks_enabled = true, ai_terms_version = '2026-12-26.1', ai_terms_accepted_at = now(), ai_catalog_default = 'ask'
WHERE slug = 'noble-demo';

COMMIT;

-- ══ STEP 2 — check ══
-- Expected: noble-demo | true | 2026-12-26.1 | ask ; every other salon keeps ai_catalog_default = men.
SELECT slug, ai_looks_enabled, ai_terms_version, ai_catalog_default FROM public.organizations WHERE slug = 'noble-demo';
SELECT ai_catalog_default, count(*) FROM public.organizations GROUP BY 1;
-- Expected: 0 (the table is empty until the first tester opens the link).
SELECT count(*) AS events FROM public.ai_test_events;

-- After the test (separate "yes", it deletes the test data):
-- DROP TABLE public.ai_test_events;
-- Rollback of the column (only if needed):
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS ai_catalog_default;
