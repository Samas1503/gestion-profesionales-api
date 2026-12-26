-- Template tenant · registro append-only de afecciones codificadas CIE-10
-- (etapa 4, anexo A). Linaje de eventos por afeccion_id: registrada,
-- actualizada, resuelta, anulada; el estado vigente es el último evento.
-- Nunca hay UPDATE ni DELETE (RN-4A.3). seq monótono por tenant para deltas
-- y reanudación del stream (RN-4A.9).

CREATE SEQUENCE IF NOT EXISTS {{schema}}.afecciones_seq;

CREATE TABLE IF NOT EXISTS {{schema}}.afecciones_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint NOT NULL DEFAULT nextval('{{schema}}.afecciones_seq'),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  afeccion_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('registrada','actualizada','resuelta','anulada')),
  zona_id uuid NOT NULL REFERENCES public.catalogo_zonas (id),
  codigo_id uuid NOT NULL REFERENCES public.catalogo_codigos (id),
  lateralidad text NOT NULL CHECK (lateralidad IN ('izquierdo','derecho')),
  severidad text NOT NULL DEFAULT 'no_especificada'
    CHECK (severidad IN ('leve','moderada','severa','no_especificada')),
  nota text CHECK (nota IS NULL OR char_length(nota) <= 1000),
  motivo text CHECK (motivo IS NULL OR char_length(motivo) BETWEEN 1 AND 300),
  entrada_id uuid,
  fecha_atencion date NOT NULL,
  profesional_id uuid NOT NULL,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT afecciones_eventos_seq_uq UNIQUE (tenant_id, seq),
  FOREIGN KEY (tenant_id, historia_id)
    REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, entrada_id)
    REFERENCES {{schema}}.entradas_historia (tenant_id, id),
  CHECK (tipo NOT IN ('actualizada','anulada') OR motivo IS NOT NULL),
  CONSTRAINT afecciones_eventos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
CREATE UNIQUE INDEX IF NOT EXISTS afecciones_eventos_linaje_uq
  ON {{schema}}.afecciones_eventos (tenant_id, afeccion_id, seq);
CREATE INDEX IF NOT EXISTS afecciones_eventos_historia
  ON {{schema}}.afecciones_eventos (tenant_id, historia_id, seq);
CREATE INDEX IF NOT EXISTS afecciones_eventos_linaje
  ON {{schema}}.afecciones_eventos (tenant_id, afeccion_id, seq);

COMMENT ON TABLE {{schema}}.afecciones_eventos IS
  'Linaje append-only de afecciones: cada evento repite zona/codigo/lateralidad/severidad con los valores completos posteriores al cambio, así el estado vigente es la lectura del último evento del linaje.';

-- Vista del estado vigente por linaje (security_invoker: hereda las políticas
-- de la tabla base, ningún bypass).
CREATE OR REPLACE VIEW {{schema}}.afecciones_vigentes
WITH (security_invoker = true) AS
SELECT DISTINCT ON (ae.tenant_id, ae.afeccion_id)
  ae.tenant_id,
  ae.afeccion_id,
  ae.id AS ultimo_evento_id,
  ae.seq,
  ae.historia_id,
  CASE
    WHEN ae.tipo IN ('registrada','actualizada') THEN 'vigente'
    ELSE ae.tipo
  END AS estado,
  ae.tipo AS ultimo_tipo,
  ae.zona_id,
  ae.codigo_id,
  ae.lateralidad,
  ae.severidad,
  ae.nota,
  ae.entrada_id,
  ae.fecha_atencion,
  ae.profesional_id,
  ae.creado_en AS actualizada_en
FROM {{schema}}.afecciones_eventos ae
ORDER BY ae.tenant_id, ae.afeccion_id, ae.seq DESC;

-- Append-only puro: sin UPDATE ni DELETE jamás (RN-4A.3).
DROP TRIGGER IF EXISTS afecciones_eventos_inmutable ON {{schema}}.afecciones_eventos;
CREATE TRIGGER afecciones_eventos_inmutable
  BEFORE UPDATE OR DELETE ON {{schema}}.afecciones_eventos
  FOR EACH ROW EXECUTE FUNCTION {{schema}}.registro_clinico_inmutable();

ALTER TABLE {{schema}}.afecciones_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.afecciones_eventos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS afecciones_eventos_isolation ON {{schema}}.afecciones_eventos;
CREATE POLICY afecciones_eventos_isolation ON {{schema}}.afecciones_eventos
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS afecciones_eventos_definidor ON {{schema}}.afecciones_eventos;
CREATE POLICY afecciones_eventos_definidor ON {{schema}}.afecciones_eventos
  FOR ALL TO PUBLIC
  USING (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user')
  WITH CHECK (tenant_id = '{{tenant_id}}'::uuid AND current_user <> 'app_user');

DROP POLICY IF EXISTS afecciones_eventos_profesional ON {{schema}}.afecciones_eventos;
CREATE POLICY afecciones_eventos_profesional ON {{schema}}.afecciones_eventos
  AS RESTRICTIVE FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = afecciones_eventos.tenant_id
        AND h.id = afecciones_eventos.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  )
  WITH CHECK (
    profesional_id = (SELECT app.current_profesional_id())
    AND EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = afecciones_eventos.tenant_id
        AND h.id = afecciones_eventos.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  );

GRANT SELECT, INSERT ON {{schema}}.afecciones_eventos TO app_user;
GRANT SELECT ON {{schema}}.afecciones_vigentes TO app_user;
GRANT USAGE ON SEQUENCE {{schema}}.afecciones_seq TO app_user;
