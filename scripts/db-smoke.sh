#!/usr/bin/env bash
# Smoke de base para la arquitectura por schema (ADR 0020): el negocio vive en
# tenant_<slug_seguro>_<uuid12> y public queda para el control plane. Todo acceso usa el
# nombre calificado del schema —derivado y validado acá, nunca de input
# externo— y el contexto app.current_* fijado en la misma sesión de app_user.
#
# Verifica: RLS entre tenants (A/B), insert cruzado rechazado, acceso sin
# tenant con 0 filas, padrón y verificación pública mínima, y el índice opaco
# public.ruteo_credenciales (alta acotada al tenant del contexto, lookup por
# hash sin tenant y revocación). El token de credencial se genera aleatorio en
# cada corrida; no hay secretos ni datos personales.
#
# El tenant B ('otro') se crea acá y su schema lo provisiona
# apply-migrations.sh —el mismo fan-out idempotente del flujo real—, nunca DDL
# suelto. Las verificaciones del pack legajos se saltan con aviso si el
# template todavía no existe; lo estructural (provisión, aislamiento sobre la
# tabla disponible y ruteo del control plane) se chequea igual.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

RE_UUID='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
RE_SCHEMA='^tenant_[a-z0-9]+(_[a-z0-9]+)*_[0-9a-f]{12}$'

PSQL_ADMIN=(psql -v ON_ERROR_STOP=1 -X -q)
URL_ADMIN="${DATABASE_URL_UNPOOLED:-${DATABASE_MIGRATION_URL:-}}"
if [[ -n "${URL_ADMIN}" ]]; then
  PSQL_ADMIN+=("${URL_ADMIN}")
else
  export PGHOST="${PGHOST:-localhost}"
  export PGPORT="${PGPORT:-5432}"
  export PGUSER="${PGUSER:-postgres}"
  export PGDATABASE="${PGDATABASE:-gestion}"
  URL_ADMIN="postgresql://${PGUSER}@${PGHOST}:${PGPORT}/${PGDATABASE}"
fi
# El fan-out de provisión (apply-migrations.sh) corre más abajo con esta URL.
export DATABASE_URL_UNPOOLED="${URL_ADMIN}"

PSQL_APP=(psql -v ON_ERROR_STOP=1 -X -q)
if [[ -n "${DATABASE_URL:-}" ]]; then
  PSQL_APP+=("${DATABASE_URL}")
else
  PSQL_APP+=("postgresql://app_user@${PGHOST}:${PGPORT}/${PGDATABASE}")
fi

fallo() {
  echo "$1" >&2
  exit 1
}

# count(*) sobre un nombre calificado "schema.tabla" con el contexto
# app.current_tenant_id / app.current_roles fijado en la misma sesión.
contar_ctx() {
  "${PSQL_APP[@]}" -tA <<SQL | tail -n 1 | tr -d '[:space:]'
SELECT set_config('app.current_tenant_id', '$2', false);
SELECT set_config('app.current_roles', '$3', false);
SELECT count(*) FROM $1;
SQL
}

app_scalar() {
  "${PSQL_APP[@]}" -tA -c "$1" | tr -d '[:space:]'
}

regclass_existe() {
  [[ "$("${PSQL_ADMIN[@]}" -tA -c "SELECT to_regclass('$1') IS NOT NULL")" == "t" ]]
}

# ---------------------------------------------------------------------------
# Tenant dev (A): id, schema provisionado y estado activo.
# ---------------------------------------------------------------------------
FILA_DEV="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id::text || '|' || coalesce(schema_nombre, '') || '|' || estado_provisionamiento FROM public.tenants WHERE slug = 'dev' AND eliminado_en IS NULL" 2>/dev/null || true)"
[[ -n "${FILA_DEV}" ]] || fallo "Falta el tenant dev (¿corrió la línea ADR 0020?): ejecutá scripts/apply-migrations.sh."
TENANT_ID="${FILA_DEV%%|*}"
RESTO_DEV="${FILA_DEV#*|}"
SCHEMA_A="${RESTO_DEV%%|*}"
ESTADO_A="${RESTO_DEV#*|}"
[[ "${TENANT_ID}" =~ ${RE_UUID} ]] || fallo "Tenant dev con id inválido: '${TENANT_ID}'"
[[ "${SCHEMA_A}" =~ ${RE_SCHEMA} ]] || fallo "El tenant dev no tiene schema provisionado: corré scripts/apply-migrations.sh."
HEX_A="${TENANT_ID//-/}"
SCHEMA_A_ESPERADO="tenant_dev_${HEX_A:20:12}"
[[ "${SCHEMA_A}" == "${SCHEMA_A_ESPERADO}" ]] || fallo "Drift: schema_nombre '${SCHEMA_A}' no es tenant_<slug_seguro>_<uuid12> esperado '${SCHEMA_A_ESPERADO}' de ${TENANT_ID}."
[[ "${ESTADO_A}" == "activo" ]] || fallo "El tenant dev está '${ESTADO_A}'; se esperaba 'activo'."

# ---------------------------------------------------------------------------
# Tenant B ('otro'): lo provisiona el mismo script de migraciones (fan-out
# idempotente sobre tenants pendientes), no DDL manual.
# ---------------------------------------------------------------------------
"${PSQL_ADMIN[@]}" -c "INSERT INTO public.tenants (slug, nombre, tipo, zona_horaria) VALUES ('otro', 'Otro tenant de smoke', 'servicio', 'UTC') ON CONFLICT DO NOTHING"
OTRO_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM public.tenants WHERE slug = 'otro' AND eliminado_en IS NULL")"
[[ "${OTRO_ID}" =~ ${RE_UUID} ]] || fallo "No se pudo resolver el tenant 'otro'"

bash "${SCRIPT_DIR}/apply-migrations.sh"

SCHEMA_B="$("${PSQL_ADMIN[@]}" -tA -c "SELECT schema_nombre FROM public.tenants WHERE id = '${OTRO_ID}'")"
[[ "${SCHEMA_B}" =~ ${RE_SCHEMA} ]] || fallo "El tenant 'otro' no quedó provisionado"
echo "Provisiones (dev y 'otro'): ok"

# ---------------------------------------------------------------------------
# Datos de prueba del pack legajos (si el template está aplicado).
# ---------------------------------------------------------------------------
if regclass_existe "${SCHEMA_A}.profesionales"; then
  TIENE_LEGAJOS=1
else
  TIENE_LEGAJOS=0
fi

if [[ "${TIENE_LEGAJOS}" -eq 1 ]]; then
  # El alta corre como app_user con rol secretaria: la política RESTRICTIVE de
  # altas solo admite presidencia, secretaria y sistema.
  "${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO ${SCHEMA_A}.profesionales (tenant_id, nombre_completo, matricula, estado_habilitacion)
VALUES ('${TENANT_ID}', 'Profesional de prueba', 'DEV-1', 'habilitado')
ON CONFLICT (tenant_id, matricula) WHERE eliminado_en IS NULL DO NOTHING;
SQL

  PROF_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM ${SCHEMA_A}.profesionales WHERE matricula = 'DEV-1' AND tenant_id = '${TENANT_ID}' AND eliminado_en IS NULL")"
  [[ "${PROF_ID}" =~ ${RE_UUID} ]] || fallo "No quedó el profesional DEV-1 en ${SCHEMA_A}"

  "${PSQL_ADMIN[@]}" -c "INSERT INTO ${SCHEMA_B}.profesionales (tenant_id, nombre_completo, matricula) VALUES ('${OTRO_ID}', 'Profesional de otro tenant', 'DEV-X') ON CONFLICT (tenant_id, matricula) WHERE eliminado_en IS NULL DO NOTHING"
  TABLA_SMOKE="profesionales"
elif regclass_existe "${SCHEMA_A}.configuracion"; then
  # Sin legajos todavía: el chequeo A/B corre sobre la fila única de
  # configuracion del pack núcleo (una por schema, fijada por CHECK).
  TABLA_SMOKE="configuracion"
else
  TABLA_SMOKE=""
fi

# ---------------------------------------------------------------------------
# RLS tenant A/B y acceso sin tenant.
# ---------------------------------------------------------------------------
if [[ -n "${TABLA_SMOKE}" ]]; then
  VISIBLES_A="$(contar_ctx "${SCHEMA_A}.${TABLA_SMOKE}" "${TENANT_ID}" secretaria)"
  [[ "${VISIBLES_A}" == "1" ]] || fallo "RLS: el tenant A esperaba 1 fila propia y vio ${VISIBLES_A} en ${SCHEMA_A}.${TABLA_SMOKE}"

  CRUZADO_LECTURA="$(contar_ctx "${SCHEMA_B}.${TABLA_SMOKE}" "${TENANT_ID}" secretaria)"
  [[ "${CRUZADO_LECTURA}" == "0" ]] || fallo "RLS: desde el tenant A se vieron ${CRUZADO_LECTURA} filas en ${SCHEMA_B}.${TABLA_SMOKE}"

  VISIBLES_B="$(contar_ctx "${SCHEMA_B}.${TABLA_SMOKE}" "${OTRO_ID}" secretaria)"
  [[ "${VISIBLES_B}" == "1" ]] || fallo "RLS: el tenant B esperaba 1 fila propia y vio ${VISIBLES_B} en ${SCHEMA_B}.${TABLA_SMOKE}"

  SIN_TENANT="$(app_scalar "SELECT count(*) FROM ${SCHEMA_A}.${TABLA_SMOKE}")"
  [[ "${SIN_TENANT}" == "0" ]] || fallo "RLS: sin tenant se esperaban 0 filas y hay ${SIN_TENANT} en ${SCHEMA_A}.${TABLA_SMOKE}"
  echo "RLS A/B y acceso sin tenant: ok"
else
  echo "Sin tablas de tenant aplicadas: se saltan las verificaciones A/B." >&2
fi

if [[ "${TIENE_LEGAJOS}" -eq 1 ]]; then
  # -------------------------------------------------------------------------
  # Inserts cruzados: el contexto del tenant A no puede escribir tenant_id=B
  # ni tocar la tabla del schema de B (rechaza la política, no el CHECK).
  # -------------------------------------------------------------------------
  set +e
  "${PSQL_APP[@]}" 2>/dev/null <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO ${SCHEMA_A}.profesionales (tenant_id, nombre_completo, matricula)
VALUES ('${OTRO_ID}', 'No deberia entrar', 'DEV-2');
SQL
  CRUZADO=$?
  set -e
  [[ "${CRUZADO}" -ne 0 ]] || fallo "RLS: el insert con tenant_id ajeno no fue rechazado"

  set +e
  "${PSQL_APP[@]}" 2>/dev/null <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO ${SCHEMA_B}.profesionales (tenant_id, nombre_completo, matricula)
VALUES ('${OTRO_ID}', 'No deberia entrar', 'DEV-3');
SQL
  AJENO=$?
  set -e
  [[ "${AJENO}" -ne 0 ]] || fallo "RLS: una sesión del tenant A escribió en el schema de B"
  echo "Inserts cruzados rechazados: ok"

  # -------------------------------------------------------------------------
  # Padrón público mínimo: solo habilitados del tenant pedido.
  # -------------------------------------------------------------------------
  PADRON="$(app_scalar "SELECT count(*) FROM ${SCHEMA_A}.padron_publico('${TENANT_ID}')")"
  [[ "${PADRON}" == "1" ]] || fallo "Padrón público: se esperaba 1 habilitado y hay ${PADRON}"
  PADRON_AJENO="$(app_scalar "SELECT count(*) FROM ${SCHEMA_A}.padron_publico('${OTRO_ID}')")"
  [[ "${PADRON_AJENO}" == "0" ]] || fallo "Padrón público: un tenant_id ajeno devolvió ${PADRON_AJENO} filas"
else
  echo "Pack legajos no aplicado: se saltan inserts cruzados, padrón y verificación de credencial." >&2
fi

# ---------------------------------------------------------------------------
# Credencial + índice público de ruteo (hash(token) -> tenant).
# ---------------------------------------------------------------------------
TOKEN="$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n' | cut -c1-43)"
[[ -n "${TOKEN}" ]] || fallo "No se pudo generar el token de prueba"

if [[ "${TIENE_LEGAJOS}" -eq 1 ]]; then
  # Revoca la vigente anterior para que la corrida sea re-entrante y emite una
  # credencial nueva con el token de esta corrida.
  "${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
UPDATE ${SCHEMA_A}.credenciales
SET revocada_en = now()
WHERE tenant_id = '${TENANT_ID}' AND profesional_id = '${PROF_ID}' AND revocada_en IS NULL;
INSERT INTO ${SCHEMA_A}.credenciales (tenant_id, profesional_id, token_verificacion)
VALUES ('${TENANT_ID}', '${PROF_ID}', '${TOKEN}');
SQL
  CRED_ID="$("${PSQL_ADMIN[@]}" -tA -c "SELECT id FROM ${SCHEMA_A}.credenciales WHERE tenant_id = '${TENANT_ID}' AND profesional_id = '${PROF_ID}' AND revocada_en IS NULL AND eliminado_en IS NULL")"
  [[ "${CRED_ID}" =~ ${RE_UUID} ]] || fallo "No quedó credencial vigente para el profesional DEV-1"
else
  # Sin legajos el índice de ruteo se verifica igual: credencial_id es opaco.
  CRED_ID="00000000-0000-4000-8000-0000000000bb"
fi

"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO public.ruteo_credenciales (token_hash, tenant_id, credencial_id)
VALUES (app.sha256_seguro('${TOKEN}'), '${TENANT_ID}', '${CRED_ID}');
SQL

# Lookup sin contexto de tenant: es lo que resuelve el tenant del QR público.
RUTEADO="$(app_scalar "SELECT tenant_id::text FROM public.ruteo_credenciales WHERE token_hash = app.sha256_seguro('${TOKEN}') AND revocado_en IS NULL")"
[[ "${RUTEADO}" == "${TENANT_ID}" ]] || fallo "ruteo_credenciales: el hash resolvió '${RUTEADO}', no ${TENANT_ID}"

# Una sesión del tenant A no puede sembrar rutas de B.
set +e
"${PSQL_APP[@]}" 2>/dev/null <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
INSERT INTO public.ruteo_credenciales (token_hash, tenant_id, credencial_id)
VALUES (app.sha256_seguro('${TOKEN}-cruzado'), '${OTRO_ID}', '${CRED_ID}');
SQL
RUTEO_AJENO=$?
set -e
[[ "${RUTEO_AJENO}" -ne 0 ]] || fallo "ruteo_credenciales: una sesión del tenant A sembró ruta de B"
echo "ruteo_credenciales (alta, lookup por hash y aislamiento): ok"

if [[ "${TIENE_LEGAJOS}" -eq 1 ]]; then
  VERIFICACION="$(app_scalar "SELECT habilitado FROM ${SCHEMA_A}.verificar_credencial('${TOKEN}')")"
  [[ "${VERIFICACION}" == "t" ]] || fallo "verificar_credencial no devolvió habilitado (obtuve '${VERIFICACION}')"
  echo "Padrón y verificación pública: ok"
fi

# La revocación marca la entrada y la saca del lookup.
"${PSQL_APP[@]}" <<SQL
SELECT set_config('app.current_tenant_id', '${TENANT_ID}', false);
SELECT set_config('app.current_roles', 'secretaria', false);
UPDATE public.ruteo_credenciales SET revocado_en = now()
WHERE token_hash = app.sha256_seguro('${TOKEN}');
SQL
RUTEADO_TRAS_REVOCA="$(app_scalar "SELECT tenant_id::text FROM public.ruteo_credenciales WHERE token_hash = app.sha256_seguro('${TOKEN}') AND revocado_en IS NULL")"
[[ -z "${RUTEADO_TRAS_REVOCA}" ]] || fallo "ruteo_credenciales: la revocación no ocultó la entrada"
echo "Revocación del ruteo: ok"

echo "Smoke de base: ok"
