-- Enumeración acotada de tenants activos para los workers de segundo plano
-- (notificaciones y calendario). public.tenants tiene FORCE RLS y app_user no
-- ve filas sin contexto de tenant; en vez de darle a la API la conexión
-- directa de operación (DATABASE_URL_UNPOOLED), la elevación queda horneada en
-- la base: esta función SECURITY DEFINER solo expone id/slug/zona_horaria de
-- tenants activos y nada más. La política tenants_select_definidor ya habilita
-- la lectura al owner dentro de funciones definer.

CREATE OR REPLACE FUNCTION app.listar_tenants_activos()
RETURNS TABLE (
  id uuid,
  slug text,
  zona_horaria text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT t.id, t.slug, t.zona_horaria
  FROM public.tenants t
  WHERE t.eliminado_en IS NULL
    AND t.estado_provisionamiento = 'activo'
  ORDER BY t.id
$$;

REVOKE ALL ON FUNCTION app.listar_tenants_activos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION app.listar_tenants_activos() TO app_user;
