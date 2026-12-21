-- ADR 0021 — Schemas tenant legibles por institución.
--
-- Reemplaza la convención física inicial tenant_<uuidhex> por:
--   tenant_<slug_seguro>_<uuid12>
-- donde slug_seguro convierte '-' en '_' y uuid12 son los últimos 12 hex del
-- UUID interno. Ejemplo ficticio: tenant_colegio_demo_b_000000000002.
--
-- La migración renombra schemas existentes de la línea ADR 0020, actualiza el
-- control plane y endurece el invariante de longitud. No borra datos. El slug
-- queda inmutable una vez provisionado: cambiarlo requeriría renombrar el
-- schema y reescribir funciones, así que se hace solo con una migración
-- operativa explícita.

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_schema_nombre_chk;

DO $$
DECLARE
  r record;
  v_hex uuid;
  v_sufijo text;
  v_slug_seguro text;
  v_nuevo text;
  v_renombrados integer := 0;
BEGIN
  FOR r IN
    SELECT id, slug, nombre, schema_nombre
    FROM public.tenants
    WHERE schema_nombre ~ '^tenant_[0-9a-f]{32}$'
  LOOP
    IF octet_length(r.slug) > 43 THEN
      RAISE EXCEPTION 'No se puede derivar schema legible: slug % supera 43 bytes', r.slug;
    END IF;

    v_hex := r.id;
    v_sufijo := right(replace(v_hex::text, '-', ''), 12);
    v_slug_seguro := replace(r.slug, '-', '_');
    v_nuevo := 'tenant_' || v_slug_seguro || '_' || v_sufijo;

    IF v_nuevo !~ '^tenant_[a-z0-9]+(_[a-z0-9]+)*_[0-9a-f]{12}$'
       OR octet_length(v_nuevo) > 63 THEN
      RAISE EXCEPTION 'Nombre de schema derivado inválido para tenant %: %', r.id, v_nuevo;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = v_nuevo) THEN
      RAISE EXCEPTION 'No se puede renombrar tenant %: ya existe el schema destino %', r.id, v_nuevo;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = r.schema_nombre) THEN
      EXECUTE format('ALTER SCHEMA %I RENAME TO %I', r.schema_nombre, v_nuevo);
      EXECUTE format(
        'COMMENT ON SCHEMA %I IS %L',
        v_nuevo,
        'Datos operativos de la institución ' || r.nombre || ' (' || r.slug || ').'
      );
      v_renombrados := v_renombrados + 1;
    END IF;

    UPDATE public.tenants
       SET schema_nombre = v_nuevo
     WHERE id = r.id;

    UPDATE app.migraciones_tenant
       SET schema_nombre = v_nuevo
     WHERE tenant_id = r.id;
  END LOOP;

  RAISE NOTICE 'Schemas tenant renombrados a convención legible: %', v_renombrados;
END $$;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_schema_nombre_chk
  CHECK (
    schema_nombre IS NULL
    OR (
      schema_nombre ~ '^tenant_[a-z0-9]+(_[a-z0-9]+)*_[0-9a-f]{12}$'
      AND octet_length(schema_nombre) <= 63
    )
  );

-- 43 bytes de slug + `tenant_` + `_` + UUID12 = como máximo 63 bytes, el
-- límite de identificador de Postgres. El slug sigue siendo ASCII por el CHECK
-- original, así que bytes y caracteres coinciden.
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_slug_longitud_chk;
ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_slug_longitud_chk
  CHECK (octet_length(slug) <= 43);

-- El schema queda identificado con el slug del alta. Cambiar el slug después
-- no puede ser un UPDATE casual: requiere renombrar schema, reescribir funciones
-- y revisar ruteo/migraciones. Mientras haya schema provisionado se rechaza.
CREATE OR REPLACE FUNCTION app.rechazar_cambio_slug_provisionado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.slug IS DISTINCT FROM OLD.slug AND OLD.schema_nombre IS NOT NULL THEN
    RAISE EXCEPTION 'No se puede cambiar el slug de un tenant ya provisionado: requiere migración operativa de schema'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_slug_inmutable_provisionado ON public.tenants;
CREATE TRIGGER tenants_slug_inmutable_provisionado
  BEFORE UPDATE OF slug ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION app.rechazar_cambio_slug_provisionado();

COMMENT ON COLUMN public.tenants.schema_nombre IS
  'Schema propio del tenant: tenant_<slug_seguro>_<uuid12>. Lo asigna la provisión, es inmutable y nunca viene del cliente.';
