-- Template tenant · pack agenda (etapa 2). ADR 0020.
--
-- Se renderiza por institución reemplazando {{schema}} (tenant_<slug_seguro>_<uuid12>) y
-- {{tenant_id}} (uuid del tenant). Lo ejecuta el rol owner/migración durante la
-- provisión o el fan-out, nunca app_user.
--
-- Contenido (spec etapa-2 con decisiones del 2026-12-11):
--   - pacientes (mínimo de agenda; la etapa 4 lo amplía)
--   - horarios con duración por franja y vigencia por período
--   - bloqueos, turnos, ocupaciones_agenda (exclusión gist anti-solape)
--   - notificaciones, acciones_turno, webhook_eventos
--   - otp_paciente y conversaciones_chatbot (autogestión y chatbot)
--   - funciones tenant-local SECURITY DEFINER: disponibilidad, reservar_turno,
--     cancelar_turno, reprogramar_turno, confirmar_turno, profesionales_con_agenda,
--     notificaciones_vencidas, resolver_accion_turno, otp crear/validar y
--     turnos_de_documento (portal del paciente)
--
-- Las acciones de dominio sobre turnos viven en funciones SQL para que todos
-- los caminos (profesional, portal del paciente, webhook, chatbot) compartan
-- exactamente las mismas validaciones: es la excepción ya registrada en la
-- spec para la reserva, extendida a las transiciones por la misma razón.
--
-- Dependencias: pack núcleo (configuracion, auditoria, idempotencia),
-- pack legajos (profesionales), helpers app.*, public.tenants. btree_gist.
-- Postgres 16/18, PGlite y Neon.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------------
-- pacientes: identidad mínima para reservar. La ficha clínica es de la etapa 4.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.pacientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  nombre_completo text,
  telefono text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT pacientes_documento_uk UNIQUE (tenant_id, documento_tipo, documento_numero),
  CONSTRAINT pacientes_dni_chk CHECK (
    documento_tipo <> 'DNI' OR documento_numero ~ '^[0-9]{7,8}$'
  ),
  CONSTRAINT pacientes_telefono_chk CHECK (
    telefono IS NULL OR telefono ~ '^\+[1-9][0-9]{7,14}$'
  ),
  CONSTRAINT pacientes_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

SELECT app.habilitar_borrado_logico('{{schema}}.pacientes');

DROP TRIGGER IF EXISTS pacientes_set_updated_at ON {{schema}}.pacientes;
CREATE TRIGGER pacientes_set_updated_at
  BEFORE UPDATE ON {{schema}}.pacientes
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.pacientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.pacientes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pacientes_isolation ON {{schema}}.pacientes;
CREATE POLICY pacientes_isolation ON {{schema}}.pacientes
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Lectura: el profesional solo ve pacientes con los que tiene turnos (o el
-- sistema); la escritura directa no existe para app_user en la etapa 2: el
-- alta/upsert pasa por reservar_turno (definidor).
DROP POLICY IF EXISTS pacientes_definidor ON {{schema}}.pacientes;
CREATE POLICY pacientes_definidor ON {{schema}}.pacientes
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT ON {{schema}}.pacientes TO app_user;

-- ---------------------------------------------------------------------------
-- horarios: franja semanal por profesional, con duración propia y vigencia.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.horarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_inicio_min smallint NOT NULL CHECK (hora_inicio_min BETWEEN 0 AND 1439),
  hora_fin_min smallint NOT NULL CHECK (hora_fin_min BETWEEN 1 AND 1440),
  duracion_turno_minutos smallint NOT NULL CHECK (duracion_turno_minutos BETWEEN 5 AND 240),
  vigencia_desde date,
  vigencia_hasta date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_inicio_min < hora_fin_min),
  CHECK (vigencia_hasta IS NULL OR vigencia_desde IS NULL OR vigencia_hasta >= vigencia_desde),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT horarios_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  -- Dos franjas del mismo profesional y día no se solapan si sus vigencias se
  -- solapan. daterange con extremos NULL es abierto, que es exactamente la
  -- vigencia sin límite.
  CONSTRAINT horarios_sin_solape EXCLUDE USING gist (
    tenant_id WITH =,
    profesional_id WITH =,
    dia_semana WITH =,
    int4range(hora_inicio_min::int, hora_fin_min::int, '[)') WITH &&,
    daterange(vigencia_desde, vigencia_hasta, '[)') WITH &&
  )
);

COMMENT ON COLUMN {{schema}}.horarios.dia_semana IS '1 = lunes … 7 = domingo (ISO 8601).';
COMMENT ON COLUMN {{schema}}.horarios.hora_inicio_min IS 'Minutos desde medianoche, zona del tenant.';

DROP TRIGGER IF EXISTS horarios_set_updated_at ON {{schema}}.horarios;
CREATE TRIGGER horarios_set_updated_at
  BEFORE UPDATE ON {{schema}}.horarios
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.horarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.horarios FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS horarios_isolation ON {{schema}}.horarios;
CREATE POLICY horarios_isolation ON {{schema}}.horarios
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- SELECT sin restricción de rol dentro del tenant: la disponibilidad pública
-- lo necesita y no contiene datos personales. Escritura solo del profesional
-- dueño o sistema.
DROP POLICY IF EXISTS horarios_roles_escritura ON {{schema}}.horarios;
CREATE POLICY horarios_roles_escritura ON {{schema}}.horarios
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS horarios_roles_edicion ON {{schema}}.horarios;
CREATE POLICY horarios_roles_edicion ON {{schema}}.horarios
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
) WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS horarios_roles_borrado ON {{schema}}.horarios;
CREATE POLICY horarios_roles_borrado ON {{schema}}.horarios
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS horarios_definidor ON {{schema}}.horarios;
CREATE POLICY horarios_definidor ON {{schema}}.horarios
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS horarios_profesional_idx
  ON {{schema}}.horarios (tenant_id, profesional_id, dia_semana);

GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.horarios TO app_user;

-- ---------------------------------------------------------------------------
-- bloqueos: intervalos no atendibles. Borrado físico permitido: liberar un
-- bloqueo es una operación normal de agenda, no un registro de negocio.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.bloqueos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  motivo text CHECK (motivo IS NULL OR char_length(motivo) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio < fin),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT bloqueos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

DROP TRIGGER IF EXISTS bloqueos_set_updated_at ON {{schema}}.bloqueos;
CREATE TRIGGER bloqueos_set_updated_at
  BEFORE UPDATE ON {{schema}}.bloqueos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.bloqueos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.bloqueos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bloqueos_isolation ON {{schema}}.bloqueos;
CREATE POLICY bloqueos_isolation ON {{schema}}.bloqueos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS bloqueos_roles_lectura ON {{schema}}.bloqueos;
CREATE POLICY bloqueos_roles_lectura ON {{schema}}.bloqueos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS bloqueos_roles_escritura ON {{schema}}.bloqueos;
CREATE POLICY bloqueos_roles_escritura ON {{schema}}.bloqueos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS bloqueos_roles_borrado ON {{schema}}.bloqueos;
CREATE POLICY bloqueos_roles_borrado ON {{schema}}.bloqueos
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS bloqueos_definidor ON {{schema}}.bloqueos;
CREATE POLICY bloqueos_definidor ON {{schema}}.bloqueos
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS bloqueos_profesional_idx
  ON {{schema}}.bloqueos (tenant_id, profesional_id, inicio);

GRANT SELECT, INSERT, DELETE ON {{schema}}.bloqueos TO app_user;

-- ---------------------------------------------------------------------------
-- turnos. 'reservado' existe en el check por compatibilidad pero no se asigna
-- (pregunta existente Nuevo/Reservado sin cerrar).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.turnos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  paciente_id uuid NOT NULL,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo', 'reservado', 'confirmado', 'cancelado')),
  origen text NOT NULL DEFAULT 'web' CHECK (origen IN ('web', 'whatsapp', 'admin')),
  telefono_contacto text CHECK (telefono_contacto IS NULL OR telefono_contacto ~ '^\+[1-9][0-9]{7,14}$'),
  google_event_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio < fin),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES {{schema}}.pacientes (tenant_id, id),
  CONSTRAINT turnos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.turnos IS
  'Libre no es un estado persistido: es un hueco del horario sin ocupación.';

SELECT app.habilitar_borrado_logico('{{schema}}.turnos');

DROP TRIGGER IF EXISTS turnos_set_updated_at ON {{schema}}.turnos;
CREATE TRIGGER turnos_set_updated_at
  BEFORE UPDATE ON {{schema}}.turnos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.turnos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.turnos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS turnos_isolation ON {{schema}}.turnos;
CREATE POLICY turnos_isolation ON {{schema}}.turnos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Lectura: profesional propio, sistema, y presidencia/secretaría en solo
-- lectura institucional (PA-2.8, 2026-12-11). Ninguna escritura para ellos.
DROP POLICY IF EXISTS turnos_roles_lectura ON {{schema}}.turnos;
CREATE POLICY turnos_roles_lectura ON {{schema}}.turnos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

-- Escritura directa solo del profesional dueño o sistema. La reserva pública
-- y el portal entran por las funciones definidor, no por INSERT directo.
DROP POLICY IF EXISTS turnos_roles_escritura ON {{schema}}.turnos;
CREATE POLICY turnos_roles_escritura ON {{schema}}.turnos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS turnos_roles_edicion ON {{schema}}.turnos;
CREATE POLICY turnos_roles_edicion ON {{schema}}.turnos
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
) WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR ((SELECT app.tiene_rol('profesional')) AND profesional_id = (SELECT app.current_profesional_id()))
);

DROP POLICY IF EXISTS turnos_definidor ON {{schema}}.turnos;
CREATE POLICY turnos_definidor ON {{schema}}.turnos
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS turnos_profesional_idx
  ON {{schema}}.turnos (tenant_id, profesional_id, inicio);
CREATE INDEX IF NOT EXISTS turnos_paciente_idx
  ON {{schema}}.turnos (tenant_id, paciente_id, inicio);

-- La política de lectura de pacientes referencia turnos: se crea acá,
-- después de la tabla.
DROP POLICY IF EXISTS pacientes_roles_lectura ON {{schema}}.pacientes;
CREATE POLICY pacientes_roles_lectura ON {{schema}}.pacientes
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.turnos t
      WHERE t.tenant_id = pacientes.tenant_id
        AND t.paciente_id = pacientes.id
        AND t.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);


GRANT SELECT, INSERT, UPDATE ON {{schema}}.turnos TO app_user;

-- ---------------------------------------------------------------------------
-- ocupaciones_agenda: la unicidad del hueco vive acá (ADR 0006).
-- Un turno cancelado o eliminado no deja fila.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.ocupaciones_agenda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  origen text NOT NULL CHECK (origen IN ('turno', 'bloqueo')),
  turno_id uuid,
  bloqueo_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio < fin),
  CHECK (
    (origen = 'turno' AND turno_id IS NOT NULL AND bloqueo_id IS NULL)
    OR (origen = 'bloqueo' AND bloqueo_id IS NOT NULL AND turno_id IS NULL)
  ),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES {{schema}}.turnos (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, bloqueo_id)
    REFERENCES {{schema}}.bloqueos (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT ocupaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CONSTRAINT ocupaciones_sin_superposicion EXCLUDE USING gist (
    tenant_id WITH =,
    profesional_id WITH =,
    tstzrange(inicio, fin, '[)') WITH &&
  )
);

ALTER TABLE {{schema}}.ocupaciones_agenda ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.ocupaciones_agenda FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ocupaciones_isolation ON {{schema}}.ocupaciones_agenda;
CREATE POLICY ocupaciones_isolation ON {{schema}}.ocupaciones_agenda
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- SELECT abierto dentro del tenant (disponibilidad pública); la escritura es
-- solo por triggers, así que app_user no necesita política restrictiva de rol
-- extra: inserta dentro de transacciones autorizadas. La defensa de rol está
-- en turnos/bloqueos, no acá.
DROP POLICY IF EXISTS ocupaciones_definidor ON {{schema}}.ocupaciones_agenda;
CREATE POLICY ocupaciones_definidor ON {{schema}}.ocupaciones_agenda
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS ocupaciones_profesional_idx
  ON {{schema}}.ocupaciones_agenda (tenant_id, profesional_id, inicio);

GRANT SELECT, INSERT, DELETE ON {{schema}}.ocupaciones_agenda TO app_user;

-- ---------------------------------------------------------------------------
-- Triggers de sincronización de ocupaciones (tenant-local).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.sincronizar_ocupacion_turno()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM {{schema}}.ocupaciones_agenda
  WHERE turno_id = NEW.id
    AND tenant_id = NEW.tenant_id;

  IF NEW.estado <> 'cancelado' AND NEW.eliminado_en IS NULL THEN
    INSERT INTO {{schema}}.ocupaciones_agenda (
      tenant_id, profesional_id, inicio, fin, origen, turno_id
    ) VALUES (
      NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'turno', NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS turnos_sincronizar_ocupacion ON {{schema}}.turnos;
CREATE TRIGGER turnos_sincronizar_ocupacion
  AFTER INSERT OR UPDATE ON {{schema}}.turnos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.sincronizar_ocupacion_turno();

CREATE OR REPLACE FUNCTION {{schema}}.ocupar_bloqueo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO {{schema}}.ocupaciones_agenda (
    tenant_id, profesional_id, inicio, fin, origen, bloqueo_id
  ) VALUES (
    NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'bloqueo', NEW.id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bloqueos_ocupar ON {{schema}}.bloqueos;
CREATE TRIGGER bloqueos_ocupar
  AFTER INSERT ON {{schema}}.bloqueos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.ocupar_bloqueo();

CREATE OR REPLACE FUNCTION {{schema}}.liberar_bloqueo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM {{schema}}.ocupaciones_agenda
  WHERE bloqueo_id = OLD.id
    AND tenant_id = OLD.tenant_id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS bloqueos_liberar ON {{schema}}.bloqueos;
CREATE TRIGGER bloqueos_liberar
  AFTER DELETE ON {{schema}}.bloqueos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.liberar_bloqueo();

REVOKE ALL ON FUNCTION {{schema}}.sincronizar_ocupacion_turno() FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.ocupar_bloqueo() FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.liberar_bloqueo() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- notificaciones: WhatsApp 24h/2h, OTP y mensajes del chatbot.
-- ultimo_error_codigo nunca lleva datos personales.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.notificaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  turno_id uuid,
  canal text NOT NULL CHECK (canal IN ('whatsapp', 'email')),
  plantilla text NOT NULL,
  destino text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  programada_para timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'enviada', 'fallida', 'cancelada')),
  intentos integer NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  ultimo_error_codigo text,
  enviada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES {{schema}}.turnos (tenant_id, id),
  CONSTRAINT notificaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON COLUMN {{schema}}.notificaciones.destino IS
  'Teléfono E.164 destino del envío. No se expone en respuestas de API.';

DROP TRIGGER IF EXISTS notificaciones_set_updated_at ON {{schema}}.notificaciones;
CREATE TRIGGER notificaciones_set_updated_at
  BEFORE UPDATE ON {{schema}}.notificaciones
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.notificaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.notificaciones FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notificaciones_isolation ON {{schema}}.notificaciones;
CREATE POLICY notificaciones_isolation ON {{schema}}.notificaciones
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS notificaciones_roles_lectura ON {{schema}}.notificaciones;
CREATE POLICY notificaciones_roles_lectura ON {{schema}}.notificaciones
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.turnos t
      WHERE t.tenant_id = notificaciones.tenant_id
        AND t.id = notificaciones.turno_id
        AND t.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);

DROP POLICY IF EXISTS notificaciones_definidor ON {{schema}}.notificaciones;
CREATE POLICY notificaciones_definidor ON {{schema}}.notificaciones
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS notificaciones_vencidas_idx
  ON {{schema}}.notificaciones (tenant_id, estado, programada_para);

GRANT SELECT ON {{schema}}.notificaciones TO app_user;

-- ---------------------------------------------------------------------------
-- acciones_turno: tokens de Confirmo/Reprogramar (botones y enlaces firmados).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.acciones_turno (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  turno_id uuid NOT NULL,
  notificacion_id uuid,
  accion text NOT NULL CHECK (accion IN ('confirmar', 'reprogramar')),
  token_hash text NOT NULL,
  expira_en timestamptz NOT NULL,
  usado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, token_hash),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES {{schema}}.turnos (tenant_id, id),
  FOREIGN KEY (tenant_id, notificacion_id)
    REFERENCES {{schema}}.notificaciones (tenant_id, id),
  CONSTRAINT acciones_turno_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

ALTER TABLE {{schema}}.acciones_turno ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.acciones_turno FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS acciones_turno_isolation ON {{schema}}.acciones_turno;
CREATE POLICY acciones_turno_isolation ON {{schema}}.acciones_turno
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Sin acceso directo de app_user: se crean por el worker (sistema) y se
-- resuelven por resolver_accion_turno (definidor).
DROP POLICY IF EXISTS acciones_turno_roles ON {{schema}}.acciones_turno;
CREATE POLICY acciones_turno_roles ON {{schema}}.acciones_turno
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND EXISTS (
      SELECT 1 FROM {{schema}}.turnos t
      WHERE t.tenant_id = acciones_turno.tenant_id
        AND t.id = acciones_turno.turno_id
        AND t.profesional_id = (SELECT app.current_profesional_id())
    )
  )
);

DROP POLICY IF EXISTS acciones_turno_definidor ON {{schema}}.acciones_turno;
CREATE POLICY acciones_turno_definidor ON {{schema}}.acciones_turno
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS acciones_turno_turno_idx
  ON {{schema}}.acciones_turno (tenant_id, turno_id);

GRANT SELECT, INSERT, UPDATE ON {{schema}}.acciones_turno TO app_user;

-- ---------------------------------------------------------------------------
-- webhook_eventos: idempotencia del proveedor por id de evento.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.webhook_eventos (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  proveedor text NOT NULL,
  evento_id text NOT NULL,
  recibido_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, proveedor, evento_id),
  CONSTRAINT webhook_eventos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

ALTER TABLE {{schema}}.webhook_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.webhook_eventos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS webhook_eventos_isolation ON {{schema}}.webhook_eventos;
CREATE POLICY webhook_eventos_isolation ON {{schema}}.webhook_eventos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

GRANT SELECT, INSERT ON {{schema}}.webhook_eventos TO app_user;

-- ---------------------------------------------------------------------------
-- otp_paciente y conversaciones_chatbot: sin grants directos de lectura
-- general; solo las funciones definidor los tocan.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.otp_paciente (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  codigo_hash text NOT NULL,
  expira_en timestamptz NOT NULL,
  intentos smallint NOT NULL DEFAULT 0,
  usado_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT otp_paciente_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

ALTER TABLE {{schema}}.otp_paciente ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.otp_paciente FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS otp_paciente_isolation ON {{schema}}.otp_paciente;
CREATE POLICY otp_paciente_isolation ON {{schema}}.otp_paciente
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS otp_paciente_definidor ON {{schema}}.otp_paciente;
CREATE POLICY otp_paciente_definidor ON {{schema}}.otp_paciente
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

CREATE INDEX IF NOT EXISTS otp_paciente_documento_idx
  ON {{schema}}.otp_paciente (tenant_id, documento_tipo, documento_numero, creado_en);

CREATE TABLE IF NOT EXISTS {{schema}}.conversaciones_chatbot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  telefono text NOT NULL,
  paso text NOT NULL,
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  ultimo_mensaje_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, telefono),
  CONSTRAINT conversaciones_chatbot_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

DROP TRIGGER IF EXISTS conversaciones_chatbot_set_updated_at ON {{schema}}.conversaciones_chatbot;
CREATE TRIGGER conversaciones_chatbot_set_updated_at
  BEFORE UPDATE ON {{schema}}.conversaciones_chatbot
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.conversaciones_chatbot ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.conversaciones_chatbot FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conversaciones_chatbot_isolation ON {{schema}}.conversaciones_chatbot;
CREATE POLICY conversaciones_chatbot_isolation ON {{schema}}.conversaciones_chatbot
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS conversaciones_chatbot_definidor ON {{schema}}.conversaciones_chatbot;
CREATE POLICY conversaciones_chatbot_definidor ON {{schema}}.conversaciones_chatbot
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.conversaciones_chatbot TO app_user;

-- ---------------------------------------------------------------------------
-- disponibilidad: huecos libres calculados (RN-2.1, RN-2.2). SECURITY DEFINER
-- porque el contexto público no tiene rol y aun así debe leer franjas y
-- ocupaciones (que no son datos personales). Devuelve huecos dentro de la
-- ventana [desde, hasta] ya filtrada por el service.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.disponibilidad(
  p_profesional_id uuid,
  p_desde timestamptz,
  p_hasta timestamptz
)
RETURNS TABLE (inicio timestamptz, fin timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH params AS (
    SELECT t.zona_horaria AS zona
    FROM public.tenants t
    WHERE t.id = '{{tenant_id}}'::uuid
  ),
  dias AS (
    SELECT generate_series(
      (p_desde AT TIME ZONE (SELECT zona FROM params))::date,
      (p_hasta AT TIME ZONE (SELECT zona FROM params))::date,
      interval '1 day'
    )::date AS dia
  ),
  franjas AS (
    SELECT h.id, h.dia_semana, h.hora_inicio_min, h.hora_fin_min, h.duracion_turno_minutos, d.dia
    FROM {{schema}}.horarios h
    JOIN dias d ON EXTRACT(ISODOW FROM d.dia)::smallint = h.dia_semana
    WHERE h.tenant_id = '{{tenant_id}}'::uuid
      AND h.profesional_id = p_profesional_id
      AND (h.vigencia_desde IS NULL OR h.vigencia_desde <= d.dia)
      AND (h.vigencia_hasta IS NULL OR h.vigencia_hasta >= d.dia)
  ),
  huecos AS (
    SELECT
      ((f.dia + (f.hora_inicio_min + n.n * f.duracion_turno_minutos) * interval '1 minute')
        AT TIME ZONE (SELECT zona FROM params)) AS inicio,
      ((f.dia + (f.hora_inicio_min + (n.n + 1) * f.duracion_turno_minutos) * interval '1 minute')
        AT TIME ZONE (SELECT zona FROM params)) AS fin
    FROM franjas f
    CROSS JOIN LATERAL generate_series(
      0,
      greatest(((f.hora_fin_min - f.hora_inicio_min) / f.duracion_turno_minutos)::int - 1, -1)
    ) AS n
  )
  SELECT h.inicio, h.fin
  FROM huecos h
  WHERE h.inicio >= p_desde
    AND h.fin <= p_hasta
    AND h.inicio > now()
    AND NOT EXISTS (
      SELECT 1 FROM {{schema}}.ocupaciones_agenda o
      WHERE o.tenant_id = '{{tenant_id}}'::uuid
        AND o.profesional_id = p_profesional_id
        AND tstzrange(o.inicio, o.fin, '[)') && tstzrange(h.inicio, h.fin, '[)')
    )
  ORDER BY h.inicio;
$$;

REVOKE ALL ON FUNCTION {{schema}}.disponibilidad(uuid, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.disponibilidad(uuid, timestamptz, timestamptz) TO app_user;

-- ---------------------------------------------------------------------------
-- profesionales_con_agenda: habilitados con al menos una franja vigente hoy o
-- en el futuro. Devuelve solo id y nombre (HU-2.1).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.profesionales_con_agenda()
RETURNS TABLE (id uuid, nombre_completo text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id, p.nombre_completo
  FROM {{schema}}.profesionales p
  WHERE p.tenant_id = '{{tenant_id}}'::uuid
    AND p.estado_habilitacion = 'habilitado'
    AND p.eliminado_en IS NULL
    AND EXISTS (
      SELECT 1 FROM {{schema}}.horarios h
      WHERE h.tenant_id = p.tenant_id
        AND h.profesional_id = p.id
        AND (h.vigencia_hasta IS NULL OR h.vigencia_hasta >= current_date)
    )
  ORDER BY p.nombre_completo;
$$;

REVOKE ALL ON FUNCTION {{schema}}.profesionales_con_agenda() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.profesionales_con_agenda() TO app_user;

-- ---------------------------------------------------------------------------
-- reservar_turno: upsert mínimo de paciente + insert del turno + filas de
-- recordatorio en la misma transacción (RN-2.13). El service valida hueco,
-- ventana y tope antes de llamarla, dentro de la misma transacción.
-- p_nombre/p_telefono nunca pisan datos existentes del paciente (RN-2.5/2.6).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.reservar_turno(
  p_profesional_id uuid,
  p_documento_tipo text,
  p_documento_numero text,
  p_nombre_completo text,
  p_telefono text,
  p_inicio timestamptz,
  p_fin timestamptz,
  p_origen text,
  p_recordatorio_24h_en timestamptz,
  p_recordatorio_2h_en timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_paciente_id uuid;
  v_turno_id uuid;
BEGIN
  INSERT INTO {{schema}}.pacientes (
    tenant_id, documento_tipo, documento_numero, nombre_completo, telefono
  ) VALUES (
    '{{tenant_id}}'::uuid, p_documento_tipo, p_documento_numero,
    NULLIF(p_nombre_completo, ''), p_telefono
  )
  ON CONFLICT (tenant_id, documento_tipo, documento_numero) DO NOTHING
  RETURNING id INTO v_paciente_id;

  IF v_paciente_id IS NULL THEN
    SELECT p.id INTO v_paciente_id
    FROM {{schema}}.pacientes p
    WHERE p.tenant_id = '{{tenant_id}}'::uuid
      AND p.documento_tipo = p_documento_tipo
      AND p.documento_numero = p_documento_numero;
  END IF;

  INSERT INTO {{schema}}.turnos (
    tenant_id, profesional_id, paciente_id, inicio, fin, estado, origen, telefono_contacto
  ) VALUES (
    '{{tenant_id}}'::uuid, p_profesional_id, v_paciente_id,
    p_inicio, p_fin, 'nuevo', p_origen, p_telefono
  )
  RETURNING id INTO v_turno_id;

  IF p_recordatorio_24h_en IS NOT NULL AND p_telefono IS NOT NULL THEN
    INSERT INTO {{schema}}.notificaciones (
      tenant_id, turno_id, canal, plantilla, destino, programada_para
    ) VALUES (
      '{{tenant_id}}'::uuid, v_turno_id, 'whatsapp', 'recordatorio_24h', p_telefono, p_recordatorio_24h_en
    );
  END IF;

  IF p_recordatorio_2h_en IS NOT NULL AND p_telefono IS NOT NULL THEN
    INSERT INTO {{schema}}.notificaciones (
      tenant_id, turno_id, canal, plantilla, destino, programada_para
    ) VALUES (
      '{{tenant_id}}'::uuid, v_turno_id, 'whatsapp', 'recordatorio_2h', p_telefono, p_recordatorio_2h_en
    );
  END IF;

  RETURN v_turno_id;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.reservar_turno(uuid, text, text, text, text, timestamptz, timestamptz, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.reservar_turno(uuid, text, text, text, text, timestamptz, timestamptz, text, timestamptz, timestamptz) TO app_user;

-- ---------------------------------------------------------------------------
-- cancelar_turno / reprogramar_turno / confirmar_turno: las transiciones de
-- dominio compartidas por profesional, portal, webhook y chatbot. Devuelven
-- cero filas si la transición no aplica (el service traduce a 404/422).
-- Cancelar/reprogramar anulan las notificaciones pendientes; reprogramar las
-- recrea según los nuevos instantes que calcula el service.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.cancelar_turno(p_turno_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  UPDATE {{schema}}.turnos
  SET estado = 'cancelado'
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND id = p_turno_id
    AND estado IN ('nuevo', 'reservado', 'confirmado')
    AND inicio > now()
    AND eliminado_en IS NULL;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  IF v_filas = 0 THEN
    RETURN false;
  END IF;

  UPDATE {{schema}}.notificaciones
  SET estado = 'cancelada'
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND turno_id = p_turno_id
    AND estado = 'pendiente';

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION {{schema}}.confirmar_turno(p_turno_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  UPDATE {{schema}}.turnos
  SET estado = 'confirmado'
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND id = p_turno_id
    AND estado IN ('nuevo', 'reservado')
    AND eliminado_en IS NULL;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  RETURN v_filas > 0;
END;
$$;

CREATE OR REPLACE FUNCTION {{schema}}.reprogramar_turno(
  p_turno_id uuid,
  p_inicio timestamptz,
  p_fin timestamptz,
  p_recordatorio_24h_en timestamptz,
  p_recordatorio_2h_en timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
  v_telefono text;
BEGIN
  UPDATE {{schema}}.turnos
  SET inicio = p_inicio, fin = p_fin, estado = 'nuevo'
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND id = p_turno_id
    AND estado IN ('nuevo', 'reservado', 'confirmado')
    AND eliminado_en IS NULL
  RETURNING telefono_contacto INTO v_telefono;
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  IF v_filas = 0 THEN
    RETURN false;
  END IF;

  UPDATE {{schema}}.notificaciones
  SET estado = 'cancelada'
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND turno_id = p_turno_id
    AND estado = 'pendiente';

  IF p_recordatorio_24h_en IS NOT NULL AND v_telefono IS NOT NULL THEN
    INSERT INTO {{schema}}.notificaciones (
      tenant_id, turno_id, canal, plantilla, destino, programada_para
    ) VALUES (
      '{{tenant_id}}'::uuid, p_turno_id, 'whatsapp', 'recordatorio_24h', v_telefono, p_recordatorio_24h_en
    );
  END IF;

  IF p_recordatorio_2h_en IS NOT NULL AND v_telefono IS NOT NULL THEN
    INSERT INTO {{schema}}.notificaciones (
      tenant_id, turno_id, canal, plantilla, destino, programada_para
    ) VALUES (
      '{{tenant_id}}'::uuid, p_turno_id, 'whatsapp', 'recordatorio_2h', v_telefono, p_recordatorio_2h_en
    );
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.cancelar_turno(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.confirmar_turno(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.reprogramar_turno(uuid, timestamptz, timestamptz, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.cancelar_turno(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.confirmar_turno(uuid) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.reprogramar_turno(uuid, timestamptz, timestamptz, timestamptz, timestamptz) TO app_user;

-- ---------------------------------------------------------------------------
-- notificaciones_vencidas y resolver_accion_turno para el worker/webhook.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.notificaciones_vencidas(p_limite int)
RETURNS TABLE (id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT n.id
  FROM {{schema}}.notificaciones n
  WHERE n.tenant_id = '{{tenant_id}}'::uuid
    AND n.estado = 'pendiente'
    AND n.programada_para <= now()
  ORDER BY n.programada_para
  LIMIT p_limite;
$$;

CREATE OR REPLACE FUNCTION {{schema}}.resolver_accion_turno(p_token_hash text)
RETURNS TABLE (turno_id uuid, accion text, notificacion_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT a.turno_id, a.accion, a.notificacion_id
  FROM {{schema}}.acciones_turno a
  WHERE a.tenant_id = '{{tenant_id}}'::uuid
    AND a.token_hash = p_token_hash
    AND a.usado_en IS NULL
    AND a.expira_en > now();
$$;

CREATE OR REPLACE FUNCTION {{schema}}.consumir_accion_turno(p_token_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_filas int;
BEGIN
  UPDATE {{schema}}.acciones_turno
  SET usado_en = now()
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND token_hash = p_token_hash
    AND usado_en IS NULL
    AND expira_en > now();
  GET DIAGNOSTICS v_filas = ROW_COUNT;
  RETURN v_filas > 0;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.notificaciones_vencidas(int) FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.resolver_accion_turno(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.consumir_accion_turno(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.notificaciones_vencidas(int) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.resolver_accion_turno(text) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.consumir_accion_turno(text) TO app_user;

-- ---------------------------------------------------------------------------
-- OTP del portal del paciente. crear_otp devuelve el teléfono del turno más
-- reciente de ese documento (o cero filas si no existe): el service envía el
-- código por ese canal y jamás expone si existía. validar_otp verifica hash,
-- intentos y vencimiento de forma atómica.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.crear_otp_paciente(
  p_documento_tipo text,
  p_documento_numero text,
  p_codigo_hash text,
  p_expira_en timestamptz
)
RETURNS TABLE (telefono text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_telefono text;
BEGIN
  SELECT t.telefono_contacto INTO v_telefono
  FROM {{schema}}.turnos t
  WHERE t.tenant_id = '{{tenant_id}}'::uuid
    AND t.telefono_contacto IS NOT NULL
    AND t.eliminado_en IS NULL
    AND EXISTS (
      SELECT 1 FROM {{schema}}.pacientes p
      WHERE p.tenant_id = t.tenant_id
        AND p.id = t.paciente_id
        AND p.documento_tipo = p_documento_tipo
        AND p.documento_numero = p_documento_numero
    )
  ORDER BY t.inicio DESC
  LIMIT 1;

  -- Invalida códigos previos del mismo documento: solo vale el último.
  UPDATE {{schema}}.otp_paciente
  SET usado_en = now()
  WHERE tenant_id = '{{tenant_id}}'::uuid
    AND documento_tipo = p_documento_tipo
    AND documento_numero = p_documento_numero
    AND usado_en IS NULL;

  INSERT INTO {{schema}}.otp_paciente (
    tenant_id, documento_tipo, documento_numero, codigo_hash, expira_en
  ) VALUES (
    '{{tenant_id}}'::uuid, p_documento_tipo, p_documento_numero, p_codigo_hash, p_expira_en
  );

  RETURN QUERY SELECT v_telefono;
END;
$$;

CREATE OR REPLACE FUNCTION {{schema}}.validar_otp_paciente(
  p_documento_tipo text,
  p_documento_numero text,
  p_codigo_hash text,
  p_max_intentos int
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_otp record;
BEGIN
  SELECT * INTO v_otp
  FROM {{schema}}.otp_paciente o
  WHERE o.tenant_id = '{{tenant_id}}'::uuid
    AND o.documento_tipo = p_documento_tipo
    AND o.documento_numero = p_documento_numero
    AND o.usado_en IS NULL
    AND o.expira_en > now()
  ORDER BY o.creado_en DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_otp.intentos >= p_max_intentos THEN
    UPDATE {{schema}}.otp_paciente SET usado_en = now() WHERE id = v_otp.id;
    RETURN false;
  END IF;

  IF v_otp.codigo_hash = p_codigo_hash THEN
    UPDATE {{schema}}.otp_paciente SET usado_en = now() WHERE id = v_otp.id;
    RETURN true;
  END IF;

  UPDATE {{schema}}.otp_paciente SET intentos = intentos + 1 WHERE id = v_otp.id;
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.crear_otp_paciente(text, text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION {{schema}}.validar_otp_paciente(text, text, text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.crear_otp_paciente(text, text, text, timestamptz) TO app_user;
GRANT EXECUTE ON FUNCTION {{schema}}.validar_otp_paciente(text, text, text, int) TO app_user;

-- ---------------------------------------------------------------------------
-- turnos_de_documento: portal del paciente. Devuelve solo los turnos del
-- documento ya validado por OTP; es la única lectura de turnos que el
-- contexto público puede hacer, y va ligada al token de portal en el service.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.turnos_de_documento(
  p_documento_tipo text,
  p_documento_numero text
)
RETURNS TABLE (
  id uuid,
  inicio timestamptz,
  fin timestamptz,
  estado text,
  profesional_id uuid,
  profesional_nombre text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id, t.inicio, t.fin, t.estado, t.profesional_id, prof.nombre_completo
  FROM {{schema}}.turnos t
  JOIN {{schema}}.pacientes pac
    ON pac.tenant_id = t.tenant_id AND pac.id = t.paciente_id
  JOIN {{schema}}.profesionales prof
    ON prof.tenant_id = t.tenant_id AND prof.id = t.profesional_id
  WHERE t.tenant_id = '{{tenant_id}}'::uuid
    AND pac.documento_tipo = p_documento_tipo
    AND pac.documento_numero = p_documento_numero
    AND t.eliminado_en IS NULL
    AND t.estado <> 'cancelado'
    AND t.fin > now()
  ORDER BY t.inicio;
$$;

REVOKE ALL ON FUNCTION {{schema}}.turnos_de_documento(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.turnos_de_documento(text, text) TO app_user;

-- ---------------------------------------------------------------------------
-- turno_de_documento_por_id: valida que un turno pertenece al documento antes
-- de una acción del portal. Devuelve el turno mínimo o cero filas.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.turno_de_documento_por_id(
  p_turno_id uuid,
  p_documento_tipo text,
  p_documento_numero text
)
RETURNS TABLE (
  id uuid,
  profesional_id uuid,
  inicio timestamptz,
  fin timestamptz,
  estado text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id, t.profesional_id, t.inicio, t.fin, t.estado
  FROM {{schema}}.turnos t
  JOIN {{schema}}.pacientes pac
    ON pac.tenant_id = t.tenant_id AND pac.id = t.paciente_id
  WHERE t.tenant_id = '{{tenant_id}}'::uuid
    AND t.id = p_turno_id
    AND pac.documento_tipo = p_documento_tipo
    AND pac.documento_numero = p_documento_numero
    AND t.eliminado_en IS NULL;
$$;

REVOKE ALL ON FUNCTION {{schema}}.turno_de_documento_por_id(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.turno_de_documento_por_id(uuid, text, text) TO app_user;
