-- Template tenant · pack legajos (etapa 1 + adenda del legajo). ADR 0020.
--
-- Se renderiza por institución reemplazando {{schema}} (tenant_<slug_seguro>_<uuid12>) y
-- {{tenant_id}} (uuid del tenant). Lo ejecuta el rol owner/migración durante la
-- provisión, nunca app_user: el schema ya existe y el núcleo (configuración,
-- auditoría, idempotencia, validaciones_registro_usuario) vive en su template.
--
-- Consolida el DDL final de la línea legacy (supabase/migrations):
--   20261208120000_init_multitenant.sql
--   20261209120020_borrado_logico.sql
--   20261209120100_etapa1_legajos_roles.sql
--   20261209120200_legajo_datos_personales_y_formacion.sql
--
-- Decisiones de ADR 0020 aplicadas acá:
--   - tenant_id se conserva como invariante: cada tabla lleva un CHECK fijo con
--     el UUID renderizado del tenant, además de RLS y las FK compuestas.
--   - profesionales.user_id sigue siendo un enlace lógico al control plane
--     (public.usuarios.id): sin FK, porque el legajo puede no tener usuario.
--   - credenciales.token_verificacion ya no lleva UNIQUE: la unicidad global y
--     el ruteo hash -> tenant los garantiza public.ruteo_credenciales. Acá
--     queda el índice por tenant/profesional.
--   - Las funciones públicas pasan de app.* a tenant-local ({{schema}}.*):
--     mismas firmas, mismas columnas minimizadas, SECURITY DEFINER con
--     search_path vacío y referencias explícitas a {{schema}}.*/public.tenants.
--   - La política SELECT de profesionales admite el bootstrap de sesión: con el
--     rol profesional vale id = app.current_profesional_id() o
--     user_id = app.current_user_id(), porque las membresías del control plane
--     ya no resuelven profesional_id. No se toca el alcance de los demás roles.
--
-- Dependencias globales: schema app con sus helpers (current_tenant_id,
-- current_user_id, current_profesional_id, tiene_rol, ver_eliminados,
-- set_updated_at, habilitar_borrado_logico), public.tenants y el rol app_user
-- (sin CREATE en el schema ni BYPASSRLS). Postgres 16/18, PGlite y Neon.

-- ---------------------------------------------------------------------------
-- Tablas del pack. Borrado lógico: las columnas eliminado_*, la política
-- *_vigentes y la revocación de DELETE las agrega app.habilitar_borrado_logico
-- más abajo (antes de los índices que filtran por eliminado_en).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.profesionales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid,
  nombre_completo text NOT NULL,
  matricula text NOT NULL,
  estado_habilitacion text NOT NULL DEFAULT 'pendiente'
    CHECK (estado_habilitacion IN ('habilitado', 'no_habilitado', 'pendiente')),
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  nombre text CHECK (char_length(nombre) BETWEEN 1 AND 100),
  apellido text CHECK (char_length(apellido) BETWEEN 1 AND 100),
  fecha_alta_matricula date,
  foto_url text CHECK (char_length(foto_url) <= 500),
  especialidades text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(especialidades) <= 20),
  lugar_atencion text CHECK (char_length(lugar_atencion) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT profesionales_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON COLUMN {{schema}}.profesionales.datos IS
  'Datos personales del legajo cuyo esquema todavía no está cerrado. No guardar secretos.';

COMMENT ON COLUMN {{schema}}.profesionales.user_id IS
  'Enlace lógico a public.usuarios del control plane, si el matriculado tiene cuenta. Sin FK: la resolución es por contexto, no por la base.';

CREATE TABLE IF NOT EXISTS {{schema}}.tipos_documento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  codigo text NOT NULL,
  nombre text NOT NULL,
  obligatorio boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT tipos_documento_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE IF NOT EXISTS {{schema}}.documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  tipo_documento_id uuid NOT NULL,
  estado text NOT NULL CHECK (estado IN ('presentado', 'faltante')),
  anio smallint,
  storage_path text,
  presentado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documentos_tenant_profesional_id_key UNIQUE (tenant_id, profesional_id, id),
  CONSTRAINT documentos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, tipo_documento_id)
    REFERENCES {{schema}}.tipos_documento (tenant_id, id)
);

-- Datos personales 1:1 (D15): lo sensible queda aparte del legajo visible.
CREATE TABLE IF NOT EXISTS {{schema}}.profesionales_datos_personales (
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  dni text CHECK (char_length(dni) <= 20),
  fecha_nacimiento date,
  telefono text CHECK (char_length(telefono) <= 30),
  email text CHECK (char_length(email) <= 254),
  domicilio text CHECK (char_length(domicilio) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, profesional_id),
  CONSTRAINT profesionales_datos_personales_tenant_fijo_chk
    CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

-- Formación en una sola tabla (D17). documento_id apunta al respaldo presentado.
CREATE TABLE IF NOT EXISTS {{schema}}.formaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('curso', 'titulo', 'certificacion')),
  titulo text NOT NULL CHECK (char_length(titulo) BETWEEN 2 AND 200),
  institucion text NOT NULL CHECK (char_length(institucion) BETWEEN 2 AND 200),
  fecha date,
  anio smallint CHECK (anio BETWEEN 1950 AND 2100),
  horas integer CHECK (horas BETWEEN 1 AND 10000),
  detalle text CHECK (char_length(detalle) <= 1000),
  documento_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (tipo = 'curso' OR horas IS NULL),
  CONSTRAINT formaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id, documento_id)
    REFERENCES {{schema}}.documentos (tenant_id, profesional_id, id)
);

CREATE TABLE IF NOT EXISTS {{schema}}.credenciales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  token_verificacion text NOT NULL,
  emitida_en timestamptz NOT NULL DEFAULT now(),
  revocada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credenciales_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

COMMENT ON COLUMN {{schema}}.credenciales.token_verificacion IS
  'Token opaco del QR. No usar la matrícula: se puede adivinar. La unicidad global y el ruteo los da public.ruteo_credenciales (hash -> tenant).';

-- ---------------------------------------------------------------------------
-- Borrado lógico (estado vigente): columnas eliminado_*, política RESTRICTIVE
-- *_vigentes y revocación del DELETE físico de app_user.
-- ---------------------------------------------------------------------------

SELECT app.habilitar_borrado_logico('{{schema}}.profesionales');
SELECT app.habilitar_borrado_logico('{{schema}}.profesionales_datos_personales');
SELECT app.habilitar_borrado_logico('{{schema}}.formaciones');
SELECT app.habilitar_borrado_logico('{{schema}}.tipos_documento');
SELECT app.habilitar_borrado_logico('{{schema}}.documentos');
SELECT app.habilitar_borrado_logico('{{schema}}.credenciales');

-- ---------------------------------------------------------------------------
-- Índices. Las únicas de negocio son parciales sobre vigentes: una fila borrada
-- lógicamente no bloquea recrear matrícula, código, documento o credencial.
-- Las UNIQUE (tenant_id, id)/(tenant_id, profesional_id, id) que sostienen las
-- FK compuestas no se tocan.
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS profesionales_tenant_id_idx
  ON {{schema}}.profesionales (tenant_id);
CREATE INDEX IF NOT EXISTS profesionales_habilitados_idx
  ON {{schema}}.profesionales (tenant_id)
  WHERE estado_habilitacion = 'habilitado';
CREATE UNIQUE INDEX IF NOT EXISTS profesionales_matricula_vigente
  ON {{schema}}.profesionales (tenant_id, matricula)
  WHERE eliminado_en IS NULL;
-- Bootstrap de sesión: resolución de profesional_id por user_id (ver política
-- profesionales_roles_lectura).
CREATE INDEX IF NOT EXISTS profesionales_user_id_idx
  ON {{schema}}.profesionales (tenant_id, user_id);

CREATE INDEX IF NOT EXISTS tipos_documento_tenant_id_idx
  ON {{schema}}.tipos_documento (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS tipos_documento_codigo_vigente
  ON {{schema}}.tipos_documento (tenant_id, codigo)
  WHERE eliminado_en IS NULL;

CREATE INDEX IF NOT EXISTS documentos_profesional_idx
  ON {{schema}}.documentos (tenant_id, profesional_id);
CREATE INDEX IF NOT EXISTS documentos_tipo_idx
  ON {{schema}}.documentos (tenant_id, tipo_documento_id);
CREATE UNIQUE INDEX IF NOT EXISTS documentos_presentado_unico
  ON {{schema}}.documentos (tenant_id, profesional_id, tipo_documento_id, (coalesce(anio, 0)))
  WHERE estado = 'presentado' AND eliminado_en IS NULL;

CREATE INDEX IF NOT EXISTS formaciones_profesional_idx
  ON {{schema}}.formaciones (tenant_id, profesional_id);
CREATE INDEX IF NOT EXISTS formaciones_respaldo_idx
  ON {{schema}}.formaciones (tenant_id, profesional_id, documento_id);

CREATE INDEX IF NOT EXISTS credenciales_profesional_idx
  ON {{schema}}.credenciales (tenant_id, profesional_id);
CREATE UNIQUE INDEX IF NOT EXISTS credenciales_vigente_unica
  ON {{schema}}.credenciales (tenant_id, profesional_id)
  WHERE revocada_en IS NULL AND eliminado_en IS NULL;
-- Lookup del token crudo dentro del tenant (la unicidad global la da
-- public.ruteo_credenciales, no este índice).
CREATE INDEX IF NOT EXISTS credenciales_token_idx
  ON {{schema}}.credenciales (token_verificacion);

-- ---------------------------------------------------------------------------
-- Triggers updated_at (helper global app.set_updated_at). credenciales no
-- tiene updated_at: emisión/revocación quedan en emitida_en/revocada_en.
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS profesionales_set_updated_at ON {{schema}}.profesionales;
CREATE TRIGGER profesionales_set_updated_at
  BEFORE UPDATE ON {{schema}}.profesionales
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

DROP TRIGGER IF EXISTS profesionales_datos_personales_set_updated_at ON {{schema}}.profesionales_datos_personales;
CREATE TRIGGER profesionales_datos_personales_set_updated_at
  BEFORE UPDATE ON {{schema}}.profesionales_datos_personales
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

DROP TRIGGER IF EXISTS formaciones_set_updated_at ON {{schema}}.formaciones;
CREATE TRIGGER formaciones_set_updated_at
  BEFORE UPDATE ON {{schema}}.formaciones
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

DROP TRIGGER IF EXISTS tipos_documento_set_updated_at ON {{schema}}.tipos_documento;
CREATE TRIGGER tipos_documento_set_updated_at
  BEFORE UPDATE ON {{schema}}.tipos_documento
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

DROP TRIGGER IF EXISTS documentos_set_updated_at ON {{schema}}.documentos;
CREATE TRIGGER documentos_set_updated_at
  BEFORE UPDATE ON {{schema}}.documentos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: aislamiento por tenant + políticas RESTRICTIVE por rol (estado final,
-- sin el rol comision). El rol de contexto 'sistema' (D22) escribe y lee todo:
-- lo usan el importador y el seed con runSistema. Nunca sale de membresías.
-- ---------------------------------------------------------------------------

ALTER TABLE {{schema}}.profesionales ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.profesionales FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.profesionales_datos_personales ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.profesionales_datos_personales FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.formaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.formaciones FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.tipos_documento ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.tipos_documento FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.documentos FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.credenciales ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.credenciales FORCE ROW LEVEL SECURITY;

-- profesionales
DROP POLICY IF EXISTS profesionales_isolation ON {{schema}}.profesionales;
CREATE POLICY profesionales_isolation ON {{schema}}.profesionales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Bootstrap de sesión (ADR 0020 §7.1): el rol profesional además puede leer su
-- fila por user_id = app.current_user_id() mientras profesional_id no está
-- resuelto en el contexto. Los demás roles quedan exactamente como antes.
DROP POLICY IF EXISTS profesionales_roles_lectura ON {{schema}}.profesionales;
CREATE POLICY profesionales_roles_lectura ON {{schema}}.profesionales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND (
      id = (SELECT app.current_profesional_id())
      OR user_id = (SELECT app.current_user_id())
    )
  )
);

DROP POLICY IF EXISTS profesionales_roles_alta ON {{schema}}.profesionales;
CREATE POLICY profesionales_roles_alta ON {{schema}}.profesionales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS profesionales_roles_edicion ON {{schema}}.profesionales;
CREATE POLICY profesionales_roles_edicion ON {{schema}}.profesionales
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- profesionales_datos_personales: solo presidencia, secretaría, sistema y el
-- propio profesional; nadie más.
DROP POLICY IF EXISTS profesionales_datos_personales_isolation ON {{schema}}.profesionales_datos_personales;
CREATE POLICY profesionales_datos_personales_isolation ON {{schema}}.profesionales_datos_personales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS datos_personales_roles_lectura ON {{schema}}.profesionales_datos_personales;
CREATE POLICY datos_personales_roles_lectura ON {{schema}}.profesionales_datos_personales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS datos_personales_roles_alta ON {{schema}}.profesionales_datos_personales;
CREATE POLICY datos_personales_roles_alta ON {{schema}}.profesionales_datos_personales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS datos_personales_roles_edicion ON {{schema}}.profesionales_datos_personales;
CREATE POLICY datos_personales_roles_edicion ON {{schema}}.profesionales_datos_personales
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- formaciones
DROP POLICY IF EXISTS formaciones_isolation ON {{schema}}.formaciones;
CREATE POLICY formaciones_isolation ON {{schema}}.formaciones
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS formaciones_roles_lectura ON {{schema}}.formaciones;
CREATE POLICY formaciones_roles_lectura ON {{schema}}.formaciones
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS formaciones_roles_alta ON {{schema}}.formaciones;
CREATE POLICY formaciones_roles_alta ON {{schema}}.formaciones
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS formaciones_roles_edicion ON {{schema}}.formaciones;
CREATE POLICY formaciones_roles_edicion ON {{schema}}.formaciones
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS formaciones_roles_borrado ON {{schema}}.formaciones;
CREATE POLICY formaciones_roles_borrado ON {{schema}}.formaciones
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- tipos_documento
DROP POLICY IF EXISTS tipos_documento_isolation ON {{schema}}.tipos_documento;
CREATE POLICY tipos_documento_isolation ON {{schema}}.tipos_documento
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS tipos_documento_roles_lectura ON {{schema}}.tipos_documento;
CREATE POLICY tipos_documento_roles_lectura ON {{schema}}.tipos_documento
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS tipos_documento_roles_alta ON {{schema}}.tipos_documento;
CREATE POLICY tipos_documento_roles_alta ON {{schema}}.tipos_documento
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS tipos_documento_roles_edicion ON {{schema}}.tipos_documento;
CREATE POLICY tipos_documento_roles_edicion ON {{schema}}.tipos_documento
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- documentos
DROP POLICY IF EXISTS documentos_isolation ON {{schema}}.documentos;
CREATE POLICY documentos_isolation ON {{schema}}.documentos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS documentos_roles_lectura ON {{schema}}.documentos;
CREATE POLICY documentos_roles_lectura ON {{schema}}.documentos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS documentos_roles_alta ON {{schema}}.documentos;
CREATE POLICY documentos_roles_alta ON {{schema}}.documentos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS documentos_roles_edicion ON {{schema}}.documentos;
CREATE POLICY documentos_roles_edicion ON {{schema}}.documentos
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- credenciales
DROP POLICY IF EXISTS credenciales_isolation ON {{schema}}.credenciales;
CREATE POLICY credenciales_isolation ON {{schema}}.credenciales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS credenciales_roles_lectura ON {{schema}}.credenciales;
CREATE POLICY credenciales_roles_lectura ON {{schema}}.credenciales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS credenciales_roles_alta ON {{schema}}.credenciales;
CREATE POLICY credenciales_roles_alta ON {{schema}}.credenciales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS credenciales_roles_edicion ON {{schema}}.credenciales;
CREATE POLICY credenciales_roles_edicion ON {{schema}}.credenciales
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- ---------------------------------------------------------------------------
-- Grants: solo app_user, sin DELETE físico (el borrado es lógico).
-- ---------------------------------------------------------------------------

REVOKE ALL ON {{schema}}.profesionales FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.profesionales_datos_personales FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.formaciones FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.tipos_documento FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.documentos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.credenciales FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON
  {{schema}}.profesionales,
  {{schema}}.profesionales_datos_personales,
  {{schema}}.formaciones,
  {{schema}}.tipos_documento,
  {{schema}}.documentos,
  {{schema}}.credenciales
TO app_user;

-- Lectura por las funciones SECURITY DEFINER cuando el rol owner de migración
-- también queda sujeto a FORCE RLS (ni superuser ni BYPASSRLS). Para app_user
-- no abre nada: dentro de su sesión directa current_user es app_user, y fuera
-- de la función definer sigue mandando la política de tenant/roles.
DROP POLICY IF EXISTS profesionales_select_definidor ON {{schema}}.profesionales;
CREATE POLICY profesionales_select_definidor ON {{schema}}.profesionales
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS formaciones_select_definidor ON {{schema}}.formaciones;
CREATE POLICY formaciones_select_definidor ON {{schema}}.formaciones
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS documentos_select_definidor ON {{schema}}.documentos;
CREATE POLICY documentos_select_definidor ON {{schema}}.documentos
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS credenciales_select_definidor ON {{schema}}.credenciales;
CREATE POLICY credenciales_select_definidor ON {{schema}}.credenciales
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- Funciones públicas tenant-local (SECURITY DEFINER): las mismas de la versión
-- final en app.*, ahora dentro del schema del tenant. Saltean RLS a propósito
-- para responder requests sin sesión, por eso minimizan columnas y excluyen
-- borrados a mano. Mantienen p_tenant_id como invariante: un tenant_id que no
-- sea '{{tenant_id}}' devuelve cero filas, nunca datos de otro schema.
-- ---------------------------------------------------------------------------

-- Padrón público: solo habilitados, solo nombre y matrícula (etapa 1 §6).
CREATE OR REPLACE FUNCTION {{schema}}.padron_publico(p_tenant_id uuid)
RETURNS TABLE (
  nombre_completo text,
  matricula text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.nombre_completo,
    p.matricula
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
  ORDER BY p.nombre_completo
$$;

REVOKE ALL ON FUNCTION {{schema}}.padron_publico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.padron_publico(uuid) TO app_user;

-- Perfiles públicos con búsqueda y cursor (nombre, id). Solo habilitados.
CREATE OR REPLACE FUNCTION {{schema}}.perfiles_publicos(
  p_tenant_id uuid,
  p_q text,
  p_limite int,
  p_despues_nombre text,
  p_despues_id uuid
)
RETURNS TABLE (
  id uuid,
  nombre_completo text,
  matricula text,
  estado_habilitacion text,
  foto_url text,
  especialidades text[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.id,
    p.nombre_completo,
    p.matricula,
    p.estado_habilitacion,
    p.foto_url,
    p.especialidades
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
    AND (
      p_q IS NULL
      OR p.nombre_completo ILIKE (p_q || '%')
      OR p.matricula ILIKE (p_q || '%')
    )
    AND (
      p_despues_nombre IS NULL
      OR p_despues_id IS NULL
      OR (p.nombre_completo, p.id) > (p_despues_nombre, p_despues_id)
    )
  ORDER BY p.nombre_completo, p.id
  LIMIT GREATEST(1, LEAST(coalesce(p_limite, 50), 101))
$$;

REVOKE ALL ON FUNCTION {{schema}}.perfiles_publicos(uuid, text, int, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.perfiles_publicos(uuid, text, int, text, uuid) TO app_user;

-- Perfil público por id: mismo conjunto mínimo de columnas.
CREATE OR REPLACE FUNCTION {{schema}}.perfil_publico(p_tenant_id uuid, p_profesional_id uuid)
RETURNS TABLE (
  id uuid,
  nombre_completo text,
  matricula text,
  estado_habilitacion text,
  foto_url text,
  especialidades text[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.id,
    p.nombre_completo,
    p.matricula,
    p.estado_habilitacion,
    p.foto_url,
    p.especialidades
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = p_profesional_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) TO app_user;

-- Formación pública de un legajo habilitado; tiene_respaldo no expone el
-- documento, solo su existencia verificada.
CREATE OR REPLACE FUNCTION {{schema}}.formaciones_publicas(p_tenant_id uuid, p_profesional_id uuid)
RETURNS TABLE (
  tipo text,
  titulo text,
  institucion text,
  fecha date,
  anio smallint,
  horas integer,
  detalle text,
  tiene_respaldo boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    f.tipo,
    f.titulo,
    f.institucion,
    f.fecha,
    f.anio,
    f.horas,
    f.detalle,
    (
      f.documento_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM {{schema}}.documentos AS d
        WHERE d.tenant_id = f.tenant_id
          AND d.profesional_id = f.profesional_id
          AND d.id = f.documento_id
          AND d.estado = 'presentado'
          AND d.eliminado_en IS NULL
      )
    ) AS tiene_respaldo
  FROM {{schema}}.formaciones AS f
  WHERE f.tenant_id = p_tenant_id
    AND f.profesional_id = p_profesional_id
    AND f.eliminado_en IS NULL
    AND EXISTS (
      SELECT 1
      FROM {{schema}}.profesionales AS p
      WHERE p.tenant_id = p_tenant_id
        AND p.id = p_profesional_id
        AND p.estado_habilitacion = 'habilitado'
        AND p.eliminado_en IS NULL
    )
  ORDER BY coalesce(f.fecha, make_date(f.anio, 1, 1)) DESC NULLS LAST
$$;

REVOKE ALL ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) TO app_user;

-- Verificación pública de credencial: recibe el token crudo y devuelve las
-- mismas 4 columnas públicas de la versión final. El ruteo hash -> tenant ya se
-- resolvió afuera (public.ruteo_credenciales); acá solo se compara el token.
CREATE OR REPLACE FUNCTION {{schema}}.verificar_credencial(p_token text)
RETURNS TABLE (
  nombre_completo text,
  matricula text,
  habilitado boolean,
  tenant_nombre text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.nombre_completo,
    p.matricula,
    p.estado_habilitacion = 'habilitado',
    t.nombre
  FROM {{schema}}.credenciales AS c
  JOIN {{schema}}.profesionales AS p
    ON p.id = c.profesional_id
   AND p.tenant_id = c.tenant_id
  JOIN public.tenants AS t
    ON t.id = c.tenant_id
  WHERE c.token_verificacion = p_token
    AND c.revocada_en IS NULL
    AND c.eliminado_en IS NULL
    AND p.eliminado_en IS NULL
    AND t.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION {{schema}}.verificar_credencial(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.verificar_credencial(text) TO app_user;
