-- Unificación post-merge (reunión 13/12 + login con es_prueba): Neon main ya
-- tenía aplicada 20261214231000 con su cuerpo anterior al ADR 0022, así que la
-- cadena incremental no re-aplica el filtro es_prueba ni la forma sin
-- especialidades. Este archivo restituye exactamente las mismas definiciones
-- finales que la migración es_prueba corregida: en cadenas frescas es una
-- redefinición idempotente y en producción es el delta que faltaba.

-- Padrón público: solo habilitados reales, nunca cuentas de prueba.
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
    AND NOT p.es_prueba
  ORDER BY p.nombre_completo
$$;

REVOKE ALL ON FUNCTION {{schema}}.padron_publico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.padron_publico(uuid) TO app_user;

-- Perfiles públicos con búsqueda y cursor (nombre, id). Sin cuentas de prueba.
-- Mantiene la forma del ADR 0022 (sin especialidades): CREATE OR REPLACE no
-- puede cambiar el tipo de retorno, por eso se recrea.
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
    AND NOT p.es_prueba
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

-- Perfil público por id: las cuentas de prueba no tienen perfil público.
-- Misma forma del ADR 0022 (sin especialidades), recreada por el tipo de retorno.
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
    AND NOT p.es_prueba
$$;

REVOKE ALL ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) TO app_user;

-- Formación pública: tampoco se expone la de legajos de prueba. Conserva el
-- cuerpo final del circuito de validación (estados ampliados del respaldo,
-- solo formación validada y orden exacto RN-1.21) con el filtro es_prueba.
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
        AND NOT p.es_prueba
    )
  ORDER BY
    CASE f.tipo
      WHEN 'especializacion' THEN 0
      WHEN 'diploma' THEN 1
      WHEN 'curso' THEN 2
      ELSE 3
    END,
    f.fecha DESC NULLS LAST,
    f.titulo
$$;

REVOKE ALL ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) TO app_user;
