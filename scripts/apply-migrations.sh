#!/usr/bin/env bash
set -euo pipefail

URL_MIGRACION="${DATABASE_URL_UNPOOLED:-${DATABASE_MIGRATION_URL:-}}"
if [[ -z "${URL_MIGRACION}" ]]; then
  echo "Definí DATABASE_URL_UNPOOLED (o DATABASE_MIGRATION_URL como alias de CI)." >&2
  exit 1
fi

for file in supabase/migrations/*.sql; do
  echo "Aplicando ${file}"
  psql "${URL_MIGRACION}" -v ON_ERROR_STOP=1 -f "${file}"
done

if [[ "${APPLY_SEED:-0}" == "1" ]]; then
  echo "Aplicando supabase/seed.sql"
  psql "${URL_MIGRACION}" -v ON_ERROR_STOP=1 -f supabase/seed.sql
fi
