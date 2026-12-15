-- Control plane · políticas de definer para la materialización de cuentas
-- automáticas de matriculados (ADR 0023). Las funciones SECURITY DEFINER que
-- reconcilian identidad externa, pertenencia y rol corren como owner de
-- migración; bajo FORCE RLS ese rol también necesita políticas explícitas en
-- Postgres/Neon cuando no es superuser ni BYPASSRLS. No abren nada a app_user:
-- el predicado exige current_user distinto de app_user y los EXECUTE siguen
-- estando limitados a funciones concretas.

DROP POLICY IF EXISTS usuarios_update_definidor ON public.usuarios;
CREATE POLICY usuarios_update_definidor ON public.usuarios
  FOR UPDATE TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS usuario_institucion_update_definidor ON public.usuario_institucion;
CREATE POLICY usuario_institucion_update_definidor ON public.usuario_institucion
  FOR UPDATE TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS membresias_insert_definidor ON public.membresias;
CREATE POLICY membresias_insert_definidor ON public.membresias
  FOR INSERT TO PUBLIC
  WITH CHECK (current_user <> 'app_user');

DROP POLICY IF EXISTS membresias_update_definidor ON public.membresias;
CREATE POLICY membresias_update_definidor ON public.membresias
  FOR UPDATE TO PUBLIC
  USING (current_user <> 'app_user')
  WITH CHECK (current_user <> 'app_user');
