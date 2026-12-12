-- Operación del worker de notificaciones y del chatbot (etapa 2).
--
-- Delta sobre 20261211130000_agenda.sql: el pack base dejaba la cola de
-- notificaciones sin funciones para encolar envíos fuera de reserva/reprogramación
-- (el OTP del portal las necesita), sin enriquecer notificaciones_vencidas con
-- los datos que el worker usa para renderizar, y sin una función para aplicar el
-- resultado del envío con reintentos. También suma turnos_de_telefono para el
-- chatbot de WhatsApp, donde la identidad es el teléfono verificado por Meta.
--
-- Todo es SECURITY DEFINER con search_path vacío, REVOKE de PUBLIC y GRANT solo
-- a app_user, igual que el pack base.

-- ---------------------------------------------------------------------------
-- encolar_notificacion: inserta un envío pendiente en la cola. La usa el portal
-- del paciente para el OTP (sin turno) y cualquier flujo futuro que necesite un
-- envío inmediato o programado fuera del ciclo de reserva.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.encolar_notificacion(
  p_turno_id uuid,
  p_canal text,
  p_plantilla text,
  p_destino text,
  p_payload jsonb,
  p_programada_para timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO {{schema}}.notificaciones (
    tenant_id, turno_id, canal, plantilla, destino, payload, programada_para
  ) VALUES (
    '{{tenant_id}}'::uuid, p_turno_id, p_canal, p_plantilla, p_destino,
    COALESCE(p_payload, '{}'::jsonb), COALESCE(p_programada_para, now())
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.encolar_notificacion(uuid, text, text, text, jsonb, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.encolar_notificacion(uuid, text, text, text, jsonb, timestamptz) TO app_user;

-- ---------------------------------------------------------------------------
-- notificaciones_vencidas: versión enriquecida. El worker necesita plantilla,
-- destino, payload y los datos mínimos del turno para renderizar el mensaje sin
-- tocar tablas con RLS restrictiva. Reemplaza a la del pack base, que solo
-- devolvía el id (por eso DROP primero: cambia el tipo de retorno).
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS {{schema}}.notificaciones_vencidas(int);

CREATE FUNCTION {{schema}}.notificaciones_vencidas(p_limite int)
RETURNS TABLE (
  id uuid,
  plantilla text,
  destino text,
  payload jsonb,
  turno_id uuid,
  turno_inicio timestamptz,
  turno_fin timestamptz,
  profesional_nombre text,
  intentos integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    n.id,
    n.plantilla,
    n.destino,
    n.payload,
    n.turno_id,
    t.inicio,
    t.fin,
    prof.nombre_completo,
    n.intentos
  FROM {{schema}}.notificaciones n
  LEFT JOIN {{schema}}.turnos t
    ON t.tenant_id = n.tenant_id AND t.id = n.turno_id
  LEFT JOIN {{schema}}.profesionales prof
    ON prof.tenant_id = t.tenant_id AND prof.id = t.profesional_id
  WHERE n.tenant_id = '{{tenant_id}}'::uuid
    AND n.estado = 'pendiente'
    AND n.programada_para <= now()
  ORDER BY n.programada_para
  LIMIT p_limite;
$$;

REVOKE ALL ON FUNCTION {{schema}}.notificaciones_vencidas(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.notificaciones_vencidas(int) TO app_user;

-- ---------------------------------------------------------------------------
-- resolver_envio_notificacion: el worker aplica el resultado de un envío.
--   éxito: estado enviada con timestamp.
--   error con reprogramación (quedan reintentos): suma intento, guarda el código
--     de error y deja la próxima fecha calculada por el service (espera creciente).
--   error definitivo: estado fallida.
-- Devuelve false si la notificación no existe o ya no está pendiente (el worker
-- no pisa cancelaciones ni envíos ajenos).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.resolver_envio_notificacion(
  p_id uuid,
  p_exito boolean,
  p_error_codigo text,
  p_reprogramar_para timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  IF p_exito THEN
    UPDATE {{schema}}.notificaciones
    SET estado = 'enviada', enviada_en = now(), ultimo_error_codigo = NULL
    WHERE id = p_id
      AND tenant_id = '{{tenant_id}}'::uuid
      AND estado = 'pendiente';
  ELSIF p_reprogramar_para IS NOT NULL THEN
    UPDATE {{schema}}.notificaciones
    SET intentos = intentos + 1,
        ultimo_error_codigo = p_error_codigo,
        programada_para = p_reprogramar_para
    WHERE id = p_id
      AND tenant_id = '{{tenant_id}}'::uuid
      AND estado = 'pendiente';
  ELSE
    UPDATE {{schema}}.notificaciones
    SET intentos = intentos + 1,
        estado = 'fallida',
        ultimo_error_codigo = p_error_codigo
    WHERE id = p_id
      AND tenant_id = '{{tenant_id}}'::uuid
      AND estado = 'pendiente';
  END IF;

  GET DIAGNOSTICS v_filas = ROW_COUNT;
  RETURN v_filas > 0;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.resolver_envio_notificacion(uuid, boolean, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.resolver_envio_notificacion(uuid, boolean, text, timestamptz) TO app_user;

-- ---------------------------------------------------------------------------
-- turnos_de_telefono: turnos futuros no cancelados asociados a un teléfono de
-- contacto. Es la identidad del chatbot de WhatsApp: Meta garantiza que el
-- emisor es dueño del número, así que el webhook puede operar sus turnos.
-- Solo la usa el worker del webhook; nunca se expone por HTTP directo.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.turnos_de_telefono(p_telefono text)
RETURNS TABLE (
  id uuid,
  inicio timestamptz,
  fin timestamptz,
  estado text,
  profesional_id uuid,
  profesional_nombre text,
  documento_tipo text,
  documento_numero text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    t.id,
    t.inicio,
    t.fin,
    t.estado,
    t.profesional_id,
    prof.nombre_completo,
    pac.documento_tipo,
    pac.documento_numero
  FROM {{schema}}.turnos t
  JOIN {{schema}}.profesionales prof
    ON prof.tenant_id = t.tenant_id AND prof.id = t.profesional_id
  JOIN {{schema}}.pacientes pac
    ON pac.tenant_id = t.tenant_id AND pac.id = t.paciente_id
  WHERE t.tenant_id = '{{tenant_id}}'::uuid
    AND t.telefono_contacto = p_telefono
    AND t.estado <> 'cancelado'
    AND t.fin > now()
    AND t.eliminado_en IS NULL
  ORDER BY t.inicio;
$$;

REVOKE ALL ON FUNCTION {{schema}}.turnos_de_telefono(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.turnos_de_telefono(text) TO app_user;
