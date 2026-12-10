-- Endurecimiento del estado global de usuarios (ADR 0020 + ADR 0015).
--
-- public.usuarios.estado es un atributo de plataforma: 'suspendido' bloquea al
-- usuario en todos los tenants. Por eso no puede quedar alcanzado por un UPDATE
-- amplio de roles tenant. La validación de una institución solo puede hacer la
-- transición pendiente -> activo mediante app.activar_usuario_validado; jamás
-- reactiva un usuario suspendido por plataforma.
--
-- Postgres 16/18, PGlite y Neon.

-- Se retira el UPDATE amplio heredado de la primera línea ADR 0020. Los datos
-- visibles de contacto/perfil conservan una vía acotada para futuras ediciones;
-- estado queda sin privilegio directo para app_user.
REVOKE UPDATE ON public.usuarios FROM app_user;
GRANT UPDATE (email, nombre_visible) ON public.usuarios TO app_user;

-- app.activar_usuario_validado corre como owner/definer. Bajo FORCE RLS el
-- owner necesita política en entornos sin bypass; el check no abre nada a
-- app_user porque además se combinan los privilegios y las políticas existentes.
DROP POLICY IF EXISTS usuarios_update_definidor ON public.usuarios;
CREATE POLICY usuarios_update_definidor ON public.usuarios
  FOR UPDATE TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');

-- Activa la identidad global solo si la pertenencia del tenant actual quedó
-- validada y el contexto es de quien valida (o sistema). No recibe tenant por
-- parámetro: lo toma del contexto transaccional. No cambia usuarios suspendidos.
CREATE OR REPLACE FUNCTION app.activar_usuario_validado(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid := app.current_tenant_id();
BEGIN
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'activar_usuario_validado requiere contexto de tenant'
      USING ERRCODE = '42501';
  END IF;

  IF NOT (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  ) THEN
    RAISE EXCEPTION 'sin permiso para activar usuario validado'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.usuario_institucion ui
    WHERE ui.tenant_id = v_tenant
      AND ui.user_id = p_user_id
      AND ui.estado_validacion = 'validado'
      AND ui.eliminado_en IS NULL
  ) THEN
    RETURN false;
  END IF;

  -- Solo pendiente -> activo. 'suspendido' es una decisión de plataforma y un
  -- usuario ya activo queda igual. El updated_at lo mantiene el trigger.
  UPDATE public.usuarios
  SET estado = 'activo'
  WHERE id = p_user_id
    AND estado = 'pendiente';

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION app.activar_usuario_validado(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.activar_usuario_validado(uuid) TO app_user;
