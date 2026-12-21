CREATE OR REPLACE FUNCTION app.current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT nullif(current_setting('app.current_user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.current_roles()
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN nullif(current_setting('app.current_roles', true), '') IS NULL THEN '{}'::text[]
    ELSE string_to_array(current_setting('app.current_roles', true), ',')
  END
$$;

CREATE OR REPLACE FUNCTION app.tiene_rol(p_rol text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT p_rol = ANY(app.current_roles())
$$;

REVOKE ALL ON FUNCTION app.current_user_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_roles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.tiene_rol(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.current_user_id() TO app_user;
GRANT EXECUTE ON FUNCTION app.current_roles() TO app_user;
GRANT EXECUTE ON FUNCTION app.tiene_rol(text) TO app_user;

CREATE OR REPLACE FUNCTION app.membresias_de_usuario(p_user_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_slug text,
  tenant_nombre text,
  rol text,
  profesional_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.tenant_id, t.slug, t.nombre, m.rol, p.id
  FROM public.membresias m
  JOIN public.tenants t ON t.id = m.tenant_id
  LEFT JOIN public.profesionales p
    ON p.tenant_id = m.tenant_id AND p.user_id = m.user_id
  WHERE m.user_id = p_user_id
$$;

REVOKE ALL ON FUNCTION app.membresias_de_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.membresias_de_usuario(uuid) TO app_user;

CREATE TABLE public.auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  actor_user_id uuid,
  actor_roles text[] NOT NULL DEFAULT '{}',
  accion text NOT NULL CHECK (accion ~ '^[a-z_]+\.[a-z_]+$'),
  recurso_tipo text NOT NULL,
  recurso_id uuid,
  request_id uuid,
  detalle jsonb NOT NULL DEFAULT '{}',
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auditoria_ocurrido ON public.auditoria (tenant_id, ocurrido_en desc);
CREATE INDEX auditoria_recurso ON public.auditoria (tenant_id, recurso_tipo, recurso_id);

ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria FORCE ROW LEVEL SECURITY;

CREATE POLICY auditoria_insert_tenant ON public.auditoria
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY auditoria_select_presidencia ON public.auditoria
  FOR SELECT TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND (SELECT app.tiene_rol('presidencia'))
  );

GRANT SELECT, INSERT ON public.auditoria TO app_user;

CREATE TABLE public.idempotencia (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  clave uuid NOT NULL,
  ruta text NOT NULL,
  hash_cuerpo text NOT NULL,
  status smallint NOT NULL,
  respuesta jsonb NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, clave)
);

CREATE INDEX idempotencia_expira ON public.idempotencia (expira_en);

ALTER TABLE public.idempotencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotencia FORCE ROW LEVEL SECURITY;

CREATE POLICY idempotencia_tenant ON public.idempotencia
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

GRANT SELECT, INSERT, DELETE ON public.idempotencia TO app_user;
REVOKE ALL ON public.auditoria FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.idempotencia FROM PUBLIC, anon, authenticated;
