-- Corrige la paginación por cursor de app.contenidos_publicos.
-- El orden es inicio NULLS LAST, id. El cursor anterior comparaba (inicio, id) y
-- nunca avanzaba dentro del grupo sin inicio (autoridades y legislación suelen no
-- tener fechas). Ahora: con p_despues_inicio nulo y p_despues_id presente se sigue
-- dentro del grupo sin inicio; con inicio presente se avanza por (inicio, id) y
-- después se pasa al grupo sin inicio. Misma firma, columnas y permisos.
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
      p_despues_id IS NULL
      OR (p_despues_inicio IS NULL AND c.inicio IS NULL AND c.id > p_despues_id)
      OR (
        p_despues_inicio IS NOT NULL
        AND (
          c.inicio IS NULL
          OR c.inicio > p_despues_inicio
          OR (c.inicio = p_despues_inicio AND c.id > p_despues_id)
        )
      )
    )
  ORDER BY c.inicio NULLS LAST, c.id
  LIMIT GREATEST(1, LEAST(coalesce(p_limite, 50), 101))
$$;

REVOKE ALL ON FUNCTION app.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) TO app_user;
