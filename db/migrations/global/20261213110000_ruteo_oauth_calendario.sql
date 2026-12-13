-- Control plane global: índice opaco de ruteo para el callback OAuth de
-- Google Calendar (anexo etapa 2, nota de arquitectura 2026-12-10).
--
-- La ruta `GET /v1/agenda/calendario/google/callback` es pública y no lleva
-- tenant: Google redirige al navegador con `code` + `state`. Para resolver el
-- schema donde vive el inicio OAuth se mantiene este índice mínimo
-- `state_hash -> tenant_id`, sin verifier ni secretos (los materiales cifrados
-- están en `<schema>.oauth_inicios_calendario`, dentro del data plane).
--
-- La fila la escribe el POST de inicio dentro de la transacción del tenant y
-- la consume/borra el callback cuando marca el inicio como usado. La limpieza
-- de filas huérfanas la hace el worker por tenant.

CREATE TABLE IF NOT EXISTS public.ruteo_oauth_calendario (
  state_hash text PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  expira_en timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.ruteo_oauth_calendario IS
  'Índice opaco de ruteo: sha256 del state OAuth -> tenant_id. Sin verifier, code ni secretos; el inicio y sus secretos cifrados viven en el schema tenant.';
COMMENT ON COLUMN public.ruteo_oauth_calendario.state_hash IS
  'sha256 hex del parámetro state de Google. Nunca el state en claro.';
COMMENT ON COLUMN public.ruteo_oauth_calendario.expira_en IS
  'Copia del vencimiento del inicio: permite ignorar entradas vencidas sin entrar al schema tenant.';

CREATE INDEX IF NOT EXISTS ruteo_oauth_calendario_tenant_idx
  ON public.ruteo_oauth_calendario (tenant_id);

ALTER TABLE public.ruteo_oauth_calendario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ruteo_oauth_calendario FORCE ROW LEVEL SECURITY;

-- Lectura abierta para app_user: el lookup precede al contexto de tenant (es
-- justamente lo que lo resuelve) y la fila solo contiene datos opacos, igual
-- que public.ruteo_credenciales. Escritura acotada al tenant del contexto
-- transaccional: una transacción del tenant A no puede sembrar ni borrar
-- rutas del tenant B.
DROP POLICY IF EXISTS ruteo_oauth_calendario_select ON public.ruteo_oauth_calendario;
CREATE POLICY ruteo_oauth_calendario_select ON public.ruteo_oauth_calendario
  FOR SELECT TO app_user
  USING (true);

DROP POLICY IF EXISTS ruteo_oauth_calendario_insert_tenant ON public.ruteo_oauth_calendario;
CREATE POLICY ruteo_oauth_calendario_insert_tenant ON public.ruteo_oauth_calendario
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

DROP POLICY IF EXISTS ruteo_oauth_calendario_delete_tenant ON public.ruteo_oauth_calendario;
CREATE POLICY ruteo_oauth_calendario_delete_tenant ON public.ruteo_oauth_calendario
  FOR DELETE TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()));

-- Funciones SECURITY DEFINER del schema tenant (invalidar_inicios_oauth y la
-- limpieza del worker) también borran rutas: bajo FORCE RLS el owner migrador
-- necesita su propia política. La disciplina por tenant queda en el cuerpo de
-- la función (solo borra filas de su propio tenant).
DROP POLICY IF EXISTS ruteo_oauth_calendario_definidor ON public.ruteo_oauth_calendario;
CREATE POLICY ruteo_oauth_calendario_definidor ON public.ruteo_oauth_calendario
  FOR ALL TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');

REVOKE ALL ON public.ruteo_oauth_calendario FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.ruteo_oauth_calendario TO app_user;
