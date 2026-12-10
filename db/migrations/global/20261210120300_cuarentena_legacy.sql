-- Cuarentena de objetos legacy pre-ADR 0020 en bases ya existentes.
--
-- En una instalación nueva este archivo es casi un no-op: las tablas legacy
-- nunca existieron. En una base upgradeada desde supabase/migrations cumple
-- el corte de control plane/data plane sin borrar datos:
--
--   1. elimina funciones públicas legacy de app.* que podían seguir leyendo
--      tablas operativas compartidas;
--   2. elimina la vista legacy public.padron_publico (no contiene datos);
--   3. mueve las tablas operativas preexistentes al schema inerte
--      legacy_pre_adr0020, conservándolas como respaldo de corte;
--   4. respalda public.tenants.configuracion en ese schema y quita la columna
--      del control plane, porque la configuración operativa ahora vive en
--      <tenant>.configuracion;
--   5. revoca el acceso de PUBLIC/app_user/anon/authenticated al archivo.
--
-- El archivo legacy no es un data plane operativo ni una API de lectura: es
-- solo cuarentena para recuperación/auditoría del corte. Su eliminación o
-- restauración requiere un runbook operativo posterior. Las migraciones tenant
-- posteriores crean los schemas nuevos; el seed/importador escribe ahí.
--
-- Postgres 16/18, PGlite y Neon. Idempotente por registro de migración; las
-- guardas IF EXISTS también hacen seguro el caso de instalación nueva.

CREATE SCHEMA IF NOT EXISTS legacy_pre_adr0020;
REVOKE ALL ON SCHEMA legacy_pre_adr0020 FROM PUBLIC, anon, authenticated, app_user;

-- ---------------------------------------------------------------------------
-- 1. Funciones legacy que ya no deben existir en el schema app. Las funciones
--    vigentes de contexto/control plane fueron reemplazadas por las migraciones
--    globales anteriores y no se tocan. Las de agenda legacy quedan fuera
--    porque la agenda todavía no entró en implementación; cuando se implemente
--    la etapa 2 se escribirán templates tenant nuevos, no se reutiliza SQL
--    compartido. CASCADE alcanza a los triggers legacy que las referencian.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS app.verificar_credencial(text);
DROP FUNCTION IF EXISTS app.padron_publico(uuid);
DROP FUNCTION IF EXISTS app.perfiles_publicos(uuid, text, integer, text, uuid);
DROP FUNCTION IF EXISTS app.perfil_publico(uuid, uuid);
DROP FUNCTION IF EXISTS app.formaciones_publicas(uuid, uuid);
DROP FUNCTION IF EXISTS app.contenidos_publicos(uuid, text, boolean, boolean, integer, timestamptz, uuid);
DROP FUNCTION IF EXISTS app.contenido_publico(uuid, uuid);

DROP FUNCTION IF EXISTS app.ocupar_turno() CASCADE;
DROP FUNCTION IF EXISTS app.sincronizar_ocupacion_turno() CASCADE;
DROP FUNCTION IF EXISTS app.ocupar_bloqueo() CASCADE;
DROP FUNCTION IF EXISTS app.sincronizar_ocupacion_bloqueo() CASCADE;
DROP FUNCTION IF EXISTS app.liberar_bloqueo() CASCADE;

-- Vista legacy del padrón. Es una relación sin datos propios; el padrón actual
-- lo expone la función tenant-local padron_publico dentro de cada schema.
DROP VIEW IF EXISTS public.padron_publico;

-- ---------------------------------------------------------------------------
-- 2. Respaldo y retiro de tenants.configuracion. La columna existía solo en
--    bases legacy. Se copia tal cual antes de eliminarla para que el corte no
--    destruya preferencias que puedan necesitar conciliación manual.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS legacy_pre_adr0020.tenants_configuracion_respaldo (
  tenant_id uuid PRIMARY KEY,
  configuracion jsonb NOT NULL,
  archivado_en timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'tenants'
      AND column_name = 'configuracion'
  ) THEN
    EXECUTE
      'INSERT INTO legacy_pre_adr0020.tenants_configuracion_respaldo (tenant_id, configuracion)
       SELECT id, configuracion FROM public.tenants
       ON CONFLICT (tenant_id) DO NOTHING';
    EXECUTE 'ALTER TABLE public.tenants DROP COLUMN configuracion';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Tablas operativas legacy. Se mueven con todos sus índices, constraints y
--    filas. No se copian ni se reescriben: quedan en cuarentena. Las tablas de
--    control plane legítimas (tenants, usuarios, usuario_institucion,
--    membresias, roles, permisos, rol_permiso, roles_plataforma,
--    auditoria_plataforma y ruteo_credenciales) permanecen en public.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  v_tabla text;
  v_tablas constant text[] := ARRAY[
    'auditoria',
    'bloqueos',
    'configuracion',
    'contenidos',
    'credenciales',
    'cuotas',
    'documentos',
    'entradas_historia',
    'fichas_graficas',
    'formaciones',
    'historias_clinicas',
    'horarios',
    'idempotencia',
    'movimientos',
    'notificaciones',
    'ocupaciones_agenda',
    'pacientes',
    'profesionales',
    'profesionales_datos_personales',
    'tipos_documento',
    'turnos',
    'validaciones_registro_usuario'
  ];
BEGIN
  FOREACH v_tabla IN ARRAY v_tablas LOOP
    IF to_regclass(format('public.%I', v_tabla)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I SET SCHEMA legacy_pre_adr0020', v_tabla);
    END IF;
  END LOOP;
END $$;

-- Las tablas movidas conservaban grants históricos. Aunque el schema ya no
-- tiene USAGE para los roles de runtime, se revoca también el privilegio de
-- objeto como defensa en profundidad. El owner/migración conserva acceso para
-- conciliación o respaldo operativo.
REVOKE ALL ON ALL TABLES IN SCHEMA legacy_pre_adr0020
  FROM PUBLIC, anon, authenticated, app_user;

COMMENT ON SCHEMA legacy_pre_adr0020 IS
  'Cuarentena inerte de objetos pre-ADR 0020. No es data plane operativo ni API de lectura; su baja requiere decisión operativa posterior.';
