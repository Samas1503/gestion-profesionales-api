-- Template tenant · archivos subidos por la institución.
-- El binario vive en UPLOADS_DIR fuera de la base; acá se guarda metadata,
-- hash y ruta relativa para trazabilidad. Se renderiza {{schema}}/{{tenant_id}}.

CREATE TABLE IF NOT EXISTS {{schema}}.archivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  contexto text NOT NULL CHECK (contexto IN (
    'usuarios/foto',
    'profesionales/foto',
    'documentos/legajo',
    'historias-clinicas/imagen',
    'contenidos/curso',
    'contenidos/evento',
    'contenidos/general'
  )),
  entidad_tipo text,
  entidad_id uuid,
  nombre_original text NOT NULL,
  mime_type text NOT NULL,
  extension text NOT NULL,
  tamano_bytes integer NOT NULL CHECK (tamano_bytes > 0 AND tamano_bytes <= 52428800),
  sha256 char(64) NOT NULL,
  ruta_relativa text NOT NULL,
  subido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT archivos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CONSTRAINT archivos_entidad_chk CHECK (
    (entidad_tipo IS NULL AND entidad_id IS NULL)
    OR (entidad_tipo IS NOT NULL AND entidad_id IS NOT NULL)
  ),
  CONSTRAINT archivos_sha256_chk CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT archivos_ruta_chk CHECK (
    length(ruta_relativa) <= 500
    AND ruta_relativa !~ '(^|/)\.\.(/|$)'
    AND ruta_relativa !~ '^/'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS archivos_ruta_unica_idx
  ON {{schema}}.archivos (tenant_id, ruta_relativa);
CREATE INDEX IF NOT EXISTS archivos_contexto_idx
  ON {{schema}}.archivos (tenant_id, contexto, created_at DESC);
CREATE INDEX IF NOT EXISTS archivos_entidad_idx
  ON {{schema}}.archivos (tenant_id, entidad_tipo, entidad_id)
  WHERE entidad_id IS NOT NULL;

DROP TRIGGER IF EXISTS archivos_set_updated_at ON {{schema}}.archivos;
CREATE TRIGGER archivos_set_updated_at
  BEFORE UPDATE ON {{schema}}.archivos
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

ALTER TABLE {{schema}}.archivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.archivos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS archivos_isolation ON {{schema}}.archivos;
CREATE POLICY archivos_isolation ON {{schema}}.archivos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS archivos_roles_lectura ON {{schema}}.archivos;
CREATE POLICY archivos_roles_lectura ON {{schema}}.archivos
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

DROP POLICY IF EXISTS archivos_roles_alta ON {{schema}}.archivos;
CREATE POLICY archivos_roles_alta ON {{schema}}.archivos
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('profesional'))
  OR (SELECT app.tiene_rol('sistema'))
);

GRANT SELECT, INSERT ON {{schema}}.archivos TO app_user;
REVOKE ALL ON {{schema}}.archivos FROM PUBLIC, anon, authenticated;
