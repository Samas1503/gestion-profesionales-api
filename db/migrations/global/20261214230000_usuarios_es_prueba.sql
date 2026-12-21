-- Cuentas de prueba marcadas (orden login 14/12, CAMBIO 23:08): el flag
-- es_prueba distingue las cuentas ficticias de demostración (prueba.profesional,
-- prueba.paciente) para excluirlas de vistas públicas, métricas y exportaciones,
-- y para desactivarlas de un solo cambio cuando no hagan falta.

ALTER TABLE public.usuarios
  ADD COLUMN es_prueba boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.usuarios.es_prueba IS
  'Cuenta ficticia de demostración: nunca aparece en vistas públicas, métricas ni exportaciones.';
