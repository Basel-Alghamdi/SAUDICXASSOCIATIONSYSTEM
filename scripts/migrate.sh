#!/usr/bin/env bash
# Applies supabase/migrations/*.sql in order, once each, tracked in public._madar_migrations.
# Usage: npm run db:migrate   (reads SUPABASE_DB_URL from the environment, .env or .env.local)
set -euo pipefail
cd "$(dirname "$0")/.."
for f in .env .env.local; do
  if [ -z "${SUPABASE_DB_URL:-}" ] && [ -f "$f" ]; then
    SUPABASE_DB_URL="$(grep -E '^SUPABASE_DB_URL=' "$f" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
  fi
done
if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "SUPABASE_DB_URL is not set" >&2; exit 1
fi
psql "$SUPABASE_DB_URL" -q -v ON_ERROR_STOP=1 -c \
  "create table if not exists public._madar_migrations (name text primary key, applied_at timestamptz not null default now()); alter table public._madar_migrations enable row level security;"
for file in supabase/migrations/*.sql; do
  name="$(basename "$file")"
  applied="$(psql "$SUPABASE_DB_URL" -At -c "select 1 from public._madar_migrations where name = '$name'")"
  if [ "$applied" = "1" ]; then
    echo "skip   $name"
  else
    echo "apply  $name"
    psql "$SUPABASE_DB_URL" -q -v ON_ERROR_STOP=1 --single-transaction \
      -f "$file" -c "insert into public._madar_migrations (name) values ('$name')"
  fi
done
echo "migrations up to date"
