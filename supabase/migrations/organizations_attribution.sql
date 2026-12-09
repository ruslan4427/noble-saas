-- Marketing attribution for new salons (which channel brought the signup).
-- signup_source = utm_source (e.g. 'instagram'); utm = full captured params.
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS signup_source text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS utm jsonb;
CREATE INDEX IF NOT EXISTS organizations_signup_source_idx ON organizations (signup_source);
