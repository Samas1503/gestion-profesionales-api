-- Template tenant · vista operativa del panel de inicio (RN-1.22).
-- La actividad reciente sale de auditoría, pero secretaría no tiene
-- auditoria.leer: la función SECURITY DEFINER devuelve solo la proyección
-- blanca permitida (tipo, fecha y referencia del legajo), jamás actor, IP,
-- user agent, diff ni valores personales adicionales.

CREATE OR REPLACE FUNCTION {{schema}}.actividad_panel(p_tenant_id uuid)
RETURNS TABLE (
  tipo text,
  ocurrido_en timestamptz,
  profesional_id uuid,
  nombre_completo text,
  matricula text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE WHEN a.accion = 'profesional.crear' THEN 'legajo.crear' ELSE a.accion END AS tipo,
    a.ocurrido_en,
    p.id AS profesional_id,
    p.nombre_completo,
    p.matricula
  FROM {{schema}}.auditoria AS a
  LEFT JOIN {{schema}}.documentos AS d
    ON a.recurso_tipo = 'documento'
   AND d.tenant_id = a.tenant_id
   AND d.id = a.recurso_id
  LEFT JOIN {{schema}}.credenciales AS c
    ON a.recurso_tipo = 'credencial'
   AND c.tenant_id = a.tenant_id
   AND c.id = a.recurso_id
  LEFT JOIN {{schema}}.formaciones AS f
    ON a.recurso_tipo = 'formacion'
   AND f.tenant_id = a.tenant_id
   AND f.id = a.recurso_id
  LEFT JOIN {{schema}}.profesionales AS p
    ON p.tenant_id = a.tenant_id
   AND p.id = coalesce(
     CASE WHEN a.recurso_tipo = 'profesional' THEN a.recurso_id END,
     d.profesional_id,
     c.profesional_id,
     f.profesional_id
   )
  WHERE a.tenant_id = p_tenant_id
    AND p_tenant_id = '{{tenant_id}}'::uuid
    AND a.origen = 'dominio'
    AND a.accion IN (
      'profesional.crear',
      'documento.presentar',
      'documento.aprobar',
      'documento.observar',
      'documento.rechazar',
      'credencial.emitir',
      'credencial.revocar',
      'formacion.validar'
    )
  ORDER BY a.ocurrido_en DESC, a.id DESC
  LIMIT 10
$$;

REVOKE ALL ON FUNCTION {{schema}}.actividad_panel(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.actividad_panel(uuid) TO app_user;
