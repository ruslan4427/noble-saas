-- Bookings privacy (2026-12-16)
-- Run once in Supabase SQL Editor: https://supabase.com/dashboard/project/ecszrloosntejjawlalv/sql
--
-- Problem: policy "public_read_bookings_for_slot_check" (USING true) let anyone with the public
-- anon key read every booking, including client_name, client_phone and client_email.
-- The public salon page only needs which slots are taken, so it now calls booked_slots(),
-- which returns time_slot + duration_min and nothing else.
-- Owners keep full access to their own org through "owners_manage_bookings".

-- ══ STEP A — run BEFORE deploying the new salon page (harmless on its own) ══

-- 1. Busy slots for one master on one day, no personal data.
CREATE OR REPLACE FUNCTION public.booked_slots(p_master_id uuid, p_date date)
RETURNS TABLE (time_slot text, duration_min int)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.time_slot::text, b.duration_min::int
  FROM bookings b
  WHERE b.master_id = p_master_id
    AND b.date = p_date
    AND b.status <> 'cancelled';
$$;

REVOKE ALL ON FUNCTION public.booked_slots(uuid, date) FROM public;
GRANT EXECUTE ON FUNCTION public.booked_slots(uuid, date) TO anon, authenticated;

-- ══ STEP B — run AFTER the new salon page is live on www.noblelink.app ══
-- (the old page reads bookings directly and would break booking if B ran first)

-- 2. No more public reads of the bookings table.
DROP POLICY IF EXISTS "public_read_bookings_for_slot_check" ON bookings;

-- 3. Tables that were missing RLS (Supabase advisor: rls_disabled_in_public).
ALTER TABLE email_otps ENABLE ROW LEVEL SECURITY;          -- server only (service role); no policies on purpose
ALTER TABLE onboarding_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_onboarding" ON onboarding_progress;
CREATE POLICY "owners_manage_onboarding"
  ON onboarding_progress FOR ALL
  TO authenticated
  USING      (org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid()))
  WITH CHECK (org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid()));
