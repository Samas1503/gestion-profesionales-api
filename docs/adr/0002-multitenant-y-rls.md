# ADR 0002 — Schema compartido, `tenant_id` y RLS

- Estado: reemplazada por [ADR 0020](0020-schema-por-institucion-con-control-plane-en-public.md) en la ubicación de tablas de negocio. Sus principios de `tenant_id`, FK compuestas y RLS se conservan. Proveedor de base actualizado por [ADR 0008](0008-neon-como-base-postgres.md)
- Fecha: 2026-12-08

## Contexto

El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El mismo backend tiene que servir a otros colegios o servicios sin un fork por cliente. Los datos de un tenant no pueden filtrarse a otro, y los datos de salud piden defensa en la base, no solo en el código de la API.

## Decisión

- Una base Postgres (Supabase en el entorno previsto) y un schema `public` compartido.
- Toda tabla de negocio lleva `tenant_id`. Las claves foráneas hacia otra tabla del mismo tenant son compuestas `(tenant_id, id)`, así una fila no puede apuntar a un padre de otro tenant.
- Row Level Security habilitado y forzado en esas tablas.
- La API se conecta con el rol `app_user`, que no tiene `BYPASSRLS`. En cada transacción ejecuta `set_config('app.current_tenant_id', …, true)` con el tenant ya resuelto del JWT y de `membresias`.
- El rol `service_role` de Supabase saltea RLS. No se usa en esta API ni se entrega a ningún cliente.
- `anon` y `authenticated` no tienen `GRANT` sobre las tablas. El Data API de Supabase no es la puerta de entrada.
- Las funciones que necesitan leer sin el setting de tenant (`app.tenant_id_por_slug`, `app.verificar_credencial`) son `SECURITY DEFINER`, viven en el schema `app` (no expuesto) y solo las puede ejecutar `app_user`. Devuelven lo mínimo.

La RLS de esta fundación aísla por tenant. No codifica la matriz de roles, que sigue abierta, salvo la historia clínica: ahí el criterio de aceptación ya dice que accede el profesional autorizado, y la política exige también `app.current_profesional_id`.

## Consecuencias

- Un bug de la API que olvida el `WHERE` igual no ve otro tenant, siempre que la conexión sea `app_user` y el setting salga del JWT verificado.
- Si en el futuro el frontend habla directo con PostgREST, las políticas tienen que pasar a `auth.uid()` contra `membresias`. Un setting que el cliente pueda fijar no sirve de autorización.
- Alta de un tenant: hoy la hace el rol de migración, porque `app_user` no puede insertar en `tenants`. Quién administra la plataforma queda abierto.
- `tenants.configuracion` es para preferencias no secretas. Los secretos van en variables de entorno.
