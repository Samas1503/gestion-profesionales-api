-- Template tenant · autoedición de datos personales del profesional.
-- Delta posterior a 20261215120000: el profesional ya podía leer su fila de
-- profesionales_datos_personales, pero no podía insertarla ni actualizarla.
-- La escritura queda acotada a la fila cuyo profesional_id coincide con
-- app.current_profesional_id(); la API además fija ese id desde la sesión y
-- nunca lo acepta del cliente.

DROP POLICY IF EXISTS datos_personales_roles_alta ON {{schema}}.profesionales_datos_personales;
CREATE POLICY datos_personales_roles_alta ON {{schema}}.profesionales_datos_personales
AS RESTRICTIVE FOR INSERT TO app_user
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);

DROP POLICY IF EXISTS datos_personales_roles_edicion ON {{schema}}.profesionales_datos_personales;
CREATE POLICY datos_personales_roles_edicion ON {{schema}}.profesionales_datos_personales
AS RESTRICTIVE FOR UPDATE TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
)
WITH CHECK (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('sistema'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND profesional_id = (SELECT app.current_profesional_id())
  )
);
