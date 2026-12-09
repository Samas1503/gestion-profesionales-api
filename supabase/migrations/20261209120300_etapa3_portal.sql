-- Etapa 3: constraints y políticas RESTRICTIVE de contenidos (etapa 3 §6) y
-- funciones SECURITY DEFINER para listar contenidos públicos sin sesión.
-- No hay DELETE físico: el borrado de contenidos es lógico (RN-3.7, §0 bis).
-- Postgres 16 y PGlite.

ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_otras_provincias_tipo_chk
CHECK (abierto_otras_provincias = false OR tipo IN ('curso','evento'));

ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_fechas_chk
CHECK (inicio IS NULL OR fin IS NULL OR inicio <= fin);

-- SELECT si está publicado o si el rol es presidencia, secretaría o sistema.
CREATE POLICY contenidos_roles_lectura ON public.contenidos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  publicado
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY contenidos_roles_alta ON public.contenidos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

CREATE POLICY contenidos_roles_edicion ON public.contenidos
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

CREATE INDEX contenidos_publicos_idx
  ON public.contenidos (tenant_id, tipo, inicio)
  WHERE publicado AND eliminado_en IS NULL;

-- Listado público de contenidos (RN-3.3 y RN-3.4): solo publicados, sin
-- borrado lógico, vigentes salvo que p_vigentes sea false.
CREATE OR REPLACE FUNCTION app.contenidos_publicos(
  p_tenant_id uuid,
  p_tipo text,
  p_abierto boolean,
  p_vigentes boolean,
  p_limite int,
  p_despues_inicio timestamptz,
  p_despues_id uuid
)
RETURNS TABLE (
  id uuid,
  tipo text,
  titulo text,
  cuerpo text,
  inicio timestamptz,
  fin timestamptz,
  abierto_otras_provincias boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    c.id,
    c.tipo,
    c.titulo,
    c.cuerpo,
    c.inicio,
    c.fin,
    c.abierto_otras_provincias
  FROM public.contenidos AS c
  WHERE c.tenant_id = p_tenant_id
    AND c.publicado
    AND c.eliminado_en IS NULL
    AND (p_tipo IS NULL OR c.tipo = p_tipo)
    AND (p_abierto IS NULL OR c.abierto_otras_provincias = p_abierto)
    AND (
      NOT coalesce(p_vigentes, true)
      OR c.fin IS NULL
      OR c.fin >= pg_catalog.now()
    )
    AND (
      p_despues_inicio IS NULL
      OR p_despues_id IS NULL
      OR (c.inicio, c.id) > (p_despues_inicio, p_despues_id)
    )
  ORDER BY c.inicio NULLS LAST, c.id
  LIMIT GREATEST(1, LEAST(coalesce(p_limite, 50), 101))
$$;

-- Detalle público de un contenido: publicado y sin borrado lógico.
-- Lo no publicado y lo inexistente devuelven lo mismo: cero filas (HU-3.7).
CREATE OR REPLACE FUNCTION app.contenido_publico(p_tenant_id uuid, p_id uuid)
RETURNS TABLE (
  id uuid,
  tipo text,
  titulo text,
  cuerpo text,
  inicio timestamptz,
  fin timestamptz,
  abierto_otras_provincias boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    c.id,
    c.tipo,
    c.titulo,
    c.cuerpo,
    c.inicio,
    c.fin,
    c.abierto_otras_provincias
  FROM public.contenidos AS c
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_id
    AND c.publicado
    AND c.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION app.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.contenido_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) TO app_user;
GRANT EXECUTE ON FUNCTION app.contenido_publico(uuid, uuid) TO app_user;
