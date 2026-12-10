-- Template tenant · pack portal (etapa 3). ADR 0020.
--
-- Se renderiza por institución reemplazando {{schema}} (tenant_<slug_seguro>_<uuid12>) y
-- {{tenant_id}} (uuid del tenant). Lo ejecuta el rol owner/migración durante la
-- provisión, nunca app_user: el schema ya existe y el núcleo vive en su propio
-- template.
--
-- Consolida el DDL final de la línea legacy (supabase/migrations):
--   20261208120000_init_multitenant.sql
--   20261209120020_borrado_logico.sql
--   20261209120300_etapa3_portal.sql
--   20261209120310_contenidos_publicos_cursor.sql
--
-- Decisiones de ADR 0020 aplicadas acá:
--   - tenant_id se conserva como invariante: CHECK fijo con el UUID renderizado
--     del tenant, además de RLS.
--   - No hay DELETE físico: el borrado de contenidos es lógico (RN-3.7, §0 bis).
--   - Las funciones públicas pasan de app.* a tenant-local ({{schema}}.*):
--     mismas firmas y cursor corregido, SECURITY DEFINER con search_path vacío
--     y referencias explícitas.
--
-- Dependencias globales: schema app con sus helpers (current_tenant_id,
-- tiene_rol, ver_eliminados, set_updated_at, habilitar_borrado_logico),
-- public.tenants y el rol app_user. Postgres 16/18, PGlite y Neon.

-- ---------------------------------------------------------------------------
-- Tabla del pack.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.contenidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('autoridad', 'legislacion', 'curso', 'evento')),
  titulo text NOT NULL,
  cuerpo text,
  publicado boolean NOT NULL DEFAULT false,
  inicio timestamptz,
  fin timestamptz,
  abierto_otras_provincias boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contenidos_otras_provincias_tipo_chk
    CHECK (abierto_otras_provincias = false OR tipo IN ('curso', 'evento')),
  CONSTRAINT contenidos_fechas_chk
    CHECK (inicio IS NULL OR fin IS NULL OR inicio <= fin),
  CONSTRAINT contenidos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

-- Borrado lógico: columnas eliminado_*, política contenidos_vigentes y
-- revocación del DELETE físico de app_user.
SELECT app.habilitar_borrado_logico('{{schema}}.contenidos');

-- Índices del listado público: el cursor ordena por (inicio NULLS LAST, id)
-- dentro de cada tipo.
CREATE INDEX IF NOT EXISTS contenidos_publicados_idx
  ON {{schema}}.contenidos (tenant_id, tipo)
  WHERE publicado = true;
CREATE INDEX IF NOT EXISTS contenidos_publicos_idx
  ON {{schema}}.contenidos (tenant_id, tipo, inicio)
  WHERE publicado AND eliminado_en IS NULL;

DROP TRIGGER IF EXISTS contenidos_set_updated_at ON {{schema}}.contenidos;
CREATE TRIGGER contenidos_set_updated_at
  BEFORE UPDATE ON {{schema}}.contenidos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: aislamiento por tenant + políticas RESTRICTIVE por rol (estado final).
-- SELECT si está publicado o si el rol es presidencia, secretaría o sistema.
-- ---------------------------------------------------------------------------

ALTER TABLE {{schema}}.contenidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.contenidos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contenidos_isolation ON {{schema}}.contenidos;
CREATE POLICY contenidos_isolation ON {{schema}}.contenidos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS contenidos_roles_lectura ON {{schema}}.contenidos;
CREATE POLICY contenidos_roles_lectura ON {{schema}}.contenidos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  publicado
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS contenidos_roles_alta ON {{schema}}.contenidos;
CREATE POLICY contenidos_roles_alta ON {{schema}}.contenidos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS contenidos_roles_edicion ON {{schema}}.contenidos;
CREATE POLICY contenidos_roles_edicion ON {{schema}}.contenidos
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

REVOKE ALL ON {{schema}}.contenidos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.contenidos TO app_user;

-- Lectura por las funciones SECURITY DEFINER cuando el owner queda sujeto a
-- FORCE RLS. No agrega acceso directo para app_user: el predicado lo excluye.
DROP POLICY IF EXISTS contenidos_select_definidor ON {{schema}}.contenidos;
CREATE POLICY contenidos_select_definidor ON {{schema}}.contenidos
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- Funciones públicas tenant-local (SECURITY DEFINER): saltean RLS a propósito
-- para el portal sin sesión, por eso minimizan columnas y excluyen borrados a
-- mano. Mantienen p_tenant_id como invariante: un tenant_id que no sea
-- '{{tenant_id}}' devuelve cero filas, nunca datos de otro schema.
-- ---------------------------------------------------------------------------

-- Listado público de contenidos (RN-3.3 y RN-3.4): solo publicados, sin
-- borrado lógico, vigentes salvo que p_vigentes sea false.
-- Cursor: el orden es (inicio NULLS LAST, id). Con p_despues_inicio nulo y
-- p_despues_id presente se sigue dentro del grupo sin inicio (autoridades y
-- legislación suelen no tener fechas); con inicio presente se avanza por
-- (inicio, id) y después se pasa al grupo sin inicio.
CREATE OR REPLACE FUNCTION {{schema}}.contenidos_publicos(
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

-- Detalle público de un contenido: publicado y sin borrado lógico.
-- Lo no publicado y lo inexistente devuelven lo mismo: cero filas (HU-3.7).
CREATE OR REPLACE FUNCTION {{schema}}.contenido_publico(p_tenant_id uuid, p_id uuid)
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
  FROM {{schema}}.contenidos AS c
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_id
    AND c.publicado
    AND c.eliminado_en IS NULL
$$;

REVOKE ALL ON FUNCTION {{schema}}.contenido_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.contenido_publico(uuid, uuid) TO app_user;
