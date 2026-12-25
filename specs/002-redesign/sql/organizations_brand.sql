-- Spec 002, stage 6: salon brand fields on organizations.
-- Not run by the agent. Ruslan runs it by hand in the Supabase SQL Editor, any time: before or
-- after the stage 6 merge. The stage 6 salon page reads brand_color in a separate query and falls
-- back to the Noble style when the column is missing, so order does not matter. Nothing here
-- deletes data. Until then every salon shows the Noble graphite style.
-- A brand_color can be set by hand after STEP 1 (no dashboard picker yet; that is stage 6b):
--   UPDATE public.organizations SET brand_color = '#1f4e8c' WHERE slug = '<slug>';
--
-- Adds: brand_color (hex accent of the salon), cover_url (cover photo). logo_url already exists.
-- brand_color stays NULL by default: NULL = the Noble system style (graphite), the same for every
-- salon (decision 1, 25.12). No backfill.
-- Public read is unchanged: /salon/[slug] reads organizations via the service role with an
-- explicit column list (public_read_pii, 24.12). Owners write their own row through the existing
-- owners_manage_own_org policy; guard_org_billing_fields still protects billing columns.

-- ══ STEP 0 — read-only. Run first, keep and send the output. ══
-- 0a. Columns that matter. Expected: logo_url exists (text); brand_color and cover_url absent.
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('brand_color', 'cover_url', 'logo_url', 'owner_avatar_url')
ORDER BY 1;

-- 0b. Existing CHECK constraints on organizations (name clash check).
SELECT conname, pg_get_constraintdef(oid) AS def
FROM pg_constraint WHERE conrelid = 'public.organizations'::regclass AND contype = 'c' ORDER BY 1;

-- 0c. Policies on organizations. Expected: owners_manage_own_org only (public read was dropped 24.12).
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organizations' ORDER BY 1;

-- 0d. logo_url values today (counts only; decides whether a URL check can be validated).
SELECT count(*) FILTER (WHERE logo_url IS NOT NULL) AS logo_set,
       count(*) FILTER (WHERE logo_url IS NOT NULL AND logo_url !~ '^https://') AS logo_not_https
FROM public.organizations;

-- 0e. Storage buckets and their policies (for logo/cover uploads).
SELECT id, name, public FROM storage.buckets ORDER BY 1;
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' ORDER BY 1;

-- ══ STEP 1 — the change (one transaction) ══
BEGIN;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS brand_color text;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS cover_url text;

-- Lowercase #rrggbb only; the app normalises before saving.
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_brand_color_hex
  CHECK (brand_color IS NULL OR brand_color ~ '^#[0-9a-f]{6}$');

-- Images only from https URLs (no javascript:/data: in a public page).
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_cover_url_https
  CHECK (cover_url IS NULL OR cover_url ~ '^https://');
-- logo_url: NOT VALID = checked for new writes only; run VALIDATE if 0d shows logo_not_https = 0.
ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_logo_url_https
  CHECK (logo_url IS NULL OR logo_url ~ '^https://') NOT VALID;
COMMIT;

-- STEP 1b (optional, decide after 0e): a public bucket for salon images, owners write only
-- into their own org folder `<org_id>/...`. Skip if the existing `avatars` bucket and its
-- policies already give exactly this.
-- BEGIN;
-- INSERT INTO storage.buckets (id, name, public) VALUES ('salon-media', 'salon-media', true)
--   ON CONFLICT (id) DO NOTHING;
-- CREATE POLICY "salon_media_owner_write" ON storage.objects FOR INSERT TO authenticated
--   WITH CHECK (bucket_id = 'salon-media' AND (storage.foldername(name))[1] IN
--     (SELECT id::text FROM public.organizations WHERE owner_id = auth.uid()));
-- CREATE POLICY "salon_media_owner_update" ON storage.objects FOR UPDATE TO authenticated
--   USING (bucket_id = 'salon-media' AND (storage.foldername(name))[1] IN
--     (SELECT id::text FROM public.organizations WHERE owner_id = auth.uid()));
-- CREATE POLICY "salon_media_owner_delete" ON storage.objects FOR DELETE TO authenticated
--   USING (bucket_id = 'salon-media' AND (storage.foldername(name))[1] IN
--     (SELECT id::text FROM public.organizations WHERE owner_id = auth.uid()));
-- COMMIT;

-- ══ STEP 2 — verify ══
-- 2a. Expected: brand_color text YES, cover_url text YES, logo_url text YES.
SELECT column_name, data_type, is_nullable FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'organizations'
  AND column_name IN ('brand_color', 'cover_url', 'logo_url') ORDER BY 1;
-- 2b. Expected: the three new constraints listed.
SELECT conname, convalidated FROM pg_constraint
WHERE conrelid = 'public.organizations'::regclass
  AND conname IN ('organizations_brand_color_hex', 'organizations_cover_url_https', 'organizations_logo_url_https')
ORDER BY 1;
-- 2c. The check works (rolled back, changes nothing). Expected: ERROR 23514 on the bad value.
BEGIN;
UPDATE public.organizations SET brand_color = 'red' WHERE id = (SELECT id FROM public.organizations LIMIT 1);
ROLLBACK;
-- 2d. Manual: /salon/<slug> opens as before (NULL brand_color = the Noble style).

-- ══ ROLLBACK (only if needed; drops the columns only while nobody has set them) ══
-- BEGIN;
-- ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_logo_url_https;
-- ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_cover_url_https;
-- ALTER TABLE public.organizations DROP CONSTRAINT IF EXISTS organizations_brand_color_hex;
-- DO $$ BEGIN
--   IF EXISTS (SELECT 1 FROM public.organizations WHERE brand_color IS NOT NULL OR cover_url IS NOT NULL) THEN
--     RAISE EXCEPTION 'brand_color/cover_url already used: keep the columns, revert the code only';
--   END IF;
-- END $$;
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS brand_color;
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS cover_url;
-- COMMIT;
