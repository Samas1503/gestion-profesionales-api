#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_MIGRATION_URL:?Definí DATABASE_MIGRATION_URL}"

for file in supabase/migrations/*.sql; do
  echo "Aplicando ${file}"
  psql "${DATABASE_MIGRATION_URL}" -v ON_ERROR_STOP=1 -f "${file}"
done

if [[ "${APPLY_SEED:-0}" == "1" ]]; then
  echo "Aplicando supabase/seed.sql"
  psql "${DATABASE_MIGRATION_URL}" -v ON_ERROR_STOP=1 -f supabase/seed.sql
fi
