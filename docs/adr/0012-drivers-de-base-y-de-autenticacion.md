# ADR 0012: Drivers intercambiables de base de datos y de autenticación

Estado: aceptada (2026-12-09); actualizada parcialmente por [ADR 0017](0017-driver-neon-con-pg-y-sin-driver-supabase.md). La ubicación de las migraciones en SQL plano quedó reemplazada por la implementación de [ADR 0020](0020-schema-por-institucion-con-control-plane-en-public.md): la línea activa es `db/migrations/global/` + `db/migrations/tenant/` con registro en `app.migraciones_globales`/`app.migraciones_tenant`; `supabase/migrations/` y `app.migraciones_aplicadas` pertenecen a la línea legacy. Lo demás de esta decisión sigue vigente.

## Contexto

El orden de trabajo de la fase 1 pide que el desarrollo y los tests corran sin servicios externos: nada de Docker, ni Postgres instalado, ni un proyecto de Supabase. Al mismo tiempo, el destino previsto de producción es Postgres administrado (Neon, [ADR 0008](0008-neon-como-base-postgres.md)) con autenticación de Supabase Auth ([ADR 0003](0003-supabase-auth-y-jwt.md)). Si el código de negocio habla directo con un cliente de Postgres o con Supabase, el cambio de entorno obliga a tocar todos los módulos.

## Decisión

Dos interfaces detrás de las cuales vive cada implementación, elegidas por configuración:

- **`DbDriver`** (`src/database/db-driver.ts`), seleccionado con `DB_DRIVER`. Expone `iniciar()`, `transaccion(settings, fn)` — que abre la transacción, fija los settings de contexto con `set_config(..., true)` bajo el rol `app_user` y ejecuta la función de negocio —, acceso de administrador para migraciones y `cerrar()`. Valores:
  - `pglite` (único implementado en la fase 1): Postgres embebido en WASM, datos en `PGLITE_DATA_DIR` o en memoria con `memory://` en tests. Sin variables de conexión.
  - `neon`: stub que falla al iniciar con un mensaje claro. Cuando se implemente usa `DATABASE_URL` (pooler, rol `app_user` sin `BYPASSRLS`, `sslmode=require`) para runtime y `DATABASE_URL_UNPOOLED` solo para migraciones.
  - `supabase`: stub igual, mismas variables que Neon más lo que exija el entorno de Supabase.
- **`AuthDriver`** (`src/modules/auth/drivers/auth-driver.ts`), seleccionado con `AUTH_DRIVER`. Expone `verificar(token) → { userId }`. Valores:
  - `dev` (solo desarrollo y tests; prohibido en producción por la validación de configuración): firma y verifica JWT locales con `DEV_AUTH_SECRET` (mínimo 32 caracteres), sin contraseñas ni servicio externo.
  - `supabase`: valida los JWT de Supabase Auth por JWKS con claves asimétricas, con `SUPABASE_URL`.

Además:

- **Sin Kysely ni ORM por ahora (D2).** El SQL va escrito a mano en los repositorios. Las tablas son pocas, el SQL es el contrato real con la RLS y un query builder agrega una capa que hoy no paga su costo. Si el volumen de consultas lo justifica, se evalúa en otra decisión.
- **Migraciones en SQL plano** en `supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql`, aplicadas por un **runner propio** (`src/database/migraciones/`) que registra lo aplicado en `app.migraciones_aplicadas`. Nada de ORM que genere el schema: las migraciones son la fuente de verdad y se revisan como texto. La matriz de permisos se sincroniza con la base al final de la migración (`npm run db:migrate`).

## Consecuencias

- El desarrollo local arranca con `npm ci` y dos secretos generados con `openssl`, sin infraestructura. Los tests corren en memoria, aislados y rápidos.
- En producción no pueden usarse los valores de desarrollo: la validación de configuración rechaza `DB_DRIVER=pglite` y `AUTH_DRIVER=dev` con `NODE_ENV=production`.
- Pasar a Neon o Supabase es implementar un driver y configurar variables, sin tocar módulos de negocio. Mientras tanto, el error al iniciar es explícito y no una falla de conexión críptica.
- Con el pooler de Neon no hay estado de sesión entre consultas: los settings se fijan por transacción con `set_config(..., true)` en todos los drivers, así que el modelo ya es compatible.
- El SQL escrito a mano exige disciplina de revisión; el precio es más código en los repositorios.
