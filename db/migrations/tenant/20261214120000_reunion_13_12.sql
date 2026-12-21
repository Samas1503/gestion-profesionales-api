-- Template tenant · correcciones de la reunión del 2026-12-13 (etapas 1 y 3).
--
-- Incluye: circuito de revisión documental, validación de formación, perfiles
-- sin especialidades, solicitudes públicas de matriculación, quejas/sugerencias
-- internas y precarga de cuentas automáticas de Google (ADR 0023).
-- Se renderiza {{schema}}/{{tenant_id}}; lo ejecuta el rol owner/migración.

-- ---------------------------------------------------------------------------
-- Documentos: estados del circuito, respaldo digital y revisión.
-- ---------------------------------------------------------------------------

ALTER TABLE {{schema}}.documentos
  ADD COLUMN IF NOT EXISTS archivo_id uuid,
  ADD COLUMN IF NOT EXISTS motivo_revision text,
  ADD COLUMN IF NOT EXISTS revisado_en timestamptz;

ALTER TABLE {{schema}}.documentos
  DROP CONSTRAINT IF EXISTS documentos_estado_check;

-- Las filas legacy `faltante` eran marcadores ficticios del diseño anterior:
-- el faltante ahora se deriva por ausencia de aprobado y no puede conservarse
-- como presentación. No hubo datos reales al momento de esta migración.
DELETE FROM {{schema}}.documentos
WHERE estado = 'faltante';

ALTER TABLE {{schema}}.documentos
  ADD CONSTRAINT documentos_estado_check
  CHECK (estado IN ('presentado', 'aprobado', 'observado', 'rechazado'));

ALTER TABLE {{schema}}.documentos
  ALTER COLUMN estado SET DEFAULT 'presentado';

ALTER TABLE {{schema}}.documentos
  DROP CONSTRAINT IF EXISTS documentos_motivo_revision_chk;
ALTER TABLE {{schema}}.documentos
  ADD CONSTRAINT documentos_motivo_revision_chk
  CHECK (motivo_revision IS NULL OR char_length(motivo_revision) BETWEEN 2 AND 500);

-- FK compuesta al archivo dentro del tenant. La unicidad técnica de archivos.id
-- ya existe por PK; esta UNIQUE compuesta habilita la FK sin exponer archivos
-- de otro tenant.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'archivos_tenant_id_key'
      AND conrelid = '{{schema}}.archivos'::regclass
  ) THEN
    ALTER TABLE {{schema}}.archivos
      ADD CONSTRAINT archivos_tenant_id_key UNIQUE (tenant_id, id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'documentos_archivo_fk'
      AND conrelid = '{{schema}}.documentos'::regclass
  ) THEN
    ALTER TABLE {{schema}}.documentos
      ADD CONSTRAINT documentos_archivo_fk
      FOREIGN KEY (tenant_id, archivo_id)
      REFERENCES {{schema}}.archivos (tenant_id, id);
  END IF;
END $$;

DROP INDEX IF EXISTS {{schema}}.documentos_presentado_unico;
CREATE UNIQUE INDEX IF NOT EXISTS documentos_activo_unico
  ON {{schema}}.documentos (tenant_id, profesional_id, tipo_documento_id, (coalesce(anio, 0)))
  WHERE estado IN ('presentado', 'aprobado', 'observado') AND eliminado_en IS NULL;

CREATE INDEX IF NOT EXISTS documentos_archivo_idx
  ON {{schema}}.documentos (tenant_id, archivo_id)
  WHERE archivo_id IS NOT NULL;

-- El profesional puede insertar/re-presentar solo documentos de su propio
-- legajo y siempre dejándolos en `presentado`; nunca escribe estados de revisión.
DROP POLICY IF EXISTS documentos_roles_alta ON {{schema}}.documentos;
CREATE POLICY documentos_roles_alta ON {{schema}}.documentos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (
    (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('tesoreria'))
    OR (SELECT app.tiene_rol('sistema'))
  )
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
    AND estado = 'presentado'
  )
);

DROP POLICY IF EXISTS documentos_roles_edicion ON {{schema}}.documentos;
CREATE POLICY documentos_roles_edicion ON {{schema}}.documentos
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
    AND estado IN ('presentado', 'observado')
  )
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
    AND estado = 'presentado'
  )
);

-- ---------------------------------------------------------------------------
-- Formación: enum nuevo y validación institucional.
-- ---------------------------------------------------------------------------

UPDATE {{schema}}.formaciones SET tipo = 'diploma' WHERE tipo = 'titulo';
UPDATE {{schema}}.formaciones SET tipo = 'otro' WHERE tipo = 'certificacion';

ALTER TABLE {{schema}}.formaciones
  DROP CONSTRAINT IF EXISTS formaciones_tipo_check;
ALTER TABLE {{schema}}.formaciones
  ADD CONSTRAINT formaciones_tipo_check
  CHECK (tipo IN ('especializacion', 'diploma', 'curso', 'otro'));

ALTER TABLE {{schema}}.formaciones
  ADD COLUMN IF NOT EXISTS estado_validacion text NOT NULL DEFAULT 'pendiente',
  ADD COLUMN IF NOT EXISTS validada_en timestamptz;

ALTER TABLE {{schema}}.formaciones
  DROP CONSTRAINT IF EXISTS formaciones_estado_validacion_check;
ALTER TABLE {{schema}}.formaciones
  ADD CONSTRAINT formaciones_estado_validacion_check
  CHECK (estado_validacion IN ('pendiente', 'validada'));

-- ---------------------------------------------------------------------------
-- Funciones públicas: sin especialidades y solo formación validada.
-- CREATE OR REPLACE no puede cambiar el tipo de retorno, por eso se recrean.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS {{schema}}.perfiles_publicos(uuid, text, int, text, uuid);
CREATE FUNCTION {{schema}}.perfiles_publicos(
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
  foto_url text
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
    p.foto_url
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

DROP FUNCTION IF EXISTS {{schema}}.perfil_publico(uuid, uuid);
CREATE FUNCTION {{schema}}.perfil_publico(p_tenant_id uuid, p_profesional_id uuid)
RETURNS TABLE (
  id uuid,
  nombre_completo text,
  matricula text,
  estado_habilitacion text,
  foto_url text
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
    p.foto_url
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = p_profesional_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) TO app_user;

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
          AND d.estado IN ('presentado', 'aprobado', 'observado')
          AND d.eliminado_en IS NULL
      )
    ) AS tiene_respaldo
  FROM {{schema}}.formaciones AS f
  WHERE f.tenant_id = p_tenant_id
    AND f.profesional_id = p_profesional_id
    AND f.eliminado_en IS NULL
    AND f.estado_validacion = 'validada'
    AND EXISTS (
      SELECT 1
      FROM {{schema}}.profesionales AS p
      WHERE p.tenant_id = p_tenant_id
        AND p.id = p_profesional_id
        AND p.estado_habilitacion = 'habilitado'
        AND p.eliminado_en IS NULL
    )
  ORDER BY
    CASE f.tipo
      WHEN 'especializacion' THEN 0
      WHEN 'diploma' THEN 1
      WHEN 'curso' THEN 2
      ELSE 3
    END,
    coalesce(f.fecha, make_date(f.anio, 1, 1)) DESC NULLS LAST,
    f.titulo
$$;

REVOKE ALL ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) TO app_user;

-- ---------------------------------------------------------------------------
-- Solicitudes públicas de matriculación de recién egresados.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.solicitudes_matriculacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  nombre_completo text NOT NULL CHECK (char_length(nombre_completo) BETWEEN 2 AND 200),
  email text NOT NULL CHECK (char_length(email) <= 254),
  telefono text NOT NULL CHECK (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  estado text NOT NULL DEFAULT 'nueva'
    CHECK (estado IN ('nueva', 'observada', 'aprobada', 'rechazada')),
  motivo_resolucion text CHECK (char_length(motivo_resolucion) <= 1000),
  resuelta_por uuid,
  resuelta_en timestamptz,
  profesional_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT solicitudes_matriculacion_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS {{schema}}.solicitud_matriculacion_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  solicitud_id uuid NOT NULL,
  tipo text NOT NULL CHECK (char_length(tipo) BETWEEN 2 AND 60),
  detalle text CHECK (char_length(detalle) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT solicitud_matriculacion_documentos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, solicitud_id)
    REFERENCES {{schema}}.solicitudes_matriculacion (tenant_id, id)
);

SELECT app.habilitar_borrado_logico('{{schema}}.solicitudes_matriculacion');
SELECT app.habilitar_borrado_logico('{{schema}}.solicitud_matriculacion_documentos');

CREATE INDEX IF NOT EXISTS solicitudes_matriculacion_estado_idx
  ON {{schema}}.solicitudes_matriculacion (tenant_id, estado, created_at DESC);
CREATE INDEX IF NOT EXISTS solicitudes_matriculacion_profesional_idx
  ON {{schema}}.solicitudes_matriculacion (tenant_id, profesional_id)
  WHERE profesional_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS solicitudes_matriculacion_profesional_unico
  ON {{schema}}.solicitudes_matriculacion (tenant_id, profesional_id)
  WHERE profesional_id IS NOT NULL AND eliminado_en IS NULL;
CREATE INDEX IF NOT EXISTS solicitud_matriculacion_documentos_solicitud_idx
  ON {{schema}}.solicitud_matriculacion_documentos (tenant_id, solicitud_id);

DROP TRIGGER IF EXISTS solicitudes_matriculacion_set_updated_at ON {{schema}}.solicitudes_matriculacion;
CREATE TRIGGER solicitudes_matriculacion_set_updated_at
  BEFORE UPDATE ON {{schema}}.solicitudes_matriculacion
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.solicitudes_matriculacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.solicitudes_matriculacion FORCE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.solicitud_matriculacion_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.solicitud_matriculacion_documentos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solicitudes_matriculacion_isolation ON {{schema}}.solicitudes_matriculacion;
CREATE POLICY solicitudes_matriculacion_isolation ON {{schema}}.solicitudes_matriculacion
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS solicitudes_matriculacion_roles_lectura ON {{schema}}.solicitudes_matriculacion;
CREATE POLICY solicitudes_matriculacion_roles_lectura ON {{schema}}.solicitudes_matriculacion
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS solicitudes_matriculacion_roles_edicion ON {{schema}}.solicitudes_matriculacion;
CREATE POLICY solicitudes_matriculacion_roles_edicion ON {{schema}}.solicitudes_matriculacion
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

DROP POLICY IF EXISTS solicitudes_matriculacion_definidor ON {{schema}}.solicitudes_matriculacion;
CREATE POLICY solicitudes_matriculacion_definidor ON {{schema}}.solicitudes_matriculacion
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS solicitud_documentos_isolation ON {{schema}}.solicitud_matriculacion_documentos;
CREATE POLICY solicitud_documentos_isolation ON {{schema}}.solicitud_matriculacion_documentos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS solicitud_documentos_roles_lectura ON {{schema}}.solicitud_matriculacion_documentos;
CREATE POLICY solicitud_documentos_roles_lectura ON {{schema}}.solicitud_matriculacion_documentos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS solicitud_documentos_definidor ON {{schema}}.solicitud_matriculacion_documentos;
CREATE POLICY solicitud_documentos_definidor ON {{schema}}.solicitud_matriculacion_documentos
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, UPDATE ON {{schema}}.solicitudes_matriculacion TO app_user;
GRANT SELECT ON {{schema}}.solicitud_matriculacion_documentos TO app_user;
REVOKE ALL ON {{schema}}.solicitudes_matriculacion FROM PUBLIC, anon, authenticated;
REVOKE ALL ON {{schema}}.solicitud_matriculacion_documentos FROM PUBLIC, anon, authenticated;

-- Escritura pública únicamente por definer: no hay INSERT directo de app_user.
CREATE OR REPLACE FUNCTION {{schema}}.registrar_solicitud_matriculacion(
  p_tenant_id uuid,
  p_nombre_completo text,
  p_email text,
  p_telefono text,
  p_documentos jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_solicitud_id uuid;
  v_documento jsonb;
BEGIN
  IF p_tenant_id <> '{{tenant_id}}'::uuid THEN
    RETURN;
  END IF;
  IF jsonb_typeof(p_documentos) <> 'array'
     OR jsonb_array_length(p_documentos) < 1
     OR jsonb_array_length(p_documentos) > 10 THEN
    RAISE EXCEPTION 'documentos inválidos' USING ERRCODE = '23514';
  END IF;

  INSERT INTO {{schema}}.solicitudes_matriculacion(
    tenant_id, nombre_completo, email, telefono
  ) VALUES (
    p_tenant_id, p_nombre_completo, lower(btrim(p_email)), p_telefono
  ) RETURNING id INTO v_solicitud_id;

  FOR v_documento IN SELECT value FROM jsonb_array_elements(p_documentos)
  LOOP
    INSERT INTO {{schema}}.solicitud_matriculacion_documentos(
      tenant_id, solicitud_id, tipo, detalle
    ) VALUES (
      p_tenant_id,
      v_solicitud_id,
      nullif(btrim(coalesce(v_documento->>'tipo', '')), ''),
      nullif(btrim(coalesce(v_documento->>'detalle', '')), '')
    );
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.registrar_solicitud_matriculacion(uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.registrar_solicitud_matriculacion(uuid, text, text, text, jsonb) TO app_user;

-- ---------------------------------------------------------------------------
-- Quejas y sugerencias internas (ADR 0024). Nunca públicas.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.sugerencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('queja', 'sugerencia')),
  texto text NOT NULL CHECK (char_length(texto) BETWEEN 10 AND 5000),
  autor_profesional_id uuid NOT NULL,
  estado text NOT NULL DEFAULT 'nueva'
    CHECK (estado IN ('nueva', 'en_revision', 'respondida', 'cerrada')),
  respuesta text CHECK (respuesta IS NULL OR char_length(respuesta) BETWEEN 10 AND 5000),
  respondida_por uuid,
  respondida_en timestamptz,
  cerrada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT sugerencias_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, autor_profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

SELECT app.habilitar_borrado_logico('{{schema}}.sugerencias');

CREATE INDEX IF NOT EXISTS sugerencias_estado_idx
  ON {{schema}}.sugerencias (tenant_id, estado, created_at DESC);
CREATE INDEX IF NOT EXISTS sugerencias_autor_idx
  ON {{schema}}.sugerencias (tenant_id, autor_profesional_id);

DROP TRIGGER IF EXISTS sugerencias_set_updated_at ON {{schema}}.sugerencias;
CREATE TRIGGER sugerencias_set_updated_at
  BEFORE UPDATE ON {{schema}}.sugerencias
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.sugerencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.sugerencias FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sugerencias_isolation ON {{schema}}.sugerencias;
CREATE POLICY sugerencias_isolation ON {{schema}}.sugerencias
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS sugerencias_roles_lectura ON {{schema}}.sugerencias;
CREATE POLICY sugerencias_roles_lectura ON {{schema}}.sugerencias
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS sugerencias_roles_alta ON {{schema}}.sugerencias;
CREATE POLICY sugerencias_roles_alta ON {{schema}}.sugerencias
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (
    (SELECT app.tiene_rol('profesional'))
    AND autor_profesional_id = (SELECT app.current_profesional_id())
  )
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS sugerencias_roles_edicion ON {{schema}}.sugerencias;
CREATE POLICY sugerencias_roles_edicion ON {{schema}}.sugerencias
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('sistema'))
);

GRANT SELECT, INSERT, UPDATE ON {{schema}}.sugerencias TO app_user;
REVOKE ALL ON {{schema}}.sugerencias FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Precarga de cuenta automática por matriculado (ADR 0023).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.precargas_cuenta_profesional (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  email text CHECK (email IS NULL OR char_length(email) <= 254),
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'vinculada', 'bloqueada')),
  user_id uuid,
  motivo_bloqueo text CHECK (motivo_bloqueo IS NULL OR char_length(motivo_bloqueo) <= 300),
  vinculada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, profesional_id),
  CONSTRAINT precargas_cuenta_profesional_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS precargas_cuenta_email_idx
  ON {{schema}}.precargas_cuenta_profesional (tenant_id, lower(email))
  WHERE estado = 'pendiente' AND email IS NOT NULL;

DROP TRIGGER IF EXISTS precargas_cuenta_set_updated_at ON {{schema}}.precargas_cuenta_profesional;
CREATE TRIGGER precargas_cuenta_set_updated_at
  BEFORE UPDATE ON {{schema}}.precargas_cuenta_profesional
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.precargas_cuenta_profesional ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.precargas_cuenta_profesional FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS precargas_cuenta_isolation ON {{schema}}.precargas_cuenta_profesional;
CREATE POLICY precargas_cuenta_isolation ON {{schema}}.precargas_cuenta_profesional
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS precargas_cuenta_roles ON {{schema}}.precargas_cuenta_profesional;
CREATE POLICY precargas_cuenta_roles ON {{schema}}.precargas_cuenta_profesional
AS RESTRICTIVE FOR ALL TO app_user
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

DROP POLICY IF EXISTS precargas_cuenta_definidor ON {{schema}}.precargas_cuenta_profesional;
CREATE POLICY precargas_cuenta_definidor ON {{schema}}.precargas_cuenta_profesional
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE ON {{schema}}.precargas_cuenta_profesional TO app_user;
REVOKE ALL ON {{schema}}.precargas_cuenta_profesional FROM PUBLIC, anon, authenticated;

-- Materialización explícita del primer ingreso. Devuelve un resultado técnico
-- acotado; el service audita y convierte todo fallo en una denegación uniforme.
CREATE OR REPLACE FUNCTION {{schema}}.completar_vinculacion_google(
  p_tenant_id uuid,
  p_user_id uuid,
  p_email text,
  p_auth_proveedor text
)
RETURNS TABLE (resultado text, profesional_id uuid, motivo text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_total integer;
  v_precarga record;
  v_profesional record;
  v_usuario record;
  v_pertenencia record;
BEGIN
  resultado := 'sin_coincidencia';
  profesional_id := NULL;
  motivo := 'sin_precarga_unica';

  IF p_tenant_id <> '{{tenant_id}}'::uuid OR v_email = '' THEN
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT count(*) INTO v_total
  FROM {{schema}}.precargas_cuenta_profesional pc
  WHERE pc.tenant_id = p_tenant_id
    AND pc.estado = 'pendiente'
    AND pc.email IS NOT NULL
    AND lower(btrim(pc.email)) = v_email;

  IF v_total <> 1 THEN
    IF v_total > 1 THEN
      UPDATE {{schema}}.precargas_cuenta_profesional pc
      SET estado = 'bloqueada', motivo_bloqueo = 'email_ambiguo'
      WHERE pc.tenant_id = p_tenant_id
        AND pc.estado = 'pendiente'
        AND pc.email IS NOT NULL
        AND lower(btrim(pc.email)) = v_email;
      motivo := 'email_ambiguo';
    END IF;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT pc.* INTO v_precarga
  FROM {{schema}}.precargas_cuenta_profesional pc
  WHERE pc.tenant_id = p_tenant_id
    AND pc.estado = 'pendiente'
    AND pc.email IS NOT NULL
    AND lower(btrim(pc.email)) = v_email
  FOR UPDATE;

  SELECT p.* INTO v_profesional
  FROM {{schema}}.profesionales p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = v_precarga.profesional_id
    AND p.eliminado_en IS NULL
  FOR UPDATE;

  IF v_profesional.id IS NULL THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'legajo_inexistente'
    WHERE pc.id = v_precarga.id;
    motivo := 'legajo_inexistente';
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_profesional.user_id IS NOT NULL AND v_profesional.user_id <> p_user_id THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'legajo_ya_vinculado'
    WHERE pc.id = v_precarga.id;
    motivo := 'legajo_ya_vinculado';
    RETURN NEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM {{schema}}.profesionales p
    WHERE p.tenant_id = p_tenant_id
      AND p.user_id = p_user_id
      AND p.id <> v_precarga.profesional_id
      AND p.eliminado_en IS NULL
  ) THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'usuario_en_otro_legajo'
    WHERE pc.id = v_precarga.id;
    motivo := 'usuario_en_otro_legajo';
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT u.* INTO v_usuario
  FROM public.usuarios u
  WHERE u.id = p_user_id
  FOR UPDATE;

  IF v_usuario.id IS NOT NULL
     AND (v_usuario.auth_proveedor <> p_auth_proveedor OR v_usuario.estado = 'suspendido') THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'conflicto_identidad'
    WHERE pc.id = v_precarga.id;
    motivo := 'conflicto_identidad';
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.usuarios (id, auth_proveedor, email, nombre_visible, estado)
  VALUES (p_user_id, p_auth_proveedor, v_email, v_profesional.nombre_completo, 'activo')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.usuarios u
  SET estado = 'activo', email = coalesce(u.email, v_email)
  WHERE u.id = p_user_id
    AND u.estado <> 'suspendido';

  SELECT ui.* INTO v_pertenencia
  FROM public.usuario_institucion ui
  WHERE ui.tenant_id = p_tenant_id
    AND ui.user_id = p_user_id
  FOR UPDATE;

  IF v_pertenencia.user_id IS NOT NULL AND v_pertenencia.estado_validacion = 'rechazado' THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'pertenencia_rechazada'
    WHERE pc.id = v_precarga.id;
    motivo := 'pertenencia_rechazada';
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.usuario_institucion(
    tenant_id, user_id, estado_validacion, validado_en
  ) VALUES (
    p_tenant_id, p_user_id, 'validado', now()
  )
  ON CONFLICT (tenant_id, user_id) DO UPDATE
    SET estado_validacion = 'validado', validado_en = now();

  IF NOT EXISTS (
    SELECT 1 FROM public.membresias m
    WHERE m.tenant_id = p_tenant_id
      AND m.user_id = p_user_id
      AND m.rol = 'profesional'
      AND m.eliminado_en IS NULL
  ) THEN
    INSERT INTO public.membresias(tenant_id, user_id, rol)
    VALUES (p_tenant_id, p_user_id, 'profesional');
  END IF;

  UPDATE {{schema}}.profesionales p
  SET user_id = p_user_id
  WHERE p.tenant_id = p_tenant_id
    AND p.id = v_precarga.profesional_id;

  UPDATE {{schema}}.precargas_cuenta_profesional pc
  SET estado = 'vinculada', user_id = p_user_id, vinculada_en = now(), motivo_bloqueo = NULL
  WHERE pc.id = v_precarga.id;

  resultado := 'vinculada';
  profesional_id := v_precarga.profesional_id;
  motivo := NULL;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.completar_vinculacion_google(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.completar_vinculacion_google(uuid, uuid, text, text) TO app_user;
