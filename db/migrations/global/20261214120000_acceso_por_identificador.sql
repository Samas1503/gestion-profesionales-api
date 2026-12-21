-- Acceso con identificador (username, DNI o correo) y contraseña propia.
--
-- Orden del responsable del 2026-12-14: el ingreso convive con el futuro
-- ingreso con Google (ADR 0023). El back detecta el tipo de identificador,
-- la contraseña inicial la genera el importador con aleatoriedad
-- criptográfica y solo viaja hasheada (argon2id calculado en la aplicación,
-- nunca texto plano en SQL). `debe_ofrecer_cambio` marca que la pantalla de
-- primer ingreso todavía no ofreció mantener o cambiar la contraseña inicial;
-- cambiarla es opcional y al resolver la pantalla la marca baja.
--
-- Las columnas van en public.usuarios por decisión del responsable. El hash
-- solo se lee a través de las funciones SECURITY DEFINER de este archivo:
-- ninguna consulta de negocio lo devuelve y el filtrado de salida sigue en
-- los mappers.
--
-- Postgres 16/18, PGlite y Neon.

ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS dni text;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS password_actualizada_en timestamptz;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS debe_ofrecer_cambio boolean NOT NULL DEFAULT false;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS intentos_fallidos smallint NOT NULL DEFAULT 0;
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS bloqueado_hasta timestamptz;

COMMENT ON COLUMN public.usuarios.username IS
  'Identificador de ingreso generado: inicial del primer nombre + primer apellido, minúsculas sin tildes, con sufijo numérico si colisiona.';
COMMENT ON COLUMN public.usuarios.dni IS
  'DNI normalizado (solo dígitos) para el ingreso. Dato personal: nunca se muestra en vistas públicas.';
COMMENT ON COLUMN public.usuarios.password_hash IS
  'Hash argon2id de la contraseña. Solo lo leen las funciones app.* de acceso; nunca sale en respuestas ni en logs.';
COMMENT ON COLUMN public.usuarios.debe_ofrecer_cambio IS
  'true mientras la pantalla de primer ingreso no se resolvió (mantener o cambiar la contraseña inicial).';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_username_formato_chk') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_username_formato_chk
      CHECK (username IS NULL OR username ~ '^[a-z][a-z0-9]{1,39}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_dni_formato_chk') THEN
    ALTER TABLE public.usuarios
      ADD CONSTRAINT usuarios_dni_formato_chk
      CHECK (dni IS NULL OR dni ~ '^[0-9]{7,8}$');
  END IF;
END $$;

-- El proveedor 'propio' es la contraseña local de esta línea; 'dev' y
-- 'supabase' conservan su significado. Los usuarios con Google (futuro)
-- conviven con la contraseña en la misma fila.
ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS usuarios_auth_proveedor_check;
ALTER TABLE public.usuarios
  ADD CONSTRAINT usuarios_auth_proveedor_check
  CHECK (auth_proveedor IN ('dev', 'supabase', 'propio'));

-- Unicidad de identificadores: parciales porque las filas sin acceso por
-- contraseña (dev, futuro Google) no tienen username ni dni. El correo
-- compara sin distinguir mayúsculas.
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_username_uk
  ON public.usuarios (username) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_dni_uk
  ON public.usuarios (dni) WHERE dni IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_correo_uk
  ON public.usuarios (lower(email)) WHERE email IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Funciones de acceso. SECURITY DEFINER como el resto del control plane:
-- el ingreso corre sin sesión ni tenant, así que ninguna política de fila
-- podría aplicar. search_path vacío y referencias explícitas.
-- ---------------------------------------------------------------------------

-- Resuelve el identificador de ingreso a la credencial. p_tipo ∈
-- ('username', 'dni', 'correo'); el valor ya viene normalizado de la
-- aplicación (dígitos para DNI, minúsculas para username y correo).
DROP FUNCTION IF EXISTS app.buscar_acceso(text, text);
CREATE FUNCTION app.buscar_acceso(p_tipo text, p_valor text)
RETURNS TABLE (
  user_id uuid,
  password_hash text,
  estado text,
  debe_ofrecer_cambio boolean,
  intentos_fallidos smallint,
  bloqueado_hasta timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id, u.password_hash, u.estado, u.debe_ofrecer_cambio,
         u.intentos_fallidos, u.bloqueado_hasta
  FROM public.usuarios u
  WHERE u.password_hash IS NOT NULL
    AND u.eliminado_en IS NULL
    AND (
      (p_tipo = 'username' AND u.username = p_valor)
      OR (p_tipo = 'dni' AND u.dni = p_valor)
      OR (p_tipo = 'correo' AND lower(u.email) = lower(p_valor))
    )
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION app.buscar_acceso(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.buscar_acceso(text, text) TO app_user;

-- Estado de acceso de un usuario conocido: lo usa GET /v1/auth/me y los
-- servicios de contraseña. No devuelve el hash.
DROP FUNCTION IF EXISTS app.acceso_de_usuario(uuid);
CREATE FUNCTION app.acceso_de_usuario(p_user_id uuid)
RETURNS TABLE (
  tiene_password boolean,
  debe_ofrecer_cambio boolean,
  username text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (u.password_hash IS NOT NULL), u.debe_ofrecer_cambio, u.username
  FROM public.usuarios u
  WHERE u.id = p_user_id AND u.eliminado_en IS NULL
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION app.acceso_de_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.acceso_de_usuario(uuid) TO app_user;

-- Fallo de ingreso: suma el intento y al quinto consecutivo bloquea la
-- cuenta por 15 minutos. Un bloqueo vencido reinicia la cuenta; al trabarse,
-- el contador vuelve a cero (el bloqueo mismo es la señal). Política fija de
-- seguridad: 5 intentos, 15 minutos.
DROP FUNCTION IF EXISTS app.registrar_fallo_acceso(uuid);
CREATE FUNCTION app.registrar_fallo_acceso(p_user_id uuid)
RETURNS TABLE (intentos_fallidos smallint, bloqueado_hasta timestamptz)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_intentos smallint;
  v_bloqueo timestamptz;
BEGIN
  SELECT u.intentos_fallidos, u.bloqueado_hasta
    INTO v_intentos, v_bloqueo
    FROM public.usuarios u
    WHERE u.id = p_user_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF v_bloqueo IS NOT NULL AND v_bloqueo <= now() THEN
    v_intentos := 0;
    v_bloqueo := NULL;
  END IF;
  v_intentos := v_intentos + 1;
  IF v_intentos >= 5 THEN
    v_bloqueo := now() + interval '15 minutes';
    v_intentos := 0;
  END IF;
  UPDATE public.usuarios u
    SET intentos_fallidos = v_intentos, bloqueado_hasta = v_bloqueo
    WHERE u.id = p_user_id;
  RETURN QUERY SELECT v_intentos, v_bloqueo;
END;
$$;

REVOKE ALL ON FUNCTION app.registrar_fallo_acceso(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.registrar_fallo_acceso(uuid) TO app_user;

-- Ingreso correcto: limpia contador y bloqueo.
DROP FUNCTION IF EXISTS app.registrar_exito_acceso(uuid);
CREATE FUNCTION app.registrar_exito_acceso(p_user_id uuid)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.usuarios u
    SET intentos_fallidos = 0, bloqueado_hasta = NULL
    WHERE u.id = p_user_id
$$;

REVOKE ALL ON FUNCTION app.registrar_exito_acceso(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.registrar_exito_acceso(uuid) TO app_user;

-- Cambio de contraseña: el hash llega calculado de la aplicación. Baja la
-- marca de primer ingreso y limpia el bloqueo.
DROP FUNCTION IF EXISTS app.actualizar_password_acceso(uuid, text);
CREATE FUNCTION app.actualizar_password_acceso(p_user_id uuid, p_hash text)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.usuarios u
    SET password_hash = p_hash,
        password_actualizada_en = now(),
        debe_ofrecer_cambio = false,
        intentos_fallidos = 0,
        bloqueado_hasta = NULL,
        updated_at = now()
    WHERE u.id = p_user_id
$$;

REVOKE ALL ON FUNCTION app.actualizar_password_acceso(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.actualizar_password_acceso(uuid, text) TO app_user;

-- «Mantener» en la pantalla de primer ingreso: solo baja la marca.
DROP FUNCTION IF EXISTS app.mantener_password_inicial(uuid);
CREATE FUNCTION app.mantener_password_inicial(p_user_id uuid)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.usuarios u
    SET debe_ofrecer_cambio = false, updated_at = now()
    WHERE u.id = p_user_id
$$;

REVOKE ALL ON FUNCTION app.mantener_password_inicial(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.mantener_password_inicial(uuid) TO app_user;


-- Credencial interna de un usuario conocido: la usa el cambio de contraseña
-- para verificar la actual y comparar con el DNI. No alimenta respuestas.
DROP FUNCTION IF EXISTS app.credencial_de_usuario(uuid);
CREATE FUNCTION app.credencial_de_usuario(p_user_id uuid)
RETURNS TABLE (
  password_hash text,
  dni text,
  debe_ofrecer_cambio boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.password_hash, u.dni, u.debe_ofrecer_cambio
  FROM public.usuarios u
  WHERE u.id = p_user_id AND u.eliminado_en IS NULL
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION app.credencial_de_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.credencial_de_usuario(uuid) TO app_user;

-- Correo de acceso autocargado desde el perfil: actualiza email del usuario
-- validando la unicidad por el índice parcial. Lo usa el endpoint de perfil.
DROP FUNCTION IF EXISTS app.actualizar_correo_acceso(uuid, text);
CREATE FUNCTION app.actualizar_correo_acceso(p_user_id uuid, p_correo text)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.usuarios u
    SET email = p_correo, updated_at = now()
    WHERE u.id = p_user_id
$$;

REVOKE ALL ON FUNCTION app.actualizar_correo_acceso(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.actualizar_correo_acceso(uuid, text) TO app_user;
