-- Template tenant · plantillas de historia clínica configurables (etapa 4, anexo B).
--
-- Se renderiza por institución reemplazando {{schema}} y {{tenant_id}}.
-- Contenido:
--   - plantillas_hc + versiones/secciones/campos/layouts (versionado inmutable)
--   - plantilla_hc_obligatoriedad_tenant (endurecimiento por tenant, RN-4B.5)
--   - consentimiento_plantillas + versiones (texto legal versionado, RN-4B.17)
--   - catalogo_hc_ajustes y catalogo_hc_items_tenant (ajustes e ítems propios;
--     las bases de plataforma viven en control plane: public.catalogos_hc)
--
-- Traducción física ADR 0020: no hay filas con tenant_id nulo ni tablas mezcladas;
-- toda la configuración es propia del tenant. La primera instancia podologia-jujuy
-- se siembra copiando la base pública en la migración de semilla posterior.
-- Las versiones publicadas/retiradas son inmutables por trigger; la corrección
-- de un borrador se hace antes de publicar o en una versión nueva (RN-4B.1/4B.2).

-- ---------------------------------------------------------------------------
-- plantillas_hc
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.plantillas_hc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9-]{2,40}$'),
  nombre text NOT NULL,
  especialidad text NOT NULL,
  origen_base_version_id uuid,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  CONSTRAINT plantillas_hc_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE UNIQUE INDEX IF NOT EXISTS plantillas_hc_codigo_uq
  ON {{schema}}.plantillas_hc (tenant_id, codigo) WHERE eliminado_en IS NULL;

COMMENT ON COLUMN {{schema}}.plantillas_hc.origen_base_version_id IS
  'Versión de plantilla base de plataforma de la que se copió, si aplica (trazabilidad RN-4B.8).';

CREATE TABLE IF NOT EXISTS {{schema}}.plantilla_hc_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  plantilla_id uuid NOT NULL,
  numero int NOT NULL CHECK (numero >= 1),
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','publicada','retirada')),
  json_schema jsonb,
  publicada_en timestamptz,
  publicada_por uuid,
  retirada_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  UNIQUE (plantilla_id, numero),
  FOREIGN KEY (tenant_id, plantilla_id)
    REFERENCES {{schema}}.plantillas_hc (tenant_id, id),
  CONSTRAINT plantilla_hc_versiones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
-- A lo sumo una vigente (publicada y no retirada) por plantilla (RN-4B.9).
CREATE UNIQUE INDEX IF NOT EXISTS plantilla_hc_versiones_vigente
  ON {{schema}}.plantilla_hc_versiones (tenant_id, plantilla_id) WHERE estado = 'publicada';
CREATE INDEX IF NOT EXISTS plantilla_hc_versiones_plantilla
  ON {{schema}}.plantilla_hc_versiones (tenant_id, plantilla_id);

CREATE TABLE IF NOT EXISTS {{schema}}.plantilla_hc_secciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  version_id uuid NOT NULL,
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9_]{2,40}$'),
  titulo text NOT NULL,
  orden int NOT NULL,
  bloque_nucleo text CHECK (bloque_nucleo IN ('paciente','encuentro','motivo','antecedentes',
    'alergias_medicacion','examen','diagnostico','plan','evolucion','consentimiento',
    'adjuntos','firma','ninguno')),
  condicion_visible jsonb,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  UNIQUE (version_id, codigo),
  FOREIGN KEY (tenant_id, version_id)
    REFERENCES {{schema}}.plantilla_hc_versiones (tenant_id, id),
  CONSTRAINT plantilla_hc_secciones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS plantilla_hc_secciones_version
  ON {{schema}}.plantilla_hc_secciones (tenant_id, version_id);

CREATE TABLE IF NOT EXISTS {{schema}}.plantilla_hc_campos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  seccion_id uuid NOT NULL,
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9_]{2,40}$'),
  etiqueta text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('texto_corto','texto_largo','numero','fecha','fecha_hora',
    'booleano','opcion_unica','opcion_multiple','escala','bilateral','zona_corporal',
    'tabla_repetible','firma','adjunto','cie10')),
  orden int NOT NULL,
  obligatorio boolean NOT NULL DEFAULT false,
  opciones jsonb,
  validaciones jsonb,
  lateralidad boolean NOT NULL DEFAULT false,
  zona_codigo text,
  nucleo_destino text CHECK (nucleo_destino IN ('hc_antecedentes','hc_alergias','hc_medicaciones',
    'hc_diagnosticos','hc_procedimientos','hc_derivaciones')),
  condicion_visible jsonb,
  fhir_path text,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  UNIQUE (seccion_id, codigo),
  FOREIGN KEY (tenant_id, seccion_id)
    REFERENCES {{schema}}.plantilla_hc_secciones (tenant_id, id),
  CONSTRAINT plantilla_hc_campos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE INDEX IF NOT EXISTS plantilla_hc_campos_seccion
  ON {{schema}}.plantilla_hc_campos (tenant_id, seccion_id);

CREATE TABLE IF NOT EXISTS {{schema}}.plantilla_hc_obligatoriedad_tenant (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  plantilla_id uuid NOT NULL,
  campo_codigo text NOT NULL,
  obligatorio boolean NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, plantilla_id, campo_codigo),
  CONSTRAINT plantilla_hc_oblig_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE IF NOT EXISTS {{schema}}.plantilla_hc_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  version_id uuid NOT NULL,
  nombre text NOT NULL,
  definicion jsonb NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, version_id)
    REFERENCES {{schema}}.plantilla_hc_versiones (tenant_id, id),
  CONSTRAINT plantilla_hc_layouts_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

-- ---------------------------------------------------------------------------
-- Catálogos: ajustes del tenant sobre las bases de plataforma + ítems propios.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.catalogo_hc_ajustes (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  catalogo_codigo text NOT NULL,
  item_codigo text NOT NULL,
  accion text NOT NULL CHECK (accion IN ('ocultar','renombrar','reordenar','desactivar')),
  etiqueta text,
  orden int,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, catalogo_codigo, item_codigo, accion),
  CONSTRAINT catalogo_hc_ajustes_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE IF NOT EXISTS {{schema}}.catalogo_hc_items_tenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  catalogo_codigo text NOT NULL,
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9_]{2,60}$'),
  etiqueta text NOT NULL,
  orden int NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  ambito text CHECK (ambito IN ('personal','familiar','ambos')),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT catalogo_hc_items_tenant_uq UNIQUE (tenant_id, catalogo_codigo, codigo),
  CONSTRAINT catalogo_hc_items_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

-- ---------------------------------------------------------------------------
-- Plantillas de consentimiento informado (versionado propio, RN-4B.17).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.consentimiento_plantillas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9-]{2,40}$'),
  nombre text NOT NULL,
  procedimientos jsonb NOT NULL DEFAULT '[]'::jsonb,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT consentimiento_plantillas_uq UNIQUE (tenant_id, codigo),
  CONSTRAINT consentimiento_plantillas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE IF NOT EXISTS {{schema}}.consentimiento_plantilla_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  consentimiento_plantilla_id uuid NOT NULL,
  numero int NOT NULL CHECK (numero >= 1),
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','publicada','retirada')),
  texto_legal text NOT NULL,
  opciones_procedimiento jsonb NOT NULL DEFAULT '[]'::jsonb,
  exige_tutor_menor boolean NOT NULL DEFAULT true,
  publicada_en timestamptz,
  retirada_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, id),
  UNIQUE (consentimiento_plantilla_id, numero),
  FOREIGN KEY (tenant_id, consentimiento_plantilla_id)
    REFERENCES {{schema}}.consentimiento_plantillas (tenant_id, id),
  CONSTRAINT consent_plantilla_versiones_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE UNIQUE INDEX IF NOT EXISTS consent_plantilla_versiones_vigente
  ON {{schema}}.consentimiento_plantilla_versiones (tenant_id, consentimiento_plantilla_id)
  WHERE estado = 'publicada';

-- ---------------------------------------------------------------------------
-- Inmutabilidad de lo publicado (RN-4B.1): trigger genérico por tabla padre.
-- Transiciones permitidas en versiones de plantilla hc:
--   borrador → publicada (solo estado, publicada_en/por, json_schema)
--   publicada → retirada (solo estado, retirada_en)
--   borrador: borrado lógico de nunca publicados (solo columnas de borrado)
-- Todo lo demás se rechaza. Hijas (secciones/campos/layouts) no admiten
-- INSERT/UPDATE/DELETE cuando la versión padre no está en borrador.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION {{schema}}.plantilla_version_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'version de plantilla inmutable: no se permite DELETE';
  END IF;
  IF OLD.estado = 'borrador' THEN
    IF NEW.estado = 'publicada' THEN
      -- publicación: solo cambian estado, publicada_en/por y json_schema
      IF NEW.numero IS DISTINCT FROM OLD.numero
         OR NEW.plantilla_id IS DISTINCT FROM OLD.plantilla_id
         OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
        RAISE EXCEPTION 'version de plantilla inmutable: contenido no editable en publicacion';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.estado = 'borrador'
       AND NEW.eliminado_en IS NOT NULL
       AND OLD.eliminado_en IS NULL THEN
      -- borrado lógico de un borrador nunca publicado (RN-4B.26)
      RETURN NEW;
    END IF;
    IF NEW.estado = 'borrador' AND NEW.eliminado_en IS NULL THEN
      -- edición de metadatos del borrador antes de publicar
      IF NEW.numero IS DISTINCT FROM OLD.numero
         OR NEW.plantilla_id IS DISTINCT FROM OLD.plantilla_id
         OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.publicada_en IS DISTINCT FROM OLD.publicada_en THEN
        RAISE EXCEPTION 'version de plantilla inmutable: campos de publicacion no editables en borrador';
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'version de plantilla inmutable: transicion no permitida';
  END IF;
  IF OLD.estado = 'publicada' THEN
    IF NEW.estado = 'retirada'
       AND NEW.numero IS NOT DISTINCT FROM OLD.numero
       AND NEW.plantilla_id IS NOT DISTINCT FROM OLD.plantilla_id
       AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
       AND NEW.json_schema IS NOT DISTINCT FROM OLD.json_schema
       AND NEW.publicada_en IS NOT DISTINCT FROM OLD.publicada_en THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'version publicada inmutable';
  END IF;
  -- retirada: inmutable para siempre
  RAISE EXCEPTION 'version retirada inmutable';
END
$$;

DROP TRIGGER IF EXISTS plantilla_hc_versiones_inmutable ON {{schema}}.plantilla_hc_versiones;
CREATE TRIGGER plantilla_hc_versiones_inmutable
  BEFORE UPDATE OR DELETE ON {{schema}}.plantilla_hc_versiones
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.plantilla_version_inmutable();

-- Variante para versiones de consentimiento: el texto legal queda congelado al
-- publicar; solo se permiten las mismas transiciones de estado.
CREATE OR REPLACE FUNCTION {{schema}}.consentimiento_version_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'version de consentimiento inmutable: no se permite DELETE';
  END IF;
  IF OLD.estado = 'borrador' THEN
    IF NEW.estado = 'publicada'
       AND NEW.numero IS NOT DISTINCT FROM OLD.numero
       AND NEW.consentimiento_plantilla_id IS NOT DISTINCT FROM OLD.consentimiento_plantilla_id
       AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id THEN
      RETURN NEW;
    END IF;
    IF NEW.estado = 'borrador' THEN
      IF NEW.numero IS DISTINCT FROM OLD.numero
         OR NEW.consentimiento_plantilla_id IS DISTINCT FROM OLD.consentimiento_plantilla_id
         OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
         OR NEW.publicada_en IS DISTINCT FROM OLD.publicada_en THEN
        RAISE EXCEPTION 'version de consentimiento inmutable: campos de publicacion no editables en borrador';
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'version de consentimiento inmutable: transicion no permitida';
  END IF;
  IF OLD.estado = 'publicada' THEN
    IF NEW.estado = 'retirada'
       AND NEW.numero IS NOT DISTINCT FROM OLD.numero
       AND NEW.texto_legal IS NOT DISTINCT FROM OLD.texto_legal
       AND NEW.opciones_procedimiento IS NOT DISTINCT FROM OLD.opciones_procedimiento
       AND NEW.publicada_en IS NOT DISTINCT FROM OLD.publicada_en THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'version publicada inmutable';
  END IF;
  RAISE EXCEPTION 'version retirada inmutable';
END
$$;

DROP TRIGGER IF EXISTS consent_plantilla_versiones_inmutable ON {{schema}}.consentimiento_plantilla_versiones;
CREATE TRIGGER consent_plantilla_versiones_inmutable
  BEFORE UPDATE OR DELETE ON {{schema}}.consentimiento_plantilla_versiones
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.consentimiento_version_inmutable();

-- Hijas de versiones de plantilla hc: solo editables mientras la versión está en borrador.
CREATE OR REPLACE FUNCTION {{schema}}.hija_de_version_borrador()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_version_id uuid;
  v_estado text;
BEGIN
  v_version_id := COALESCE(NEW.version_id, OLD.version_id);
  SELECT estado INTO v_estado
  FROM {{schema}}.plantilla_hc_versiones
  WHERE id = v_version_id;
  IF v_estado IS DISTINCT FROM 'borrador' THEN
    RAISE EXCEPTION 'version publicada o retirada: definicion inmutable';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS secciones_solo_borrador ON {{schema}}.plantilla_hc_secciones;
CREATE TRIGGER secciones_solo_borrador
  BEFORE INSERT OR UPDATE OR DELETE ON {{schema}}.plantilla_hc_secciones
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.hija_de_version_borrador();

-- campos se vinculan a la versión a través de la sección.
CREATE OR REPLACE FUNCTION {{schema}}.campo_de_version_borrador()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_estado text;
BEGIN
  SELECT v.estado INTO v_estado
  FROM {{schema}}.plantilla_hc_versiones v
  JOIN {{schema}}.plantilla_hc_secciones sec
    ON sec.tenant_id = v.tenant_id AND sec.version_id = v.id
  WHERE sec.tenant_id = COALESCE(NEW.tenant_id, OLD.tenant_id)
    AND sec.id = COALESCE(NEW.seccion_id, OLD.seccion_id);
  IF v_estado IS DISTINCT FROM 'borrador' THEN
    RAISE EXCEPTION 'version publicada o retirada: definicion inmutable';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS campos_solo_borrador ON {{schema}}.plantilla_hc_campos;
CREATE TRIGGER campos_solo_borrador
  BEFORE INSERT OR UPDATE OR DELETE ON {{schema}}.plantilla_hc_campos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.campo_de_version_borrador();

DROP TRIGGER IF EXISTS layouts_solo_borrador ON {{schema}}.plantilla_hc_layouts;
CREATE TRIGGER layouts_solo_borrador
  BEFORE INSERT OR UPDATE OR DELETE ON {{schema}}.plantilla_hc_layouts
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.hija_de_version_borrador();

-- ---------------------------------------------------------------------------
-- RLS y grants. La configuración no es dato clínico (RN-4B.19): el aislamiento
-- es por tenant y el control fino por rol queda en los guards de permisos.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT unnest(ARRAY[
      'plantillas_hc','plantilla_hc_versiones','plantilla_hc_secciones','plantilla_hc_campos',
      'plantilla_hc_obligatoriedad_tenant','plantilla_hc_layouts',
      'catalogo_hc_ajustes','catalogo_hc_items_tenant',
      'consentimiento_plantillas','consentimiento_plantilla_versiones'
    ])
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

GRANT SELECT, INSERT, UPDATE ON {{schema}}.plantillas_hc TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.plantilla_hc_versiones TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.plantilla_hc_secciones TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.plantilla_hc_campos TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.plantilla_hc_obligatoriedad_tenant TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.plantilla_hc_layouts TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON {{schema}}.catalogo_hc_ajustes TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.catalogo_hc_items_tenant TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.consentimiento_plantillas TO app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.consentimiento_plantilla_versiones TO app_user;
