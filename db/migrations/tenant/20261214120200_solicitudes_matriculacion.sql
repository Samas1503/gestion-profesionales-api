-- Template tenant · endurecimiento de solicitudes públicas de matriculación.
-- La tabla nace en 20261214120000_reunion_13_12.sql; este pack posterior solo
-- corrige validaciones y reemplaza la función definer por la versión estricta.

ALTER TABLE {{schema}}.solicitudes_matriculacion
  DROP CONSTRAINT IF EXISTS solicitudes_matriculacion_motivo_resolucion_check;
ALTER TABLE {{schema}}.solicitudes_matriculacion
  ADD CONSTRAINT solicitudes_matriculacion_motivo_resolucion_check
  CHECK (motivo_resolucion IS NULL OR char_length(motivo_resolucion) BETWEEN 2 AND 1000);

CREATE INDEX IF NOT EXISTS solicitudes_matriculacion_estado_creado_idx
  ON {{schema}}.solicitudes_matriculacion (tenant_id, estado, created_at DESC, id DESC)
  WHERE eliminado_en IS NULL;

CREATE INDEX IF NOT EXISTS solicitud_documentos_solicitud_idx
  ON {{schema}}.solicitud_matriculacion_documentos (tenant_id, solicitud_id)
  WHERE eliminado_en IS NULL;

-- Inserción pública atómica y ciega: valida invariantes del tenant, formato y
-- la forma de cada documento antes de escribir. No devuelve id ni datos.
CREATE OR REPLACE FUNCTION {{schema}}.registrar_solicitud_matriculacion(
  p_tenant_id uuid,
  p_nombre_completo text,
  p_email text,
  p_telefono text,
  p_documentos jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid := gen_random_uuid();
BEGIN
  IF p_tenant_id IS DISTINCT FROM '{{tenant_id}}'::uuid THEN
    RAISE EXCEPTION 'tenant inválido' USING ERRCODE = '42501';
  END IF;
  IF p_documentos IS NULL OR jsonb_typeof(p_documentos) <> 'array'
     OR jsonb_array_length(p_documentos) < 1 OR jsonb_array_length(p_documentos) > 10
     OR EXISTS (
       SELECT 1
       FROM jsonb_array_elements(p_documentos) AS item
       WHERE jsonb_typeof(item) <> 'object'
          OR item->>'tipo' IS NULL
          OR char_length(item->>'tipo') NOT BETWEEN 2 AND 60
          OR char_length(coalesce(item->>'detalle', '')) > 300
     ) THEN
    RAISE EXCEPTION 'documentos inválidos' USING ERRCODE = '22023';
  END IF;
  IF p_nombre_completo IS NULL OR char_length(p_nombre_completo) NOT BETWEEN 2 AND 200
     OR p_email IS NULL OR char_length(p_email) > 254 OR position('@' IN p_email) < 2
     OR p_telefono IS NULL OR p_telefono !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'solicitud inválida' USING ERRCODE = '22023';
  END IF;

  INSERT INTO {{schema}}.solicitudes_matriculacion(
    id, tenant_id, nombre_completo, email, telefono, estado
  ) VALUES (
    v_id, p_tenant_id, p_nombre_completo, lower(btrim(p_email)), p_telefono, 'nueva'
  );

  INSERT INTO {{schema}}.solicitud_matriculacion_documentos(
    tenant_id, solicitud_id, tipo, detalle
  )
  SELECT p_tenant_id,
         v_id,
         item->>'tipo',
         nullif(item->>'detalle', '')
  FROM jsonb_array_elements(p_documentos) AS item
  WHERE jsonb_typeof(item) = 'object';
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.registrar_solicitud_matriculacion(uuid, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.registrar_solicitud_matriculacion(uuid, text, text, text, jsonb)
  TO app_user;
