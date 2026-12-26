-- Template tenant · declaración jurada de lugar de atención y tratamientos a
-- domicilio (RN-3.25 a RN-3.30, ADR 0032).
--
-- Estrictamente interna/legal: ninguna función pública la lee y las políticas
-- la limitan a directivos, administración y el propio declarante. Las
-- declaraciones firmadas son versiones append-only: no se editan ni se borran;
-- al presentar una nueva, la anterior queda reemplazada conservando historial.
--
-- El texto legal es configurable por versión porque PA-3.18 deja abierta la
-- redacción definitiva. La versión 1 sembrada acá es un placeholder PROVISIONAL
-- claramente marcado: no es texto legal oficial y la institución debe
-- reemplazarlo creando una nueva versión antes del uso operativo formal.

-- ---------------------------------------------------------------------------
-- declaracion_jurada_textos: versiones configurables del texto. El contenido
-- de una versión no se edita jamás; lo único mutable es la marca de vigencia.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.declaracion_jurada_textos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  version integer NOT NULL CHECK (version > 0),
  texto text NOT NULL CHECK (char_length(btrim(texto)) BETWEEN 20 AND 20000),
  vigente boolean NOT NULL DEFAULT false,
  creado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, version),
  CONSTRAINT ddjj_textos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

COMMENT ON TABLE {{schema}}.declaracion_jurada_textos IS
  'Versiones configurables del texto legal de la declaración jurada. Contenido inmutable; solo cambia la marca de vigencia.';
COMMENT ON COLUMN {{schema}}.declaracion_jurada_textos.creado_por IS
  'Referencia lógica a public.usuarios.id; nulo en la versión provisional sembrada por el sistema.';

-- Una sola versión vigente por tenant.
CREATE UNIQUE INDEX IF NOT EXISTS ddjj_textos_vigente_uk
  ON {{schema}}.declaracion_jurada_textos (tenant_id)
  WHERE vigente;

-- Contenido inmutable: solo puede cambiar la marca de vigencia.
CREATE OR REPLACE FUNCTION {{schema}}.ddjj_textos_proteger_contenido()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.version IS DISTINCT FROM OLD.version
     OR NEW.texto IS DISTINCT FROM OLD.texto
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.creado_por IS DISTINCT FROM OLD.creado_por THEN
    RAISE EXCEPTION 'El contenido de una versión del texto de declaración jurada es inmutable'
      USING ERRCODE = 'raise_exception';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ddjj_textos_contenido_inmutable ON {{schema}}.declaracion_jurada_textos;
CREATE TRIGGER ddjj_textos_contenido_inmutable
  BEFORE UPDATE ON {{schema}}.declaracion_jurada_textos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.ddjj_textos_proteger_contenido();

ALTER TABLE {{schema}}.declaracion_jurada_textos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.declaracion_jurada_textos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ddjj_textos_isolation ON {{schema}}.declaracion_jurada_textos;
CREATE POLICY ddjj_textos_isolation ON {{schema}}.declaracion_jurada_textos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Lectura: directivos, administración y el profesional que debe firmarla.
DROP POLICY IF EXISTS ddjj_textos_roles_lectura ON {{schema}}.declaracion_jurada_textos;
CREATE POLICY ddjj_textos_roles_lectura ON {{schema}}.declaracion_jurada_textos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS ddjj_textos_roles_alta ON {{schema}}.declaracion_jurada_textos;
CREATE POLICY ddjj_textos_roles_alta ON {{schema}}.declaracion_jurada_textos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('sistema'))
);

-- Solo para conmutar la vigencia; el trigger protege el contenido.
DROP POLICY IF EXISTS ddjj_textos_roles_edicion ON {{schema}}.declaracion_jurada_textos;
CREATE POLICY ddjj_textos_roles_edicion ON {{schema}}.declaracion_jurada_textos
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('sistema'))
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('sistema'))
);

REVOKE ALL ON {{schema}}.declaracion_jurada_textos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.declaracion_jurada_textos TO app_user;
REVOKE DELETE, TRUNCATE ON {{schema}}.declaracion_jurada_textos FROM app_user;

-- Versión inicial provisional configurable (PA-3.18 abierto): queda vigente
-- para que el circuito exista de punta a punta, y el propio texto advierte que
-- no es la redacción legal definitiva.
INSERT INTO {{schema}}.declaracion_jurada_textos (tenant_id, version, texto, vigente, creado_por)
SELECT
  '{{tenant_id}}'::uuid,
  1,
  'TEXTO PROVISIONAL CONFIGURABLE POR LA INSTITUCIÓN. Esta redacción no es el texto legal definitivo de la declaración jurada: la institución debe reemplazarla por la versión aprobada antes del uso operativo formal. '
    || 'El declarante manifiesta bajo juramento que los datos declarados en este formulario sobre su o sus consultorios de atención y/o la realización de tratamientos a domicilio son veraces, '
    || 'y se compromete a presentar una nueva declaración cuando esos datos cambien.',
  true,
  null
ON CONFLICT (tenant_id, version) DO NOTHING;

-- ---------------------------------------------------------------------------
-- declaraciones_juradas: registro versionado e inmutable de las aceptaciones.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS {{schema}}.declaraciones_juradas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  texto_id uuid NOT NULL,
  texto_version integer NOT NULL,
  texto_snapshot text NOT NULL,
  modalidad text NOT NULL CHECK (modalidad IN ('consultorio', 'domicilio', 'ambos')),
  detalle text CHECK (detalle IS NULL OR char_length(btrim(detalle)) BETWEEN 2 AND 2000),
  metodo text NOT NULL DEFAULT 'aceptacion_digital' CHECK (metodo IN ('aceptacion_digital')),
  evidencia jsonb NOT NULL,
  usuario_id uuid NOT NULL,
  aceptada_en timestamptz NOT NULL DEFAULT now(),
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente', 'reemplazada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT ddjj_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  -- Coherencia declarativa: si atiende en consultorio debe detallarlo; el
  -- detalle es interno/legal y jamás se publica.
  CONSTRAINT ddjj_detalle_coherente_chk CHECK (
    (modalidad IN ('consultorio', 'ambos') AND detalle IS NOT NULL AND char_length(btrim(detalle)) >= 2)
    OR modalidad = 'domicilio'
  ),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, texto_id)
    REFERENCES {{schema}}.declaracion_jurada_textos (tenant_id, id)
);

COMMENT ON TABLE {{schema}}.declaraciones_juradas IS
  'Declaraciones juradas firmadas/aceptadas. Append-only: nunca se editan ni se borran; una nueva presentación reemplaza la vigente conservando el historial.';
COMMENT ON COLUMN {{schema}}.declaraciones_juradas.detalle IS
  'Detalle interno/legal de consultorio(s) o localidad(es) de atención. Nunca se expone en endpoints públicos.';
COMMENT ON COLUMN {{schema}}.declaraciones_juradas.evidencia IS
  'Metadatos del medio de aceptación (ip y user-agent de la sesión autenticada). Interno/legal.';
COMMENT ON COLUMN {{schema}}.declaraciones_juradas.usuario_id IS
  'Referencia lógica a public.usuarios.id del declarante autenticado.';
COMMENT ON COLUMN {{schema}}.declaraciones_juradas.texto_snapshot IS
  'Copia inmutable del texto aceptado: sobrevive aunque la versión del texto quede histórica.';

-- Una sola declaración vigente por profesional.
CREATE UNIQUE INDEX IF NOT EXISTS ddjj_vigente_por_profesional_uk
  ON {{schema}}.declaraciones_juradas (tenant_id, profesional_id)
  WHERE estado = 'vigente';

CREATE INDEX IF NOT EXISTS ddjj_profesional_historial_idx
  ON {{schema}}.declaraciones_juradas (tenant_id, profesional_id, aceptada_en DESC, id);
CREATE INDEX IF NOT EXISTS ddjj_tenant_listado_idx
  ON {{schema}}.declaraciones_juradas (tenant_id, aceptada_en DESC, id);

-- Append-only: lo único permitido es la transición vigente -> reemplazada.
CREATE OR REPLACE FUNCTION {{schema}}.ddjj_proteger_versiones()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Las declaraciones juradas no se borran: son versiones append-only'
      USING ERRCODE = 'raise_exception';
  END IF;
  IF NEW.estado = 'reemplazada' AND OLD.estado = 'vigente'
     AND NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
     AND NEW.profesional_id IS NOT DISTINCT FROM OLD.profesional_id
     AND NEW.texto_id IS NOT DISTINCT FROM OLD.texto_id
     AND NEW.texto_version IS NOT DISTINCT FROM OLD.texto_version
     AND NEW.texto_snapshot IS NOT DISTINCT FROM OLD.texto_snapshot
     AND NEW.modalidad IS NOT DISTINCT FROM OLD.modalidad
     AND NEW.detalle IS NOT DISTINCT FROM OLD.detalle
     AND NEW.metodo IS NOT DISTINCT FROM OLD.metodo
     AND NEW.evidencia IS NOT DISTINCT FROM OLD.evidencia
     AND NEW.usuario_id IS NOT DISTINCT FROM OLD.usuario_id
     AND NEW.aceptada_en IS NOT DISTINCT FROM OLD.aceptada_en
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Las declaraciones juradas firmadas son inmutables: solo vigente -> reemplazada'
    USING ERRCODE = 'raise_exception';
END;
$$;

DROP TRIGGER IF EXISTS ddjj_versiones_inmutables ON {{schema}}.declaraciones_juradas;
CREATE TRIGGER ddjj_versiones_inmutables
  BEFORE UPDATE OR DELETE ON {{schema}}.declaraciones_juradas
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.ddjj_proteger_versiones();

ALTER TABLE {{schema}}.declaraciones_juradas ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.declaraciones_juradas FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ddjj_isolation ON {{schema}}.declaraciones_juradas;
CREATE POLICY ddjj_isolation ON {{schema}}.declaraciones_juradas
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

-- Lectura: directivos/administración ven todas las del tenant; el profesional
-- solo las propias. Jamás hay lectura pública ni de otros roles.
DROP POLICY IF EXISTS ddjj_roles_lectura ON {{schema}}.declaraciones_juradas;
CREATE POLICY ddjj_roles_lectura ON {{schema}}.declaraciones_juradas
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

-- Presentación: el propio profesional autenticado firma su declaración.
DROP POLICY IF EXISTS ddjj_roles_alta ON {{schema}}.declaraciones_juradas;
CREATE POLICY ddjj_roles_alta ON {{schema}}.declaraciones_juradas
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
    AND usuario_id = (SELECT app.current_user_id())
  )
);

-- La presentación reemplaza la vigente anterior en la misma transacción; el
-- trigger limita el UPDATE a esa única transición.
DROP POLICY IF EXISTS ddjj_roles_edicion ON {{schema}}.declaraciones_juradas;
CREATE POLICY ddjj_roles_edicion ON {{schema}}.declaraciones_juradas
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
)
WITH CHECK (
  (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

REVOKE ALL ON {{schema}}.declaraciones_juradas FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.declaraciones_juradas TO app_user;
REVOKE DELETE, TRUNCATE ON {{schema}}.declaraciones_juradas FROM app_user;
