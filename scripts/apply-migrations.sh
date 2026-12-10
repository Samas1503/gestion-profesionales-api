#!/usr/bin/env bash
# Camino psql/CI de la línea de migraciones ADR 0020 (schema por institución).
# No usa el runner TS ni la línea legacy de supabase/migrations.
#
#   1. Registro: crea app.migraciones_globales y app.migraciones_tenant, las
#      mismas tablas que usa el runner TS.
#   2. Aplica db/migrations/global/*.sql en orden, una sola vez cada una: el
#      archivo y su registro corren en la misma transacción.
#   3. Seed mínimo de CI: tenant `dev` con UUID fijo, idempotente (ON CONFLICT).
#      Es el único dato sembrado; no hay personas ni datos reales.
#   4. Fan-out de provisión: a cada tenant vigente sin schema activo le asigna
#      el schema determinístico legible tenant_<slug_seguro>_<uuid12>, lo crea y le aplica
#      db/migrations/tenant/*.sql en orden, sustituyendo {{schema}} y
#      {{tenant_id}} con sed sobre valores ya validados por regex. Cada archivo
#      corre en su transacción con el contexto del tenant fijado y su registro
#      en app.migraciones_tenant. Replica provisionarTenant del código TS:
#      drift de schema_nombre aborta el tenant, un error lo deja en
#      error_provisionamiento solo si todavía no estaba activo; una migración
#      nueva fallida no saca de servicio a un tenant sano. El éxito lo marca
#      activo salvo que esté suspendido: la suspensión nunca se revierte
#      automáticamente. Después se aplica el fan-out de migraciones nuevas a
#      tenants activos y suspendidos;
#      un fallo no frena a los demás, pero el script sale con error al final.
#
# Requiere DATABASE_URL_UNPOOLED (o DATABASE_MIGRATION_URL como alias de CI).
# La URL nunca se imprime: viaja solo como argumento de psql. Apto para una
# base vacía y para re-ejecutar: lo ya registrado se salta.
set -euo pipefail

URL_MIGRACION="${DATABASE_URL_UNPOOLED:-${DATABASE_MIGRATION_URL:-}}"
if [[ -z "${URL_MIGRACION}" ]]; then
  echo "Definí DATABASE_URL_UNPOOLED (o DATABASE_MIGRATION_URL como alias de CI)." >&2
  exit 1
fi

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR_GLOBAL="${RAIZ}/db/migrations/global"
DIR_TENANT="${RAIZ}/db/migrations/tenant"

# El tenant dev de CI: UUID fijo e inventado, sin datos de personas.
TENANT_DEV_ID="10000000-0000-4000-8000-0000000000ee"

RE_UUID='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
RE_SLUG='^[a-z0-9]+(-[a-z0-9]+)*$'
RE_SCHEMA='^tenant_[a-z0-9]+(_[a-z0-9]+)*_[0-9a-f]{12}$'

PSQL=(psql "${URL_MIGRACION}" -v ON_ERROR_STOP=1 -X -q)

psql_scalar() {
  "${PSQL[@]}" -tA -c "$1"
}

marcar_error_provision() {
  "${PSQL[@]}" -c \
    "UPDATE public.tenants SET estado_provisionamiento = 'error_provisionamiento' WHERE id = '$1' AND estado_provisionamiento IN ('provisionando', 'error_provisionamiento')" \
    || true
}

# ---------------------------------------------------------------------------
# 1) Tablas de registro (idénticas a las del runner TS).
# ---------------------------------------------------------------------------
"${PSQL[@]}" <<'SQL'
CREATE SCHEMA IF NOT EXISTS app;
CREATE TABLE IF NOT EXISTS app.migraciones_globales (
  nombre text PRIMARY KEY,
  aplicada_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app.migraciones_tenant (
  tenant_id uuid NOT NULL,
  schema_nombre text NOT NULL,
  nombre text NOT NULL,
  aplicada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, nombre)
);
SQL

shopt -s nullglob
GLOBALES=("${DIR_GLOBAL}"/*.sql)
TEMPLATES=("${DIR_TENANT}"/*.sql)

# ---------------------------------------------------------------------------
# 2) Migraciones globales en orden. Registro y archivo en una transacción.
# ---------------------------------------------------------------------------
for file in "${GLOBALES[@]}"; do
  nombre="$(basename "${file}")"
  if [[ "$(psql_scalar "SELECT 1 FROM app.migraciones_globales WHERE nombre = '${nombre}'")" == "1" ]]; then
    echo "Global ${nombre}: ya aplicada"
    continue
  fi
  echo "Global ${nombre}: aplicando"
  {
    cat "${file}"
    printf "INSERT INTO app.migraciones_globales (nombre) VALUES ('%s');\n" "${nombre}"
  } | "${PSQL[@]}" --single-transaction
done

# ---------------------------------------------------------------------------
# 3) Seed mínimo de CI: tenant `dev` (equivalente al seed mínimo histórico).
# ---------------------------------------------------------------------------
"${PSQL[@]}" <<SQL
INSERT INTO public.tenants (id, slug, nombre, tipo, zona_horaria)
VALUES ('${TENANT_DEV_ID}', 'dev', 'Tenant de desarrollo', 'colegio', 'UTC')
ON CONFLICT DO NOTHING;
SQL

# ---------------------------------------------------------------------------
# 4) Fan-out de provisión inicial/reintento (ADR 0020 §11). Un tenant
# suspendido no entra en este alta: se migra más abajo sin cambiar su estado.
# ---------------------------------------------------------------------------
provisionar_tenant() {
  local tid="$1"
  local schema actual tpl nombre

  if [[ ! "${tid}" =~ ${RE_UUID} ]]; then
    echo "Tenant con id inválido: '${tid}'" >&2
    return 1
  fi
  local slug slug_schema hex
  slug="$(psql_scalar "SELECT slug FROM public.tenants WHERE id = '${tid}'")"
  if [[ ! "${slug}" =~ ${RE_SLUG} || ${#slug} -gt 43 ]]; then
    echo "Tenant ${tid} con slug inválido o demasiado largo para schema: '${slug}'" >&2
    return 1
  fi
  hex="${tid//-/}"
  slug_schema="${slug//-/_}"
  schema="tenant_${slug_schema}_${hex:20:12}"
  if [[ ! "${schema}" =~ ${RE_SCHEMA} || ${#schema} -gt 63 ]]; then
    echo "Nombre de schema derivado inválido: '${schema}'" >&2
    return 1
  fi

  actual="$(psql_scalar "SELECT coalesce(schema_nombre, '') FROM public.tenants WHERE id = '${tid}'")"
  if [[ -n "${actual}" && "${actual}" != "${schema}" ]]; then
    echo "Drift: tenants.schema_nombre='${actual}' no coincide con el determinístico '${schema}' (tenant ${tid})" >&2
    return 1
  fi

  if ! "${PSQL[@]}" -c "UPDATE public.tenants SET schema_nombre = '${schema}' WHERE id = '${tid}' AND schema_nombre IS NULL; CREATE SCHEMA IF NOT EXISTS \"${schema}\"; GRANT USAGE ON SCHEMA \"${schema}\" TO app_user"; then
    marcar_error_provision "${tid}"
    echo "No se pudo crear el schema ${schema} (tenant ${tid})" >&2
    return 1
  fi

  for tpl in "${TEMPLATES[@]}"; do
    nombre="$(basename "${tpl}")"
    if [[ "$(psql_scalar "SELECT 1 FROM app.migraciones_tenant WHERE tenant_id = '${tid}' AND nombre = '${nombre}'")" == "1" ]]; then
      continue
    fi
    echo "Tenant ${schema}: aplicando ${nombre}"
    if ! {
        printf "SELECT set_config('app.current_tenant_id', '%s', true);\n" "${tid}"
        printf "SELECT set_config('app.current_tenant_schema', '%s', true);\n" "${schema}"
        printf "SELECT set_config('search_path', '%s,app,public', true);\n" "${schema}"
        sed -e "s|{{schema}}|${schema}|g" -e "s|{{tenant_id}}|${tid}|g" "${tpl}"
        printf "INSERT INTO app.migraciones_tenant (tenant_id, schema_nombre, nombre) VALUES ('%s', '%s', '%s');\n" "${tid}" "${schema}" "${nombre}"
      } | "${PSQL[@]}" --single-transaction
    then
      marcar_error_provision "${tid}"
      echo "Falló ${nombre} sobre ${schema} (tenant ${tid})" >&2
      return 1
    fi
  done

  # La suspensión es una decisión de control plane: una migración nunca la
  # revierte. Si el tenant se suspende durante la provisión, el WHERE lo cubre.
  if ! "${PSQL[@]}" -c "UPDATE public.tenants SET estado_provisionamiento = 'activo' WHERE id = '${tid}' AND estado_provisionamiento <> 'suspendido'"; then
    echo "No se pudo actualizar el estado del tenant ${tid}" >&2
    return 1
  fi
  echo "Tenant ${tid} provisionado como ${schema}"
  return 0
}

PENDIENTES="$(psql_scalar "SELECT id FROM public.tenants WHERE eliminado_en IS NULL AND (estado_provisionamiento IN ('provisionando', 'error_provisionamiento') OR (estado_provisionamiento = 'activo' AND schema_nombre IS NULL)) ORDER BY id")"

FALLOS=0
while IFS= read -r tid; do
  [[ -z "${tid}" ]] && continue
  if ! provisionar_tenant "${tid}"; then
    FALLOS=1
    echo "Provisionamiento falló para el tenant ${tid}" >&2
  fi
done <<< "${PENDIENTES}"

# Migraciones tenant nuevas para schemas ya provisionados. Incluye suspendidos:
# deben recibir cambios estructurales para poder reactivarse después, pero el
# WHERE de provisionar_tenant preserva su estado.
PROVISIONADOS="$(psql_scalar "SELECT id FROM public.tenants WHERE eliminado_en IS NULL AND schema_nombre IS NOT NULL AND estado_provisionamiento IN ('activo', 'suspendido') ORDER BY id")"
while IFS= read -r tid; do
  [[ -z "${tid}" ]] && continue
  if ! provisionar_tenant "${tid}"; then
    FALLOS=1
    echo "Migración fan-out falló para el tenant ${tid}" >&2
  fi
done <<< "${PROVISIONADOS}"

if [[ "${FALLOS}" -ne 0 ]]; then
  echo "Hubo tenants que no se provisionaron" >&2
  exit 1
fi

echo "Migraciones globales aplicadas y tenants provisionados."
