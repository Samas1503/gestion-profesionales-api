-- ADR 0021 — Reescritura de funciones tenant-local después del renombre.
--
-- ALTER SCHEMA ... RENAME TO cambia el namespace, pero NO reescribe el texto
-- de las funciones SECURITY DEFINER ya creadas: una función del schema nuevo
-- podía seguir referenciando tenant_<uuidhex> en su cuerpo. Esta migración
-- recorre las funciones del schema renderizado ({{schema}}), obtiene su
-- definición actual con pg_get_functiondef y reemplaza únicamente el nombre
-- determinístico legacy calculado desde {{tenant_id}}. CREATE OR REPLACE
-- conserva owner y grants.
--
-- En schemas creados ya con la convención legible no hay ocurrencias legacy y
-- la migración es un no-op verificable; igual queda registrada en el fan-out.

DO $$
DECLARE
  v_schema text := '{{schema}}';
  v_legacy text := 'tenant_' || replace('{{tenant_id}}', '-', '');
  v_funcion record;
  v_definicion text;
  v_reescritas integer := 0;
BEGIN
  IF v_schema = v_legacy THEN
    RETURN;
  END IF;

  FOR v_funcion IN
    SELECT p.oid
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = v_schema
    ORDER BY p.proname, p.oid
  LOOP
    v_definicion := pg_catalog.pg_get_functiondef(v_funcion.oid);
    IF strpos(v_definicion, v_legacy) > 0 THEN
      EXECUTE replace(v_definicion, v_legacy, v_schema);
      v_reescritas := v_reescritas + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Funciones tenant-local reescritas para schema %: %', v_schema, v_reescritas;
END $$;
