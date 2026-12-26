-- Template tenant · núcleo clínico de la historia clínica (etapa 4, spec núcleo).
--
-- Se renderiza por institución reemplazando {{schema}} y {{tenant_id}}.
-- Contenido:
--   - ampliación de pacientes (RN-4.17) + contactos de emergencia y responsables
--   - historias_clinicas con numero_historia correlativo por tenant (RN-4.13)
--   - encuentros con vínculo opcional y único al turno (RN-4.23)
--   - entradas_historia + fichas_graficas (evoluciones append-only)
--   - hc_respuestas (documento JSONB por encuentro, anexo B)
--   - tablas del núcleo clínico hc_* materializadas al cerrar (RN-4.12)
--   - consentimientos, firmas y adjuntos_clinicos (RN-4.14/4.15)
--   - triggers anti-borrado con las únicas transiciones permitidas (RN-4.3/4.16)
--   - RLS por profesional tratante: ningún otro rol tiene camino SQL de lectura
--
-- Decisiones de implementación registradas:
--   - La anulación del núcleo usa la variante de metadatos (anulado_en/por/motivo)
--     permitida por la spec §6.6; en esta oleada no hay endpoints de anulación,
--     las columnas existen para las lecturas de vigencia y oleadas futuras.
--   - El alta de paciente clínica usa repositorio transaccional dentro de
--     runEnTenant (alternativa admitida por la spec §6.8) con INSERT acotado
--     por RLS y auditoría de dominio en la misma transacción.

-- ---------------------------------------------------------------------------
-- pacientes: ampliación clínica (RN-4.17) y endurecimiento de acceso.
-- ---------------------------------------------------------------------------

ALTER TABLE {{schema}}.pacientes
  ADD COLUMN IF NOT EXISTS fecha_nacimiento date,
  ADD COLUMN IF NOT EXISTS ocupacion text,
  ADD COLUMN IF NOT EXISTS user_id uuid;

COMMENT ON COLUMN {{schema}}.pacientes.user_id IS
  'Vínculo opcional con la cuenta del rol paciente (RN-4.17). Sin efecto de acceso mientras PA-4.7 esté abierta.';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pacientes_fecha_nacimiento_chk') THEN
    ALTER TABLE {{schema}}.pacientes
      ADD CONSTRAINT pacientes_fecha_nacimiento_chk
      CHECK (fecha_nacimiento IS NULL OR fecha_nacimiento <= CURRENT_DATE);
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Contactos de emergencia y responsables (administrativos del paciente:
-- sí usan borrado lógico, no son registro clínico — spec §6.2).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.pacientes_contactos_emergencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  telefono text,
  vinculo text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES {{schema}}.pacientes (tenant_id, id),
  CONSTRAINT pac_contactos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE IF NOT EXISTS {{schema}}.pacientes_responsables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  vinculo text NOT NULL,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES {{schema}}.pacientes (tenant_id, id),
  CONSTRAINT pac_responsables_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

-- ---------------------------------------------------------------------------
-- historias_clinicas: una por (tenant, paciente, profesional) — RN-4.1.
-- numero_historia: correlativo visible por tenant sin reutilizar (RN-4.13).
-- ---------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS {{schema}}.historias_numero_seq;

CREATE TABLE IF NOT EXISTS {{schema}}.historias_clinicas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  paciente_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  numero_historia bigint NOT NULL DEFAULT nextval('{{schema}}.historias_numero_seq'),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT historias_clinicas_unica UNIQUE (tenant_id, paciente_id, profesional_id),
  CONSTRAINT historias_numero_uq UNIQUE (tenant_id, numero_historia),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES {{schema}}.pacientes (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT historias_clinicas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS historias_clinicas_profesional
  ON {{schema}}.historias_clinicas (tenant_id, profesional_id);
CREATE INDEX IF NOT EXISTS historias_clinicas_paciente
  ON {{schema}}.historias_clinicas (tenant_id, paciente_id);

-- ---------------------------------------------------------------------------
-- encuentros: borrador → cerrado inmutable (RN-4.11). Vínculo opcional y
-- único al turno de agenda (RN-4.23); nulo en atención manual/urgencia.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.encuentros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  turno_id uuid,
  tipo text NOT NULL CHECK (tipo IN ('evaluacion_inicial','control','urgencia')),
  motivo text NOT NULL CHECK (char_length(motivo) BETWEEN 1 AND 2000),
  tiempo_evolucion text CHECK (tiempo_evolucion IS NULL OR char_length(tiempo_evolucion) <= 200),
  plantilla_version_id uuid NOT NULL,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','cerrado')),
  cerrado_en timestamptz,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id)
    REFERENCES {{schema}}.turnos (tenant_id, id),
  FOREIGN KEY (tenant_id, plantilla_version_id)
    REFERENCES {{schema}}.plantilla_hc_versiones (tenant_id, id),
  CHECK ((estado = 'cerrado') = (cerrado_en IS NOT NULL)),
  CONSTRAINT encuentros_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
-- Un turno origina a lo sumo un encuentro (RN-4.23): defensa de concurrencia.
CREATE UNIQUE INDEX IF NOT EXISTS encuentros_turno_unico
  ON {{schema}}.encuentros (tenant_id, turno_id) WHERE turno_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS encuentros_historia
  ON {{schema}}.encuentros (tenant_id, historia_id);
CREATE INDEX IF NOT EXISTS encuentros_profesional
  ON {{schema}}.encuentros (tenant_id, profesional_id);

-- El turno vinculado debe ser del mismo paciente y profesional de la historia (RN-4.23).
CREATE OR REPLACE FUNCTION {{schema}}.encuentro_turno_consistente()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  t record;
  h record;
BEGIN
  IF NEW.turno_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT paciente_id, profesional_id INTO t
  FROM {{schema}}.turnos
  WHERE tenant_id = NEW.tenant_id AND id = NEW.turno_id;
  SELECT paciente_id, profesional_id INTO h
  FROM {{schema}}.historias_clinicas
  WHERE tenant_id = NEW.tenant_id AND id = NEW.historia_id;
  IF t IS NULL OR h IS NULL
     OR t.paciente_id IS DISTINCT FROM h.paciente_id
     OR t.profesional_id IS DISTINCT FROM h.profesional_id
     OR NEW.profesional_id IS DISTINCT FROM h.profesional_id THEN
    RAISE EXCEPTION 'turno inconsistente con la historia del encuentro';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS encuentro_turno_consistente ON {{schema}}.encuentros;
CREATE TRIGGER encuentro_turno_consistente
  BEFORE INSERT OR UPDATE OF turno_id ON {{schema}}.encuentros
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.encuentro_turno_consistente();

-- ---------------------------------------------------------------------------
-- entradas_historia + fichas_graficas: evoluciones append-only (RN-4.3/4.5).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.entradas_historia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,
  profesional_id uuid NOT NULL,
  nota text NOT NULL CHECK (char_length(nota) BETWEEN 1 AND 10000),
  corrige_entrada_id uuid,
  datos jsonb,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CHECK (corrige_entrada_id <> id),
  CONSTRAINT entradas_historia_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
-- La corrección referencia una entrada de la misma historia (RN-4.3).
CREATE UNIQUE INDEX IF NOT EXISTS entradas_historia_triple_uq
  ON {{schema}}.entradas_historia (tenant_id, historia_id, id);
ALTER TABLE {{schema}}.entradas_historia
  DROP CONSTRAINT IF EXISTS entradas_corrige_misma_historia_fk;
ALTER TABLE {{schema}}.entradas_historia
  ADD CONSTRAINT entradas_corrige_misma_historia_fk
  FOREIGN KEY (tenant_id, historia_id, corrige_entrada_id)
  REFERENCES {{schema}}.entradas_historia (tenant_id, historia_id, id);
CREATE INDEX IF NOT EXISTS entradas_historia_historia
  ON {{schema}}.entradas_historia (tenant_id, historia_id, creado_en);
CREATE INDEX IF NOT EXISTS entradas_historia_encuentro
  ON {{schema}}.entradas_historia (tenant_id, encuentro_id) WHERE encuentro_id IS NOT NULL;

COMMENT ON COLUMN {{schema}}.entradas_historia.datos IS
  'Campos estructurados de la plantilla de evolución (seguimiento); la nota sigue siendo el texto principal.';

CREATE TABLE IF NOT EXISTS {{schema}}.fichas_graficas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  entrada_id uuid NOT NULL,
  zona text NOT NULL,
  detalle text CHECK (detalle IS NULL OR char_length(detalle) <= 2000),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, entrada_id)
    REFERENCES {{schema}}.entradas_historia (tenant_id, id),
  CONSTRAINT fichas_graficas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS fichas_graficas_entrada
  ON {{schema}}.fichas_graficas (tenant_id, entrada_id);

COMMENT ON COLUMN {{schema}}.fichas_graficas.zona IS
  'codigo de public.catalogo_zonas (anexo A); validado en la aplicación.';

-- ---------------------------------------------------------------------------
-- hc_respuestas: documento JSONB del encuentro, validado contra el esquema
-- congelado de la versión (anexo B). 1 a 1 con el encuentro.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.hc_respuestas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  encuentro_id uuid NOT NULL,
  plantilla_version_id uuid NOT NULL,
  respuestas jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(respuestas) = 'object'),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_por uuid NOT NULL,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT hc_respuestas_encuentro_uq UNIQUE (tenant_id, encuentro_id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  FOREIGN KEY (tenant_id, plantilla_version_id)
    REFERENCES {{schema}}.plantilla_hc_versiones (tenant_id, id),
  CONSTRAINT hc_respuestas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

-- ---------------------------------------------------------------------------
-- Tablas del núcleo clínico hc_*: filas materializadas al cerrar el encuentro
-- (RN-4.12). Append-only; la anulación es por metadatos controlados (spec §6.6)
-- y en esta oleada no existe endpoint que la ejecute.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.hc_antecedentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,
  item_codigo text NOT NULL,
  ambito text NOT NULL CHECK (ambito IN ('personal','familiar')),
  familiar text,
  observacion text,
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CONSTRAINT hc_antecedentes_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_antecedentes_historia
  ON {{schema}}.hc_antecedentes (tenant_id, historia_id);

COMMENT ON TABLE {{schema}}.hc_antecedentes IS
  'Antecedentes personales/familiares materializados. La clasificación de diabetes usa item_codigo del dominio reservado (RN-4.19): sin_diabetes, diabetes_insulinodependiente, diabetes_no_insulinodependiente, diabetes_no_informado; vigente = más reciente no anulada.';

CREATE TABLE IF NOT EXISTS {{schema}}.hc_alergias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,
  sustancia text NOT NULL,
  reaccion text,
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CONSTRAINT hc_alergias_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_alergias_historia
  ON {{schema}}.hc_alergias (tenant_id, historia_id);

CREATE TABLE IF NOT EXISTS {{schema}}.hc_medicaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,
  medicamento text NOT NULL,
  dosis text,
  frecuencia text,
  vigente boolean NOT NULL DEFAULT true,
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CONSTRAINT hc_medicaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_medicaciones_historia
  ON {{schema}}.hc_medicaciones (tenant_id, historia_id);

CREATE TABLE IF NOT EXISTS {{schema}}.hc_diagnosticos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid NOT NULL,
  codigo text NOT NULL,
  version_catalogo text NOT NULL,
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  zona_codigo text REFERENCES public.catalogo_zonas (codigo),
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CHECK ((zona_codigo IS NULL) = (lateralidad IS NULL)),
  CONSTRAINT hc_diagnosticos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_diagnosticos_historia
  ON {{schema}}.hc_diagnosticos (tenant_id, historia_id);
CREATE INDEX IF NOT EXISTS hc_diagnosticos_encuentro
  ON {{schema}}.hc_diagnosticos (tenant_id, encuentro_id);

CREATE TABLE IF NOT EXISTS {{schema}}.hc_procedimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid NOT NULL,
  procedimiento_codigo text NOT NULL,
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  detalle text,
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CONSTRAINT hc_procedimientos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_procedimientos_encuentro
  ON {{schema}}.hc_procedimientos (tenant_id, encuentro_id);

CREATE TABLE IF NOT EXISTS {{schema}}.hc_derivaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid NOT NULL,
  destino text NOT NULL,
  motivo text,
  proximo_control date,
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  CONSTRAINT hc_derivaciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS hc_derivaciones_encuentro
  ON {{schema}}.hc_derivaciones (tenant_id, encuentro_id);

-- ---------------------------------------------------------------------------
-- consentimientos, firmas y adjuntos clínicos (RN-4.14/4.15/4.16).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.consentimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  paciente_id uuid NOT NULL,
  historia_id uuid,
  profesional_id uuid NOT NULL,
  plantilla_version_id uuid NOT NULL,
  procedimientos jsonb NOT NULL DEFAULT '[]'::jsonb,
  autoriza_fotos boolean NOT NULL,
  responsable_id uuid,
  observaciones text CHECK (observaciones IS NULL OR char_length(observaciones) <= 2000),
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','revocado')),
  revocado_en timestamptz,
  motivo_revocacion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id)
    REFERENCES {{schema}}.pacientes (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, responsable_id)
    REFERENCES {{schema}}.pacientes_responsables (tenant_id, id),
  FOREIGN KEY (tenant_id, plantilla_version_id)
    REFERENCES {{schema}}.consentimiento_plantilla_versiones (tenant_id, id),
  CHECK ((estado = 'revocado') = (revocado_en IS NOT NULL)),
  CONSTRAINT consentimientos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS consentimientos_paciente
  ON {{schema}}.consentimientos (tenant_id, paciente_id);

CREATE TABLE IF NOT EXISTS {{schema}}.firmas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  encuentro_id uuid,
  consentimiento_id uuid,
  firmante text NOT NULL CHECK (firmante IN ('paciente','responsable','profesional')),
  trazo jsonb,
  imagen_ref text,
  firmado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id)
    REFERENCES {{schema}}.consentimientos (tenant_id, id),
  CHECK ((encuentro_id IS NOT NULL) <> (consentimiento_id IS NOT NULL)),
  CHECK ((trazo IS NOT NULL) OR (imagen_ref IS NOT NULL)),
  CONSTRAINT firmas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS firmas_encuentro
  ON {{schema}}.firmas (tenant_id, encuentro_id) WHERE encuentro_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS firmas_consentimiento
  ON {{schema}}.firmas (tenant_id, consentimiento_id) WHERE consentimiento_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS {{schema}}.adjuntos_clinicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,
  consentimiento_id uuid NOT NULL,
  tipo text NOT NULL,
  archivo_ref text NOT NULL,
  descripcion text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id)
    REFERENCES {{schema}}.encuentros (tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id)
    REFERENCES {{schema}}.consentimientos (tenant_id, id),
  CONSTRAINT adjuntos_clinicos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS adjuntos_clinicos_historia
  ON {{schema}}.adjuntos_clinicos (tenant_id, historia_id);

COMMENT ON TABLE {{schema}}.adjuntos_clinicos IS
  'Adjuntos clínicos amparados en un consentimiento vigente con autoriza_fotos. La validación de vigencia es del servicio (RN-4.14); endpoints de adjuntos diferidos a oleada posterior.';

-- ---------------------------------------------------------------------------
-- Endurecimiento append-only (RN-4.3/4.16). Excepciones controladas:
--   - encuentros: única transición borrador → cerrado (estado y cerrado_en)
--   - consentimientos: única transición vigente → revocado (estado,
--     revocado_en y motivo_revocacion)
--   - hc_respuestas: UPDATE solo mientras el encuentro sigue en borrador
--   - anulación de filas hc_*: UPDATE exclusivo de metadatos de anulación
--     (anulado_en/por/motivo) de NULL a valor, sin tocar ninguna otra columna
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.registro_clinico_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
END
$$;

CREATE OR REPLACE FUNCTION {{schema}}.encuentro_transicion_cierre()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
  END IF;
  IF OLD.estado = 'borrador'
     AND NEW.estado = 'cerrado'
     AND OLD.cerrado_en IS NULL
     AND NEW.cerrado_en IS NOT NULL
     AND NEW.historia_id IS NOT DISTINCT FROM OLD.historia_id
     AND NEW.profesional_id IS NOT DISTINCT FROM OLD.profesional_id
     AND NEW.turno_id IS NOT DISTINCT FROM OLD.turno_id
     AND NEW.tipo IS NOT DISTINCT FROM OLD.tipo
     AND NEW.motivo IS NOT DISTINCT FROM OLD.motivo
     AND NEW.tiempo_evolucion IS NOT DISTINCT FROM OLD.tiempo_evolucion
     AND NEW.plantilla_version_id IS NOT DISTINCT FROM OLD.plantilla_version_id
     AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'encuentro inmutable: la unica transicion permitida es borrador a cerrado';
END
$$;

DROP TRIGGER IF EXISTS encuentros_transicion ON {{schema}}.encuentros;
CREATE TRIGGER encuentros_transicion
  BEFORE UPDATE OR DELETE ON {{schema}}.encuentros
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.encuentro_transicion_cierre();

CREATE OR REPLACE FUNCTION {{schema}}.consentimiento_transicion_revocar()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
  END IF;
  IF OLD.estado = 'vigente'
     AND NEW.estado = 'revocado'
     AND OLD.revocado_en IS NULL
     AND NEW.revocado_en IS NOT NULL
     AND NEW.motivo_revocacion IS NOT NULL
     AND NEW.paciente_id IS NOT DISTINCT FROM OLD.paciente_id
     AND NEW.profesional_id IS NOT DISTINCT FROM OLD.profesional_id
     AND NEW.plantilla_version_id IS NOT DISTINCT FROM OLD.plantilla_version_id
     AND NEW.procedimientos IS NOT DISTINCT FROM OLD.procedimientos
     AND NEW.autoriza_fotos IS NOT DISTINCT FROM OLD.autoriza_fotos
     AND NEW.responsable_id IS NOT DISTINCT FROM OLD.responsable_id
     AND NEW.observaciones IS NOT DISTINCT FROM OLD.observaciones
     AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'consentimiento inmutable: la unica transicion permitida es vigente a revocado';
END
$$;

DROP TRIGGER IF EXISTS consentimientos_transicion ON {{schema}}.consentimientos;
CREATE TRIGGER consentimientos_transicion
  BEFORE UPDATE OR DELETE ON {{schema}}.consentimientos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.consentimiento_transicion_revocar();

-- hc_respuestas: editable solo mientras el encuentro está en borrador; inmutable al cerrar.
CREATE OR REPLACE FUNCTION {{schema}}.respuestas_solo_borrador()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_estado text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
  END IF;
  SELECT estado INTO v_estado
  FROM {{schema}}.encuentros
  WHERE tenant_id = COALESCE(NEW.tenant_id, OLD.tenant_id)
    AND id = COALESCE(NEW.encuentro_id, OLD.encuentro_id);
  IF v_estado IS DISTINCT FROM 'borrador' THEN
    RAISE EXCEPTION 'respuestas inmutables: el encuentro esta cerrado';
  END IF;
  IF NEW.encuentro_id IS DISTINCT FROM OLD.encuentro_id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.plantilla_version_id IS DISTINCT FROM OLD.plantilla_version_id THEN
    RAISE EXCEPTION 'respuestas: encuentro y version no son editables';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS respuestas_solo_borrador ON {{schema}}.hc_respuestas;
CREATE TRIGGER respuestas_solo_borrador
  BEFORE UPDATE OR DELETE ON {{schema}}.hc_respuestas
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.respuestas_solo_borrador();

-- Tablas estrictamente append-only (sin excepción en esta oleada): historias,
-- entradas, fichas, firmas, adjuntos y todas las hc_* del núcleo. La variante de
-- anulación por metadatos de la spec §6.6 queda diferida a la oleada que agregue
-- endpoints de anulación; las columnas anulado_* ya existen para las lecturas
-- de vigencia y esa migración solo reemplazará este trigger.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY['historias_clinicas','entradas_historia','fichas_graficas','firmas','adjuntos_clinicos','hc_antecedentes','hc_alergias','hc_medicaciones','hc_diagnosticos','hc_procedimientos','hc_derivaciones'])
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON {{schema}}.%I', t || '_inmutable', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON {{schema}}.%I FOR EACH ROW EXECUTE FUNCTION {{schema}}.registro_clinico_inmutable()',
      t || '_inmutable', t
    );
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- RLS y grants del núcleo clínico.
--
-- Defensa en profundidad: la política RESTRICTIVE exige que la fila pertenezca
-- a una historia cuyo profesional es el del contexto. Sin contexto de
-- profesional (otros roles, cuentas administrativas) no hay camino SQL de
-- lectura ni escritura para app_user en tablas clínicas: cumple RN-4.2 y la
-- separación de poderes (administrador_institucion sin datos clínicos).
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
  tablas text[] := ARRAY[
    'historias_clinicas','encuentros','entradas_historia','fichas_graficas','hc_respuestas',
    'hc_antecedentes','hc_alergias','hc_medicaciones','hc_diagnosticos','hc_procedimientos',
    'hc_derivaciones','consentimientos','firmas','adjuntos_clinicos',
    'pacientes_contactos_emergencia','pacientes_responsables'
  ];
BEGIN
  FOR t IN SELECT unnest(tablas)
  LOOP
    EXECUTE format('ALTER TABLE {{schema}}.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE {{schema}}.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON {{schema}}.%I', t || '_isolation', t);
    EXECUTE format(
      'CREATE POLICY %I ON {{schema}}.%I FOR ALL TO app_user USING (tenant_id = (SELECT app.current_tenant_id())) WITH CHECK (tenant_id = (SELECT app.current_tenant_id()))',
      t || '_isolation', t
    );
    EXECUTE format('DROP POLICY IF EXISTS %I ON {{schema}}.%I', t || '_definidor', t);
    EXECUTE format(
      'CREATE POLICY %I ON {{schema}}.%I FOR ALL TO PUBLIC USING (tenant_id = %L::uuid AND current_user <> %L) WITH CHECK (tenant_id = %L::uuid AND current_user <> %L)',
      t || '_definidor', t, '{{tenant_id}}', 'app_user', '{{tenant_id}}', 'app_user'
    );
  END LOOP;
END
$$;

-- historias: solo la del profesional tratante.
DROP POLICY IF EXISTS historias_profesional ON {{schema}}.historias_clinicas;
CREATE POLICY historias_profesional ON {{schema}}.historias_clinicas
  AS RESTRICTIVE FOR ALL TO app_user
  USING (profesional_id = (SELECT app.current_profesional_id()))
  WITH CHECK (profesional_id = (SELECT app.current_profesional_id()));

-- encuentros: profesional propio y consistente con la historia.
DROP POLICY IF EXISTS encuentros_profesional ON {{schema}}.encuentros;
CREATE POLICY encuentros_profesional ON {{schema}}.encuentros
  AS RESTRICTIVE FOR ALL TO app_user
  USING (profesional_id = (SELECT app.current_profesional_id()))
  WITH CHECK (
    profesional_id = (SELECT app.current_profesional_id())
    AND EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = encuentros.tenant_id
        AND h.id = encuentros.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  );

-- entradas: profesional propio.
DROP POLICY IF EXISTS entradas_profesional ON {{schema}}.entradas_historia;
CREATE POLICY entradas_profesional ON {{schema}}.entradas_historia
  AS RESTRICTIVE FOR ALL TO app_user
  USING (profesional_id = (SELECT app.current_profesional_id()))
  WITH CHECK (
    profesional_id = (SELECT app.current_profesional_id())
    AND EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = entradas_historia.tenant_id
        AND h.id = entradas_historia.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  );

-- Tablas hijas sin profesional_id directo: visibles solo si pertenecen a una
-- historia/encuentro del profesional del contexto.
DROP POLICY IF EXISTS fichas_profesional ON {{schema}}.fichas_graficas;
CREATE POLICY fichas_profesional ON {{schema}}.fichas_graficas
  AS RESTRICTIVE FOR ALL TO app_user
  USING (EXISTS (
    SELECT 1 FROM {{schema}}.entradas_historia e
    WHERE e.tenant_id = fichas_graficas.tenant_id
      AND e.id = fichas_graficas.entrada_id
      AND e.profesional_id = (SELECT app.current_profesional_id())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM {{schema}}.entradas_historia e
    WHERE e.tenant_id = fichas_graficas.tenant_id
      AND e.id = fichas_graficas.entrada_id
      AND e.profesional_id = (SELECT app.current_profesional_id())
  ));

DROP POLICY IF EXISTS respuestas_profesional ON {{schema}}.hc_respuestas;
CREATE POLICY respuestas_profesional ON {{schema}}.hc_respuestas
  AS RESTRICTIVE FOR ALL TO app_user
  USING (EXISTS (
    SELECT 1 FROM {{schema}}.encuentros enc
    WHERE enc.tenant_id = hc_respuestas.tenant_id
      AND enc.id = hc_respuestas.encuentro_id
      AND enc.profesional_id = (SELECT app.current_profesional_id())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM {{schema}}.encuentros enc
    WHERE enc.tenant_id = hc_respuestas.tenant_id
      AND enc.id = hc_respuestas.encuentro_id
      AND enc.profesional_id = (SELECT app.current_profesional_id())
  ));

-- Núcleo hc_*: la historia es del profesional del contexto.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY['hc_antecedentes','hc_alergias','hc_medicaciones','hc_diagnosticos','hc_procedimientos','hc_derivaciones'])
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON {{schema}}.%I', t || '_profesional', t);
    EXECUTE format(
      'CREATE POLICY %I ON {{schema}}.%I AS RESTRICTIVE FOR ALL TO app_user USING (EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h WHERE h.tenant_id = %I.tenant_id AND h.id = %I.historia_id AND h.profesional_id = (SELECT app.current_profesional_id()))) WITH CHECK (EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h WHERE h.tenant_id = %I.tenant_id AND h.id = %I.historia_id AND h.profesional_id = (SELECT app.current_profesional_id())))',
      t || '_profesional', t, t, t, t, t
    );
  END LOOP;
END
$$;

-- consentimientos: profesional que lo registró (alcance propio).
DROP POLICY IF EXISTS consentimientos_profesional ON {{schema}}.consentimientos;
CREATE POLICY consentimientos_profesional ON {{schema}}.consentimientos
  AS RESTRICTIVE FOR ALL TO app_user
  USING (profesional_id = (SELECT app.current_profesional_id()))
  WITH CHECK (profesional_id = (SELECT app.current_profesional_id()));

-- firmas: del encuentro o consentimiento del profesional del contexto.
DROP POLICY IF EXISTS firmas_profesional ON {{schema}}.firmas;
CREATE POLICY firmas_profesional ON {{schema}}.firmas
  AS RESTRICTIVE FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM {{schema}}.encuentros enc
      WHERE enc.tenant_id = firmas.tenant_id AND enc.id = firmas.encuentro_id
        AND enc.profesional_id = (SELECT app.current_profesional_id())
    )
    OR EXISTS (
      SELECT 1 FROM {{schema}}.consentimientos c
      WHERE c.tenant_id = firmas.tenant_id AND c.id = firmas.consentimiento_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM {{schema}}.encuentros enc
      WHERE enc.tenant_id = firmas.tenant_id AND enc.id = firmas.encuentro_id
        AND enc.profesional_id = (SELECT app.current_profesional_id())
    )
    OR EXISTS (
      SELECT 1 FROM {{schema}}.consentimientos c
      WHERE c.tenant_id = firmas.tenant_id AND c.id = firmas.consentimiento_id
        AND c.profesional_id = (SELECT app.current_profesional_id())
    )
  );

-- adjuntos: historia del profesional del contexto.
DROP POLICY IF EXISTS adjuntos_profesional ON {{schema}}.adjuntos_clinicos;
CREATE POLICY adjuntos_profesional ON {{schema}}.adjuntos_clinicos
  AS RESTRICTIVE FOR ALL TO app_user
  USING (EXISTS (
    SELECT 1 FROM {{schema}}.historias_clinicas h
    WHERE h.tenant_id = adjuntos_clinicos.tenant_id
      AND h.id = adjuntos_clinicos.historia_id
      AND h.profesional_id = (SELECT app.current_profesional_id())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM {{schema}}.historias_clinicas h
    WHERE h.tenant_id = adjuntos_clinicos.tenant_id
      AND h.id = adjuntos_clinicos.historia_id
      AND h.profesional_id = (SELECT app.current_profesional_id())
  ));

-- contactos y responsables: paciente vinculado al profesional por turno o historia.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY['pacientes_contactos_emergencia','pacientes_responsables'])
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON {{schema}}.%I', t || '_profesional', t);
    EXECUTE format(
      'CREATE POLICY %I ON {{schema}}.%I AS RESTRICTIVE FOR ALL TO app_user USING ((SELECT app.current_profesional_id()) IS NULL OR EXISTS (SELECT 1 FROM {{schema}}.turnos tu WHERE tu.tenant_id = %I.tenant_id AND tu.paciente_id = %I.paciente_id AND tu.profesional_id = (SELECT app.current_profesional_id())) OR EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h WHERE h.tenant_id = %I.tenant_id AND h.paciente_id = %I.paciente_id AND h.profesional_id = (SELECT app.current_profesional_id()))) WITH CHECK ((SELECT app.current_profesional_id()) IS NULL OR EXISTS (SELECT 1 FROM {{schema}}.turnos tu WHERE tu.tenant_id = %I.tenant_id AND tu.paciente_id = %I.paciente_id AND tu.profesional_id = (SELECT app.current_profesional_id())) OR EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h WHERE h.tenant_id = %I.tenant_id AND h.paciente_id = %I.paciente_id AND h.profesional_id = (SELECT app.current_profesional_id())))',
      t || '_profesional', t, t, t, t, t, t, t, t, t
    );
  END LOOP;
END
$$;

-- Grants: sin UPDATE ni DELETE en tablas clínicas (RN-4.3/4.16). Las únicas
-- transiciones (cierre del encuentro, revocación del consentimiento, guardado
-- de respuestas en borrador) necesitan UPDATE acotado y el trigger refuerza.
GRANT SELECT, INSERT ON {{schema}}.historias_clinicas TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.encuentros TO app_user;
GRANT SELECT, INSERT ON {{schema}}.entradas_historia TO app_user;
GRANT SELECT, INSERT ON {{schema}}.fichas_graficas TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.hc_respuestas TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_antecedentes TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_alergias TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_medicaciones TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_diagnosticos TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_procedimientos TO app_user;
GRANT SELECT, INSERT ON {{schema}}.hc_derivaciones TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.consentimientos TO app_user;
GRANT SELECT, INSERT ON {{schema}}.firmas TO app_user;
GRANT SELECT, INSERT ON {{schema}}.adjuntos_clinicos TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.pacientes_contactos_emergencia TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.pacientes_responsables TO app_user;
GRANT USAGE ON SEQUENCE {{schema}}.historias_numero_seq TO app_user;

-- ---------------------------------------------------------------------------
-- Endurecimiento de acceso a pacientes (se crea aquí porque la política
-- referencia historias_clinicas). El alta clínica y la edición de datos
-- básicos pasan por el repositorio transaccional; la política restrictiva
-- limita al profesional a pacientes vinculados por turno o historia, y sin
-- contexto de profesional la lectura sigue como en la etapa 2 (minimización
-- en la capa de servicio).
-- ---------------------------------------------------------------------------

-- Diseño de la spec 6.8: sin INSERT directo para app_user. El alta pasa por
-- la función tenant-local SECURITY DEFINER registrar_paciente y la búsqueda
-- exacta por buscar_paciente_por_documento, ambas auditadas en la capa de
-- aplicación. La lectura directa queda limitada al vínculo por turno o por
-- historia con el profesional del contexto.
GRANT UPDATE ON {{schema}}.pacientes TO app_user;

DROP POLICY IF EXISTS pacientes_roles_lectura ON {{schema}}.pacientes;
CREATE POLICY pacientes_roles_lectura ON {{schema}}.pacientes
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND (
      EXISTS (
        SELECT 1 FROM {{schema}}.turnos t
        WHERE t.tenant_id = pacientes.tenant_id
          AND t.paciente_id = pacientes.id
          AND t.profesional_id = (SELECT app.current_profesional_id())
      )
      OR EXISTS (
        SELECT 1 FROM {{schema}}.historias_clinicas h
        WHERE h.tenant_id = pacientes.tenant_id
          AND h.paciente_id = pacientes.id
          AND h.profesional_id = (SELECT app.current_profesional_id())
      )
    )
  )
);

DROP POLICY IF EXISTS pacientes_update_vinculo ON {{schema}}.pacientes;
CREATE POLICY pacientes_update_vinculo ON {{schema}}.pacientes
  AS RESTRICTIVE FOR UPDATE TO app_user
  USING (
    (SELECT app.current_profesional_id()) IS NULL
    OR EXISTS (
      SELECT 1 FROM {{schema}}.turnos t
      WHERE t.tenant_id = pacientes.tenant_id
        AND t.paciente_id = pacientes.id
        AND t.profesional_id = (SELECT app.current_profesional_id())
    )
    OR EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = pacientes.tenant_id
        AND h.paciente_id = pacientes.id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  )
  WITH CHECK (
    (SELECT app.current_profesional_id()) IS NULL
    OR EXISTS (
      SELECT 1 FROM {{schema}}.turnos t
      WHERE t.tenant_id = pacientes.tenant_id
        AND t.paciente_id = pacientes.id
        AND t.profesional_id = (SELECT app.current_profesional_id())
    )
    OR EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = pacientes.tenant_id
        AND h.paciente_id = pacientes.id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  );

-- ---------------------------------------------------------------------------
-- Funciones tenant-local SECURITY DEFINER del alta y la búsqueda exacta
-- (spec 6.8). search_path vacío y calificación completa; la política
-- pacientes_definidor (etapa 2) habilita al rol owner sobre la tabla.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.registrar_paciente(
  p_documento_tipo text,
  p_documento_numero text,
  p_nombre_completo text,
  p_telefono text,
  p_fecha_nacimiento date,
  p_ocupacion text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  -- ON CONFLICT DO NOTHING evita abortar la transacción del llamador: un
  -- documento repetido devuelve NULL y la API responde 409 PACIENTE_EXISTENTE
  -- resolviendo el pacienteId con la búsqueda exacta.
  INSERT INTO {{schema}}.pacientes (
    tenant_id, documento_tipo, documento_numero, nombre_completo, telefono,
    fecha_nacimiento, ocupacion
  )
  VALUES (
    '{{tenant_id}}'::uuid, p_documento_tipo, p_documento_numero, p_nombre_completo,
    p_telefono, p_fecha_nacimiento, p_ocupacion
  )
  ON CONFLICT (tenant_id, documento_tipo, documento_numero) DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.registrar_paciente(text, text, text, text, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.registrar_paciente(text, text, text, text, date, text) TO app_user;

CREATE OR REPLACE FUNCTION {{schema}}.buscar_paciente_por_documento(
  p_documento_tipo text,
  p_documento_numero text
)
RETURNS TABLE (
  id uuid,
  documento_tipo text,
  documento_numero text,
  nombre_completo text,
  telefono text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT p.id, p.documento_tipo, p.documento_numero, p.nombre_completo, p.telefono
  FROM {{schema}}.pacientes p
  WHERE p.tenant_id = '{{tenant_id}}'::uuid
    AND p.documento_tipo = p_documento_tipo
    AND p.documento_numero = p_documento_numero
    AND p.eliminado_en IS NULL
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION {{schema}}.buscar_paciente_por_documento(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION {{schema}}.buscar_paciente_por_documento(text, text) TO app_user;
