-- Template tenant · RN-3Q: el texto, el tipo y el autor de una sugerencia son
-- inmutables. La gestión solo actualiza estado, respuesta, fechas y borrado lógico.

REVOKE UPDATE ON {{schema}}.sugerencias FROM app_user;
GRANT UPDATE (
  estado,
  respuesta,
  respondida_por,
  respondida_en,
  cerrada_en,
  eliminado_en,
  eliminado_por,
  motivo_eliminacion
) ON {{schema}}.sugerencias TO app_user;

CREATE OR REPLACE FUNCTION {{schema}}.sugerencias_impedir_edicion_contenido()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.tipo IS DISTINCT FROM OLD.tipo
     OR NEW.texto IS DISTINCT FROM OLD.texto
     OR NEW.autor_profesional_id IS DISTINCT FROM OLD.autor_profesional_id THEN
    RAISE EXCEPTION 'el contenido y el autor de la sugerencia son inmutables'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sugerencias_contenido_inmutable ON {{schema}}.sugerencias;
CREATE TRIGGER sugerencias_contenido_inmutable
  BEFORE UPDATE ON {{schema}}.sugerencias
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.sugerencias_impedir_edicion_contenido();

REVOKE ALL ON FUNCTION {{schema}}.sugerencias_impedir_edicion_contenido()
  FROM PUBLIC, anon, authenticated;
