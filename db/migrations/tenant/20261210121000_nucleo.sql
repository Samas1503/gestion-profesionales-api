-- Template tenant · pack núcleo (ADR 0020, análisis 08 §5.3).
--
-- Se renderiza por institución reemplazando {{schema}} (tenant_<slug_seguro>_<uuid12>
-- validado) y {{tenant_id}} (uuid del tenant). Lo ejecuta el rol
-- owner/migración durante la provisión, una vez por schema, dentro de una
-- transacción que ya fijó search_path = "{{schema}},app,public" y
-- app.current_tenant_id = '{{tenant_id}}'. Nunca lo corre app_user. No es una
-- migración global.
--
-- Consolida el DDL final de la línea legacy (supabase/migrations):
--   20261209120000_plataforma_auth_auditoria.sql  (idempotencia, auditoria base)
--   20261209120030_auditoria_global.sql           (auditoría final + función)
--   20261209120040_usuarios_roles_permisos.sql    (validaciones_registro_usuario)
--
-- Decisiones de ADR 0020 aplicadas acá:
--   - tenant_id se conserva como invariante: cada tabla lleva un CHECK fijo
--     con el UUID renderizado del tenant, además de RLS. El schema no
--     reemplaza RLS.
--   - auditoria e idempotencia salen de public: los eventos de negocio de la
--     institución viven en {{schema}}.auditoria y los de plataforma en
--     public.auditoria_plataforma; la respuesta idempotente puede contener
--     datos del tenant y por eso también es tenant-local.
--   - validaciones_registro_usuario queda en el tenant como historial: el
--     estado vigente mínimo sigue en public.usuario_institucion (§5.2).
--   - registrar_auditoria pasa de app.* a tenant-local ({{schema}}.*): misma
--     firma y misma cadena de hash, escribiendo estático en
--     {{schema}}.auditoria. Se llama sin calificar con el search_path del
--     tenant primero; app.registrar_auditoria queda para plataforma.
--
-- Sin borrado lógico en este pack: auditoria y validaciones_registro_usuario
-- son append-only, idempotencia es caché técnica y configuracion es una fila
-- única que vive con el schema. Coincide con TABLAS_TENANT_CON_BORRADO_LOGICO.
--
-- Dependencias globales: schema app con sus helpers (current_tenant_id,
-- current_user_id, current_roles, tiene_rol, set_updated_at, sha256_seguro),
-- public.tenants, public.roles, public.usuario_institucion y el rol app_user.
-- Postgres 16/18, PGlite y Neon. Sin datos reales ni secretos.

-- ---------------------------------------------------------------------------
-- Schema y privilegios de base. app_user solo llega a los objetos del tenant:
-- nunca crea en el schema y no recibe nada por PUBLIC ni por PostgREST.
-- ---------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS {{schema}};

REVOKE ALL ON SCHEMA {{schema}} FROM PUBLIC, anon, authenticated;
REVOKE CREATE ON SCHEMA {{schema}} FROM app_user;
GRANT USAGE ON SCHEMA {{schema}} TO app_user;

-- ---------------------------------------------------------------------------
-- configuracion: una fila por tenant con las preferencias no secretas de la
-- institución. Acá vive credencial.urlVerificacionBase y las futuras
-- preferencias; lo que el control plane necesita para resolver el tenant
-- sigue en public.tenants (análisis 08 §5.1).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.configuracion (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants (id)
    CONSTRAINT configuracion_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN {{schema}}.configuracion.datos IS
  'Preferencias no secretas del tenant. Los secretos van en el almacén de variables, no acá.';

-- La fila única nace con el schema: los repositorios solo la actualizan.
INSERT INTO {{schema}}.configuracion (tenant_id)
VALUES ('{{tenant_id}}'::uuid)
ON CONFLICT (tenant_id) DO NOTHING;

DROP TRIGGER IF EXISTS configuracion_set_updated_at ON {{schema}}.configuracion;
CREATE TRIGGER configuracion_set_updated_at
  BEFORE UPDATE ON {{schema}}.configuracion
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.configuracion ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.configuracion FORCE ROW LEVEL SECURITY;

-- Lectura para cualquier miembro del tenant; escritura solo para quienes
-- administran la institución (o el contexto sistema del seed/importador).
DROP POLICY IF EXISTS configuracion_tenant ON {{schema}}.configuracion;
CREATE POLICY configuracion_tenant ON {{schema}}.configuracion
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS configuracion_roles_alta ON {{schema}}.configuracion;
CREATE POLICY configuracion_roles_alta ON {{schema}}.configuracion AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

DROP POLICY IF EXISTS configuracion_roles_edicion ON {{schema}}.configuracion;
CREATE POLICY configuracion_roles_edicion ON {{schema}}.configuracion AS RESTRICTIVE
  FOR UPDATE TO app_user
  USING (
    (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  )
  WITH CHECK (
    (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

GRANT SELECT, INSERT, UPDATE ON {{schema}}.configuracion TO app_user;
REVOKE ALL ON {{schema}}.configuracion FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- auditoria: copia de tenant de la auditoría global (public.auditoria, estado
-- final): misma estructura, misma cadena de hash y mismo criterio de lectura,
-- pero solo filas de ESTE tenant. Acá tenant_id es NOT NULL y fijo por CHECK.
-- Append-only: app_user solo lee; la escritura es exclusiva de
-- {{schema}}.registrar_auditoria (SECURITY DEFINER).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id)
    CONSTRAINT auditoria_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  actor_user_id uuid,
  actor_roles text[] NOT NULL DEFAULT '{}',
  accion text NOT NULL CHECK (accion ~ '^[a-z_]+\.[a-z_]+$'),
  recurso_tipo text NOT NULL,
  recurso_id uuid,
  request_id uuid,
  detalle jsonb NOT NULL DEFAULT '{}',
  ocurrido_en timestamptz NOT NULL DEFAULT now(),
  origen text NOT NULL DEFAULT 'dominio' CHECK (origen IN ('solicitud', 'dominio')),
  metodo text,
  ruta text,
  status smallint,
  resultado text CHECK (resultado IN ('exito', 'denegado', 'fallido', 'error')),
  ip inet,
  user_agent text CHECK (char_length(user_agent) <= 300),
  diff jsonb,
  hash_anterior text,
  hash text
);

COMMENT ON COLUMN {{schema}}.auditoria.ruta IS
  'Plantilla de la ruta de Express (por ejemplo /v1/verificacion/:token), nunca la URL cruda: no se registran tokens ni query.';
COMMENT ON COLUMN {{schema}}.auditoria.diff IS
  'Cambios de la escritura de dominio. Solo valores de la lista blanca por recurso; el resto figura como «enmascarado».';
COMMENT ON COLUMN {{schema}}.auditoria.detalle IS
  'Metadatos no sensibles del evento. Nunca datos personales, tokens ni cuerpos.';

-- Los índices conservan tenant_id primero como la auditoría global, aunque la
-- columna sea constante dentro del schema: defensa en profundidad y paridad
-- estructural entre tenants para la detección de drift.
CREATE INDEX IF NOT EXISTS auditoria_tenant_ocurrido ON {{schema}}.auditoria (tenant_id, ocurrido_en desc);
CREATE INDEX IF NOT EXISTS auditoria_recurso ON {{schema}}.auditoria (tenant_id, recurso_tipo, recurso_id);
CREATE INDEX IF NOT EXISTS auditoria_actor ON {{schema}}.auditoria (tenant_id, actor_user_id, ocurrido_en desc);
CREATE INDEX IF NOT EXISTS auditoria_accion ON {{schema}}.auditoria (tenant_id, accion);
CREATE INDEX IF NOT EXISTS auditoria_ip ON {{schema}}.auditoria (ip);

ALTER TABLE {{schema}}.auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.auditoria FORCE ROW LEVEL SECURITY;

-- Lectura: presidencia y administrador_institucion (permiso auditoria.leer).
DROP POLICY IF EXISTS auditoria_select_lectura ON {{schema}}.auditoria;
CREATE POLICY auditoria_select_lectura ON {{schema}}.auditoria
  FOR SELECT TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND (
      (SELECT app.tiene_rol('presidencia'))
      OR (SELECT app.tiene_rol('administrador_institucion'))
    )
  );

-- Inserción solo por la función SECURITY DEFINER (corre como el rol owner de
-- migración). Bajo FORCE RLS el owner también necesita política en entornos
-- donde no es superuser ni BYPASSRLS: el check habilita al definer y sigue
-- exigiendo el tenant fijo. Para app_user no aporta nada: el privilegio
-- INSERT no existe para él, así que la vía de escritura sigue siendo única.
DROP POLICY IF EXISTS auditoria_select_definidor ON {{schema}}.auditoria;
CREATE POLICY auditoria_select_definidor ON {{schema}}.auditoria
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS auditoria_insert_definidor ON {{schema}}.auditoria;
CREATE POLICY auditoria_insert_definidor ON {{schema}}.auditoria
  FOR INSERT TO PUBLIC
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

GRANT SELECT ON {{schema}}.auditoria TO app_user;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON {{schema}}.auditoria FROM app_user;
REVOKE ALL ON {{schema}}.auditoria FROM PUBLIC, anon, authenticated;

-- Única vía de escritura. Toma tenant, actor y roles de los settings de la
-- transacción (nunca del parámetro). La cadena de hash por tenant se activa
-- con el flag cadena_hash del parámetro (el driver fija settings con
-- set_config, así que el flag viaja en el jsonb y lo decide la aplicación
-- según AUDITORIA_CADENA_HASH). Si app.current_tenant_id no coincide con el
-- tenant del schema, la CHECK de tenant fijo rechaza la fila.
CREATE OR REPLACE FUNCTION {{schema}}.registrar_auditoria(p jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid := app.current_tenant_id();
  v_actor uuid := app.current_user_id();
  v_roles text[] := app.current_roles();
  v_id uuid := gen_random_uuid();
  v_cadena boolean := coalesce(p ->> 'cadena_hash', 'true') IN ('true', 'on', '1');
  v_origen text := coalesce(p ->> 'origen', 'dominio');
  v_accion text := p ->> 'accion';
  v_recurso_tipo text := coalesce(p ->> 'recurso_tipo', 'desconocido');
  v_recurso_id uuid := nullif(p ->> 'recurso_id', '')::uuid;
  v_request_id uuid := nullif(p ->> 'request_id', '')::uuid;
  v_metodo text := nullif(p ->> 'metodo', '');
  v_ruta text := nullif(p ->> 'ruta', '');
  v_status smallint := nullif(p ->> 'status', '')::smallint;
  v_resultado text := nullif(p ->> 'resultado', '');
  v_ip inet := nullif(p ->> 'ip', '')::inet;
  v_user_agent text := nullif(pg_catalog.left(coalesce(p ->> 'user_agent', ''), 300), '');
  v_detalle jsonb := coalesce(p -> 'detalle', '{}'::jsonb);
  v_diff jsonb := p -> 'diff';
  v_hash_anterior text;
  v_hash text;
  v_canonico text;
BEGIN
  IF v_cadena THEN
    -- Serializa la cadena por tenant dentro de la transacción.
    PERFORM pg_advisory_xact_lock(hashtext(coalesce(v_tenant::text, 'sin-tenant')));
    SELECT a.hash
      INTO v_hash_anterior
      FROM {{schema}}.auditoria a
      WHERE a.tenant_id IS NOT DISTINCT FROM v_tenant
        AND a.hash IS NOT NULL
      ORDER BY a.ocurrido_en desc, a.id desc
      LIMIT 1;
    -- Serialización canónica: orden fijo de columnas, separador '|'.
    v_canonico := concat_ws('|',
      coalesce(v_tenant::text, ''),
      coalesce(v_actor::text, ''),
      coalesce(array_to_string(v_roles, ','), ''),
      coalesce(v_accion, ''),
      coalesce(v_recurso_tipo, ''),
      coalesce(v_recurso_id::text, ''),
      coalesce(v_request_id::text, ''),
      coalesce(v_metodo, ''),
      coalesce(v_ruta, ''),
      coalesce(v_status::text, ''),
      coalesce(v_resultado, ''),
      coalesce(v_ip::text, ''),
      coalesce(v_user_agent, ''),
      coalesce(v_detalle::text, ''),
      coalesce(v_diff::text, '')
    );
    v_hash := app.sha256_seguro(coalesce(v_hash_anterior, '') || v_canonico);
  END IF;

  INSERT INTO {{schema}}.auditoria (
    id, tenant_id, actor_user_id, actor_roles, accion, recurso_tipo, recurso_id,
    request_id, detalle, origen, metodo, ruta, status, resultado, ip, user_agent,
    diff, hash_anterior, hash, ocurrido_en
  ) VALUES (
    v_id, v_tenant, v_actor, v_roles, v_accion, v_recurso_tipo, v_recurso_id,
    v_request_id, v_detalle, v_origen, v_metodo, v_ruta, v_status, v_resultado, v_ip, v_user_agent,
    v_diff, v_hash_anterior, v_hash, clock_timestamp()
  );
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.registrar_auditoria(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.registrar_auditoria(jsonb) TO app_user;

-- ---------------------------------------------------------------------------
-- idempotencia: caché técnica de respuestas por Idempotency-Key (RN-0.26). Va
-- en el tenant porque la respuesta guardada puede contener datos de la
-- institución. Sin borrado lógico: el DELETE físico lo usan el interceptor y
-- la purga de vencidas.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.idempotencia (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id)
    CONSTRAINT idempotencia_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  clave uuid NOT NULL,
  ruta text NOT NULL,
  hash_cuerpo text NOT NULL,
  status smallint NOT NULL,
  respuesta jsonb NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, clave)
);

CREATE INDEX IF NOT EXISTS idempotencia_expira ON {{schema}}.idempotencia (expira_en);

ALTER TABLE {{schema}}.idempotencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.idempotencia FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS idempotencia_tenant ON {{schema}}.idempotencia;
CREATE POLICY idempotencia_tenant ON {{schema}}.idempotencia
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

GRANT SELECT, INSERT, DELETE ON {{schema}}.idempotencia TO app_user;
REVOKE ALL ON {{schema}}.idempotencia FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- validaciones_registro_usuario: historial append-only de las validaciones
-- del registro hechas por la institución; el estado vigente mínimo queda en
-- control plane (public.usuario_institucion, §5.2). Sin UPDATE ni DELETE para
-- app_user y sin borrado lógico.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.validaciones_registro_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL
    CONSTRAINT validaciones_registro_usuario_tenant_fijo_chk
      CHECK (tenant_id = '{{tenant_id}}'::uuid),
  user_id uuid NOT NULL,
  resultado text NOT NULL CHECK (resultado IN ('validado', 'rechazado')),
  validado_por uuid NOT NULL,
  validado_por_rol text NOT NULL REFERENCES public.roles (codigo),
  motivo text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, user_id)
    REFERENCES public.usuario_institucion (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS validaciones_registro_usuario_idx
  ON {{schema}}.validaciones_registro_usuario (tenant_id, user_id, creado_en desc);

ALTER TABLE {{schema}}.validaciones_registro_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.validaciones_registro_usuario FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS validaciones_registro_tenant ON {{schema}}.validaciones_registro_usuario;
CREATE POLICY validaciones_registro_tenant ON {{schema}}.validaciones_registro_usuario
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Insertan quienes validan el registro (secretaria o administrador de la
-- institución) o el contexto sistema del seed/importador.
DROP POLICY IF EXISTS validaciones_registro_insert_roles ON {{schema}}.validaciones_registro_usuario;
CREATE POLICY validaciones_registro_insert_roles ON {{schema}}.validaciones_registro_usuario AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

GRANT SELECT, INSERT ON {{schema}}.validaciones_registro_usuario TO app_user;
REVOKE UPDATE, DELETE, TRUNCATE ON {{schema}}.validaciones_registro_usuario FROM app_user;
REVOKE ALL ON {{schema}}.validaciones_registro_usuario FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Blindaje final del pack: nada queda abierto por PUBLIC ni por los roles de
-- PostgREST, por si otro pack agrega objetos antes de re-aplicar este.
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA {{schema}} FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA {{schema}} FROM PUBLIC, anon, authenticated;
