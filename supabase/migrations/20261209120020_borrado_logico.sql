-- Borrado lógico (WI-S).
-- Toda tabla de negocio suma eliminado_en, eliminado_por y motivo_eliminacion,
-- una política RESTRICTIVE de vigentes y la pérdida del DELETE físico para app_user.
-- Excepciones: auditoria (append-only), idempotencia (caché técnica) y app.migraciones_aplicadas.
-- Postgres 16 y PGlite.

-- Primero la función auxiliar: las migraciones nuevas la llaman para cada tabla de negocio.
CREATE OR REPLACE FUNCTION app.ver_eliminados()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT coalesce(current_setting('app.ver_eliminados', true), '') = 'on'
$$;

REVOKE ALL ON FUNCTION app.ver_eliminados() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.ver_eliminados() TO app_user;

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

-- Solo el dueño de la base (quien migra) puede habilitar el borrado lógico.
REVOKE ALL ON FUNCTION app.habilitar_borrado_logico(regclass) FROM PUBLIC, anon, authenticated, app_user;

-- Tablas de negocio fuera de la etapa 2: el DELETE físico queda revocado.
SELECT app.habilitar_borrado_logico('public.tenants');
SELECT app.habilitar_borrado_logico('public.membresias');
SELECT app.habilitar_borrado_logico('public.profesionales');
SELECT app.habilitar_borrado_logico('public.tipos_documento');
SELECT app.habilitar_borrado_logico('public.documentos');
SELECT app.habilitar_borrado_logico('public.credenciales');
SELECT app.habilitar_borrado_logico('public.contenidos');
SELECT app.habilitar_borrado_logico('public.pacientes');
SELECT app.habilitar_borrado_logico('public.historias_clinicas');
SELECT app.habilitar_borrado_logico('public.entradas_historia');
SELECT app.habilitar_borrado_logico('public.fichas_graficas');
SELECT app.habilitar_borrado_logico('public.movimientos');
SELECT app.habilitar_borrado_logico('public.cuotas');

-- Tablas de la etapa 2: conservan el DELETE físico porque los triggers de
-- ocupaciones_agenda lo usan (cancelar un turno no deja fila).
-- TODO(etapa-2): revisar si el borrado físico de estas tablas sigue siendo
-- necesario una vez implementada la etapa 2.
SELECT app.habilitar_borrado_logico('public.horarios');
SELECT app.habilitar_borrado_logico('public.bloqueos');
SELECT app.habilitar_borrado_logico('public.turnos');
SELECT app.habilitar_borrado_logico('public.notificaciones');
SELECT app.habilitar_borrado_logico('public.ocupaciones_agenda');

GRANT DELETE ON public.horarios TO app_user;
GRANT DELETE ON public.bloqueos TO app_user;
GRANT DELETE ON public.turnos TO app_user;
GRANT DELETE ON public.notificaciones TO app_user;
GRANT DELETE ON public.ocupaciones_agenda TO app_user;

-- Únicas de negocio como índices únicos parciales: una fila borrada no bloquea
-- recrear la matrícula, el código o el documento. Las UNIQUE (tenant_id, id)
-- que sostienen las FK compuestas no se tocan.
ALTER TABLE public.profesionales DROP CONSTRAINT profesionales_tenant_id_matricula_key;
CREATE UNIQUE INDEX profesionales_matricula_vigente
  ON public.profesionales (tenant_id, matricula)
  WHERE eliminado_en IS NULL;

ALTER TABLE public.tipos_documento DROP CONSTRAINT tipos_documento_tenant_id_codigo_key;
CREATE UNIQUE INDEX tipos_documento_codigo_vigente
  ON public.tipos_documento (tenant_id, codigo)
  WHERE eliminado_en IS NULL;

ALTER TABLE public.pacientes DROP CONSTRAINT pacientes_tenant_id_documento_tipo_documento_numero_key;
CREATE UNIQUE INDEX pacientes_documento_vigente
  ON public.pacientes (tenant_id, documento_tipo, documento_numero)
  WHERE eliminado_en IS NULL;

ALTER TABLE public.membresias DROP CONSTRAINT membresias_tenant_id_user_id_rol_key;
CREATE UNIQUE INDEX membresias_rol_vigente
  ON public.membresias (tenant_id, user_id, rol)
  WHERE eliminado_en IS NULL;

ALTER TABLE public.tenants DROP CONSTRAINT tenants_slug_key;
CREATE UNIQUE INDEX tenants_slug_vigente
  ON public.tenants (slug)
  WHERE eliminado_en IS NULL;

-- Las funciones SECURITY DEFINER saltean RLS: excluyen eliminados a mano.
CREATE OR REPLACE FUNCTION app.tenant_id_por_slug(p_slug text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id
  FROM public.tenants
  WHERE slug = p_slug
    AND eliminado_en IS NULL
$$;

CREATE OR REPLACE FUNCTION app.verificar_credencial(p_token text)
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
  FROM public.credenciales AS c
  JOIN public.profesionales AS p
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

CREATE OR REPLACE FUNCTION app.membresias_de_usuario(p_user_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_slug text,
  tenant_nombre text,
  rol text,
  profesional_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.tenant_id, t.slug, t.nombre, m.rol, p.id
  FROM public.membresias m
  JOIN public.tenants t ON t.id = m.tenant_id
  LEFT JOIN public.profesionales p
    ON p.tenant_id = m.tenant_id AND p.user_id = m.user_id AND p.eliminado_en IS NULL
  WHERE m.user_id = p_user_id
    AND m.eliminado_en IS NULL
    AND t.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION app.tenant_id_por_slug(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.verificar_credencial(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.membresias_de_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.tenant_id_por_slug(text) TO app_user;
GRANT EXECUTE ON FUNCTION app.verificar_credencial(text) TO app_user;
GRANT EXECUTE ON FUNCTION app.membresias_de_usuario(uuid) TO app_user;
