-- Template tenant · convocatorias, disertantes e inscripciones de cursos (etapa 3, anexo).
-- ADR 0020: se renderiza por institución con {{schema}} y {{tenant_id}}.
--
-- Alcance físico:
--   - catálogo de disertantes con borrado lógico;
--   - asignación ordenada a contenidos de tipo curso/evento;
--   - una convocatoria por curso;
--   - inscripciones con cupo transaccional, estados y unicidad vigente;
--   - movimiento interno de ingreso y comprobante no fiscal del cobro.
--
-- La tabla movimientos se crea acá únicamente como soporte del vínculo exigido
-- por el anexo de la etapa 3. No implementa los endpoints ni el alcance completo
-- de la etapa 5: sus permisos/API siguen sin implementarse. Los montos son datos
-- cargados por la institución en runtime; este template no contiene valores.

-- ---------------------------------------------------------------------------
-- movimientos: base append-only mínima, alineada con el diseño conceptual de la
-- etapa 5 y ampliada solo con un origen genérico para conciliación interna.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('ingreso', 'gasto')),
  concepto text NOT NULL CHECK (char_length(concepto) BETWEEN 2 AND 200),
  monto numeric(14,2) NOT NULL CHECK (monto >= 0),
  fecha date NOT NULL,
  origen_tipo text CHECK (origen_tipo IN ('inscripcion_curso')),
  origen_id uuid,
  registrado_por uuid,
  registrado_en timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT movimientos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CONSTRAINT movimientos_origen_par_chk
    CHECK ((origen_tipo IS NULL) = (origen_id IS NULL))
);

COMMENT ON COLUMN {{schema}}.movimientos.registrado_por IS
  'Referencia lógica a public.usuarios.id; la trazabilidad completa queda en auditoría.';
COMMENT ON COLUMN {{schema}}.movimientos.origen_id IS
  'Id del recurso de origen cuando origen_tipo lo indica. No es FK genérica por diseño.';

CREATE UNIQUE INDEX IF NOT EXISTS movimientos_origen_unico
  ON {{schema}}.movimientos (tenant_id, origen_tipo, origen_id)
  WHERE origen_tipo IS NOT NULL;
CREATE INDEX IF NOT EXISTS movimientos_fecha_idx
  ON {{schema}}.movimientos (tenant_id, fecha DESC, id);

ALTER TABLE {{schema}}.movimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.movimientos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS movimientos_isolation ON {{schema}}.movimientos;
CREATE POLICY movimientos_isolation ON {{schema}}.movimientos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS movimientos_roles_lectura ON {{schema}}.movimientos;
CREATE POLICY movimientos_roles_lectura ON {{schema}}.movimientos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS movimientos_roles_alta ON {{schema}}.movimientos;
CREATE POLICY movimientos_roles_alta ON {{schema}}.movimientos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.movimientos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON {{schema}}.movimientos TO app_user;
REVOKE UPDATE, DELETE, TRUNCATE ON {{schema}}.movimientos FROM app_user;

-- La tabla contenidos de la migración portal solo tenía PRIMARY KEY (id).
-- Las FK compuestas tenant-safe del pack necesitan la unicidad completa; se
-- agrega acá, sin tocar migraciones ya aplicadas.
CREATE UNIQUE INDEX IF NOT EXISTS contenidos_tenant_id_key
  ON {{schema}}.contenidos (tenant_id, id);

-- ---------------------------------------------------------------------------
-- disertantes: catálogo interno. profesional_id nulo significa externo; nunca
-- crea usuarios ni legajos.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.disertantes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid,
  nombre_completo text NOT NULL CHECK (char_length(nombre_completo) BETWEEN 2 AND 200),
  titulo_profesional text CHECK (char_length(titulo_profesional) <= 200),
  presentacion text CHECK (char_length(presentacion) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT disertantes_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id)
);

SELECT app.habilitar_borrado_logico('{{schema}}.disertantes');

CREATE INDEX IF NOT EXISTS disertantes_profesional_idx
  ON {{schema}}.disertantes (tenant_id, profesional_id)
  WHERE profesional_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS disertantes_nombre_idx
  ON {{schema}}.disertantes (tenant_id, nombre_completo, id)
  WHERE eliminado_en IS NULL;

DROP TRIGGER IF EXISTS disertantes_set_updated_at ON {{schema}}.disertantes;
CREATE TRIGGER disertantes_set_updated_at
  BEFORE UPDATE ON {{schema}}.disertantes
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.disertantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.disertantes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS disertantes_isolation ON {{schema}}.disertantes;
CREATE POLICY disertantes_isolation ON {{schema}}.disertantes
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS disertantes_roles_lectura ON {{schema}}.disertantes;
CREATE POLICY disertantes_roles_lectura ON {{schema}}.disertantes
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS disertantes_roles_alta ON {{schema}}.disertantes;
CREATE POLICY disertantes_roles_alta ON {{schema}}.disertantes
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS disertantes_roles_edicion ON {{schema}}.disertantes;
CREATE POLICY disertantes_roles_edicion ON {{schema}}.disertantes
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.disertantes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.disertantes TO app_user;

DROP POLICY IF EXISTS disertantes_select_definidor ON {{schema}}.disertantes;
CREATE POLICY disertantes_select_definidor ON {{schema}}.disertantes
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- curso_disertantes: asignación ordenada. Es una relación reemplazable y no
-- lleva borrado lógico propio; la historia queda en auditoría.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.curso_disertantes (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  contenido_id uuid NOT NULL,
  disertante_id uuid NOT NULL,
  orden integer NOT NULL CHECK (orden BETWEEN 0 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, contenido_id, disertante_id),
  CONSTRAINT curso_disertantes_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, contenido_id)
    REFERENCES {{schema}}.contenidos (tenant_id, id),
  FOREIGN KEY (tenant_id, disertante_id)
    REFERENCES {{schema}}.disertantes (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS curso_disertantes_orden_unico
  ON {{schema}}.curso_disertantes (tenant_id, contenido_id, orden);
CREATE INDEX IF NOT EXISTS curso_disertantes_disertante_idx
  ON {{schema}}.curso_disertantes (tenant_id, disertante_id);

ALTER TABLE {{schema}}.curso_disertantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.curso_disertantes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS curso_disertantes_isolation ON {{schema}}.curso_disertantes;
CREATE POLICY curso_disertantes_isolation ON {{schema}}.curso_disertantes
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS curso_disertantes_roles_lectura ON {{schema}}.curso_disertantes;
CREATE POLICY curso_disertantes_roles_lectura ON {{schema}}.curso_disertantes
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS curso_disertantes_roles_escritura ON {{schema}}.curso_disertantes;
CREATE POLICY curso_disertantes_roles_escritura ON {{schema}}.curso_disertantes
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS curso_disertantes_roles_borrado ON {{schema}}.curso_disertantes;
CREATE POLICY curso_disertantes_roles_borrado ON {{schema}}.curso_disertantes
AS RESTRICTIVE FOR DELETE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.curso_disertantes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON {{schema}}.curso_disertantes TO app_user;

DROP POLICY IF EXISTS curso_disertantes_select_definidor ON {{schema}}.curso_disertantes;
CREATE POLICY curso_disertantes_select_definidor ON {{schema}}.curso_disertantes
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- convocatorias: una vigente por contenido de tipo curso. Los eventos quedan
-- fuera hasta resolver PA-3.12; la aplicación valida el tipo.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.convocatorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  contenido_id uuid NOT NULL,
  apertura timestamptz NOT NULL,
  cierre timestamptz NOT NULL,
  cupo integer CHECK (cupo > 0),
  destinatarios text[] NOT NULL
    CHECK (
      cardinality(destinatarios) > 0
      AND destinatarios <@ ARRAY['matriculados', 'no_matriculados', 'estudiantes']::text[]
    ),
  costo numeric(12,2) CHECK (costo >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, contenido_id),
  CONSTRAINT convocatorias_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CONSTRAINT convocatorias_apertura_cierre_chk CHECK (apertura < cierre),
  FOREIGN KEY (tenant_id, contenido_id)
    REFERENCES {{schema}}.contenidos (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS convocatorias_contenido_idx
  ON {{schema}}.convocatorias (tenant_id, contenido_id);
CREATE INDEX IF NOT EXISTS convocatorias_ventana_idx
  ON {{schema}}.convocatorias (tenant_id, apertura, cierre);

DROP TRIGGER IF EXISTS convocatorias_set_updated_at ON {{schema}}.convocatorias;
CREATE TRIGGER convocatorias_set_updated_at
  BEFORE UPDATE ON {{schema}}.convocatorias
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.convocatorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.convocatorias FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS convocatorias_isolation ON {{schema}}.convocatorias;
CREATE POLICY convocatorias_isolation ON {{schema}}.convocatorias
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS convocatorias_roles_lectura ON {{schema}}.convocatorias;
CREATE POLICY convocatorias_roles_lectura ON {{schema}}.convocatorias
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS convocatorias_roles_alta ON {{schema}}.convocatorias;
CREATE POLICY convocatorias_roles_alta ON {{schema}}.convocatorias
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS convocatorias_roles_edicion ON {{schema}}.convocatorias;
CREATE POLICY convocatorias_roles_edicion ON {{schema}}.convocatorias
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.convocatorias FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.convocatorias TO app_user;

DROP POLICY IF EXISTS convocatorias_select_definidor ON {{schema}}.convocatorias;
CREATE POLICY convocatorias_select_definidor ON {{schema}}.convocatorias
  FOR SELECT TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

-- ---------------------------------------------------------------------------
-- inscripciones. La identidad de matriculados es el legajo; para externos la
-- unicidad operativa se apoya en email y/o teléfono normalizados, sin resolver
-- acreditación de estudiante ni identidad perfecta (PA-3.6).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.inscripciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  convocatoria_id uuid NOT NULL,
  curso_titulo text NOT NULL CHECK (char_length(curso_titulo) BETWEEN 2 AND 200),
  tipo_inscripto text NOT NULL CHECK (tipo_inscripto IN ('matriculado', 'no_matriculado', 'estudiante')),
  profesional_id uuid,
  nombre_completo text NOT NULL CHECK (char_length(nombre_completo) BETWEEN 2 AND 200),
  email text CHECK (char_length(email) <= 254),
  telefono text CHECK (char_length(telefono) <= 30),
  estado text NOT NULL DEFAULT 'registrada'
    CHECK (estado IN ('registrada', 'confirmada', 'cancelada')),
  movimiento_id uuid,
  registrada_por uuid,
  cancelada_en timestamptz,
  motivo_cancelacion text CHECK (char_length(motivo_cancelacion) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT inscripciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CONSTRAINT inscripciones_matriculado_legajo_chk CHECK (
    (tipo_inscripto = 'matriculado' AND profesional_id IS NOT NULL)
    OR (tipo_inscripto <> 'matriculado' AND profesional_id IS NULL)
  ),
  CONSTRAINT inscripciones_contacto_minimo_chk CHECK (email IS NOT NULL OR telefono IS NOT NULL),
  CONSTRAINT inscripciones_cancelacion_chk CHECK (
    (estado = 'cancelada' AND cancelada_en IS NOT NULL)
    OR (estado <> 'cancelada' AND cancelada_en IS NULL)
  ),
  FOREIGN KEY (tenant_id, convocatoria_id)
    REFERENCES {{schema}}.convocatorias (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, movimiento_id)
    REFERENCES {{schema}}.movimientos (tenant_id, id)
);

COMMENT ON COLUMN {{schema}}.inscripciones.registrada_por IS
  'Referencia lógica a public.usuarios.id que registró la inscripción, también en autoinscripción.';

CREATE INDEX IF NOT EXISTS inscripciones_convocatoria_estado_idx
  ON {{schema}}.inscripciones (tenant_id, convocatoria_id, estado);
CREATE INDEX IF NOT EXISTS inscripciones_profesional_idx
  ON {{schema}}.inscripciones (tenant_id, profesional_id, created_at DESC, id)
  WHERE profesional_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS inscripciones_profesional_vigente_uk
  ON {{schema}}.inscripciones (tenant_id, convocatoria_id, profesional_id)
  WHERE profesional_id IS NOT NULL AND estado <> 'cancelada';
CREATE UNIQUE INDEX IF NOT EXISTS inscripciones_email_vigente_uk
  ON {{schema}}.inscripciones (tenant_id, convocatoria_id, lower(email))
  WHERE profesional_id IS NULL AND email IS NOT NULL AND estado <> 'cancelada';
CREATE UNIQUE INDEX IF NOT EXISTS inscripciones_telefono_vigente_uk
  ON {{schema}}.inscripciones (tenant_id, convocatoria_id, telefono)
  WHERE profesional_id IS NULL AND telefono IS NOT NULL AND estado <> 'cancelada';
CREATE UNIQUE INDEX IF NOT EXISTS inscripciones_movimiento_uk
  ON {{schema}}.inscripciones (tenant_id, movimiento_id)
  WHERE movimiento_id IS NOT NULL;

DROP TRIGGER IF EXISTS inscripciones_set_updated_at ON {{schema}}.inscripciones;
CREATE TRIGGER inscripciones_set_updated_at
  BEFORE UPDATE ON {{schema}}.inscripciones
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.inscripciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.inscripciones FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inscripciones_isolation ON {{schema}}.inscripciones;
CREATE POLICY inscripciones_isolation ON {{schema}}.inscripciones
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS inscripciones_roles_lectura ON {{schema}}.inscripciones;
CREATE POLICY inscripciones_roles_lectura ON {{schema}}.inscripciones
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS inscripciones_roles_alta ON {{schema}}.inscripciones;
CREATE POLICY inscripciones_roles_alta ON {{schema}}.inscripciones
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND tipo_inscripto = 'matriculado'
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS inscripciones_roles_edicion ON {{schema}}.inscripciones;
CREATE POLICY inscripciones_roles_edicion ON {{schema}}.inscripciones
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.inscripciones FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.inscripciones TO app_user;

-- ---------------------------------------------------------------------------
-- comprobantes internos de cobro: numeración secuencial por schema tenant y
-- snapshot mínimo. No son fiscales ni comprobantes AFIP.
-- ---------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS {{schema}}.comprobante_interno_numero_seq START 1;

CREATE TABLE IF NOT EXISTS {{schema}}.comprobantes_internos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  inscripcion_id uuid NOT NULL,
  movimiento_id uuid NOT NULL,
  numero bigint NOT NULL,
  emitido_en timestamptz NOT NULL DEFAULT now(),
  nombre_inscripto text NOT NULL,
  curso_titulo text NOT NULL,
  monto numeric(14,2) NOT NULL CHECK (monto >= 0),
  medio_pago text NOT NULL CHECK (char_length(medio_pago) BETWEEN 2 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, numero),
  UNIQUE (tenant_id, inscripcion_id),
  UNIQUE (tenant_id, movimiento_id),
  CONSTRAINT comprobantes_internos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  FOREIGN KEY (tenant_id, inscripcion_id)
    REFERENCES {{schema}}.inscripciones (tenant_id, id),
  FOREIGN KEY (tenant_id, movimiento_id)
    REFERENCES {{schema}}.movimientos (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS comprobantes_internos_numero_idx
  ON {{schema}}.comprobantes_internos (tenant_id, numero DESC);

ALTER TABLE {{schema}}.comprobantes_internos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.comprobantes_internos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS comprobantes_internos_isolation ON {{schema}}.comprobantes_internos;
CREATE POLICY comprobantes_internos_isolation ON {{schema}}.comprobantes_internos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS comprobantes_internos_roles_lectura ON {{schema}}.comprobantes_internos;
CREATE POLICY comprobantes_internos_roles_lectura ON {{schema}}.comprobantes_internos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS comprobantes_internos_roles_alta ON {{schema}}.comprobantes_internos;
CREATE POLICY comprobantes_internos_roles_alta ON {{schema}}.comprobantes_internos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.comprobantes_internos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON {{schema}}.comprobantes_internos TO app_user;
REVOKE UPDATE, DELETE, TRUNCATE ON {{schema}}.comprobantes_internos FROM app_user;
GRANT USAGE ON SEQUENCE {{schema}}.comprobante_interno_numero_seq TO app_user;

-- ---------------------------------------------------------------------------
-- Lecturas públicas tenant-local de disertantes y convocatoria del contenido
-- publicado. Minimizan columnas y nunca devuelven inscriptos ni medios internos.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.contenido_disertantes_publicos(
  p_tenant_id uuid,
  p_contenido_id uuid
)
RETURNS TABLE (
  nombre_completo text,
  titulo_profesional text,
  presentacion text,
  orden integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    d.nombre_completo,
    d.titulo_profesional,
    d.presentacion,
    cd.orden
  FROM {{schema}}.contenidos AS c
  JOIN {{schema}}.curso_disertantes AS cd
    ON cd.tenant_id = c.tenant_id
   AND cd.contenido_id = c.id
  JOIN {{schema}}.disertantes AS d
    ON d.tenant_id = cd.tenant_id
   AND d.id = cd.disertante_id
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_contenido_id
    AND c.publicado
    AND c.eliminado_en IS NULL
    AND c.tipo IN ('curso', 'evento')
    AND d.eliminado_en IS NULL
  ORDER BY cd.orden, d.nombre_completo, d.id
$$;

REVOKE ALL ON FUNCTION {{schema}}.contenido_disertantes_publicos(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.contenido_disertantes_publicos(uuid, uuid) TO app_user;

CREATE OR REPLACE FUNCTION {{schema}}.curso_convocatoria_publica(
  p_tenant_id uuid,
  p_contenido_id uuid
)
RETURNS TABLE (
  apertura timestamptz,
  cierre timestamptz,
  cupo integer,
  destinatarios text[],
  costo numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    v.apertura,
    v.cierre,
    v.cupo,
    v.destinatarios,
    v.costo
  FROM {{schema}}.contenidos AS c
  JOIN {{schema}}.convocatorias AS v
    ON v.tenant_id = c.tenant_id
   AND v.contenido_id = c.id
  WHERE c.tenant_id = p_tenant_id
    AND c.id = p_contenido_id
    AND c.publicado
    AND c.eliminado_en IS NULL
    AND c.tipo = 'curso'
$$;

REVOKE ALL ON FUNCTION {{schema}}.curso_convocatoria_publica(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION {{schema}}.curso_convocatoria_publica(uuid, uuid) TO app_user;
