-- Control plane global: usuarios, pertenencia, roles y permisos (ADR 0020 +
-- ADR 0015). Consolida el estado final de la línea legacy en instalación nueva.
--
-- Roles finales: presidencia, secretaria, tesoreria, administrador_institucion,
-- profesional y paciente (de tenant); administrador_plataforma (de plataforma).
-- El rol comision se eliminó el 2026-12-09 por decisión del responsable.
--
-- Decisión expresa de ADR 0020 §4/§5.2: usuario_institucion y las asignaciones
-- de roles quedan en public como índice global de acceso/autorización; el
-- historial de validaciones (validaciones_registro_usuario) va al schema tenant.
--
-- Postgres 16/18, PGlite y Neon.

-- ---------------------------------------------------------------------------
-- Catálogos globales de autorización.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.roles (
  codigo text PRIMARY KEY CHECK (codigo ~ '^[a-z_]+$'),
  nombre text NOT NULL,
  ambito text NOT NULL CHECK (ambito IN ('tenant', 'plataforma')),
  nivel smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.roles (codigo, nombre, ambito, nivel) VALUES
  ('presidencia', 'Presidencia', 'tenant', 100),
  ('administrador_institucion', 'Administrador de la institución', 'tenant', 90),
  ('secretaria', 'Secretaría', 'tenant', 80),
  ('tesoreria', 'Tesorería', 'tenant', 70),
  ('profesional', 'Profesional', 'tenant', 20),
  ('paciente', 'Paciente', 'tenant', 10),
  ('administrador_plataforma', 'Administrador de plataforma', 'plataforma', 1000)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.permisos (
  codigo text PRIMARY KEY CHECK (codigo ~ '^[a-z_]+\.[a-z_]+$'),
  etapa smallint NOT NULL CHECK (etapa BETWEEN 0 AND 6),
  descripcion text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rol_permiso (
  rol text NOT NULL REFERENCES public.roles (codigo),
  permiso text NOT NULL REFERENCES public.permisos (codigo),
  alcance text NOT NULL CHECK (alcance IN ('si', 'propio', 'a_definir')),
  PRIMARY KEY (rol, permiso)
);

COMMENT ON TABLE public.rol_permiso IS
  'Sin fila = No. a_definir = denegar hasta cerrar la pregunta. Se sincroniza desde src/modules/permisos/matriz.ts.';

-- ---------------------------------------------------------------------------
-- Identidad global.
-- ---------------------------------------------------------------------------

-- Usuarios (global, sin tenant). Sin contraseñas: la autenticación es externa.
CREATE TABLE IF NOT EXISTS public.usuarios (
  id uuid PRIMARY KEY,
  auth_proveedor text NOT NULL CHECK (auth_proveedor IN ('dev', 'supabase')),
  email text,
  nombre_visible text NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'activo', 'suspendido')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.usuarios.id IS 'Coincide con el sub del proveedor de autenticación.';
COMMENT ON COLUMN public.usuarios.email IS 'Dato personal opcional. Solo lo ven los roles autorizados.';
COMMENT ON COLUMN public.usuarios.estado IS 'pendiente hasta que la institución valida el registro; la validación lo pasa a activo.';

-- Pertenencia del usuario a la institución, con el estado de validación vigente
-- (lo mínimo para resolver acceso/ruteo; el historial queda en el tenant).
CREATE TABLE IF NOT EXISTS public.usuario_institucion (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid NOT NULL REFERENCES public.usuarios (id),
  estado_validacion text NOT NULL DEFAULT 'pendiente'
    CHECK (estado_validacion IN ('pendiente', 'validado', 'rechazado')),
  validado_por uuid,
  validado_en timestamptz,
  designado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS usuario_institucion_user_idx ON public.usuario_institucion (user_id);
CREATE INDEX IF NOT EXISTS usuario_institucion_tenant_estado_idx
  ON public.usuario_institucion (tenant_id, estado_validacion);

-- Asignación de roles por tenant: rol con FK al catálogo, pertenencia exigida
-- por FK compuesta y trazabilidad de quién lo otorgó.
CREATE TABLE IF NOT EXISTS public.membresias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid NOT NULL,
  rol text NOT NULL CHECK (rol IN (
    'presidencia',
    'secretaria',
    'tesoreria',
    'administrador_institucion',
    'profesional',
    'paciente'
  )),
  otorgado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT membresias_rol_fk
    FOREIGN KEY (rol) REFERENCES public.roles (codigo),
  CONSTRAINT membresias_usuario_institucion_fk
    FOREIGN KEY (tenant_id, user_id)
    REFERENCES public.usuario_institucion (tenant_id, user_id)
);

COMMENT ON COLUMN public.membresias.user_id IS
  'Coincide con public.usuarios.id (sub del proveedor). La pertenencia al tenant la exige la FK compuesta a usuario_institucion.';

CREATE INDEX IF NOT EXISTS membresias_tenant_id_idx ON public.membresias (tenant_id);
CREATE INDEX IF NOT EXISTS membresias_user_id_idx ON public.membresias (user_id);
CREATE INDEX IF NOT EXISTS membresias_otorgado_por_idx ON public.membresias (otorgado_por);

-- Roles de plataforma (global, sin tenant). Lectura solo por función.
CREATE TABLE IF NOT EXISTS public.roles_plataforma (
  user_id uuid NOT NULL REFERENCES public.usuarios (id),
  rol text NOT NULL REFERENCES public.roles (codigo),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, rol)
);

-- ---------------------------------------------------------------------------
-- Borrado lógico del control plane (agrega columnas + política *_vigentes y
-- revoca el DELETE físico de app_user en cada tabla).
-- ---------------------------------------------------------------------------

SELECT app.habilitar_borrado_logico('public.roles');
SELECT app.habilitar_borrado_logico('public.permisos');
SELECT app.habilitar_borrado_logico('public.rol_permiso');
SELECT app.habilitar_borrado_logico('public.usuarios');
SELECT app.habilitar_borrado_logico('public.usuario_institucion');
SELECT app.habilitar_borrado_logico('public.membresias');
SELECT app.habilitar_borrado_logico('public.roles_plataforma');

-- Única de vigencia: un rol borrado lógicamente no bloquea reasignarlo.
CREATE UNIQUE INDEX IF NOT EXISTS membresias_rol_vigente
  ON public.membresias (tenant_id, user_id, rol)
  WHERE eliminado_en IS NULL;

DROP TRIGGER IF EXISTS usuarios_set_updated_at ON public.usuarios;
CREATE TRIGGER usuarios_set_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

DROP TRIGGER IF EXISTS usuario_institucion_set_updated_at ON public.usuario_institucion;
CREATE TRIGGER usuario_institucion_set_updated_at
  BEFORE UPDATE ON public.usuario_institucion
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS. El rol de contexto 'sistema' (runSistema del seed/importador) escribe y
-- lee todo; nunca sale de membresías (RN-0.9).
-- ---------------------------------------------------------------------------

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.permisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permisos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rol_permiso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rol_permiso FORCE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios FORCE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_institucion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_institucion FORCE ROW LEVEL SECURITY;
ALTER TABLE public.membresias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membresias FORCE ROW LEVEL SECURITY;
ALTER TABLE public.roles_plataforma ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles_plataforma FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roles_select ON public.roles;
CREATE POLICY roles_select ON public.roles
  FOR SELECT TO app_user
  USING (true);

DROP POLICY IF EXISTS permisos_select ON public.permisos;
CREATE POLICY permisos_select ON public.permisos
  FOR SELECT TO app_user
  USING (true);

DROP POLICY IF EXISTS rol_permiso_select ON public.rol_permiso;
CREATE POLICY rol_permiso_select ON public.rol_permiso
  FOR SELECT TO app_user
  USING (true);

-- usuarios: la propia fila, o las de usuarios con usuario_institucion en el
-- tenant actual cuando el actor valida o administra (secretaria,
-- administrador_institucion, presidencia).
DROP POLICY IF EXISTS usuarios_select ON public.usuarios;
CREATE POLICY usuarios_select ON public.usuarios
  FOR SELECT TO app_user
  USING (
    id = (SELECT app.current_user_id())
    OR (
      (
        (SELECT app.tiene_rol('secretaria'))
        OR (SELECT app.tiene_rol('administrador_institucion'))
        OR (SELECT app.tiene_rol('presidencia'))
      )
      AND EXISTS (
        SELECT 1 FROM public.usuario_institucion ui
        WHERE ui.user_id = usuarios.id
          AND ui.tenant_id = (SELECT app.current_tenant_id())
      )
    )
  );

DROP POLICY IF EXISTS usuarios_update_pertenencia ON public.usuarios;
CREATE POLICY usuarios_update_pertenencia ON public.usuarios
  FOR UPDATE TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM public.usuario_institucion ui
      WHERE ui.user_id = usuarios.id
        AND ui.tenant_id = (SELECT app.current_tenant_id())
    )
  );

DROP POLICY IF EXISTS usuarios_update_roles ON public.usuarios;
CREATE POLICY usuarios_update_roles ON public.usuarios AS RESTRICTIVE
  FOR UPDATE TO app_user
  USING (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  )
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

DROP POLICY IF EXISTS usuario_institucion_tenant ON public.usuario_institucion;
CREATE POLICY usuario_institucion_tenant ON public.usuario_institucion
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Escritura solo para quien valida (o el sistema, para el seed).
-- El alta de registro la hace app.registrar_usuario (SECURITY DEFINER).
DROP POLICY IF EXISTS usuario_institucion_insert_roles ON public.usuario_institucion;
CREATE POLICY usuario_institucion_insert_roles ON public.usuario_institucion AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

DROP POLICY IF EXISTS usuario_institucion_update_roles ON public.usuario_institucion;
CREATE POLICY usuario_institucion_update_roles ON public.usuario_institucion AS RESTRICTIVE
  FOR UPDATE TO app_user
  USING (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  )
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

-- Funciones SECURITY DEFINER del control plane: corren como el owner de la
-- función (rol de migración). Bajo FORCE RLS ese rol también necesita política
-- en entornos donde no es superuser ni BYPASSRLS (Postgres 16/18 genérico):
-- `current_user` dentro de una función definer es su owner, así que el check
-- `current_user <> 'app_user'` habilita al definer sin cambiar el acceso de
-- app_user (para él estas políticas no aportan: siguen mandando el filtro de
-- tenant y las RESTRICTIVE de roles). El privilegio de tabla acota al resto.
DROP POLICY IF EXISTS usuarios_select_definidor ON public.usuarios;
CREATE POLICY usuarios_select_definidor ON public.usuarios
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

DROP POLICY IF EXISTS usuarios_insert_definidor ON public.usuarios;
CREATE POLICY usuarios_insert_definidor ON public.usuarios
  FOR INSERT TO PUBLIC
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS usuario_institucion_select_definidor ON public.usuario_institucion;
CREATE POLICY usuario_institucion_select_definidor ON public.usuario_institucion
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

DROP POLICY IF EXISTS usuario_institucion_insert_definidor ON public.usuario_institucion;
CREATE POLICY usuario_institucion_insert_definidor ON public.usuario_institucion
  FOR INSERT TO PUBLIC
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS membresias_isolation ON public.membresias;
CREATE POLICY membresias_isolation ON public.membresias
  FOR SELECT TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()));

-- Lectura por app.membresias_de_usuario (SECURITY DEFINER): habilita al owner
-- de la función sin abrir nada a app_user (mismo patrón que arriba).
DROP POLICY IF EXISTS membresias_select_definidor ON public.membresias;
CREATE POLICY membresias_select_definidor ON public.membresias
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

-- Escritura de membresías: asignan administrador_institucion y presidencia;
-- sistema para el seed.
DROP POLICY IF EXISTS membresias_insert_tenant ON public.membresias;
CREATE POLICY membresias_insert_tenant ON public.membresias
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS membresias_update_tenant ON public.membresias;
CREATE POLICY membresias_update_tenant ON public.membresias
  FOR UPDATE TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS membresias_insert_roles ON public.membresias;
CREATE POLICY membresias_insert_roles ON public.membresias AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('sistema'))
  );

DROP POLICY IF EXISTS membresias_update_roles ON public.membresias;
CREATE POLICY membresias_update_roles ON public.membresias AS RESTRICTIVE
  FOR UPDATE TO app_user
  USING (
    (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('sistema'))
  )
  WITH CHECK (
    (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('sistema'))
  );

-- roles_plataforma: sin GRANT a propósito. Solo se consulta por
-- app.es_administrador_plataforma (SECURITY DEFINER); la política habilita la
-- lectura del owner de la función bajo FORCE RLS sin abrir acceso a app_user.
DROP POLICY IF EXISTS roles_plataforma_select_definidor ON public.roles_plataforma;
CREATE POLICY roles_plataforma_select_definidor ON public.roles_plataforma
  FOR SELECT TO PUBLIC
  USING (current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- Grants del control plane. INSERT de usuarios solo por app.registrar_usuario.
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.roles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.permisos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.rol_permiso FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.usuarios FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.usuario_institucion FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.membresias FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.roles_plataforma FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.roles TO app_user;
GRANT SELECT ON public.permisos TO app_user;
GRANT SELECT ON public.rol_permiso TO app_user;
GRANT SELECT, UPDATE ON public.usuarios TO app_user;
GRANT SELECT, INSERT, UPDATE ON public.usuario_institucion TO app_user;
GRANT SELECT, INSERT, UPDATE ON public.membresias TO app_user;

-- ---------------------------------------------------------------------------
-- Funciones globales del control plane. SECURITY DEFINER a propósito para
-- resolver identidad/ruteo sin abrir escritura directa a app_user.
-- ---------------------------------------------------------------------------

-- Alta de usuario y registro pendiente en el tenant, sin abrir INSERT a
-- app_user.
CREATE OR REPLACE FUNCTION app.registrar_usuario(
  p_user_id uuid,
  p_auth_proveedor text,
  p_email text,
  p_nombre_visible text,
  p_tenant_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_insertada boolean;
BEGIN
  INSERT INTO public.usuarios (id, auth_proveedor, email, nombre_visible)
  VALUES (p_user_id, p_auth_proveedor, p_email, p_nombre_visible)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.usuario_institucion (tenant_id, user_id)
  VALUES (p_tenant_id, p_user_id)
  ON CONFLICT (tenant_id, user_id) DO NOTHING
  RETURNING true INTO v_insertada;

  RETURN coalesce(v_insertada, false);
END;
$$;

REVOKE ALL ON FUNCTION app.registrar_usuario(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.registrar_usuario(uuid, text, text, text, uuid) TO app_user;

-- Membresías efectivas: solo usuarios activos, validados en la institución y
-- sin borrado lógico. ADR 0020: ya no une profesionales (tabla tenant); en su
-- lugar devuelve schema_nombre para fijar el contexto transaccional.
DROP FUNCTION IF EXISTS app.membresias_de_usuario(uuid);
CREATE FUNCTION app.membresias_de_usuario(p_user_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  tenant_slug text,
  tenant_nombre text,
  schema_nombre text,
  rol text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.tenant_id, t.slug, t.nombre, t.schema_nombre, m.rol
  FROM public.membresias m
  JOIN public.tenants t ON t.id = m.tenant_id
  JOIN public.usuario_institucion ui
    ON ui.tenant_id = m.tenant_id AND ui.user_id = m.user_id
  JOIN public.usuarios u ON u.id = m.user_id
  WHERE m.user_id = p_user_id
    AND ui.estado_validacion = 'validado'
    AND u.estado = 'activo'
    AND m.eliminado_en IS NULL
    AND ui.eliminado_en IS NULL
    AND u.eliminado_en IS NULL
    AND t.eliminado_en IS NULL
    AND t.estado_provisionamiento = 'activo'
$$;

REVOKE ALL ON FUNCTION app.membresias_de_usuario(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.membresias_de_usuario(uuid) TO app_user;

CREATE OR REPLACE FUNCTION app.es_administrador_plataforma(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.roles_plataforma rp
    WHERE rp.user_id = p_user_id
      AND rp.rol = 'administrador_plataforma'
      AND rp.eliminado_en IS NULL
  )
$$;

REVOKE ALL ON FUNCTION app.es_administrador_plataforma(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.es_administrador_plataforma(uuid) TO app_user;

-- Resolución pública del tenant por slug: devuelve lo mínimo para abrir el
-- contexto (schema) solo cuando está activo. 'provisionando',
-- 'error_provisionamiento' y 'suspendido' devuelven cero filas y bloquean
-- resolución/login sin distinguir el motivo.
DROP FUNCTION IF EXISTS app.tenant_por_slug(text);
CREATE FUNCTION app.tenant_por_slug(p_slug text)
RETURNS TABLE (
  tenant_id uuid,
  slug text,
  nombre text,
  schema_nombre text,
  estado_provisionamiento text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id, t.slug, t.nombre, t.schema_nombre, t.estado_provisionamiento
  FROM public.tenants t
  WHERE t.slug = p_slug
    AND t.eliminado_en IS NULL
    AND t.estado_provisionamiento = 'activo'
$$;

REVOKE ALL ON FUNCTION app.tenant_por_slug(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.tenant_por_slug(text) TO app_user;

-- Compatibilidad con el consumidor actual: mismo filtro de vigentes, solo id.
CREATE OR REPLACE FUNCTION app.tenant_id_por_slug(p_slug text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id
  FROM public.tenants
  WHERE slug = p_slug
    AND eliminado_en IS NULL
    AND estado_provisionamiento = 'activo'
$$;

REVOKE ALL ON FUNCTION app.tenant_id_por_slug(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.tenant_id_por_slug(text) TO app_user;
