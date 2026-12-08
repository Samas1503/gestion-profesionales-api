-- Fundación multi-tenant.
-- Aislamiento por tenant_id + RLS. El rol app_user no debe tener BYPASSRLS.
-- La API fija app.current_tenant_id por transacción, a partir del JWT ya validado.
-- No usar user_metadata para autorización.
-- Postgres 15 o superior (vistas security_invoker). Probado con Postgres 16.
-- Si más adelante se expone el schema por PostgREST, las políticas tienen que
-- salir de membresias + auth.uid(), no de un setting que el cliente pueda fijar.
-- service_role saltea RLS: no se usa en esta API ni en ningún cliente.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS app;
REVOKE ALL ON SCHEMA app FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO app_user;

CREATE OR REPLACE FUNCTION app.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.current_profesional_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_profesional_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app.current_tenant_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.current_profesional_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.set_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.current_tenant_id() TO app_user;
GRANT EXECUTE ON FUNCTION app.set_updated_at() TO app_user;
GRANT EXECUTE ON FUNCTION app.current_profesional_id() TO app_user;

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('colegio', 'servicio')),
  zona_horaria text NOT NULL,
  configuracion jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.tenants.configuracion IS
  'Preferencias no secretas del tenant. Los secretos van en el almacén de variables, no acá.';

CREATE TABLE public.membresias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid NOT NULL,
  rol text NOT NULL CHECK (rol IN (
    'presidencia',
    'secretaria',
    'tesoreria',
    'comision',
    'profesional',
    'paciente'
  )),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id, rol)
);

COMMENT ON COLUMN public.membresias.user_id IS
  'Coincide con auth.users.id cuando la base corre en Supabase. Sin FK para poder aplicar la migración en Postgres local.';

CREATE TABLE public.profesionales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  user_id uuid,
  nombre_completo text NOT NULL,
  matricula text NOT NULL,
  estado_habilitacion text NOT NULL DEFAULT 'pendiente'
    CHECK (estado_habilitacion IN ('habilitado', 'no_habilitado', 'pendiente')),
  datos jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, matricula)
);

COMMENT ON COLUMN public.profesionales.datos IS
  'Datos personales del legajo cuyo esquema todavía no está cerrado. No guardar secretos.';

COMMENT ON COLUMN public.profesionales.user_id IS
  'Cuenta del matriculado, si tiene. La misma persona puede no tener usuario.';

CREATE TABLE public.tipos_documento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  codigo text NOT NULL,
  nombre text NOT NULL,
  obligatorio boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, codigo)
);

CREATE TABLE public.documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  tipo_documento_id uuid NOT NULL,
  estado text NOT NULL CHECK (estado IN ('presentado', 'faltante')),
  anio smallint,
  storage_path text,
  presentado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, tipo_documento_id)
    REFERENCES public.tipos_documento (tenant_id, id)
);

CREATE TABLE public.credenciales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  token_verificacion text NOT NULL UNIQUE,
  emitida_en timestamptz NOT NULL DEFAULT now(),
  revocada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

COMMENT ON COLUMN public.credenciales.token_verificacion IS
  'Token opaco del QR. No usar la matrícula: se puede adivinar.';

CREATE TABLE public.pacientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  nombre_completo text,
  telefono text,
  foto_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, documento_tipo, documento_numero)
);

CREATE TABLE public.horarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_inicio < hora_fin),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

COMMENT ON COLUMN public.horarios.dia_semana IS '1 = lunes … 7 = domingo.';

CREATE TABLE public.bloqueos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  motivo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio < fin),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

CREATE TYPE public.estado_turno AS ENUM ('nuevo', 'reservado', 'confirmado', 'cancelado');

CREATE TABLE public.turnos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  paciente_id uuid NOT NULL,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  estado public.estado_turno NOT NULL DEFAULT 'nuevo',
  origen text NOT NULL DEFAULT 'web' CHECK (origen IN ('web', 'whatsapp', 'admin')),
  google_event_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (inicio < fin),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES public.pacientes (tenant_id, id)
);

COMMENT ON TABLE public.turnos IS
  'Libre no es un estado persistido: es un hueco del horario sin ocupación. La diferencia entre nuevo y reservado está abierta.';

CREATE TABLE public.ocupaciones_agenda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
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
    REFERENCES public.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES public.turnos (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, bloqueo_id)
    REFERENCES public.bloqueos (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT ocupaciones_sin_superposicion
    EXCLUDE USING gist (
      tenant_id WITH =,
      profesional_id WITH =,
      tstzrange(inicio, fin, '[)') WITH &&
    )
);

COMMENT ON TABLE public.ocupaciones_agenda IS
  'La unicidad del hueco vive acá. Un turno cancelado no deja fila. Ver docs/adr/0006-turnos-sin-superposicion.md.';

CREATE TABLE public.notificaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  turno_id uuid,
  canal text NOT NULL CHECK (canal IN ('whatsapp', 'email')),
  plantilla text NOT NULL,
  programada_para timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'enviada', 'fallida', 'cancelada')),
  intentos integer NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  ultimo_error text,
  enviada_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES public.turnos (tenant_id, id)
);

CREATE TABLE public.contenidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('autoridad', 'legislacion', 'curso', 'evento')),
  titulo text NOT NULL,
  cuerpo text,
  publicado boolean NOT NULL DEFAULT false,
  inicio timestamptz,
  fin timestamptz,
  abierto_otras_provincias boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.historias_clinicas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  paciente_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, paciente_id, profesional_id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES public.pacientes (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

COMMENT ON TABLE public.historias_clinicas IS
  'RLS provisoria: solo el profesional de la fila. Si la historia debe compartirse entre profesionales del tenant, esta política se revisa.';

CREATE TABLE public.entradas_historia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  historia_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  nota text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES public.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

CREATE TABLE public.fichas_graficas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  entrada_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  zona text NOT NULL,
  detalle text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, entrada_id)
    REFERENCES public.entradas_historia (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

COMMENT ON COLUMN public.fichas_graficas.zona IS
  'Código de la zona del pie. El catálogo anatómico no está definido.';

CREATE TABLE public.movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('ingreso', 'gasto')),
  concepto text NOT NULL,
  monto numeric(14, 2) NOT NULL CHECK (monto >= 0),
  fecha date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.movimientos IS
  'Libro append-only a nivel de privilegios de app_user (sin UPDATE ni DELETE). La forma de corregir un asiento está abierta.';

CREATE TABLE public.cuotas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  periodo text NOT NULL,
  estado text NOT NULL CHECK (estado IN ('pendiente', 'pagada')),
  monto numeric(14, 2) CHECK (monto IS NULL OR monto >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, profesional_id, periodo),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES public.profesionales (tenant_id, id)
);

COMMENT ON COLUMN public.cuotas.monto IS
  'Nulo hasta que el Colegio defina el valor. Este repositorio no fija aranceles.';
COMMENT ON COLUMN public.cuotas.periodo IS
  'Identificador del período. El formato (año, mes) no está cerrado.';

CREATE INDEX membresias_tenant_id_idx ON public.membresias (tenant_id);
CREATE INDEX membresias_user_id_idx ON public.membresias (user_id);
CREATE INDEX profesionales_tenant_id_idx ON public.profesionales (tenant_id);
CREATE INDEX profesionales_habilitados_idx
  ON public.profesionales (tenant_id)
  WHERE estado_habilitacion = 'habilitado';
CREATE INDEX tipos_documento_tenant_id_idx ON public.tipos_documento (tenant_id);
CREATE INDEX documentos_profesional_idx ON public.documentos (tenant_id, profesional_id);
CREATE INDEX documentos_tipo_idx ON public.documentos (tenant_id, tipo_documento_id);
CREATE INDEX credenciales_profesional_idx ON public.credenciales (tenant_id, profesional_id);
CREATE INDEX pacientes_tenant_id_idx ON public.pacientes (tenant_id);
CREATE INDEX horarios_profesional_idx ON public.horarios (tenant_id, profesional_id);
CREATE INDEX bloqueos_profesional_idx ON public.bloqueos (tenant_id, profesional_id);
CREATE INDEX turnos_profesional_inicio_idx ON public.turnos (tenant_id, profesional_id, inicio);
CREATE INDEX turnos_paciente_idx ON public.turnos (tenant_id, paciente_id);
CREATE INDEX ocupaciones_turno_idx ON public.ocupaciones_agenda (turno_id);
CREATE INDEX ocupaciones_bloqueo_idx ON public.ocupaciones_agenda (bloqueo_id);
CREATE INDEX notificaciones_turno_idx ON public.notificaciones (tenant_id, turno_id);
CREATE INDEX notificaciones_pendientes_idx
  ON public.notificaciones (programada_para)
  WHERE estado IN ('pendiente', 'fallida');
CREATE INDEX contenidos_publicados_idx
  ON public.contenidos (tenant_id, tipo)
  WHERE publicado = true;
CREATE INDEX historias_paciente_idx ON public.historias_clinicas (tenant_id, paciente_id);
CREATE INDEX entradas_historia_idx ON public.entradas_historia (tenant_id, historia_id);
CREATE INDEX fichas_entrada_idx ON public.fichas_graficas (tenant_id, entrada_id);
CREATE INDEX movimientos_tenant_fecha_idx ON public.movimientos (tenant_id, fecha);
CREATE INDEX cuotas_profesional_idx ON public.cuotas (tenant_id, profesional_id);

CREATE OR REPLACE FUNCTION app.ocupar_turno()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.estado <> 'cancelado' THEN
    INSERT INTO public.ocupaciones_agenda (
      tenant_id, profesional_id, inicio, fin, origen, turno_id
    ) VALUES (
      NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'turno', NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.sincronizar_ocupacion_turno()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.ocupaciones_agenda
  WHERE turno_id = NEW.id
    AND tenant_id = NEW.tenant_id;

  IF NEW.estado <> 'cancelado' THEN
    INSERT INTO public.ocupaciones_agenda (
      tenant_id, profesional_id, inicio, fin, origen, turno_id
    ) VALUES (
      NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'turno', NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.ocupar_bloqueo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.ocupaciones_agenda (
    tenant_id, profesional_id, inicio, fin, origen, bloqueo_id
  ) VALUES (
    NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'bloqueo', NEW.id
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.sincronizar_ocupacion_bloqueo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.ocupaciones_agenda
  WHERE bloqueo_id = NEW.id
    AND tenant_id = NEW.tenant_id;

  INSERT INTO public.ocupaciones_agenda (
    tenant_id, profesional_id, inicio, fin, origen, bloqueo_id
  ) VALUES (
    NEW.tenant_id, NEW.profesional_id, NEW.inicio, NEW.fin, 'bloqueo', NEW.id
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.liberar_bloqueo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.ocupaciones_agenda
  WHERE bloqueo_id = OLD.id
    AND tenant_id = OLD.tenant_id;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION app.ocupar_turno() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.sincronizar_ocupacion_turno() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.ocupar_bloqueo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.sincronizar_ocupacion_bloqueo() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.liberar_bloqueo() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.ocupar_turno() TO app_user;
GRANT EXECUTE ON FUNCTION app.sincronizar_ocupacion_turno() TO app_user;
GRANT EXECUTE ON FUNCTION app.ocupar_bloqueo() TO app_user;
GRANT EXECUTE ON FUNCTION app.sincronizar_ocupacion_bloqueo() TO app_user;
GRANT EXECUTE ON FUNCTION app.liberar_bloqueo() TO app_user;

CREATE TRIGGER turnos_ocupar
  AFTER INSERT ON public.turnos
  FOR EACH ROW
  EXECUTE FUNCTION app.ocupar_turno();

CREATE TRIGGER turnos_sincronizar_ocupacion
  AFTER UPDATE OF inicio, fin, estado, profesional_id ON public.turnos
  FOR EACH ROW
  EXECUTE FUNCTION app.sincronizar_ocupacion_turno();

CREATE TRIGGER bloqueos_ocupar
  AFTER INSERT ON public.bloqueos
  FOR EACH ROW
  EXECUTE FUNCTION app.ocupar_bloqueo();

CREATE TRIGGER bloqueos_sincronizar_ocupacion
  AFTER UPDATE OF inicio, fin, profesional_id ON public.bloqueos
  FOR EACH ROW
  EXECUTE FUNCTION app.sincronizar_ocupacion_bloqueo();

CREATE TRIGGER bloqueos_liberar
  AFTER DELETE ON public.bloqueos
  FOR EACH ROW
  EXECUTE FUNCTION app.liberar_bloqueo();

CREATE TRIGGER tenants_set_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER profesionales_set_updated_at
  BEFORE UPDATE ON public.profesionales
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER tipos_documento_set_updated_at
  BEFORE UPDATE ON public.tipos_documento
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER documentos_set_updated_at
  BEFORE UPDATE ON public.documentos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER pacientes_set_updated_at
  BEFORE UPDATE ON public.pacientes
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER horarios_set_updated_at
  BEFORE UPDATE ON public.horarios
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER bloqueos_set_updated_at
  BEFORE UPDATE ON public.bloqueos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER turnos_set_updated_at
  BEFORE UPDATE ON public.turnos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER notificaciones_set_updated_at
  BEFORE UPDATE ON public.notificaciones
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER contenidos_set_updated_at
  BEFORE UPDATE ON public.contenidos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER historias_set_updated_at
  BEFORE UPDATE ON public.historias_clinicas
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER entradas_set_updated_at
  BEFORE UPDATE ON public.entradas_historia
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER fichas_set_updated_at
  BEFORE UPDATE ON public.fichas_graficas
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
CREATE TRIGGER cuotas_set_updated_at
  BEFORE UPDATE ON public.cuotas
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

CREATE VIEW public.padron_publico
WITH (security_invoker = true) AS
SELECT
  p.tenant_id,
  p.id,
  p.nombre_completo,
  p.matricula,
  t.slug AS tenant_slug,
  t.nombre AS tenant_nombre
FROM public.profesionales AS p
JOIN public.tenants AS t ON t.id = p.tenant_id
WHERE p.estado_habilitacion = 'habilitado';

COMMENT ON VIEW public.padron_publico IS
  'Columnas mínimas del padrón público. security_invoker: vale el RLS de las tablas.';

-- SECURITY DEFINER a propósito: resuelven un slug o un token público sin abrir
-- el resto de la fila. No llevan auth.uid() porque el llamador es la API
-- (app_user), no una sesión de usuario. No se otorgan a anon ni authenticated.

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
$$;

CREATE OR REPLACE FUNCTION app.verificar_credencial(p_token text)
RETURNS TABLE (
  nombre_completo text,
  matricula text,
  habilitado boolean,
  tenant_nombre text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p.nombre_completo,
    p.matricula,
    p.estado_habilitacion = 'habilitado',
    t.nombre
  FROM public.credenciales AS c
  JOIN public.profesionales AS p
    ON p.id = c.profesional_id
   AND p.tenant_id = c.tenant_id
  JOIN public.tenants AS t
    ON t.id = c.tenant_id
  WHERE c.token_verificacion = p_token
    AND c.revocada_en IS NULL
$$;

REVOKE ALL ON FUNCTION app.tenant_id_por_slug(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.verificar_credencial(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.tenant_id_por_slug(text) TO app_user;
GRANT EXECUTE ON FUNCTION app.verificar_credencial(text) TO app_user;

-- RLS: aislamiento por tenant. No reemplaza la matriz de roles, que sigue abierta,
-- salvo en historia clínica, donde el criterio de aceptación ya pide limitar al profesional.

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.membresias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membresias FORCE ROW LEVEL SECURITY;
ALTER TABLE public.profesionales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profesionales FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tipos_documento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tipos_documento FORCE ROW LEVEL SECURITY;
ALTER TABLE public.documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.credenciales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credenciales FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pacientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pacientes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.horarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.horarios FORCE ROW LEVEL SECURITY;
ALTER TABLE public.bloqueos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bloqueos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.turnos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turnos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ocupaciones_agenda ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ocupaciones_agenda FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notificaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificaciones FORCE ROW LEVEL SECURITY;
ALTER TABLE public.contenidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contenidos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.historias_clinicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historias_clinicas FORCE ROW LEVEL SECURITY;
ALTER TABLE public.entradas_historia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entradas_historia FORCE ROW LEVEL SECURITY;
ALTER TABLE public.fichas_graficas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fichas_graficas FORCE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cuotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuotas FORCE ROW LEVEL SECURITY;

CREATE POLICY tenants_isolation ON public.tenants
  FOR SELECT TO app_user
  USING (id = (SELECT app.current_tenant_id()));

CREATE POLICY membresias_isolation ON public.membresias
  FOR SELECT TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY profesionales_isolation ON public.profesionales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY tipos_documento_isolation ON public.tipos_documento
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY documentos_isolation ON public.documentos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY credenciales_isolation ON public.credenciales
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY pacientes_isolation ON public.pacientes
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY horarios_isolation ON public.horarios
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY bloqueos_isolation ON public.bloqueos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY turnos_isolation ON public.turnos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY ocupaciones_isolation ON public.ocupaciones_agenda
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY notificaciones_isolation ON public.notificaciones
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY contenidos_isolation ON public.contenidos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY historias_profesional ON public.historias_clinicas
  FOR ALL TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  )
  WITH CHECK (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  );

CREATE POLICY entradas_profesional ON public.entradas_historia
  FOR ALL TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  )
  WITH CHECK (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  );

CREATE POLICY fichas_profesional ON public.fichas_graficas
  FOR ALL TO app_user
  USING (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  )
  WITH CHECK (
    tenant_id = (SELECT app.current_tenant_id())
    AND profesional_id = (SELECT app.current_profesional_id())
  );

CREATE POLICY movimientos_isolation ON public.movimientos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY cuotas_isolation ON public.cuotas
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tenants, public.membresias, public.padron_publico TO app_user;
GRANT SELECT, INSERT, UPDATE ON
  public.profesionales,
  public.tipos_documento,
  public.documentos,
  public.credenciales,
  public.pacientes,
  public.turnos,
  public.notificaciones,
  public.cuotas
TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.horarios,
  public.bloqueos,
  public.contenidos
TO app_user;
GRANT SELECT, INSERT, DELETE ON public.ocupaciones_agenda TO app_user;
GRANT SELECT, INSERT ON public.movimientos TO app_user;
GRANT SELECT, INSERT, UPDATE ON
  public.historias_clinicas,
  public.entradas_historia,
  public.fichas_graficas
TO app_user;
