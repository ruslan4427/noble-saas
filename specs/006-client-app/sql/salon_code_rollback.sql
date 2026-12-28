-- Spec 006 stage A · rollback of salon_code.sql. Not run by the agent; only if Ruslan decides to remove codes.
-- Codes already printed or shared stop working; links and QR codes (/salon/<slug>) keep working.

-- ══ STEP 0 — read-only: how many codes would go ══
SELECT count(*) AS codes FROM public.organizations WHERE salon_code IS NOT NULL;

-- ══ STEP 1 — the rollback ══
BEGIN;
DROP TRIGGER IF EXISTS org_salon_code ON public.organizations;
DROP FUNCTION IF EXISTS public.org_salon_code();
DROP FUNCTION IF EXISTS public.salon_code_new(text);
DROP INDEX IF EXISTS public.organizations_salon_code_key;
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_salon_code_format;
ALTER TABLE public.organizations DROP COLUMN IF EXISTS salon_code;
COMMIT;

-- ══ STEP 2 — check (expected: 0) ══
SELECT count(*) FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'salon_code';
