-- Template tenant · portada pública de cursos y eventos. ADR 0020.
--
-- Se renderiza por institución reemplazando {{schema}} y {{tenant_id}}. Lo
-- ejecuta el rol owner/migración, nunca app_user.
--
-- La portada de un contenido es la imagen (mime_type image/*) más reciente de
-- archivos con entidad_tipo = 'contenido', entidad_id = contenido y contexto
-- 'contenidos/curso' o 'contenidos/evento'. No hay columna nueva: la relación
-- sale de archivos.entidad_*.
--
--   - archivos_select_definidor: las funciones SECURITY DEFINER del schema ya
--     podían leer contenidos (contenidos_select_definidor); archivos no tenía
--     su política de definidor y bajo FORCE RLS el owner tampoco la veía.
--   - contenidos_publicos y contenido_publico se recrean (DROP + CREATE: no se
--     puede cambiar RETURNS TABLE con OR REPLACE) con una columna nueva,
--     tiene_portada, sin tocar las existentes.
--   - contenido_portada(p_tenant_id, p_contenido_id): devuelve la portada de un
--     contenido público (curso/evento, publicado, no eliminado) o cero filas,
--     mismo 404 uniforme que contenido_publico. Devuelve solo lo que el
--     servidor necesita para servir los bytes: mime, tamaño y ruta interna.
--     Nunca expone quién lo subió ni el hash.

-- Igual que *_select_definidor de las otras tablas: habilita al owner de las
-- funciones SECURITY DEFINER sin abrir nada a app_user (current_user dentro
-- de la función es el owner, nunca app_user).
DROP POLICY IF EXISTS archivos_select_definidor ON {{schema}}.archivos;
CREATE POLICY archivos_select_definidor ON {{schema}}.archivos
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- Listado público con tiene_portada (misma función que 20261210123000_portal.sql
-- más la columna nueva al final).
DROP FUNCTION IF EXISTS {{schema}}.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid);
CREATE FUNCTION {{schema}}.contenidos_publicos(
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
  abierto_otras_provincias boolean,
  tiene_portada boolean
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
    c.abierto_otras_provincias,
    EXISTS (
      SELECT 1
      FROM {{schema}}.archivos AS a
      WHERE a.tenant_id = c.tenant_id
        AND a.entidad_tipo = 'contenido'
        AND a.entidad_id = c.id
        AND a.contexto IN ('contenidos/curso', 'contenidos/evento')
        AND a.mime_type LIKE 'image/%'
    ) AS tiene_portada
  FROM {{schema}}.contenidos AS c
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

REVOKE ALL ON FUNCTION {{schema}}.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.contenidos_publicos(uuid, text, boolean, boolean, int, timestamptz, uuid) TO app_user;

-- Detalle público con tiene_portada (misma función que el pack portal más la
-- columna nueva).
DROP FUNCTION IF EXISTS {{schema}}.contenido_publico(uuid, uuid);
CREATE FUNCTION {{schema}}.contenido_publico(p_tenant_id uuid, p_id uuid)
RETURNS TABLE (
  id uuid,
  tipo text,
  titulo text,
  cuerpo text,
  inicio timestamptz,
  fin timestamptz,
  abierto_otras_provincias boolean,
  tiene_portada boolean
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
    c.abierto_otras_provincias,
    EXISTS (
      SELECT 1
      FROM {{schema}}.archivos AS a
      WHERE a.tenant_id = c.tenant_id
        AND a.entidad_tipo = 'contenido'
        AND a.entidad_id = c.id
        AND a.contexto IN ('contenidos/curso', 'contenidos/evento')
        AND a.mime_type LIKE 'image/%'
    ) AS tiene_portada
  FROM {{schema}}.contenidos AS c
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_id
    AND c.publicado
    AND c.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION {{schema}}.contenido_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.contenido_publico(uuid, uuid) TO app_user;

-- Portada del contenido público: la imagen más reciente del contenido, solo si
-- es curso/evento publicado y no eliminado. Cero filas = mismo 404 uniforme.
CREATE OR REPLACE FUNCTION {{schema}}.contenido_portada(p_tenant_id uuid, p_contenido_id uuid)
RETURNS TABLE (
  mime_type text,
  tamano_bytes integer,
  ruta_relativa text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    a.mime_type,
    a.tamano_bytes,
    a.ruta_relativa
  FROM {{schema}}.contenidos AS c
  JOIN {{schema}}.archivos AS a
    ON a.tenant_id = c.tenant_id
   AND a.entidad_tipo = 'contenido'
   AND a.entidad_id = c.id
   AND a.contexto IN ('contenidos/curso', 'contenidos/evento')
   AND a.mime_type LIKE 'image/%'
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_contenido_id
    AND c.tipo IN ('curso', 'evento')
    AND c.publicado
    AND c.eliminado_en IS NULL
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION {{schema}}.contenido_portada(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.contenido_portada(uuid, uuid) TO app_user;
