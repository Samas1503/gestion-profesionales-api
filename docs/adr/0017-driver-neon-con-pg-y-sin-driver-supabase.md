# ADR 0017 — Driver Neon con `pg` y retiro del driver Supabase de base

- Estado: aceptada
- Fecha: 2026-12-09

## Contexto

[ADR 0008](0008-neon-como-base-postgres.md) ya decidió Neon como base de negocio y Supabase solo para Auth. [ADR 0012](0012-drivers-de-base-y-de-autenticacion.md) dejó `neon` y `supabase` como stubs para arrancar la fase 1 sin servicios externos. Al implementar la integración real, mantener un driver de base Supabase no aporta un destino válido: duplica superficie de configuración y contradicce la decisión de proveedor.

## Decisión

- `DB_DRIVER` admite solo `pglite` y `neon`. `supabase` deja de ser un valor válido de base de datos.
- En su momento Supabase quedó como camino pendiente de autenticación (`AUTH_DRIVER=supabase`, JWKS), según ADR 0003. Con [ADR 0028](0028-autenticacion-propia-con-identificador-y-contrasena.md) ese driver sigue existiendo solo como stub/alternativa histórica y el camino productivo es `propio`.
- El driver Neon usa `pg` sobre TCP con pool propio. No se agrega Kysely ni otro query builder; esto confirma para Neon la desviación ya registrada en ADR 0012.
- `DATABASE_URL` es la conexión pooled de runtime del rol login `app_user`; `DATABASE_URL_UNPOOLED` es directa y solo para migraciones, seed operativo y administración.
- Cada transacción de negocio ejecuta `SET LOCAL ROLE app_user`, fija tenant/usuario/roles/profesional y `app.ver_eliminados` con `set_config(..., true)` y aplica `statement_timeout` de 5 segundos.
- Los CLI de migración, seed e importación usan el mismo `DbDriver` que la API y cargan `.env` sin sobreescribir variables ya exportadas.
- La API sigue rechazando roles runtime superuser, con `BYPASSRLS` o miembros de `neon_superuser`; en producción exige que el rol login (`session_user`, antes de `SET LOCAL ROLE`) sea `app_user`.

## Consecuencias

- No cambian endpoints, DTOs, migraciones ni políticas RLS de negocio.
- `DB_DRIVER=supabase` falla en validación de configuración. No existe una migración automática porque nunca fue un driver usable.
- La conexión real exige TLS; en producción la configuración exige `sslmode=require` o `verify-full` y `channel_binding=require`. Se recomienda `verify-full`.
- El alta del proyecto, branches, rol login y secretos es operación fuera del repositorio. Los valores reales van solo en `.env` local o en el gestor de secretos.
- Esta decisión actualiza las partes de ADR 0008 y de la spec de etapa 0 que mencionaban Kysely o un driver Supabase de base; no cambia Neon como destino. La referencia a Supabase Auth como alternativa pendiente quedó superada como camino productivo por ADR 0028.
