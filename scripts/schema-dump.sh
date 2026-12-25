#!/usr/bin/env bash
# Schema-only dump of the production database (no rows). Read-only on the database.
# Usage: SUPABASE_DB_URL='postgresql://...' scripts/schema-dump.sh
set -euo pipefail
: "${SUPABASE_DB_URL:?set SUPABASE_DB_URL (Supabase > Project Settings > Database > Connection string)}"
cd "$(dirname "$0")/.."
supabase db dump --db-url "$SUPABASE_DB_URL" --schema public -f supabase/schema.sql
echo "wrote supabase/schema.sql — review it for secrets before committing"
