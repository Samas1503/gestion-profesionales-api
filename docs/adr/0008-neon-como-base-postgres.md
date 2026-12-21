# ADR 0008 — Neon como base Postgres de negocio

- Estado: aceptada; versión actualizada por [ADR 0018](0018-postgres-18-en-neon-administrado-por-vercel.md)
- Fecha: 2026-12-08

## Contexto

La fundación previó una base Postgres en Supabase, pero las tablas de negocio no necesitan PostgREST ni Realtime. La API necesita Postgres 16, RLS, migraciones SQL planas, branches para desarrollo y control estricto del rol con el que corre. Neon ofrece Postgres serverless con branches. El modo pooler cambia las reglas de configuración de sesión.

## Decisión

- La base de negocio vive en Neon serverless Postgres 16.
- Supabase se mantiene solo para Auth, según [ADR 0003](0003-supabase-auth-y-jwt.md). Consolidar Auth en Neon Auth queda abierto como PA-0.1.
- La API y el worker leen solo `DATABASE_URL`, endpoint pooled con rol `app_user`.
- Las migraciones, dumps y operaciones usan `DATABASE_URL_UNPOOLED`, endpoint directo. Reemplaza a `DATABASE_MIGRATION_URL`.
- Tenant, usuario, roles y profesional se fijan solo con `set_config(..., true)` dentro de una transacción. El modo transacción del pooler no permite depender de estado de sesión.
- El acceso usa `pg` más Kysely. Las migraciones siguen en SQL plano en `supabase/migrations/` y tienen que correr en Postgres 16 vanilla y en Neon.
- El branch `main` es producción; `dev` no contiene datos reales; los previews son hijos de `dev`, nunca de `main`.
- El disparo de recordatorios es un worker propio que sondea `notificaciones` con `FOR UPDATE SKIP LOCKED`. Reemplaza la línea de `pg_cron` de [ADR 0005](0005-proveedores-de-notificacion.md).
- La API no arranca si su rol tiene `BYPASSRLS`, superuser o membresía en `neon_superuser`.
- El proyecto de Supabase Auth usa claves de firma asimétricas y la API valida JWKS. No usa `SUPABASE_JWT_SECRET` ni `SUPABASE_ANON_KEY`.

## Consecuencias

- Supabase Realtime no aplica a la base de negocio. La disponibilidad se refresca y el rechazo final es 409; un canal propio queda como PA-2.4.
- No hay almacenamiento de archivos incluido. Esa elección sigue abierta.
- La ventana de restauración de Neon se configura operativamente. Para conservación larga se suma respaldo lógico cifrado fuera de Neon; custodia en PA-0.4.
- La región y la transferencia internacional de datos personales tienen que cerrarse antes de producción: PA-0.3.
- Esta decisión actualiza el proveedor de base mencionado en [ADR 0002](0002-multitenant-y-rls.md), sin cambiar el modelo compartido ni la RLS.

## Alternativas descartadas

- Prisma: motor de migraciones y schema propio duplican el SQL con RLS; el motor agrega superficie.
- TypeORM: `synchronize` es un acantilado y los decoradores acoplan dominio.
- Drizzle: viable, pero agrega su propio kit de migraciones sin beneficio frente a Kysely.
- Driver serverless de Neon: solo se reevalúa si el alojamiento final usa funciones serverless/edge.
- Neon Auth ahora: no hay respaldo en la propuesta ni experiencia previa; queda PA-0.1.
