-- Template tenant · orden exacto de exhibición de formación (RN-1.21).
-- Delta posterior a 20261214120300: el orden secundario es `fecha` descendente
-- con nulos al final; `anio` no suplanta una fecha ausente.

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
    f.fecha DESC NULLS LAST,
    f.titulo
$$;

REVOKE ALL ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.formaciones_publicas(uuid, uuid) TO app_user;
