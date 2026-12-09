-- Etapa 1: índices únicos parciales de negocio, políticas RESTRICTIVE por rol
-- y el padrón público como función SECURITY DEFINER (etapa 1 §6).
-- El rol de contexto 'sistema' (D22) escribe y lee todo: lo usan el importador
-- y el seed con runSistema. Nunca sale de membresías (RN-0.9).
-- Postgres 16 y PGlite.

-- 1. Una sola credencial vigente por profesional (RN-1.5).
CREATE UNIQUE INDEX credenciales_vigente_unica
  ON public.credenciales (tenant_id, profesional_id)
  WHERE revocada_en IS NULL AND eliminado_en IS NULL;

-- 2. Un documento presentado por tipo y año (coalesce para los sin año).
CREATE UNIQUE INDEX documentos_presentado_unico
  ON public.documentos (tenant_id, profesional_id, tipo_documento_id, (coalesce(anio, 0)))
  WHERE estado = 'presentado' AND eliminado_en IS NULL;

-- 3. Políticas RESTRICTIVE por rol, además del aislamiento por tenant.
-- Sin el rol comision (eliminado el 2026-12-09).

-- profesionales
CREATE POLICY profesionales_roles_lectura ON public.profesionales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND id = (SELECT app.current_profesional_id())
  )
);

CREATE POLICY profesionales_roles_alta ON public.profesionales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY profesionales_roles_edicion ON public.profesionales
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

-- tipos_documento
CREATE POLICY tipos_documento_roles_lectura ON public.tipos_documento
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY tipos_documento_roles_alta ON public.tipos_documento
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY tipos_documento_roles_edicion ON public.tipos_documento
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
CREATE POLICY documentos_roles_lectura ON public.documentos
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

CREATE POLICY documentos_roles_alta ON public.documentos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY documentos_roles_edicion ON public.documentos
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
CREATE POLICY credenciales_roles_lectura ON public.credenciales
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

CREATE POLICY credenciales_roles_alta ON public.credenciales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY credenciales_roles_edicion ON public.credenciales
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

-- 4. El padrón público pasa a ser una función SECURITY DEFINER: las políticas
-- por rol dejan sin filas la vista para requests públicos.
DROP VIEW public.padron_publico;

CREATE OR REPLACE FUNCTION app.padron_publico(p_tenant_id uuid)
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
  FROM public.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
  ORDER BY p.nombre_completo
$$;

REVOKE ALL ON FUNCTION app.padron_publico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.padron_publico(uuid) TO app_user;
