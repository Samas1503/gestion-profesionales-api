-- Etapa 2 — integración Google Calendar por profesional (anexo §7, §9, §10).
--
-- Crea en el schema tenant:
--   * conexiones_calendario          metadata de la conexión OAuth (sin secretos)
--   * conexiones_calendario_secretos material cifrado (excepción técnica al
--                                    borrado lógico, comentada abajo)
--   * oauth_inicios_calendario       state/PKCE efímero del flujo (técnica)
--   * sincronizaciones_calendario    outbox por turno
--
-- El encolado del outbox es un trigger AFTER INSERT OR UPDATE sobre turnos
-- (decisión de implementación): todas las escrituras de negocio del turno —
-- reservar_turno, cancelar_turno, confirmar_turno, reprogramar_turno y el
-- portal del paciente — pasan por la tabla, así el invariante «escritura del
-- turno y encolado en la misma transacción» (§9.3) queda garantizado sin
-- tocar las funciones existentes. El trigger salta UPDATEs que no cambian lo
-- que se refleja en Calendar (inicio, fin, estado, profesional, eliminado_en):
-- así el worker puede guardar/limpiar turnos.google_event_id sin reencolar.

-- ---------------------------------------------------------------------------
-- conexiones_calendario: metadata sin secretos.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.conexiones_calendario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid NOT NULL REFERENCES public.usuarios (id),
  profesional_id uuid NOT NULL,
  proveedor text NOT NULL DEFAULT 'google' CHECK (proveedor = 'google'),
  estado text NOT NULL CHECK (estado IN ('conectada', 'requiere_reconexion', 'desconectada')),
  cuenta_google_id text,
  email_cuenta text,
  google_calendar_id text,
  scopes text[],
  conectada_en timestamptz,
  desconectada_en timestamptz,
  ultimo_error_codigo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT conexiones_calendario_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.conexiones_calendario IS
  'Metadata de la conexión OAuth Google Calendar del profesional. Los secretos cifrados viven aparte en conexiones_calendario_secretos.';
COMMENT ON COLUMN {{schema}}.conexiones_calendario.cuenta_google_id IS
  'sub OIDC de la cuenta autorizante, cuando el consentimiento lo devuelve. Se limpia al desconectar.';
COMMENT ON COLUMN {{schema}}.conexiones_calendario.email_cuenta IS
  'Solo para mostrar al propio profesional qué cuenta conectó. Se limpia al desconectar; nunca va a auditoría ni a otros roles.';
COMMENT ON COLUMN {{schema}}.conexiones_calendario.estado IS
  'desconectada se expone al profesional como sin_conexion; la fila queda como historial técnico.';

-- Una sola conexión vigente por profesional; las desconectadas son historial.
CREATE UNIQUE INDEX IF NOT EXISTS conexiones_calendario_vigente_uk
  ON {{schema}}.conexiones_calendario (tenant_id, profesional_id)
  WHERE estado IN ('conectada', 'requiere_reconexion');

CREATE INDEX IF NOT EXISTS conexiones_calendario_profesional_idx
  ON {{schema}}.conexiones_calendario (tenant_id, profesional_id);
CREATE INDEX IF NOT EXISTS conexiones_calendario_user_idx
  ON {{schema}}.conexiones_calendario (tenant_id, user_id);

SELECT app.habilitar_borrado_logico('{{schema}}.conexiones_calendario');

DROP TRIGGER IF EXISTS conexiones_calendario_set_updated_at ON {{schema}}.conexiones_calendario;
CREATE TRIGGER conexiones_calendario_set_updated_at
  BEFORE UPDATE ON {{schema}}.conexiones_calendario
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.conexiones_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.conexiones_calendario FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conexiones_calendario_isolation ON {{schema}}.conexiones_calendario;
CREATE POLICY conexiones_calendario_isolation ON {{schema}}.conexiones_calendario
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- §10: lectura y escritura del profesional propio o del contexto sistema.
DROP POLICY IF EXISTS conexiones_calendario_roles_lectura ON {{schema}}.conexiones_calendario;
CREATE POLICY conexiones_calendario_roles_lectura ON {{schema}}.conexiones_calendario
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS conexiones_calendario_roles_escritura ON {{schema}}.conexiones_calendario;
CREATE POLICY conexiones_calendario_roles_escritura ON {{schema}}.conexiones_calendario
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS conexiones_calendario_roles_edicion ON {{schema}}.conexiones_calendario;
CREATE POLICY conexiones_calendario_roles_edicion ON {{schema}}.conexiones_calendario
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
) WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS conexiones_calendario_definidor ON {{schema}}.conexiones_calendario;
CREATE POLICY conexiones_calendario_definidor ON {{schema}}.conexiones_calendario
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE ON {{schema}}.conexiones_calendario TO app_user;

-- ---------------------------------------------------------------------------
-- conexiones_calendario_secretos: material cifrado separado de la metadata.
--
-- EXCEPCIÓN INTENCIONAL AL BORRADO LÓGICO (anexo §7): es una tabla técnica de
-- secretos, no de negocio. La copia operativa del refresh token, la DEK
-- envuelta y material efímero se elimina FÍSICAMENTE cuando la revocación en
-- Google se confirma, cuando el token ya era inválido o cuando se agota el
-- reintento acotado de revocación (máx. 24 h). No lleva columnas de borrado
-- lógico porque retener ciphertext «eliminado» contradice el propósito de la
-- desconexión. Los respaldos conservan ciphertext según su política, pero el
-- token debe revocarse al desconectar y la KEK vive fuera de la base.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.conexiones_calendario_secretos (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  conexion_id uuid NOT NULL,
  refresh_token_cifrado bytea NOT NULL,
  clave_datos_envuelta bytea NOT NULL,
  version_clave int NOT NULL DEFAULT 1,
  version_secreto int NOT NULL DEFAULT 1 CHECK (version_secreto > 0),
  revocacion_pendiente boolean NOT NULL DEFAULT false,
  proxima_revocacion_en timestamptz,
  revocacion_intentos int NOT NULL DEFAULT 0 CHECK (revocacion_intentos >= 0),
  revocacion_limite_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, conexion_id),
  FOREIGN KEY (tenant_id, conexion_id)
    REFERENCES {{schema}}.conexiones_calendario (tenant_id, id),
  CONSTRAINT conexiones_secretos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.conexiones_calendario_secretos IS
  'Refresh token cifrado con envelope (AES-256-GCM + DEK envuelta por KEK). Tabla técnica: borrado físico al revocar/agotar; excepción deliberada al borrado lógico.';
COMMENT ON COLUMN {{schema}}.conexiones_calendario_secretos.version_secreto IS
  'Sube en cada reemplazo del refresh token; el worker lo usa para la escritura optimista (§8.4).';
COMMENT ON COLUMN {{schema}}.conexiones_calendario_secretos.revocacion_pendiente IS
  'Material retenido solo para reintentar la revocación best effort; nunca para sincronizar.';

DROP TRIGGER IF EXISTS conexiones_secretos_set_updated_at ON {{schema}}.conexiones_calendario_secretos;
CREATE TRIGGER conexiones_secretos_set_updated_at
  BEFORE UPDATE ON {{schema}}.conexiones_calendario_secretos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.conexiones_calendario_secretos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.conexiones_calendario_secretos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conexiones_secretos_isolation ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_isolation ON {{schema}}.conexiones_calendario_secretos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- §10: nadie lee ciphertext salvo el contexto sistema (worker/callback).
DROP POLICY IF EXISTS conexiones_secretos_roles_lectura ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_roles_lectura ON {{schema}}.conexiones_calendario_secretos
AS RESTRICTIVE FOR SELECT TO app_user
USING ((SELECT app.tiene_rol('sistema')));

-- §10: el profesional propio puede insertar/actualizar/borrar dentro de los
-- flujos autorizados de conexión/desconexión (la aplicación lo hace en nombre
-- suyo); la lectura queda vedada por la política anterior.
DROP POLICY IF EXISTS conexiones_secretos_roles_escritura ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_roles_escritura ON {{schema}}.conexiones_calendario_secretos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.conexiones_calendario c
      WHERE c.tenant_id = conexiones_calendario_secretos.tenant_id
        AND c.id = conexiones_calendario_secretos.conexion_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);

DROP POLICY IF EXISTS conexiones_secretos_roles_edicion ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_roles_edicion ON {{schema}}.conexiones_calendario_secretos
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.conexiones_calendario c
      WHERE c.tenant_id = conexiones_calendario_secretos.tenant_id
        AND c.id = conexiones_calendario_secretos.conexion_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  )
) WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.conexiones_calendario c
      WHERE c.tenant_id = conexiones_calendario_secretos.tenant_id
        AND c.id = conexiones_calendario_secretos.conexion_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);

DROP POLICY IF EXISTS conexiones_secretos_roles_borrado ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_roles_borrado ON {{schema}}.conexiones_calendario_secretos
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.conexiones_calendario c
      WHERE c.tenant_id = conexiones_calendario_secretos.tenant_id
        AND c.id = conexiones_calendario_secretos.conexion_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);

DROP POLICY IF EXISTS conexiones_secretos_definidor ON {{schema}}.conexiones_calendario_secretos;
CREATE POLICY conexiones_secretos_definidor ON {{schema}}.conexiones_calendario_secretos
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.conexiones_calendario_secretos TO app_user;

-- ---------------------------------------------------------------------------
-- oauth_inicios_calendario: estado efímero del flujo OAuth.
--
-- También es técnica (sin borrado lógico, igual que secretos): los inicios
-- usados, invalidados por uno nuevo y vencidos se eliminan FÍSICAMENTE por
-- limpieza operativa; la retención operativa máxima es 24 horas (anexo §7).
-- Nunca guarda `state` en claro ni `code`: solo sha256(state) y el verifier
-- PKCE cifrado con la misma envoltura de secretos.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.oauth_inicios_calendario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid NOT NULL REFERENCES public.usuarios (id),
  profesional_id uuid NOT NULL,
  state_hash text NOT NULL,
  pkce_verifier_cifrado bytea NOT NULL,
  clave_datos_envuelta bytea NOT NULL,
  version_clave int NOT NULL DEFAULT 1,
  expira_en timestamptz NOT NULL,
  usado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, state_hash),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT oauth_inicios_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.oauth_inicios_calendario IS
  'Inicio OAuth efímero (10 min, un solo uso). Tabla técnica con borrado físico: state solo como hash y verifier PKCE cifrado.';

-- Solo el último inicio queda válido por profesional mientras no se use.
CREATE UNIQUE INDEX IF NOT EXISTS oauth_inicios_vigente_uk
  ON {{schema}}.oauth_inicios_calendario (tenant_id, profesional_id)
  WHERE usado_en IS NULL;

CREATE INDEX IF NOT EXISTS oauth_inicios_expira_idx
  ON {{schema}}.oauth_inicios_calendario (tenant_id, expira_en);

ALTER TABLE {{schema}}.oauth_inicios_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.oauth_inicios_calendario FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oauth_inicios_isolation ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_isolation ON {{schema}}.oauth_inicios_calendario
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- §10: inserción del profesional propio al iniciar.
DROP POLICY IF EXISTS oauth_inicios_roles_insercion ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_roles_insercion ON {{schema}}.oauth_inicios_calendario
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

-- §10: lectura/marcado solo por sistema durante callback y limpieza. El
-- profesional inserta pero nunca lee su propio inicio.
DROP POLICY IF EXISTS oauth_inicios_roles_lectura ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_roles_lectura ON {{schema}}.oauth_inicios_calendario
AS RESTRICTIVE FOR SELECT TO app_user
USING ((SELECT app.tiene_rol('sistema')));

DROP POLICY IF EXISTS oauth_inicios_roles_edicion ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_roles_edicion ON {{schema}}.oauth_inicios_calendario
AS RESTRICTIVE FOR UPDATE TO app_user
USING ((SELECT app.tiene_rol('sistema')))
WITH CHECK ((SELECT app.tiene_rol('sistema')));

DROP POLICY IF EXISTS oauth_inicios_roles_borrado ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_roles_borrado ON {{schema}}.oauth_inicios_calendario
AS RESTRICTIVE FOR DELETE TO app_user
USING ((SELECT app.tiene_rol('sistema')));

DROP POLICY IF EXISTS oauth_inicios_definidor ON {{schema}}.oauth_inicios_calendario;
CREATE POLICY oauth_inicios_definidor ON {{schema}}.oauth_inicios_calendario
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.oauth_inicios_calendario TO app_user;

-- ---------------------------------------------------------------------------
-- sincronizaciones_calendario: outbox por turno (§7, §9.3).
--
-- Sin columna `operacion`: la fila es una marca de «hay que reevaluar este
-- turno»; el worker decide crear/actualizar/borrar según el estado actual del
-- turno al ejecutarla, así nunca se aplica una acción vieja encima del estado
-- final (§7). google_event_id guarda el id opaco propuesto para que la
-- creación reintentada sea idempotente (§9.2).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.sincronizaciones_calendario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  conexion_id uuid NOT NULL,
  turno_id uuid NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'enviada', 'fallida', 'cancelada')),
  google_event_id text,
  turno_actualizado_en timestamptz NOT NULL,
  reclamada_en timestamptz,
  reclamada_hasta timestamptz,
  intentos int NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  programada_para timestamptz NOT NULL DEFAULT now(),
  ultimo_error_codigo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, conexion_id)
    REFERENCES {{schema}}.conexiones_calendario (tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES {{schema}}.turnos (tenant_id, id),
  CONSTRAINT sincronizaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.sincronizaciones_calendario IS
  'Outbox de sincronización base -> Google por turno. La escritura del turno la encola en la misma transacción (trigger); el worker decide la acción al ejecutarla.';
COMMENT ON COLUMN {{schema}}.sincronizaciones_calendario.google_event_id IS
  'Id opaco base32hex del evento espejo: lo genera el backend antes de llamar a Google para que el reintento del insert sea idempotente (§9.2).';
COMMENT ON COLUMN {{schema}}.sincronizaciones_calendario.turno_actualizado_en IS
  'Copia de turnos.updated_at al encolar; el confirm del worker es una escritura condicionada a que no haya cambiado (§9.3.6).';
COMMENT ON COLUMN {{schema}}.sincronizaciones_calendario.reclamada_hasta IS
  'Lease del worker: nulo o vencido deja la fila reclamable de nuevo tras un crash (§9.3.1-2).';
COMMENT ON COLUMN {{schema}}.sincronizaciones_calendario.ultimo_error_codigo IS
  'Código acotado del último error; nunca el cuerpo crudo de Google (§9.3.13).';

-- Como máximo una pendiente por turno (§7): las escrituras posteriores solo
-- refrescan turno_actualizado_en en esa fila.
CREATE UNIQUE INDEX IF NOT EXISTS sincronizaciones_pendiente_uk
  ON {{schema}}.sincronizaciones_calendario (tenant_id, turno_id)
  WHERE estado = 'pendiente';

CREATE INDEX IF NOT EXISTS sincronizaciones_barrido_idx
  ON {{schema}}.sincronizaciones_calendario (tenant_id, estado, programada_para);
CREATE INDEX IF NOT EXISTS sincronizaciones_conexion_idx
  ON {{schema}}.sincronizaciones_calendario (tenant_id, conexion_id);
CREATE INDEX IF NOT EXISTS sincronizaciones_turno_idx
  ON {{schema}}.sincronizaciones_calendario (tenant_id, turno_id);

SELECT app.habilitar_borrado_logico('{{schema}}.sincronizaciones_calendario');

DROP TRIGGER IF EXISTS sincronizaciones_set_updated_at ON {{schema}}.sincronizaciones_calendario;
CREATE TRIGGER sincronizaciones_set_updated_at
  BEFORE UPDATE ON {{schema}}.sincronizaciones_calendario
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.sincronizaciones_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.sincronizaciones_calendario FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sincronizaciones_isolation ON {{schema}}.sincronizaciones_calendario;
CREATE POLICY sincronizaciones_isolation ON {{schema}}.sincronizaciones_calendario
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- §10: operación solo del contexto sistema. El profesional ve el resultado
-- agregado en el estado de la conexión, no las filas internas del outbox.
DROP POLICY IF EXISTS sincronizaciones_roles ON {{schema}}.sincronizaciones_calendario;
CREATE POLICY sincronizaciones_roles ON {{schema}}.sincronizaciones_calendario
AS RESTRICTIVE FOR ALL TO app_user
USING ((SELECT app.tiene_rol('sistema')))
WITH CHECK ((SELECT app.tiene_rol('sistema')));

DROP POLICY IF EXISTS sincronizaciones_definidor ON {{schema}}.sincronizaciones_calendario;
CREATE POLICY sincronizaciones_definidor ON {{schema}}.sincronizaciones_calendario
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE ON {{schema}}.sincronizaciones_calendario TO app_user;

-- ---------------------------------------------------------------------------
-- Funciones tenant-local del flujo (SECURITY DEFINER con search_path vacío).
-- ---------------------------------------------------------------------------

-- Encola o refresca la pendiente de un turno, solo si su profesional tiene
-- conexión `conectada` (§9.1: sin conexión no hay backlog). La usa el trigger
-- y también la sincronización inicial/reconexión del callback.
CREATE OR REPLACE FUNCTION {{schema}}.encolar_sincronizacion_turno(p_turno_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_turno record;
  v_conexion_id uuid;
BEGIN
  SELECT t.id, t.profesional_id, t.google_event_id, t.updated_at
    INTO v_turno
    FROM {{schema}}.turnos t
   WHERE t.tenant_id = '{{tenant_id}}'::uuid
     AND t.id = p_turno_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT c.id INTO v_conexion_id
    FROM {{schema}}.conexiones_calendario c
   WHERE c.tenant_id = '{{tenant_id}}'::uuid
     AND c.profesional_id = v_turno.profesional_id
     AND c.estado = 'conectada'
     AND c.eliminado_en IS NULL;
  IF v_conexion_id IS NULL THEN
    RETURN;
  END IF;

  -- Una sola pendiente por turno: si ya existe se refresca
  -- turno_actualizado_en para que el worker reevalúe el estado final (§7).
  INSERT INTO {{schema}}.sincronizaciones_calendario (
    tenant_id, conexion_id, turno_id, google_event_id, turno_actualizado_en
  ) VALUES (
    '{{tenant_id}}'::uuid, v_conexion_id, v_turno.id, v_turno.google_event_id, v_turno.updated_at
  )
  ON CONFLICT (tenant_id, turno_id) WHERE estado = 'pendiente'
  DO UPDATE SET
    turno_actualizado_en = EXCLUDED.turno_actualizado_en,
    conexion_id = EXCLUDED.conexion_id,
    google_event_id = EXCLUDED.google_event_id;
END;
$$;

-- Trigger sobre turnos: cualquier escritura de negocio encola en la misma
-- transacción. Se salta los UPDATE que no cambian lo reflejado en Calendar
-- (p.ej. el worker guardando/limpiando google_event_id): sin esa guarda el
-- confirm del worker reencolaría el turno en un lazo sin fin.
CREATE OR REPLACE FUNCTION {{schema}}.outbox_calendario_al_escribir_turno()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.inicio IS NOT DISTINCT FROM OLD.inicio
     AND NEW.fin IS NOT DISTINCT FROM OLD.fin
     AND NEW.estado IS NOT DISTINCT FROM OLD.estado
     AND NEW.profesional_id IS NOT DISTINCT FROM OLD.profesional_id
     AND NEW.eliminado_en IS NOT DISTINCT FROM OLD.eliminado_en THEN
    RETURN NEW;
  END IF;
  PERFORM {{schema}}.encolar_sincronizacion_turno(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS turnos_outbox_calendario ON {{schema}}.turnos;
CREATE TRIGGER turnos_outbox_calendario
  AFTER INSERT OR UPDATE ON {{schema}}.turnos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.outbox_calendario_al_escribir_turno();

-- Marca la conexión desconectada y cancela sus pendientes en la misma
-- transacción (§4.4.1), limpiando cuenta_google_id y email_cuenta, que no hacen
-- falta para el historial. La usa el DELETE del profesional propio y la baja
-- best-effort del worker (sistema); la autorización se verifica adentro porque
-- corre como definer.
CREATE OR REPLACE FUNCTION {{schema}}.desconectar_conexion_calendario(p_conexion_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  -- Autorizado: el contexto sistema, el profesional dueño de la conexión o un
  -- rol que no es app_user (migración/provisión administran datos directos).
  IF current_user = 'app_user'
     AND NOT (SELECT app.tiene_rol('sistema'))
     AND NOT EXISTS (
       SELECT 1 FROM {{schema}}.conexiones_calendario c
       WHERE c.tenant_id = '{{tenant_id}}'::uuid
         AND c.id = p_conexion_id
         AND c.profesional_id = (SELECT app.current_profesional_id())
     ) THEN
    RAISE EXCEPTION 'Sin permiso para desconectar la conexión';
  END IF;

  UPDATE {{schema}}.conexiones_calendario
     SET estado = 'desconectada',
         desconectada_en = now(),
         cuenta_google_id = NULL,
         email_cuenta = NULL,
         ultimo_error_codigo = NULL
   WHERE tenant_id = '{{tenant_id}}'::uuid
     AND id = p_conexion_id
     AND estado IN ('conectada', 'requiere_reconexion')
     AND eliminado_en IS NULL;
  GET DIAGNOSTICS v_filas = ROW_COUNT;

  IF v_filas > 0 THEN
    UPDATE {{schema}}.sincronizaciones_calendario
       SET estado = 'cancelada',
           reclamada_hasta = NULL
     WHERE tenant_id = '{{tenant_id}}'::uuid
       AND conexion_id = p_conexion_id
       AND estado = 'pendiente';
  END IF;
  RETURN v_filas > 0;
END;
$$;

-- §4.1.5: elimina físicamente los inicios anteriores no usados del profesional
-- y sus filas del índice público de ruteo; solo el último inicio queda válido.
-- La llama el POST de inicio (profesional propio) dentro de su transacción.
CREATE OR REPLACE FUNCTION {{schema}}.invalidar_inicios_oauth(p_profesional_id uuid)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  IF current_user = 'app_user'
     AND NOT (SELECT app.tiene_rol('sistema'))
     AND p_profesional_id IS DISTINCT FROM (SELECT app.current_profesional_id()) THEN
    RAISE EXCEPTION 'Sin permiso para invalidar inicios OAuth ajenos';
  END IF;

  DELETE FROM public.ruteo_oauth_calendario r
   WHERE r.tenant_id = '{{tenant_id}}'::uuid
     AND EXISTS (
       SELECT 1
         FROM {{schema}}.oauth_inicios_calendario i
        WHERE i.tenant_id = '{{tenant_id}}'::uuid
          AND i.profesional_id = p_profesional_id
          AND i.usado_en IS NULL
          AND i.state_hash = r.state_hash
     );

  DELETE FROM {{schema}}.oauth_inicios_calendario
   WHERE tenant_id = '{{tenant_id}}'::uuid
     AND profesional_id = p_profesional_id
     AND usado_en IS NULL;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  RETURN v_filas;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.encolar_sincronizacion_turno(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION {{schema}}.outbox_calendario_al_escribir_turno() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION {{schema}}.desconectar_conexion_calendario(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION {{schema}}.invalidar_inicios_oauth(uuid) FROM PUBLIC, anon, authenticated;

-- desconectar e invalidar las llama app_user desde los flujos autorizados (la
-- función misma verifica propio/sistema) y encolar_sincronizacion_turno se usa
-- también en la sincronización inicial del callback (contexto sistema). La
-- función del trigger no se llama directo: no lleva grant.
GRANT EXECUTE ON FUNCTION {{schema}}.encolar_sincronizacion_turno(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.desconectar_conexion_calendario(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.invalidar_inicios_oauth(uuid) TO app_user;
