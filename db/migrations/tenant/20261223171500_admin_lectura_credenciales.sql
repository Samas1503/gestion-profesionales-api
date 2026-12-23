-- Template tenant · lectura de credenciales para administrador_institucion.
-- Delta posterior a 20261222120000: la matriz concede credencial.leer a ese
-- rol para la galería interna de credenciales. Las políticas RESTRICTIVE de
-- lectura deben admitirlo explícitamente; sin este delta el guard autoriza la
-- ruta pero la RLS filtra todos los legajos y credenciales.
-- Solo se recrean las dos políticas SELECT de lectura por rol. Las políticas
-- de escritura y las políticas *_definidor no cambian.

DROP POLICY IF EXISTS profesionales_roles_lectura ON {{schema}}.profesionales;
CREATE POLICY profesionales_roles_lectura ON {{schema}}.profesionales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (SELECT app.tiene_rol('administrador_institucion'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND (
      id = (SELECT app.current_profesional_id())
      OR user_id = (SELECT app.current_user_id())
    )
  )
);

DROP POLICY IF EXISTS credenciales_roles_lectura ON {{schema}}.credenciales;
CREATE POLICY credenciales_roles_lectura ON {{schema}}.credenciales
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
