-- Template tenant · endurecimientos posteriores de la reunión del 2026-12-13.
-- Delta sobre 20261214120000: privilegios por columnas en sugerencias y
-- cierre de invariantes de la vinculación automática de Google (ADR 0023).

-- Texto y autor de una sugerencia son inmutables: se revoca el UPDATE amplio
-- concedido en la migración base y se reotorga solo por columnas de gestión.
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

-- Un usuario externo no puede quedar vinculado a dos legajos del mismo tenant.
CREATE UNIQUE INDEX IF NOT EXISTS profesionales_user_id_unico
  ON {{schema}}.profesionales (tenant_id, user_id)
  WHERE user_id IS NOT NULL AND eliminado_en IS NULL;

-- completar_vinculacion_google corre como owner de la función; bajo FORCE RLS
-- necesita escribir el vínculo del legajo. No habilita a app_user fuera de ella.
DROP POLICY IF EXISTS profesionales_update_definidor ON {{schema}}.profesionales;
CREATE POLICY profesionales_update_definidor ON {{schema}}.profesionales
  FOR UPDATE TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- Materialización explícita del primer ingreso. Igual que la versión base, con
-- dos correcciones: repetición idempotente para la misma identidad ya vinculada
-- y email canónico de la identidad federada verificada.
CREATE OR REPLACE FUNCTION {{schema}}.completar_vinculacion_google(
  p_tenant_id uuid,
  p_user_id uuid,
  p_email text,
  p_auth_proveedor text
)
RETURNS TABLE (resultado text, profesional_id uuid, motivo text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_total integer;
  v_precarga record;
  v_profesional record;
  v_usuario record;
  v_pertenencia record;
BEGIN
  resultado := 'sin_coincidencia';
  profesional_id := NULL;
  motivo := 'sin_precarga_unica';

  IF p_tenant_id <> '{{tenant_id}}'::uuid OR v_email = '' THEN
    RETURN NEXT;
    RETURN;
  END IF;

  -- Repetición segura del primer ingreso: si esta misma identidad ya completó
  -- la precarga, la operación explícita sigue siendo idempotente y no la
  -- convierte en un falso conflicto por no quedar filas pendientes.
  IF EXISTS (
    SELECT 1
    FROM {{schema}}.precargas_cuenta_profesional pc
    JOIN {{schema}}.profesionales p
      ON p.tenant_id = pc.tenant_id AND p.id = pc.profesional_id
    WHERE pc.tenant_id = p_tenant_id
      AND pc.estado = 'vinculada'
      AND pc.user_id = p_user_id
      AND pc.email IS NOT NULL
      AND lower(btrim(pc.email)) = v_email
      AND p.user_id = p_user_id
      AND p.eliminado_en IS NULL
  ) THEN
    SELECT pc.profesional_id INTO profesional_id
    FROM {{schema}}.precargas_cuenta_profesional pc
    WHERE pc.tenant_id = p_tenant_id
      AND pc.estado = 'vinculada'
      AND pc.user_id = p_user_id
      AND pc.email IS NOT NULL
      AND lower(btrim(pc.email)) = v_email
    LIMIT 1;
    resultado := 'ya_vinculada';
    motivo := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT count(*) INTO v_total
  FROM {{schema}}.precargas_cuenta_profesional pc
  WHERE pc.tenant_id = p_tenant_id
    AND pc.estado = 'pendiente'
    AND pc.email IS NOT NULL
    AND lower(btrim(pc.email)) = v_email;

  IF v_total <> 1 THEN
    IF v_total > 1 THEN
      UPDATE {{schema}}.precargas_cuenta_profesional pc
      SET estado = 'bloqueada', motivo_bloqueo = 'email_ambiguo'
      WHERE pc.tenant_id = p_tenant_id
        AND pc.estado = 'pendiente'
        AND pc.email IS NOT NULL
        AND lower(btrim(pc.email)) = v_email;
      motivo := 'email_ambiguo';
    END IF;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT pc.* INTO v_precarga
  FROM {{schema}}.precargas_cuenta_profesional pc
  WHERE pc.tenant_id = p_tenant_id
    AND pc.estado = 'pendiente'
    AND pc.email IS NOT NULL
    AND lower(btrim(pc.email)) = v_email
  FOR UPDATE;

  SELECT p.* INTO v_profesional
  FROM {{schema}}.profesionales p
  WHERE p.tenant_id = p_tenant_id
    AND p.id = v_precarga.profesional_id
    AND p.eliminado_en IS NULL
  FOR UPDATE;

  IF v_profesional.id IS NULL THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'legajo_inexistente'
    WHERE pc.id = v_precarga.id;
    motivo := 'legajo_inexistente';
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_profesional.user_id IS NOT NULL AND v_profesional.user_id <> p_user_id THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'legajo_ya_vinculado'
    WHERE pc.id = v_precarga.id;
    motivo := 'legajo_ya_vinculado';
    RETURN NEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM {{schema}}.profesionales p
    WHERE p.tenant_id = p_tenant_id
      AND p.user_id = p_user_id
      AND p.id <> v_precarga.profesional_id
      AND p.eliminado_en IS NULL
  ) THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'usuario_en_otro_legajo'
    WHERE pc.id = v_precarga.id;
    motivo := 'usuario_en_otro_legajo';
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT u.* INTO v_usuario
  FROM public.usuarios u
  WHERE u.id = p_user_id
  FOR UPDATE;

  IF v_usuario.id IS NOT NULL
     AND (v_usuario.auth_proveedor <> p_auth_proveedor OR v_usuario.estado = 'suspendido') THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'conflicto_identidad'
    WHERE pc.id = v_precarga.id;
    motivo := 'conflicto_identidad';
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.usuarios (id, auth_proveedor, email, nombre_visible, estado)
  VALUES (p_user_id, p_auth_proveedor, v_email, v_profesional.nombre_completo, 'activo')
  ON CONFLICT (id) DO NOTHING;

  -- El email de la identidad federada verificada es el dato canónico de la
  -- cuenta externa; corrige una captura manual previa sin relanzar vínculos.
  UPDATE public.usuarios u
  SET estado = 'activo', email = v_email
  WHERE u.id = p_user_id
    AND u.estado <> 'suspendido';

  SELECT ui.* INTO v_pertenencia
  FROM public.usuario_institucion ui
  WHERE ui.tenant_id = p_tenant_id
    AND ui.user_id = p_user_id
  FOR UPDATE;

  IF v_pertenencia.user_id IS NOT NULL AND v_pertenencia.estado_validacion = 'rechazado' THEN
    UPDATE {{schema}}.precargas_cuenta_profesional pc
    SET estado = 'bloqueada', motivo_bloqueo = 'pertenencia_rechazada'
    WHERE pc.id = v_precarga.id;
    motivo := 'pertenencia_rechazada';
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.usuario_institucion(
    tenant_id, user_id, estado_validacion, validado_en
  ) VALUES (
    p_tenant_id, p_user_id, 'validado', now()
  )
  ON CONFLICT (tenant_id, user_id) DO UPDATE
    SET estado_validacion = 'validado', validado_en = now();

  IF NOT EXISTS (
    SELECT 1 FROM public.membresias m
    WHERE m.tenant_id = p_tenant_id
      AND m.user_id = p_user_id
      AND m.rol = 'profesional'
      AND m.eliminado_en IS NULL
  ) THEN
    INSERT INTO public.membresias(tenant_id, user_id, rol)
    VALUES (p_tenant_id, p_user_id, 'profesional');
  END IF;

  UPDATE {{schema}}.profesionales p
  SET user_id = p_user_id
  WHERE p.tenant_id = p_tenant_id
    AND p.id = v_precarga.profesional_id;

  UPDATE {{schema}}.precargas_cuenta_profesional pc
  SET estado = 'vinculada', user_id = p_user_id, vinculada_en = now(), motivo_bloqueo = NULL
  WHERE pc.id = v_precarga.id;

  resultado := 'vinculada';
  profesional_id := v_precarga.profesional_id;
  motivo := NULL;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.completar_vinculacion_google(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.completar_vinculacion_google(uuid, uuid, text, text) TO app_user;
