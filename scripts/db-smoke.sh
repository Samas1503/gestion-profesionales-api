#!/usr/bin/env bash
# Comprueba RLS, el padrón mínimo y que dos turnos no pueden superponerse.
# Las altas de legajos corren con el rol secretaria: la política RESTRICTIVE de la
# etapa 1 (profesionales_roles_alta) solo admite presidencia, secretaria y sistema.
set -euo pipefail

PSQL_ADMIN=(psql -v ON_ERROR_STOP=1 -X -q)
if [[ -n "${DATABASE_MIGRATION_URL:-}" ]]; then
  PSQL_ADMIN+=("${DATABASE_MIGRATION_URL}")
else
  export PGHOST="${PGHOST:-localhost}"
  export PGPORT="${PGPORT:-5432}"
  export PGUSER="${PGUSER:-postgres}"
  export PGDATABASE="${PGDATABASE:-gestion}"
fi

PSQL_APP=(psql -v ON_ERROR_STOP=1 -X -q)
if [[ -n "${DATABASE_URL:-}" ]]; then
  PSQL_APP+=("${DATABASE_URL}")
else
  PSQL_APP+=(
    "postgresql://app_user@${PGHOST:-localhost}:${PGPORT:-5432}/${PGDATABASE:-gestion}"
  )
fi

TENANT_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM public.tenants WHERE slug = 'dev'")"
if [[ -z "${TENANT_ID}" ]]; then
  echo "Falta el tenant dev. Aplicá supabase/seed.sql" >&2
  exit 1
fi

"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO public.profesionales (tenant_id, nombre_completo, matricula, estado_habilitacion)
VALUES ('${TENANT_ID}', 'Profesional de prueba', 'DEV-1', 'habilitado');
SQL

PROF_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM public.profesionales WHERE matricula = 'DEV-1' AND tenant_id = '${TENANT_ID}'")"

OTRO_ID="$("${PSQL_ADMIN[@]}" -tA -c "INSERT INTO public.tenants (slug, nombre, tipo, zona_horaria) VALUES ('otro', 'Otro tenant', 'servicio', 'UTC') ON CONFLICT (slug) WHERE eliminado_en IS NULL DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id")"
"${PSQL_ADMIN[@]}" -c "INSERT INTO public.profesionales (tenant_id, nombre_completo, matricula) VALUES ('${OTRO_ID}', 'Profesional de otro tenant', 'DEV-X') ON CONFLICT (tenant_id, matricula) WHERE eliminado_en IS NULL DO NOTHING"

# set_config y el SELECT tienen que compartir la sesión: se usa un bloque.
VISIBLES="$("${PSQL_APP[@]}" -tA <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
SELECT count(*) FROM public.profesionales;
SQL
)"
VISIBLES="$(echo "${VISIBLES}" | tail -n 1 | tr -d '[:space:]')"
if [[ "${VISIBLES}" != "1" ]]; then
  echo "RLS: se esperaba 1 profesional visible y hay ${VISIBLES}" >&2
  exit 1
fi

SIN_TENANT="$("${PSQL_APP[@]}" -tA -c "SELECT count(*) FROM public.profesionales")"
SIN_TENANT="$(echo "${SIN_TENANT}" | tr -d '[:space:]')"
if [[ "${SIN_TENANT}" != "0" ]]; then
  echo "RLS: sin tenant se esperaban 0 filas y hay ${SIN_TENANT}" >&2
  exit 1
fi

set +e
"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO public.profesionales (tenant_id, nombre_completo, matricula)
VALUES ('${OTRO_ID}', 'No deberia entrar', 'DEV-2');
SQL
CRUZADO=$?
set -e
if [[ "${CRUZADO}" -eq 0 ]]; then
  echo "RLS: el insert cruzado de tenant no fue rechazado" >&2
  exit 1
fi

"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
INSERT INTO public.pacientes (tenant_id, documento_numero, nombre_completo)
VALUES ('${TENANT_ID}', '00000000', 'Paciente de prueba');
SQL

PACIENTE_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM public.pacientes WHERE documento_numero = '00000000' AND tenant_id = '${TENANT_ID}'")"

"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
INSERT INTO public.turnos (tenant_id, profesional_id, paciente_id, inicio, fin)
VALUES (
  '${TENANT_ID}',
  '${PROF_ID}',
  '${PACIENTE_ID}',
  '2026-12-10 14:30:00+00',
  '2026-12-10 15:00:00+00'
);
SQL

set +e
"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
INSERT INTO public.turnos (tenant_id, profesional_id, paciente_id, inicio, fin)
VALUES (
  '${TENANT_ID}',
  '${PROF_ID}',
  '${PACIENTE_ID}',
  '2026-12-10 14:45:00+00',
  '2026-12-10 15:15:00+00'
);
SQL
SOLAPE=$?
set -e
if [[ "${SOLAPE}" -eq 0 ]]; then
  echo "La superposición de turnos no fue rechazada" >&2
  exit 1
fi

"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_profesional_id', '${PROF_ID}', false);
INSERT INTO public.historias_clinicas (tenant_id, paciente_id, profesional_id)
VALUES ('${TENANT_ID}', '${PACIENTE_ID}', '${PROF_ID}');
SQL

HISTORIAS_AJENAS="$("${PSQL_APP[@]}" -tA <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT count(*) FROM public.historias_clinicas;
SQL
)"
HISTORIAS_AJENAS="$(echo "${HISTORIAS_AJENAS}" | tail -n 1 | tr -d '[:space:]')"
if [[ "${HISTORIAS_AJENAS}" != "0" ]]; then
  echo "La historia clínica no debería verse sin profesional en contexto (hay ${HISTORIAS_AJENAS})" >&2
  exit 1
fi

# Token de prueba generado en cada corrida (43 caracteres base64url), nunca un literal.
TOKEN="$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n' | cut -c1-43)"
"${PSQL_ADMIN[@]}" -c "INSERT INTO public.credenciales (tenant_id, profesional_id, token_verificacion) VALUES ('${TENANT_ID}', '${PROF_ID}', '${TOKEN}') ON CONFLICT (token_verificacion) DO NOTHING"

VERIFICACION="$("${PSQL_APP[@]}" -tA -c "SELECT habilitado FROM app.verificar_credencial('${TOKEN}')")"
VERIFICACION="$(echo "${VERIFICACION}" | tr -d '[:space:]')"
if [[ "${VERIFICACION}" != "t" ]]; then
  echo "La verificación pública no devolvió habilitado (obtuve '${VERIFICACION}')" >&2
  exit 1
fi

echo "Smoke de base: ok"
