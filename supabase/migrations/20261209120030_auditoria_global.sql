-- Auditoría global (WI-T, decisión del responsable del 2026-12-09).
-- Extiende public.auditoria, sin tabla nueva:
--  - tenant_id admite null para eventos sin tenant (token inválido, ruta
--    inexistente, verificación pública).
--  - Dos orígenes: 'solicitud' (una fila por request HTTP) y 'dominio'
--    (una fila por escritura de negocio, en la misma transacción).
--  - La escritura es solo por app.registrar_auditoria (SECURITY DEFINER):
--    app_user no inserta, actualiza ni borra filas directamente.
--  - Cadena de hash por tenant: hash = sha256(hash_anterior || fila canónica).

ALTER TABLE public.auditoria ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE public.auditoria
  ADD COLUMN origen text NOT NULL DEFAULT 'dominio' CHECK (origen IN ('solicitud', 'dominio')),
  ADD COLUMN metodo text,
  ADD COLUMN ruta text,
  ADD COLUMN status smallint,
  ADD COLUMN resultado text CHECK (resultado IN ('exito', 'denegado', 'fallido', 'error')),
  ADD COLUMN ip inet,
  ADD COLUMN user_agent text CHECK (char_length(user_agent) <= 300),
  ADD COLUMN diff jsonb,
  ADD COLUMN hash_anterior text,
  ADD COLUMN hash text;

COMMENT ON COLUMN public.auditoria.ruta IS
  'Plantilla de la ruta de Express (por ejemplo /v1/verificacion/:token), nunca la URL cruda: no se registran tokens ni query.';
COMMENT ON COLUMN public.auditoria.diff IS
  'Cambios de la escritura de dominio. Solo valores de la lista blanca por recurso; el resto figura como «enmascarado».';
COMMENT ON COLUMN public.auditoria.detalle IS
  'Metadatos no sensibles del evento. Nunca datos personales, tokens ni cuerpos.';

-- La tabla es append-only para app_user: sin UPDATE ni DELETE, y sin INSERT
-- directo (la escritura pasa por la función SECURITY DEFINER).
REVOKE UPDATE, DELETE ON public.auditoria FROM app_user;
REVOKE UPDATE, DELETE ON public.auditoria FROM PUBLIC;
REVOKE INSERT ON public.auditoria FROM app_user;
DROP POLICY auditoria_insert_tenant ON public.auditoria;

-- Lectura: presidencia y administrador_institucion (permiso auditoria.leer).
DROP POLICY auditoria_select_presidencia ON public.auditoria;
CREATE POLICY auditoria_select_lectura ON public.auditoria
  FOR SELECT TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND (
      (SELECT app.tiene_rol('presidencia'))
      OR (SELECT app.tiene_rol('administrador_institucion'))
    )
  );

CREATE INDEX auditoria_tenant_ocurrido ON public.auditoria (tenant_id, ocurrido_en desc);
CREATE INDEX auditoria_actor ON public.auditoria (tenant_id, actor_user_id, ocurrido_en desc);
CREATE INDEX auditoria_accion ON public.auditoria (tenant_id, accion);
CREATE INDEX auditoria_ip ON public.auditoria (ip);


-- pgcrypto vive en public en Postgres local y en extensions en Supabase:
-- el helper se genera con el schema resuelto en tiempo de migración, porque
-- las funciones SECURITY DEFINER llevan search_path vacío.
DO $$
DECLARE
  v_schema text;
BEGIN
  SELECT n.nspname INTO v_schema
    FROM pg_proc pr JOIN pg_namespace n ON n.oid = pr.pronamespace
    WHERE pr.proname = 'digest'
    LIMIT 1;
  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'pgcrypto no está instalado: falta la función digest';
  END IF;
  EXECUTE format(
    $c$
    CREATE OR REPLACE FUNCTION app.sha256_seguro(p text)
    RETURNS text
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = ''
    AS $f$
      SELECT encode(%I.digest(coalesce(p, ''), 'sha256'), 'hex')
    $f$;
    $c$,
    v_schema
  );
END;
$$;

REVOKE ALL ON FUNCTION app.sha256_seguro(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.sha256_seguro(text) TO app_user;

-- Única vía de escritura. Toma tenant, actor y roles de los settings de la
-- transacción (nunca del parámetro). La cadena de hash se activa con el flag
-- cadena_hash del parámetro (el driver PGlite fija settings con set_config,
-- así que el flag viaja en el jsonb y lo decide la aplicación según
-- AUDITORIA_CADENA_HASH).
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
      FROM public.auditoria a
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

  INSERT INTO public.auditoria (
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
