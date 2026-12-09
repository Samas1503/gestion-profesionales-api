-- Roles finales del tenant (decisión del responsable del 2026-12-09).
-- Se elimina el rol comision y se agrega administrador_institucion.
-- administrador_plataforma no es un rol de membresias: vive fuera del tenant (etapa 6).
-- No se edita la migración inicial: se reemplaza el CHECK de membresias.rol.

-- Nunca se borran datos: si existiera alguna membresía comision, la migración
-- falla y la operación decide a mano qué rol corresponde.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.membresias WHERE rol = 'comision') THEN
    RAISE EXCEPTION 'Hay membresías con el rol comision: reasignalas antes de migrar';
  END IF;
END $$;

ALTER TABLE public.membresias DROP CONSTRAINT membresias_rol_check;
ALTER TABLE public.membresias ADD CONSTRAINT membresias_rol_check CHECK (rol IN (
  'presidencia',
  'secretaria',
  'tesoreria',
  'administrador_institucion',
  'profesional',
  'paciente'
));
