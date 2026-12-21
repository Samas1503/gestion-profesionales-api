-- Usernames con punto para las cuentas de prueba de la orden (prueba.profesional,
-- prueba.paciente). Los usernames generados para personas reales siguen siendo
-- inicial + apellido sin signos; el punto queda reservado a cuentas especiales.
-- Se reemplaza la constraint de 20261214120000 por una que admite segmentos
-- separados por un punto, nunca al inicio ni al final, y como mucho 40 caracteres.

ALTER TABLE public.usuarios
  DROP CONSTRAINT IF EXISTS usuarios_username_formato_chk;

ALTER TABLE public.usuarios
  ADD CONSTRAINT usuarios_username_formato_chk
  CHECK (
    username IS NULL
    OR (
      username ~ '^[a-z][a-z0-9]*(\.[a-z0-9]+)*$'
      AND char_length(username) BETWEEN 2 AND 40
    )
  );
