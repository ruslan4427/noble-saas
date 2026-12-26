-- Spec 003 addendum A3: barber settings for the AI consultant (tries per client, which styles to show).
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Safe before or after the code release: until these columns exist the app uses the defaults
-- (3 tries, all styles) and the Settings card says the options need this update.
-- Adds two nullable/defaulted columns; changes or deletes no existing data.

-- ══ STEP 0 — read-only (expected: 0 rows) ══
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('ai_tries_per_client', 'ai_card_ids');

-- ══ STEP 1 — the change ══
BEGIN;
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS ai_tries_per_client smallint NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS ai_card_ids text[];               -- NULL = all styles in the gallery
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_ai_tries_per_client_check;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_ai_tries_per_client_check
  CHECK (ai_tries_per_client BETWEEN 1 AND 3);
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_ai_card_ids_check;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_ai_card_ids_check
  CHECK (ai_card_ids IS NULL OR cardinality(ai_card_ids) BETWEEN 4 AND 40);
COMMIT;

-- ══ STEP 2 — check (expected: 2 rows; tries default 3 for every salon) ══
SELECT column_name, data_type, column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('ai_tries_per_client', 'ai_card_ids');
SELECT count(*) AS salons, min(ai_tries_per_client) AS min_tries, max(ai_tries_per_client) AS max_tries FROM public.organizations;

-- Rollback (only if needed):
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS ai_tries_per_client, DROP COLUMN IF EXISTS ai_card_ids;
