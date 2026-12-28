-- Template tenant · localidad pública estructurada (RN-3.23/RN-3.24, ADR 0032).
--
-- Fuente estructurada y nullable cargada por la institución en el legajo.
-- Nunca se deriva de lugar_atencion ni se infiere del texto libre: null
-- representa ausencia o dato todavía no confiable y se expone como null.
-- La decisión no habilita a publicar lugar_atencion completo, domicilio,
-- dirección exacta, contacto ni modalidad de atención a domicilio.

ALTER TABLE {{schema}}.profesionales
  ADD COLUMN IF NOT EXISTS localidad text;

ALTER TABLE {{schema}}.profesionales
  DROP CONSTRAINT IF EXISTS profesionales_localidad_chk;
ALTER TABLE {{schema}}.profesionales
  ADD CONSTRAINT profesionales_localidad_chk
  CHECK (localidad IS NULL OR char_length(btrim(localidad)) BETWEEN 2 AND 120);

COMMENT ON COLUMN {{schema}}.profesionales.localidad IS
  'Localidad de atención declarada para exposición pública minimizada (ADR 0032). Dato estructurado cargado en el legajo; jamás derivado de lugar_atencion.';

-- Las tres funciones públicas se recrean porque el tipo de retorno cambia y
-- CREATE OR REPLACE no lo permite. Misma whitelist que antes más localidad.

DROP FUNCTION IF EXISTS {{schema}}.padron_publico(uuid);
CREATE FUNCTION {{schema}}.padron_publico(p_tenant_id uuid)
RETURNS TABLE (
  nombre_completo text,
  matricula text,
  localidad text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.nombre_completo,
    p.matricula,
    p.localidad
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
    AND NOT p.es_prueba
  ORDER BY p.nombre_completo
$$;

REVOKE ALL ON FUNCTION {{schema}}.padron_publico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.padron_publico(uuid) TO app_user;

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
  foto_url text,
  localidad text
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
    p.localidad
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

DROP FUNCTION IF EXISTS {{schema}}.perfil_publico(uuid, uuid);
CREATE FUNCTION {{schema}}.perfil_publico(p_tenant_id uuid, p_profesional_id uuid)
RETURNS TABLE (
  id uuid,
  nombre_completo text,
  matricula text,
  estado_habilitacion text,
  foto_url text,
  localidad text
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
    p.localidad
  FROM {{schema}}.profesionales AS p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = p_profesional_id
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
    AND NOT p.es_prueba
$$;

REVOKE ALL ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.perfil_publico(uuid, uuid) TO app_user;
