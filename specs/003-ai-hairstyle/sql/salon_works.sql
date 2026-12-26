-- Spec 003 addendum A3 · "Our work": photos of the salon's own haircuts, shown in the AI consultant.
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, in order 0 → 1 → 2.
-- Safe before or after the code release: until it runs, Settings says the section needs this update and
-- clients simply see no "Our work" strip. Creates one table and one bucket; changes no existing data.
--
-- Why a PUBLIC bucket: these are marketing images the salon chooses to show on its public page (like a logo).
-- Nothing of a booking client is stored here. All writes go through the server (service role) after an owner
-- check and a per-photo rights confirmation; the public can only read files by their URL.

-- ══ STEP 0 — read-only (expected: 0 rows) ══
SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename = 'salon_works'
UNION ALL
SELECT 'bucket', id FROM storage.buckets WHERE id = 'salon-works';

-- ══ STEP 1 — the change ══
BEGIN;
CREATE TABLE IF NOT EXISTS public.salon_works (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  caption text CHECK (caption IS NULL OR char_length(caption) <= 60),
  rights_confirmed_at timestamptz NOT NULL,
  rights_text_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salon_works_org_idx ON public.salon_works (org_id, created_at DESC);

-- RLS on, no policies: only the server (service role) reads and writes rows. The public list goes through
-- /api/ai-looks/works, which returns URLs and captions only.
ALTER TABLE public.salon_works ENABLE ROW LEVEL SECURITY;

-- Public bucket, JPEG only, ≤ 1 MB per file. No storage policies: uploads/deletes only via the service role.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('salon-works', 'salon-works', true, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;
COMMIT;

-- ══ STEP 2 — check (expected: rls_on = true, policies = 0, bucket public = true) ══
SELECT relrowsecurity AS rls_on FROM pg_class WHERE oid = 'public.salon_works'::regclass;
SELECT count(*) AS policies FROM pg_policies WHERE schemaname = 'public' AND tablename = 'salon_works';
SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'salon-works';

-- Rollback (only if needed; delete the bucket's files in the Storage UI first):
-- DROP TABLE IF EXISTS public.salon_works; DELETE FROM storage.buckets WHERE id = 'salon-works';
