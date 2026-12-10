-- Control plane global: auditoría de plataforma e índices opacos de ruteo
-- (ADR 0020 §10, actualiza parcialmente ADR 0013).
--
-- public.auditoria_plataforma registra solo eventos sin tenant, cross-tenant,
-- autenticación inicial, tenant inexistente y administración de plataforma.
-- Los eventos de negocio van a <tenant>.auditoria (línea tenant). La tabla no
-- se llama "auditoria" a propósito: evita el fallback accidental de consultas
-- legacy y deja claro el alcance de plataforma.
--
-- Append-only: sin UPDATE ni DELETE para app_user, y sin INSERT directo: la
-- única vía de escritura es app.registrar_auditoria (SECURITY DEFINER).
--
-- Postgres 16/18, PGlite y Neon.

CREATE TABLE IF NOT EXISTS public.auditoria_plataforma (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants (id),
  actor_user_id uuid,
  actor_roles text[] NOT NULL DEFAULT '{}',
  accion text NOT NULL CHECK (accion ~ '^[a-z_]+\.[a-z_]+$'),
  recurso_tipo text NOT NULL,
  recurso_id uuid,
  request_id uuid,
  detalle jsonb NOT NULL DEFAULT '{}',
  origen text NOT NULL DEFAULT 'dominio' CHECK (origen IN ('solicitud', 'dominio')),
  metodo text,
  ruta text,
  status smallint,
  resultado text CHECK (resultado IN ('exito', 'denegado', 'fallido', 'error')),
  ip inet,
  user_agent text CHECK (char_length(user_agent) <= 300),
  diff jsonb,
  hash_anterior text,
  hash text,
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.auditoria_plataforma IS
  'Auditoría de plataforma: eventos sin tenant, cross-tenant, autenticación inicial, tenant inexistente y administración de plataforma. Los eventos de negocio van a <tenant>.auditoria.';
COMMENT ON COLUMN public.auditoria_plataforma.tenant_id IS
  'Tenant asociado cuando el evento se resolvió a uno (incluidos cross-tenant); NULL en eventos sin tenant.';
COMMENT ON COLUMN public.auditoria_plataforma.ruta IS
  'Plantilla de la ruta (por ejemplo /v1/verificacion/:token), nunca la URL cruda: no se registran tokens ni query.';
COMMENT ON COLUMN public.auditoria_plataforma.diff IS
  'Cambios de la escritura de dominio. Solo valores de la lista blanca por recurso; el resto figura como «enmascarado».';
COMMENT ON COLUMN public.auditoria_plataforma.detalle IS
  'Metadatos no sensibles del evento. Nunca datos personales, tokens ni cuerpos.';

CREATE INDEX IF NOT EXISTS auditoria_plataforma_tenant_ocurrido
  ON public.auditoria_plataforma (tenant_id, ocurrido_en desc);
CREATE INDEX IF NOT EXISTS auditoria_plataforma_recurso
  ON public.auditoria_plataforma (tenant_id, recurso_tipo, recurso_id);
CREATE INDEX IF NOT EXISTS auditoria_plataforma_actor
  ON public.auditoria_plataforma (tenant_id, actor_user_id, ocurrido_en desc);
CREATE INDEX IF NOT EXISTS auditoria_plataforma_accion
  ON public.auditoria_plataforma (tenant_id, accion);
CREATE INDEX IF NOT EXISTS auditoria_plataforma_ip
  ON public.auditoria_plataforma (ip);
-- Los eventos de plataforma sin tenant son el caso frecuente de esta tabla.
CREATE INDEX IF NOT EXISTS auditoria_plataforma_sin_tenant_ocurrido
  ON public.auditoria_plataforma (ocurrido_en desc)
  WHERE tenant_id IS NULL;

ALTER TABLE public.auditoria_plataforma ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_plataforma FORCE ROW LEVEL SECURITY;

-- Lectura: solo administrador_plataforma (rol de plataforma, sin tenant).
DROP POLICY IF EXISTS auditoria_plataforma_select_admin ON public.auditoria_plataforma;
CREATE POLICY auditoria_plataforma_select_admin ON public.auditoria_plataforma
  FOR SELECT TO app_user
  USING (
    (SELECT app.es_administrador_plataforma((SELECT app.current_user_id())))
  );

-- app.registrar_auditoria (SECURITY DEFINER) inserta y además lee el hash
-- anterior de la cadena: ambas operaciones corren como el owner de la función.
-- Bajo FORCE RLS el owner necesita política en entornos donde no es superuser
-- ni BYPASSRLS; el check `current_user <> 'app_user'` habilita al definer sin
-- abrir nada a app_user (privilegio INSERT sigue sin existir para él, y la
-- lectura sigue pidiendo administrador_plataforma).
DROP POLICY IF EXISTS auditoria_plataforma_select_definidor ON public.auditoria_plataforma;
CREATE POLICY auditoria_plataforma_select_definidor ON public.auditoria_plataforma
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

DROP POLICY IF EXISTS auditoria_plataforma_insert_definidor ON public.auditoria_plataforma;
CREATE POLICY auditoria_plataforma_insert_definidor ON public.auditoria_plataforma
  FOR INSERT TO PUBLIC
  WITH CHECK (current_user <> 'app_user');

REVOKE ALL ON public.auditoria_plataforma FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.auditoria_plataforma TO app_user;
REVOKE INSERT, UPDATE, DELETE ON public.auditoria_plataforma FROM app_user;

-- Única vía de escritura. Toma tenant, actor y roles de los settings de la
-- transacción (nunca del parámetro). La cadena de hash se activa con el flag
-- cadena_hash del parámetro (el driver fija settings con set_config, así que
-- el flag viaja en el jsonb y lo decide la aplicación según
-- AUDITORIA_CADENA_HASH). Cadena separada por tenant: hash =
-- sha256(hash_anterior || fila canónica).
--
-- Nota ADR 0020: el repositorio llama registrar_auditoria sin calificar. En
-- una transacción de tenant (search_path = <tenant>,app,public) resuelve a la
-- función homónima del schema tenant; app.registrar_auditoria queda para los
-- eventos de plataforma o llamadas explícitas del control plane.
CREATE OR REPLACE FUNCTION app.registrar_auditoria(p jsonb)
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
      FROM public.auditoria_plataforma a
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

  INSERT INTO public.auditoria_plataforma (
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

REVOKE ALL ON FUNCTION app.registrar_auditoria(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.registrar_auditoria(jsonb) TO app_user;

-- ---------------------------------------------------------------------------
-- public.ruteo_credenciales: índice opaco hash(token) -> tenant_id para la
-- verificación pública del QR (/v1/verificacion/{token}), que no lleva tenant
-- en la ruta. La emisión de la credencial en el schema tenant escribe la
-- entrada acá dentro de la misma transacción; la revocación/borrado marca
-- revocado_en o elimina la fila. No guarda secretos: solo el hash sha256 del
-- token, tenant_id y el id opaco de la credencial. La PK también preserva la
-- unicidad global del token entre tenants.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.ruteo_credenciales (
  token_hash text PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  credencial_id uuid NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  revocado_en timestamptz
);

COMMENT ON TABLE public.ruteo_credenciales IS
  'Índice opaco de ruteo: sha256 del token de verificación -> tenant_id. Sin secretos ni payloads; la credencial y sus datos viven en el schema tenant.';
COMMENT ON COLUMN public.ruteo_credenciales.credencial_id IS
  'Id de la credencial dentro del schema tenant. Sin FK: el control plane no referencia tablas tenant.';
COMMENT ON COLUMN public.ruteo_credenciales.token_hash IS
  'sha256 hex del token opaco del QR. Nunca el token ni la matrícula.';

CREATE INDEX IF NOT EXISTS ruteo_credenciales_tenant_idx
  ON public.ruteo_credenciales (tenant_id);
CREATE INDEX IF NOT EXISTS ruteo_credenciales_credencial_idx
  ON public.ruteo_credenciales (credencial_id);
CREATE INDEX IF NOT EXISTS ruteo_credenciales_vigentes_idx
  ON public.ruteo_credenciales (tenant_id)
  WHERE revocado_en IS NULL;

ALTER TABLE public.ruteo_credenciales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruteo_credenciales FORCE ROW LEVEL SECURITY;

-- Lectura abierta para app_user: el lookup precede al contexto de tenant (es
-- justamente lo que lo resuelve) y la fila solo contiene datos opacos.
-- Escritura acotada al tenant del contexto transaccional: una transacción del
-- tenant A no puede sembrar ni revocar rutas del tenant B.
DROP POLICY IF EXISTS ruteo_credenciales_select ON public.ruteo_credenciales;
CREATE POLICY ruteo_credenciales_select ON public.ruteo_credenciales
  FOR SELECT TO app_user
  USING (true);

DROP POLICY IF EXISTS ruteo_credenciales_insert_tenant ON public.ruteo_credenciales;
CREATE POLICY ruteo_credenciales_insert_tenant ON public.ruteo_credenciales
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS ruteo_credenciales_update_tenant ON public.ruteo_credenciales;
CREATE POLICY ruteo_credenciales_update_tenant ON public.ruteo_credenciales
  FOR UPDATE TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS ruteo_credenciales_delete_tenant ON public.ruteo_credenciales;
CREATE POLICY ruteo_credenciales_delete_tenant ON public.ruteo_credenciales
  FOR DELETE TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()));

REVOKE ALL ON public.ruteo_credenciales FROM PUBLIC, anon, authenticated;
-- UPDATE solo sobre revocado_en: creado_en/tenant_id/credencial_id son
-- inmutables para app_user. DELETE queda para consumo/limpieza en la misma
-- transacción del tenant.
GRANT SELECT, INSERT, DELETE ON public.ruteo_credenciales TO app_user;
GRANT UPDATE (revocado_en) ON public.ruteo_credenciales TO app_user;
