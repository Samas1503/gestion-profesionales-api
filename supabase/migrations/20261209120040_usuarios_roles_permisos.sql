-- Usuarios, roles y permisos (WI-U).
-- Roles finales: presidencia, secretaria, tesoreria, administrador_institucion,
-- profesional y paciente (de tenant); administrador_plataforma (de plataforma).
-- El rol comision se eliminó el 2026-12-09 por decisión del responsable.
-- Depende de app.habilitar_borrado_logico (20261209120020_borrado_logico.sql)
-- y de las columnas de borrado lógico que esa migración agrega a las tablas existentes.

-- Catálogo de roles (global, sin tenant).
CREATE TABLE public.roles (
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
  ('administrador_plataforma', 'Administrador de plataforma', 'plataforma', 1000);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;

CREATE POLICY roles_select ON public.roles
  FOR SELECT TO app_user
  USING (true);

GRANT SELECT ON public.roles TO app_user;
REVOKE ALL ON public.roles FROM PUBLIC, anon, authenticated;

-- Usuarios (global, sin tenant). Sin contraseñas: la autenticación es externa.
CREATE TABLE public.usuarios (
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

CREATE TRIGGER usuarios_set_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios FORCE ROW LEVEL SECURITY;

-- Lectura: la propia fila, o las de usuarios con usuario_institucion en el tenant
-- actual cuando el actor valida o administra (secretaria, administrador_institucion, presidencia).



-- INSERT solo por app.registrar_usuario (SECURITY DEFINER). Sin DELETE.
GRANT SELECT, UPDATE ON public.usuarios TO app_user;
REVOKE ALL ON public.usuarios FROM PUBLIC, anon, authenticated;

-- Pertenencia del usuario a la institución, con validación del registro.
CREATE TABLE public.usuario_institucion (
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

CREATE INDEX usuario_institucion_user_idx ON public.usuario_institucion (user_id);
CREATE INDEX usuario_institucion_tenant_estado_idx
  ON public.usuario_institucion (tenant_id, estado_validacion);

CREATE TRIGGER usuario_institucion_set_updated_at
  BEFORE UPDATE ON public.usuario_institucion
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE public.usuario_institucion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_institucion FORCE ROW LEVEL SECURITY;

CREATE POLICY usuario_institucion_tenant ON public.usuario_institucion
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Escritura solo para quien valida (o el sistema, para el seed).
-- El alta de registro la hace app.registrar_usuario (SECURITY DEFINER).
CREATE POLICY usuario_institucion_insert_roles ON public.usuario_institucion AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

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

GRANT SELECT, INSERT, UPDATE ON public.usuario_institucion TO app_user;
REVOKE ALL ON public.usuario_institucion FROM PUBLIC, anon, authenticated;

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

CREATE POLICY usuarios_update_pertenencia ON public.usuarios
  FOR UPDATE TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM public.usuario_institucion ui
      WHERE ui.user_id = usuarios.id
        AND ui.tenant_id = (SELECT app.current_tenant_id())
    )
  );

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

-- Roles de plataforma (global, sin tenant). Lectura solo por función.
CREATE TABLE public.roles_plataforma (
  user_id uuid NOT NULL REFERENCES public.usuarios (id),
  rol text NOT NULL REFERENCES public.roles (codigo),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, rol)
);

ALTER TABLE public.roles_plataforma ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles_plataforma FORCE ROW LEVEL SECURITY;

-- Sin políticas ni GRANT: solo se consulta por app.es_administrador_plataforma.
REVOKE ALL ON public.roles_plataforma FROM PUBLIC, anon, authenticated;

-- Permisos y matriz rol × permiso (catálogos globales; los vuelca sincronizarPermisos).
CREATE TABLE public.permisos (
  codigo text PRIMARY KEY CHECK (codigo ~ '^[a-z_]+\.[a-z_]+$'),
  etapa smallint NOT NULL CHECK (etapa BETWEEN 0 AND 6),
  descripcion text NOT NULL
);

CREATE TABLE public.rol_permiso (
  rol text NOT NULL REFERENCES public.roles (codigo),
  permiso text NOT NULL REFERENCES public.permisos (codigo),
  alcance text NOT NULL CHECK (alcance IN ('si', 'propio', 'a_definir')),
  PRIMARY KEY (rol, permiso)
);

COMMENT ON TABLE public.rol_permiso IS
  'Sin fila = No. a_definir = denegar hasta cerrar la pregunta. Se sincroniza desde src/modules/permisos/matriz.ts.';

ALTER TABLE public.permisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permisos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rol_permiso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rol_permiso FORCE ROW LEVEL SECURITY;

CREATE POLICY permisos_select ON public.permisos
  FOR SELECT TO app_user
  USING (true);

CREATE POLICY rol_permiso_select ON public.rol_permiso
  FOR SELECT TO app_user
  USING (true);

GRANT SELECT ON public.permisos TO app_user;
GRANT SELECT ON public.rol_permiso TO app_user;
REVOKE ALL ON public.permisos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.rol_permiso FROM PUBLIC, anon, authenticated;

-- Historial append-only de validaciones del registro. Sin UPDATE ni DELETE para app_user.
CREATE TABLE public.validaciones_registro_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  resultado text NOT NULL CHECK (resultado IN ('validado', 'rechazado')),
  validado_por uuid NOT NULL,
  validado_por_rol text NOT NULL REFERENCES public.roles (codigo),
  motivo text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, user_id)
    REFERENCES public.usuario_institucion (tenant_id, user_id)
);

CREATE INDEX validaciones_registro_usuario_idx
  ON public.validaciones_registro_usuario (tenant_id, user_id, creado_en desc);

ALTER TABLE public.validaciones_registro_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.validaciones_registro_usuario FORCE ROW LEVEL SECURITY;

CREATE POLICY validaciones_registro_tenant ON public.validaciones_registro_usuario
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY validaciones_registro_insert_roles ON public.validaciones_registro_usuario AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('secretaria'))
    OR (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('sistema'))
  );

GRANT SELECT, INSERT ON public.validaciones_registro_usuario TO app_user;
REVOKE UPDATE, DELETE ON public.validaciones_registro_usuario FROM app_user;
REVOKE ALL ON public.validaciones_registro_usuario FROM PUBLIC, anon, authenticated;

-- membresias pasa a ser usuario_rol por tenant: rol con FK al catálogo,
-- pertenencia exigida por FK compuesta y trazabilidad de quién lo otorgó.
ALTER TABLE public.membresias ADD COLUMN otorgado_por uuid;
ALTER TABLE public.membresias ADD CONSTRAINT membresias_rol_fk
  FOREIGN KEY (rol) REFERENCES public.roles (codigo);
ALTER TABLE public.membresias ADD CONSTRAINT membresias_usuario_institucion_fk
  FOREIGN KEY (tenant_id, user_id)
  REFERENCES public.usuario_institucion (tenant_id, user_id);

CREATE INDEX membresias_otorgado_por_idx ON public.membresias (otorgado_por);

-- Escritura de membresías: asignan administrador_institucion y presidencia; sistema para el seed.
CREATE POLICY membresias_insert_tenant ON public.membresias
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY membresias_update_tenant ON public.membresias
  FOR UPDATE TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY membresias_insert_roles ON public.membresias AS RESTRICTIVE
  FOR INSERT TO app_user
  WITH CHECK (
    (SELECT app.tiene_rol('administrador_institucion'))
    OR (SELECT app.tiene_rol('presidencia'))
    OR (SELECT app.tiene_rol('sistema'))
  );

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

GRANT INSERT, UPDATE ON public.membresias TO app_user;

-- Vínculo usuario ↔ paciente.
ALTER TABLE public.pacientes ADD COLUMN user_id uuid;

COMMENT ON COLUMN public.pacientes.user_id IS
  'Cuenta del paciente, si tiene. Sin FK a auth para poder correr en Postgres local.';

-- Borrado lógico en las tablas nuevas (helper de 20261209120020_borrado_logico.sql).
-- validaciones_registro_usuario es append-only: no lleva borrado lógico.
SELECT app.habilitar_borrado_logico('public.usuarios');
SELECT app.habilitar_borrado_logico('public.usuario_institucion');
SELECT app.habilitar_borrado_logico('public.roles');
SELECT app.habilitar_borrado_logico('public.roles_plataforma');
SELECT app.habilitar_borrado_logico('public.permisos');
SELECT app.habilitar_borrado_logico('public.rol_permiso');

-- Alta de usuario y registro pendiente en el tenant, sin abrir INSERT a app_user.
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

-- Membresías efectivas: solo usuarios activos, validados en la institución y sin borrado lógico.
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
  JOIN public.usuario_institucion ui
    ON ui.tenant_id = m.tenant_id AND ui.user_id = m.user_id
  JOIN public.usuarios u ON u.id = m.user_id
  LEFT JOIN public.profesionales p
    ON p.tenant_id = m.tenant_id AND p.user_id = m.user_id
  WHERE m.user_id = p_user_id
    AND ui.estado_validacion = 'validado'
    AND u.estado = 'activo'
    AND m.eliminado_en IS NULL
    AND ui.eliminado_en IS NULL
    AND u.eliminado_en IS NULL
    AND t.eliminado_en IS NULL
    AND (p.id IS NULL OR p.eliminado_en IS NULL)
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
