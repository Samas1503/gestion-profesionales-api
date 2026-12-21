-- Control plane global: base (ADR 0020, schema por institución).
-- Línea nueva de migraciones para instalaciones nuevas: consolida el DDL final
-- de supabase/migrations (legacy de referencia) sin depender de esos archivos.
--
-- Alcance de este archivo:
--   - extensiones, roles de base y schema app;
--   - helpers de contexto y operación (app.*);
--   - public.tenants como registro global, ya con schema_nombre y estado de
--     provisión de ADR 0020.
--
-- `public` queda reservado al control plane: identidad, autorización, catálogos
-- globales, auditoría de plataforma e índices opacos de ruteo. Las tablas de
-- negocio viven en los schemas tenant_<uuidhex> (línea de migraciones tenant).
--
-- Postgres 16/18, PGlite y Neon. El rol app_user no debe tener BYPASSRLS ni
-- CREATE en schemas; service_role no se usa en esta API ni en ningún cliente.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO app_user;

-- app_user necesita USAGE (viaja por PUBLIC) pero nunca CREATE: el schema lo
-- administra el rol owner/migración. En Postgres 15+ PUBLIC ya no tiene CREATE,
-- la revocación queda explícita por defensa.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Helpers de contexto. La API fija estos settings por transacción con
-- set_config(..., true); nunca llegan del cliente como identidad.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_tenant_id', true), '')::uuid
$$;

-- Schema resuelto del tenant activo (tenant_<uuidhex>). Lo fija el servidor a
-- partir de public.tenants.schema_nombre; nunca lo envía el cliente.
CREATE OR REPLACE FUNCTION app.current_tenant_schema()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_tenant_schema', true), '')
$$;

CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT nullif(pg_catalog.current_setting('app.current_user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.current_roles()
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN nullif(pg_catalog.current_setting('app.current_roles', true), '') IS NULL THEN '{}'::text[]
    ELSE string_to_array(pg_catalog.current_setting('app.current_roles', true), ',')
  END
$$;

CREATE OR REPLACE FUNCTION app.tiene_rol(p_rol text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT p_rol = ANY(app.current_roles())
$$;

CREATE OR REPLACE FUNCTION app.current_profesional_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_profesional_id', true), '')::uuid
$$;

-- app.ver_eliminados habilita ver filas con borrado lógico en la transacción.
CREATE OR REPLACE FUNCTION app.ver_eliminados()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(pg_catalog.current_setting('app.ver_eliminados', true), '') = 'on'
$$;

CREATE OR REPLACE FUNCTION app.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app.current_tenant_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_tenant_schema() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_user_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_roles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.tiene_rol(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_profesional_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.ver_eliminados() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.set_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.current_tenant_id() TO app_user;
GRANT EXECUTE ON FUNCTION app.current_tenant_schema() TO app_user;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO app_user;
GRANT EXECUTE ON FUNCTION app.current_roles() TO app_user;
GRANT EXECUTE ON FUNCTION app.tiene_rol(text) TO app_user;
GRANT EXECUTE ON FUNCTION app.current_profesional_id() TO app_user;
GRANT EXECUTE ON FUNCTION app.ver_eliminados() TO app_user;
GRANT EXECUTE ON FUNCTION app.set_updated_at() TO app_user;

-- pgcrypto vive en public en Postgres local y en extensions en Supabase/Neon:
-- el helper se genera con el schema resuelto en tiempo de migración, porque
-- las funciones SECURITY DEFINER llevan search_path vacío.
DO $$
DECLARE
  v_schema text;
BEGIN
  SELECT n.nspname INTO v_schema
    FROM pg_proc pr JOIN pg_namespace n ON n.oid = pr.pronamespace
    WHERE pr.proname = 'digest'
    LIMIT 1;
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'pgcrypto no está instalado: falta la función digest';
  END IF;
  EXECUTE format(
    $c$
    CREATE OR REPLACE FUNCTION app.sha256_seguro(p text)
    RETURNS text
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = ''
    AS $f$
      SELECT encode(%I.digest(coalesce(p, ''), 'sha256'), 'hex')
    $f$;
    $c$,
    v_schema
  );
END;
$$;

REVOKE ALL ON FUNCTION app.sha256_seguro(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.sha256_seguro(text) TO app_user;

-- Borrado lógico: suma eliminado_en/eliminado_por/motivo_eliminacion, la
-- política RESTRICTIVE de vigentes y la pérdida del DELETE físico para
-- app_user. Lo invoca esta línea de migraciones y los templates tenant.
CREATE OR REPLACE FUNCTION app.habilitar_borrado_logico(p_tabla regclass)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_nombre text;
BEGIN
  SELECT relname INTO v_nombre
  FROM pg_catalog.pg_class
  WHERE oid = p_tabla;

  IF v_nombre IS NULL THEN
    RAISE EXCEPTION 'Tabla inexistente: %', p_tabla;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = p_tabla AND attname = 'eliminado_en' AND NOT attisdropped
  ) THEN
    EXECUTE format('ALTER TABLE %s ADD COLUMN eliminado_en timestamptz', p_tabla);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = p_tabla AND attname = 'eliminado_por' AND NOT attisdropped
  ) THEN
    EXECUTE format('ALTER TABLE %s ADD COLUMN eliminado_por uuid', p_tabla);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = p_tabla AND attname = 'motivo_eliminacion' AND NOT attisdropped
  ) THEN
    EXECUTE format(
      'ALTER TABLE %s ADD COLUMN motivo_eliminacion text CHECK (char_length(motivo_eliminacion) <= 300)',
      p_tabla
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy
    WHERE polrelid = p_tabla AND polname = v_nombre || '_vigentes'
  ) THEN
    EXECUTE format(
      'CREATE POLICY %I ON %s AS RESTRICTIVE FOR SELECT TO app_user USING (eliminado_en IS NULL OR (SELECT app.ver_eliminados()))',
      v_nombre || '_vigentes',
      p_tabla
    );
  END IF;

  EXECUTE format('REVOKE DELETE ON %s FROM app_user', p_tabla);
END;
$$;

-- Solo el dueño de la base (quien migra/provisiona) puede habilitar el borrado
-- lógico: no se otorga a app_user ni a ningún otro rol.
REVOKE ALL ON FUNCTION app.habilitar_borrado_logico(regclass) FROM PUBLIC, anon, authenticated, app_user;

-- ---------------------------------------------------------------------------
-- Registro de migraciones por pista (ADR 0020 §9): globales en una sola
-- corrida, tenant como fan-out por schema. El runner las crea con
-- CREATE TABLE IF NOT EXISTS antes de aplicar; se declaran acá para que la
-- línea quede autocontenida también aplicada con psql. Misma forma exacta.
-- Solo las escribe el rol de migración: sin grants para app_user.
-- ---------------------------------------------------------------------------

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

REVOKE ALL ON app.migraciones_globales FROM PUBLIC, anon, authenticated;
REVOKE ALL ON app.migraciones_tenant FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- public.tenants: registro global de instituciones (control plane).
--   - schema_nombre: nombre inmutable del schema tenant_<uuidhex>. Se genera
--     del UUID del tenant, no del slug, y queda NULL hasta que el alta
--     administrativa lo asigna.
--   - estado_provisionamiento: la provisión es asíncrona y la hace el worker/
--     CLI de control plane con rol de migración; nunca app_user.
--   La configuración operativa de la institución NO vive acá: está en
--   <schema>.configuracion (ADR 0020).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('colegio', 'servicio')),
  zona_horaria text NOT NULL,
  schema_nombre text,
  estado_provisionamiento text NOT NULL DEFAULT 'provisionando',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Si la tabla venía de la línea legacy (pre-ADR 0020), suma las columnas del
-- control plane sin tocar lo demás. En instalación nueva no hacen nada.
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS schema_nombre text;
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS estado_provisionamiento text NOT NULL DEFAULT 'provisionando';

-- Constraints nombrados: se agregan tanto en instalación nueva como sobre la
-- tabla legacy, y la guarda los hace idempotentes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'tenants_schema_nombre_chk'
      AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_schema_nombre_chk
      CHECK (schema_nombre IS NULL OR schema_nombre ~ '^tenant_[0-9a-f]{32}$');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'tenants_estado_provisionamiento_chk'
      AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_estado_provisionamiento_chk
      CHECK (estado_provisionamiento IN (
        'provisionando',
        'activo',
        'error_provisionamiento',
        'suspendido'
      ));
  END IF;
END $$;

COMMENT ON COLUMN public.tenants.schema_nombre IS
  'Schema propio del tenant (tenant_ + uuid sin guiones). Lo asigna la provisión, es inmutable y nunca viene del cliente.';
COMMENT ON COLUMN public.tenants.estado_provisionamiento IS
  'provisionando hasta que el worker de control plane termina el template; activo habilita uso; error_provisionamiento deja el schema en cuarentena; suspendido bloquea resolución/login conservando datos.';

-- Columnas de borrado lógico, política tenants_vigentes y revocación de DELETE.
SELECT app.habilitar_borrado_logico('public.tenants');

-- Únicas: el slug queda libre cuando la fila se borra lógicamente;
-- schema_nombre es único siempre que exista (deriva del UUID del tenant:
-- ningún tenant nuevo puede volver a generarlo).
CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_vigente
  ON public.tenants (slug)
  WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS tenants_schema_nombre_unico
  ON public.tenants (schema_nombre)
  WHERE schema_nombre IS NOT NULL;

DROP TRIGGER IF EXISTS tenants_set_updated_at ON public.tenants;
CREATE TRIGGER tenants_set_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenants_isolation ON public.tenants;
CREATE POLICY tenants_isolation ON public.tenants
  FOR SELECT TO app_user
  USING (id = (SELECT app.current_tenant_id()));

-- Lectura por funciones SECURITY DEFINER (tenant_por_slug, tenant_id_por_slug,
-- membresias_de_usuario) y por el rol de migración/operación: dentro de una
-- función definer `current_user` es el owner, así que el check lo habilita sin
-- cambiar el acceso de app_user (para él la política no aporta: sigue mandando
-- tenants_isolation + tenants_vigentes). En los entornos objetivo el rol de
-- migración ya saltea RLS (superuser/neon_superuser); la política deja el path
-- de runtime correcto aunque ese rol no tenga bypass.
DROP POLICY IF EXISTS tenants_select_definidor ON public.tenants;
CREATE POLICY tenants_select_definidor ON public.tenants
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

-- El rol de control plane/migración administra instituciones aunque no tenga
-- bypass de RLS. app_user sigue sin privilegios de escritura sobre la tabla.
DROP POLICY IF EXISTS tenants_insert_definidor ON public.tenants;
CREATE POLICY tenants_insert_definidor ON public.tenants
  FOR INSERT TO PUBLIC
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS tenants_update_definidor ON public.tenants;
CREATE POLICY tenants_update_definidor ON public.tenants
  FOR UPDATE TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS tenants_delete_definidor ON public.tenants;
CREATE POLICY tenants_delete_definidor ON public.tenants
  FOR DELETE TO PUBLIC
  USING (current_user <> 'app_user');

-- El alta y la administración de tenants son del control plane (rol de
-- migración o funciones de plataforma): app_user solo lee su propio tenant.
REVOKE ALL ON public.tenants FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tenants TO app_user;
