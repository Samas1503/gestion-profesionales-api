-- Adenda del legajo (§7 bis del plan de fase 1): campos nuevos del legajo,
-- datos personales en tabla 1:1 aparte (D15) y formación en una sola tabla (D17).
-- Las funciones SECURITY DEFINER del perfil público devuelven solo columnas
-- públicas y excluyen filas con borrado lógico (D20).
-- Postgres 16 y PGlite.

ALTER TABLE public.profesionales
  ADD COLUMN nombre text CHECK (char_length(nombre) BETWEEN 1 AND 100),
  ADD COLUMN apellido text CHECK (char_length(apellido) BETWEEN 1 AND 100),
  ADD COLUMN fecha_alta_matricula date,
  ADD COLUMN foto_url text CHECK (char_length(foto_url) <= 500),
  ADD COLUMN especialidades text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(especialidades) <= 20),
  ADD COLUMN lugar_atencion text CHECK (char_length(lugar_atencion) <= 300);

ALTER TABLE public.documentos
  ADD CONSTRAINT documentos_tenant_profesional_id_key UNIQUE (tenant_id, profesional_id, id);

CREATE TABLE public.profesionales_datos_personales (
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
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales (tenant_id, id)
);

CREATE TABLE public.formaciones (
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
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id, documento_id)
    REFERENCES public.documentos (tenant_id, profesional_id, id)
);

CREATE INDEX formaciones_profesional_idx ON public.formaciones (tenant_id, profesional_id);
CREATE INDEX formaciones_respaldo_idx ON public.formaciones (tenant_id, profesional_id, documento_id);

CREATE TRIGGER profesionales_datos_personales_set_updated_at
  BEFORE UPDATE ON public.profesionales_datos_personales
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER formaciones_set_updated_at
  BEFORE UPDATE ON public.formaciones
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE public.profesionales_datos_personales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profesionales_datos_personales FORCE ROW LEVEL SECURITY;
ALTER TABLE public.formaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.formaciones FORCE ROW LEVEL SECURITY;

CREATE POLICY profesionales_datos_personales_isolation ON public.profesionales_datos_personales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY formaciones_isolation ON public.formaciones
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Políticas RESTRICTIVE por rol (§7 bis). Datos personales los leen presidencia,
-- secretaría, el sistema y el propio profesional; nadie más.
CREATE POLICY datos_personales_roles_lectura ON public.profesionales_datos_personales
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

CREATE POLICY datos_personales_roles_alta ON public.profesionales_datos_personales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY datos_personales_roles_edicion ON public.profesionales_datos_personales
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

CREATE POLICY formaciones_roles_lectura ON public.formaciones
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

CREATE POLICY formaciones_roles_alta ON public.formaciones
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY formaciones_roles_edicion ON public.formaciones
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

CREATE POLICY formaciones_roles_borrado ON public.formaciones
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- Borrado lógico: suma las columnas, la política de vigentes y revoca el
-- DELETE físico de app_user (el borrado de formaciones es lógico).
SELECT app.habilitar_borrado_logico('public.profesionales_datos_personales');
SELECT app.habilitar_borrado_logico('public.formaciones');

GRANT SELECT, INSERT, UPDATE ON public.profesionales_datos_personales TO app_user;
GRANT SELECT, INSERT, UPDATE ON public.formaciones TO app_user;
REVOKE ALL ON public.profesionales_datos_personales FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.formaciones FROM PUBLIC, anon, authenticated;

-- Funciones SECURITY DEFINER del perfil público (D20): solo columnas públicas,
-- solo legajos habilitados, sin filas con borrado lógico.
CREATE OR REPLACE FUNCTION app.perfiles_publicos(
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
  FROM public.profesionales AS p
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

CREATE OR REPLACE FUNCTION app.perfil_publico(p_tenant_id uuid, p_profesional_id uuid)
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
  FROM public.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = p_profesional_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
$$;

CREATE OR REPLACE FUNCTION app.formaciones_publicas(p_tenant_id uuid, p_profesional_id uuid)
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
        FROM public.documentos AS d
        WHERE d.tenant_id = f.tenant_id
          AND d.profesional_id = f.profesional_id
          AND d.id = f.documento_id
          AND d.estado = 'presentado'
          AND d.eliminado_en IS NULL
      )
    ) AS tiene_respaldo
  FROM public.formaciones AS f
  WHERE f.tenant_id = p_tenant_id
    AND f.profesional_id = p_profesional_id
    AND f.eliminado_en IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.profesionales AS p
      WHERE p.tenant_id = p_tenant_id
        AND p.id = p_profesional_id
        AND p.estado_habilitacion = 'habilitado'
        AND p.eliminado_en IS NULL
    )
  ORDER BY coalesce(f.fecha, make_date(f.anio, 1, 1)) DESC NULLS LAST
$$;

REVOKE ALL ON FUNCTION app.perfiles_publicos(uuid, text, int, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.perfil_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.formaciones_publicas(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.perfiles_publicos(uuid, text, int, text, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION app.perfil_publico(uuid, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION app.formaciones_publicas(uuid, uuid) TO app_user;
