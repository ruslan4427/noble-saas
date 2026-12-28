-- Spec 006 stage A · salon code (e.g. CHOP-48) that clients type in the Noble app to link a salon.
-- Not run by the agent: Ruslan runs it by hand in the Supabase SQL Editor, steps 0 → 1 → 2.
-- Adds one column, a unique index, a generator, two triggers; fills the code for every existing salon.
-- Changes no other data. The code is not a secret: it only leads to the salon's public card.
-- Safe before or after the code: /api/client/resolve finds salons by link and slug without this column.
-- Rules (the same as shared/salon-code.ts): up to 4 Latin letters from the salon name ("NB" fills in when there
-- are fewer than 2), a dash, 2 digits 2–9 (3 digits once the 64 two-digit codes of a prefix are taken).

-- ══ STEP 0 — read-only (expected: column_exists = 0; salons = how many codes STEP 1 will create) ══
SELECT (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'organizations' AND column_name = 'salon_code') AS column_exists,
       (SELECT count(*) FROM public.organizations) AS salons;

-- ══ STEP 1 — the change ══
BEGIN;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS salon_code text;
ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_salon_code_format;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_salon_code_format
  CHECK (salon_code IS NULL OR salon_code ~ '^[A-Z]{2,6}-[2-9]{2,3}$');
CREATE UNIQUE INDEX IF NOT EXISTS organizations_salon_code_key ON public.organizations (salon_code);

-- A free code for a salon name. Random digits, so codes do not reveal how many salons there are.
CREATE OR REPLACE FUNCTION public.salon_code_new(p_name text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  letters text := upper(regexp_replace(coalesce(p_name, ''), '[^A-Za-z]', '', 'g'));
  prefix text := left(letters, 4);
  candidate text;
  n int;
BEGIN
  IF length(prefix) < 2 THEN prefix := left(prefix || 'NB', 2); END IF;
  FOR i IN 1..200 LOOP
    n := CASE WHEN i <= 100 THEN 2 ELSE 3 END;
    candidate := prefix || '-' || (SELECT string_agg((2 + floor(random() * 8))::int::text, '') FROM generate_series(1, n));
    IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE salon_code = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'no free salon code for prefix %', prefix;
END;
$$;
REVOKE ALL ON FUNCTION public.salon_code_new(text) FROM PUBLIC, anon, authenticated;

-- New salons get a code on insert. Owners cannot set or change it through the public API (anon/authenticated):
-- the server and the SQL Editor can (for a reprint or a reset). Same pattern as guard_org_billing_fields.
CREATE OR REPLACE FUNCTION public.org_salon_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND coalesce(auth.role(), '') IN ('anon', 'authenticated') THEN
    NEW.salon_code := OLD.salon_code;
  ELSIF TG_OP = 'INSERT' AND coalesce(auth.role(), '') IN ('anon', 'authenticated') THEN
    NEW.salon_code := NULL;
  END IF;
  IF NEW.salon_code IS NULL THEN
    NEW.salon_code := public.salon_code_new(NEW.name);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS org_salon_code ON public.organizations;
CREATE TRIGGER org_salon_code
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.org_salon_code();

-- Existing salons, one at a time (each sees the codes given before it).
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, name FROM public.organizations WHERE salon_code IS NULL ORDER BY created_at LOOP
    UPDATE public.organizations SET salon_code = public.salon_code_new(r.name) WHERE id = r.id;
  END LOOP;
END $$;

ALTER TABLE public.organizations ALTER COLUMN salon_code SET NOT NULL;
COMMIT;

-- ══ STEP 2 — check (expected: missing = 0, duplicates = 0, bad_format = 0, trigger = 1) ══
SELECT count(*) FILTER (WHERE salon_code IS NULL) AS missing,
       count(*) - count(DISTINCT salon_code) AS duplicates,
       count(*) FILTER (WHERE salon_code !~ '^[A-Z]{2,6}-[2-9]{2,3}$') AS bad_format
FROM public.organizations;
SELECT count(*) AS trigger FROM pg_trigger WHERE tgrelid = 'public.organizations'::regclass AND tgname = 'org_salon_code';
-- Your own salon's code (replace the slug):
-- SELECT name, slug, salon_code FROM public.organizations WHERE slug = 'chop-chop';
