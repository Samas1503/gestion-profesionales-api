# Cerebro

Contexto corto para la próxima sesión. El detalle está enlazado, no copiado. La skill canónica es `.devin/skills/cerebro/SKILL.md`; la copia legacy de `.cursor/skills/cerebro/SKILL.md` está sincronizada por compatibilidad.

## Qué es

API multi-tenant, en NestJS 11 y TypeScript estricto, para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con [su propio cerebro](https://github.com/Samas1503/colegio-podologos-jujuy-web/blob/main/docs/CEREBRO.md). El contrato compartido es [openapi/v1.yaml](openapi/v1.yaml).

La orden de trabajo vigente está en [plan-fase-1.md](plan-fase-1.md): fase 1 = etapa 0, etapa 1 con la adenda de legajo y etapa 3. La etapa 2 pasa al próximo entregable. Etapas 4 a 6 no se implementan ahora.

## Entregable activo

- Demo de punta a punta: sábado 2026-12-12 por la tarde o la noche.
- Congelamiento de funcionalidades: domingo 2026-12-13 a las 18:00 (hora de Jujuy); reunión a las 22:00.
- Prioridad: base (usuarios, roles, permisos, auditoría, borrado lógico, PGlite, migraciones y seed ficticio), después etapa 1 con adenda, después etapa 3.
- Si algo se atrasa, el plan recorta importador, alta de formación y alta de documentos, en ese orden. Nunca recorta RBAC, RLS, auditoría ni tests de permisos.
- No implementar turnos, historia clínica, finanzas ni comisión por uso en este entregable.

## Etapas y estado real

Estado de la rama `dev` al 2026-12-10. «En local» significa implementado sobre PGlite y cubierto por tests, sin producción.

| #   | Etapa                        | Estado                                                                                                            |
| --- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 0   | Fundación técnica            | ADR 0020 implementado (schema por institución); driver Neon y branch cloud `dev`; pendiente producción y contrato |
| 1   | Legajos y credencial QR      | Núcleo implementado en local sobre schemas tenant; no cerrada                                                     |
| 2   | Agenda de turnos             | No iniciada; diseño de Google Calendar cerrado, implementación después                                            |
| 3   | Portal público               | Implementación inicial en local sobre schemas tenant; no cerrada                                                  |
| 4   | Historia clínica             | No iniciada; specs y anexos actualizados                                                                          |
| 5   | Gestión económica            | No iniciada                                                                                                       |
| 6   | Comisión por uso del sistema | Planificada (~1 año); no implementar hasta su aprobación                                                          |

Specs verificables por etapa en [specs/README.md](specs/README.md). Diagramas de análisis y diseño en [analisis-y-diseno](analisis-y-diseno/README.md). Las specs son la referencia de alcance; el código y esta sección dicen qué ya existe.

## Decisiones

En [docs/adr](adr/README.md). Registro corto:

| Fecha      | Decisión                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-08 | NestJS 11, no Fastify suelto ni la lógica en el Next.js del frontend. [ADR 0001](adr/0001-nestjs-como-framework.md)                                                                                                                                                                                                                                                                                    |
| 2026-12-08 | `tenant_id`, RLS y rol `app_user`. La ubicación compartida original fue reemplazada por ADR 0020, ya implementada; sus principios de `tenant_id`, FK compuestas y RLS se conservan dentro de cada schema tenant. [ADR 0002](adr/0002-multitenant-y-rls.md)                                                                                                                                             |
| 2026-12-08 | Supabase Auth como destino de autenticación. No autorizar con `user_metadata`. [ADR 0003](adr/0003-supabase-auth-y-jwt.md)                                                                                                                                                                                                                                                                             |
| 2026-12-08 | Contrato en `/v1`. [ADR 0004](adr/0004-api-versionada-en-v1.md)                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-08 | WhatsApp y email detrás de interfaces de proveedor. [ADR 0005](adr/0005-proveedores-de-notificacion.md)                                                                                                                                                                                                                                                                                                |
| 2026-12-08 | Sin superposición de turnos: exclusión `gist` en `ocupaciones_agenda`. [ADR 0006](adr/0006-turnos-sin-superposicion.md)                                                                                                                                                                                                                                                                                |
| 2026-12-08 | MVC en capas por módulo, verificado por lint y tests de arquitectura. [ADR 0007](adr/0007-arquitectura-mvc-en-capas.md)                                                                                                                                                                                                                                                                                |
| 2026-12-08 | Destino de producción: Neon para la base de negocio y Supabase solo para Auth. Worker propio en vez de `pg_cron`. [ADR 0008](adr/0008-neon-como-base-postgres.md), actualizado por ADR 0012 y ADR 0017                                                                                                                                                                                                 |
| 2026-12-08 | Swagger en `/docs` y Scalar en `/reference`; `openapi/v1.yaml` sigue siendo la fuente. [ADR 0009](adr/0009-swagger-y-scalar-sincronizados.md). Implementación todavía pendiente                                                                                                                                                                                                                        |
| 2026-12-08 | Solo verificación, disponibilidad y reserva se llaman directo desde el navegador; padrón, contenidos públicos y `turnos/profesionales` pasan por el servidor de Next con caché. [Etapa 0, RN-0.23 y RN-0.37](specs/etapa-0-fundacion-arquitectura.md)                                                                                                                                                  |
| 2026-12-08 | CIE-10 para afecciones y SSE para tiempo real de la historia clínica. [ADR 0010](adr/0010-codificacion-cie10-para-afecciones.md), [ADR 0011](adr/0011-tiempo-real-con-sse.md)                                                                                                                                                                                                                          |
| 2026-12-09 | Se elimina el rol `comision`. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público. Auditoría global, borrado lógico y usuarios/roles/permisos: [ADR 0013](adr/0013-auditoria-global.md), [ADR 0014](adr/0014-borrado-logico.md), [ADR 0015](adr/0015-usuarios-roles-permisos.md)                                   |
| 2026-12-09 | Historia clínica genérica por plantillas versionadas y código interno de afecciones solo para profesionales. [Anexo B](specs/etapa-4-anexo-b-plantillas-configurables.md), [ADR 0016](adr/0016-codigo-interno-de-afecciones.md)                                                                                                                                                                        |
| 2026-12-09 | Drivers intercambiables: `DbDriver` y `AuthDriver`; PGlite y auth dev para la fase 1, SQL plano sin Kysely por ahora. [ADR 0012](adr/0012-drivers-de-base-y-de-autenticacion.md)                                                                                                                                                                                                                       |
| 2026-12-09 | Driver Neon implementado con `pg`; `DB_DRIVER` solo admite `pglite` y `neon`. Supabase deja de ser base de datos y queda solo como Auth pendiente. [ADR 0017](adr/0017-driver-neon-con-pg-y-sin-driver-supabase.md)                                                                                                                                                                                    |
| 2026-12-09 | El recurso Neon administrado por Vercel usa Postgres 18; el SQL conserva compatibilidad con Postgres 16 y CI verifica ambas versiones. [ADR 0018](adr/0018-postgres-18-en-neon-administrado-por-vercel.md)                                                                                                                                                                                             |
| 2026-12-09 | Google Calendar se integra de forma opcional por profesional, con OAuth, calendario secundario de aplicación, evento mínimo y refresh tokens cifrados con envelope encryption; los access tokens no se persisten. [ADR 0019](adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md), [anexo](specs/etapa-2-anexo-google-calendar.md)                                                         |
| 2026-12-10 | Schema por institución: aislamiento lógico, control plane en `public`, roles/asignaciones en control plane, auditorías separadas y backups/exportaciones por institución. Implementada el mismo día en la rama `dev`; ver notas de implementación en la ADR. [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md), [análisis 08](analisis-y-diseno/08-schema-por-institucion.md) |
| 2026-12-10 | Schemas tenant legibles `tenant_<slug_seguro>_<uuid12>`, con slug acotado e inmutable una vez provisionado. Project-per-institution queda como evaluación PA-0.13 si se exige restauración/PITR independiente o aislamiento físico. [ADR 0021](adr/0021-nombres-legibles-de-schemas-tenant.md)                                                                                                         |
| 2026-12-09 | Alcance de la fase 1: etapas 0, 1 con adenda y 3 para la demo; etapa 2 después. [Plan de fase 1, §0](plan-fase-1.md)                                                                                                                                                                                                                                                                                   |

## Convenciones

Todo query de negocio corre dentro del schema del tenant del contexto, con `tenant_id` y RLS como defensa en profundidad. La autorización usa `@RequierePermiso` y la matriz como datos; sin fila o `a_definir` se deniega. Las migraciones activas son `db/migrations/global/*.sql` (control plane) y `db/migrations/tenant/*.sql` (templates de schema tenant); `supabase/migrations/` quedó como referencia legacy no operativa. Migración nueva, no se edita la ya aplicada. SQL parametrizado en repositories; sin ORM por ahora. `TODO(etapa-n)`. Sin secretos, precios ni datos personales. Preguntas sin respaldo en los documentos: [preguntas-abiertas.md](preguntas-abiertas.md). Guía operativa: [AGENT.md](AGENT.md). Términos: [GLOSARY.md](GLOSARY.md).

## Estado del código

Al 2026-12-10 la arquitectura de schema por institución de ADR 0020 está implementada en la rama `dev` y la convención legible de ADR 0021 ya está aplicada también en Neon `dev`: el estado anterior de schema compartido y los nombres `tenant_<uuidhex>` quedaron reemplazados. La implementación fue verificada en PGlite, en Postgres 16 por el camino psql —incluido el caso realista de renombrar una base que ya tenía la convención vieja— y contra la branch cloud `dev` de Neon. La suite completa quedó en 50/50 suites y 727/727 tests verdes. CI corre la línea de migraciones y el smoke en Postgres 16 y 18. Los CLI cargan `.env` sin pisar variables ya exportadas.

Implementado en local sobre PGlite:

- Pipeline HTTP: helmet, CORS exacto, límite de body, `TRUST_PROXY`, problem+json, request id, throttlers, idempotencia y readiness.
- Control plane en `public` (ADR 0020): `tenants` con `schema_nombre` y `estado_provisionamiento` (sin `configuracion` operativa en la línea nueva), `usuarios`, `usuario_institucion`, `membresias`, `roles`/`permisos`/`rol_permiso`, `roles_plataforma`, `auditoria_plataforma` y `ruteo_credenciales` (índice opaco hash → tenant para la verificación de QR).
- Data plane: cada institución vive en `tenant_<slug_seguro>_<uuid12>`, provisionado por `src/cli/migrar.ts` o `scripts/apply-migrations.sh` desde los templates de `db/migrations/tenant/` (packs núcleo, legajos y portal; no existen packs de agenda, historia ni finanzas por estar fuera de etapa). La configuración operativa está en `<schema>.configuracion(datos)`; la auditoría operativa en `<schema>.auditoria` y la escritura pasa por la función `registrar_auditoria` del schema tenant (o `app.registrar_auditoria`/`public.auditoria_plataforma` sin tenant). Las tablas tenant conservan `tenant_id` con CHECK fijo del UUID y RLS forzada.
- Migraciones activas: `db/migrations/global/*.sql` para control plane y `db/migrations/tenant/*.sql` como templates. `npm run db:migrate` aplica las globales, sincroniza la matriz de permisos, provisiona tenants pendientes y hace fan-out de las migraciones tenant en activos y suspendidos sin reactivar a los suspendidos. `supabase/migrations/` y `supabase/seed.sql` son solo referencia legacy histórica, no operativa.
- Drivers PGlite/Neon: dentro de cada transacción de tenant resuelven `tenant_id` → `public.tenants.schema_nombre`, exigen `estado_provisionamiento = 'activo'`, ejecutan `SET LOCAL ROLE app_user` y fijan `search_path` transaccional `<schema>,app,public`; sin tenant queda `app,public`. Un tenant sin schema activo produce `ErrorTenantSinSchema`, traducido a HTTP 503. Las funciones públicas de tenant (padrón, perfiles, contenidos, verificación de credencial) viven dentro del schema tenant; `app.membresias_de_usuario` devuelve tenant/slug/nombre/schema/rol sin `profesional_id`, que el guard resuelve en una consulta tenant separada por `user_id` (política bootstrap). `tenant_id_por_slug` y membresías solo resuelven tenants activos.
- Políticas `*_definidor`: las funciones `SECURITY DEFINER` (registrar auditoría, funciones públicas, membresías) leen/escriben mediante políticas que habilitan al owner de la función sin abrir acceso a `app_user`. La operación de migración/provisión/seed/importación corre con el rol owner/migración autorizado, nunca con `app_user`.
- Endurecimiento operativo: una migración tenant fallida no apaga tenants activos ni suspendidos; `usuarios.estado` no tiene `UPDATE` directo para `app_user` y la validación usa `app.activar_usuario_validado` (solo `pendiente → activo`, nunca reactiva un `suspendido` global); la verificación pública devuelve 404 uniforme incluso si el tenant del token está suspendido.
- Tests de arquitectura (`test/architecture/adr-0020-schemas.spec.ts`) prohíben referencias `public.<tabla tenant>` y `public.auditoria` en `src/`.
- Driver Neon implementado con `pg`: pool runtime/directo, migraciones administrativas transaccionales, traducción de errores, `statement_timeout` de 5 segundos y verificación endurecida del rol. Neon cloud `dev` ya fue reprovisionado con la línea ADR 0020, la cuarentena legacy, el endurecimiento de usuarios y el renombre ADR 0021. La API real verificó credencial válida 200, inválida 404, padrón público 200 y bloqueo de escrituras directas de `app_user` en control plane y schema tenant.
- Autenticación y autorización: auth dev con JWT local, selección de tenant por membresías, `GET /v1/auth/me`, `GET /v1/tenants/actual`, usuarios, validación, roles, permisos y matriz sincronizada. La matriz ya contiene el permiso planificado `integracion.conectar` como propio del profesional, sin endpoints de Calendar implementados.
- Etapa 1/adenda: legajos, datos personales por rol, formación, tipos de documento, documentos y faltantes, credenciales QR con emisión idempotente/revocación y verificación pública uniforme. Todo dentro del schema tenant; el alta de credencial escribe el índice `public.ruteo_credenciales` en la misma transacción.
- Etapa 3: administración de contenidos, contenidos públicos, padrón público sin `id` y perfiles públicos con formación, solo campos públicos.
- Importador CLI conciliado: resuelve el tenant por slug, lo provisiona si falta y escribe dentro de su schema confiando en el `search_path` del driver; simulación, resoluciones, reporte sin datos personales y mapeo configurable.
- Seed ficticio e idempotente: dos tenants (`colegio-podologos-jujuy` y `colegio-demo-b`) insertados en control plane, provisionados y sembrados en sus schemas tenant con usuarios dev por rol, legajos y contenidos inventados. No hay datos reales.

No implementado o no apto para producción:

- `turnos`, `notificaciones`, `historia-clinica` y `finanzas` siguen como stubs; sus rutas sin decorador caen en deny by default antes del 501 del service. Tampoco existen packs de esas etapas en los templates tenant.
- Las migraciones legacy de `supabase/migrations/` **no se copian** automáticamente a los schemas tenant: no hay migración de datos de la línea vieja a la nueva. Como todavía no hay producción ni datos reales, la operación recomendada en desarrollo es descartar la base vieja, reprovisionar con `npm run db:migrate` y volver a sembrar datos ficticios con `npm run db:seed`. Si alguna vez existieran datos reales en la línea compartida, haría falta un plan de copia/verificación como el de la fase 4 del análisis 08.
- `AUTH_DRIVER=supabase` sigue siendo stub. Supabase ya no existe como driver de base. PGlite y auth dev están prohibidos en producción.
- No hay despliegue ni proceso listo para datos reales. El proyecto Neon cloud ya existe y la branch `dev` está reprovisionada/sembrada con la línea de schemas y solo datos ficticios. `main` sigue intacta. Falta cerrar alojamiento, JWKS de Supabase, runbooks, transferencia internacional, backups/exportaciones lógicas por tenant y almacén de archivos.
- Swagger/Scalar no están servidos: `src/docs/documentacion.ts` todavía es el stub de WI-H.
- `docs/openapi/v1.yaml` sigue describiendo el borrador inicial con 501 y no refleja todos los endpoints implementados. Hasta WI-H no es contrato fiel de lo implementado.
- No existe todavía la matriz endpoint × rol de WI-R (`docs/matriz-endpoints-roles.md` ni su e2e completo). Sí existe la matriz de permisos como datos y `docs/seguridad/matriz-roles-permisos.md` generada.
- `npm ci` reportó 21 vulnerabilidades moderadas en dependencias transitivas; la revisión de cadena de suministro sigue pendiente (T-0.23/T-0.24).

## Documentación de referencia y deuda conocida

- Verdad operativa corta: este archivo, [AGENT.md](AGENT.md) y [plan-fase-1.md](plan-fase-1.md).
- Specs de alcance: [specs/README.md](specs/README.md). Los encabezados de etapas 0, 1 y 3 ya distinguen implementación local de etapa cerrada; el detalle interno sigue siendo requisito/alcance, no estado.
- Backlog operativo por etapa: [backlog/etapa-0.md](backlog/etapa-0.md) a [backlog/etapa-6.md](backlog/etapa-6.md). Actualizado el 2026-12-09 para separar hecho en local, cierre de demo y producción; no amplía las etapas 2, 4, 5 ni 6.
- [arquitectura.md](arquitectura.md) y [modelo-de-datos.md](modelo-de-datos.md) ya reflejan la separación control plane/data plane en sus partes operativas; el detalle de columnas sigue siendo diseño histórico de la línea compartida y los packs no implementados. [contrato-api.md](contrato-api.md) conserva partes del borrador inicial (rutas 501). Los diagramas de [analisis-y-diseno](analisis-y-diseno/README.md) describen tablas sin importar el schema físico y no son inventario completo del schema actual; verificar contra `db/migrations/`.
- [roles-y-permisos.md](roles-y-permisos.md) es conceptual; para guards y código manda `src/modules/permisos/matriz.ts` y [seguridad/matriz-roles-permisos.md](seguridad/matriz-roles-permisos.md), porque algunos nombres conceptuales todavía difieren de la matriz implementada.
- El OpenAPI y las docs HTTP son deuda activa de WI-H; no asumir que el YAML publicado ya es el contrato implementado.
- Skill de agente: `.devin/skills/cerebro/SKILL.md` es la fuente canónica y `.cursor/skills/cerebro/SKILL.md` una copia sincronizada. Verificado el 2026-12-09: este entorno todavía no descubre la copia `.devin` cuando se oculta `.cursor`; por eso la copia legacy se conserva hasta que el descubridor la reconozca.

## Próximo paso

Cerrar la fase 1 para la demo, sin adelantar la etapa 2:

1. Usar la branch Neon `dev`, ya reprovisionada con la línea de schemas, como base compartida de desarrollo/demo sin datos reales; mantener `.env` fuera de git. Antes de producción, gobernar `main`, secretos del entorno real, migraciones y runbooks.
2. WI-H: Swagger `/docs`, Scalar `/reference`, sincronización de `docs/openapi/v1.yaml` y test/diff de contrato.
3. WI-R: matriz endpoint × rol y e2e que recorra todos los endpoints de etapas 0, 1 y 3.
4. WI-K: README/demo de punta a punta con seed, usuarios dev y frontend local.
5. Integración con el frontend y arreglos de demo. Después del congelamiento, solo fixes.
6. Recién después: Supabase Auth JWKS, runbooks, alojamiento, almacén de archivos y producción. La etapa 2 se implementa solo cuando se pida ese entregable.

La arquitectura de schema por institución de ADR 0020 ya está implementada, Neon `dev` está reprovisionado y los schemas ya usan la convención legible de ADR 0021. Lo que queda de ella es endurecimiento operativo posterior a la demo: exportador lógico por tenant con custodia/retención (PA-0.4), evaluación de project-per-institution antes de producción si aparece una exigencia real de restauración/PITR independiente (PA-0.13), runbooks de provisión/suspensión/reactivación/restauración, monitoreo de drift entre schemas, alta operativa real de tenants y una solución completa para la carrera de idempotencia concurrente. El plan de referencia está en [analisis-y-diseno/08-schema-por-institucion.md](analisis-y-diseno/08-schema-por-institucion.md).

## Bitácora de sesiones

### 2026-12-10 — ADR 0021 aplicado: schemas legibles por institución

Se reemplazó la convención física transitoria `tenant_<uuidhex>` por `tenant_<slug_seguro>_<uuid12>`: el slug del alta con `-` convertido en `_`, más los últimos 12 hex del UUID interno. Se creó ADR 0021, la migración global de renombre, la migración tenant que reescribe funciones —porque `ALTER SCHEMA ... RENAME` no reescribe referencias dentro de cuerpos SQL— y la cobertura de longitud/inmutabilidad del slug. La decisión operativa fue mantener schema-per-institution para la demo/fase 1; project-per-institution quedó como PA-0.13 para reevaluar antes de producción solo si se exige restauración/PITR independiente, residencia regional, cómputo aislado o custodia contractual separada. Neon `dev` quedó migrado y verificado: `colegio-podologos-jujuy` → `tenant_colegio_podologos_jujuy_000000000001`, `colegio-demo-b` → `tenant_colegio_demo_b_000000000002`; ambos conservan 11 tablas, los schemas legacy ya no existen, las 16 funciones tenant no referencian nombres viejos, credencial válida 200 con cuatro claves mínimas, inválida 404, padrón público 200 y escrituras directas de `app_user` bloqueadas con 42501. Verificación local: suite completa 50/50 suites y 727/727 tests, camino psql en Postgres 16 sobre base nueva y sobre una base legacy renombrada, regresión PGlite del renombre, lint, typecheck, build, formato, `git diff --check`, enlaces de los Markdown tocados y escaneo básico de secretos. Pendiente: exportador lógico/runbooks/drift de ADR 0020 y evaluación PA-0.13 antes de datos reales. No hubo endpoints ni cambios de contrato OpenAPI. No se hizo commit.

### 2026-12-10 — Auditoría operativa de ADR 0020 y verificación final

Se corrigieron los hallazgos operativos posteriores a la implementación de schemas: una migración tenant fallida ya no desactiva tenants activos ni suspendidos (con regresión TS y psql); el camino psql quedó documentado como smoke de infraestructura que no sincroniza `rol_permiso`; el rol owner/migración quedó explícitamente separado de `app_user`; `usuarios.estado` dejó de ser editable directamente por roles tenant y la activación pasó a `app.activar_usuario_validado`; la verificación pública devuelve 404 uniforme aunque el tenant esté suspendido; el importador informa claro un tenant inactivo; se eliminaron fallback/acoplamientos menores de permisos. Se aplicó la migración nueva a Neon `dev` y se verificó API real: credencial válida 200 con cuatro claves mínimas, inválida 404 y `UPDATE` directo de `usuarios.estado` bloqueado para `app_user`. Verificación local: suite completa 49/49 suites y 725/725 tests, camino psql/smoke en Postgres 16 sobre base nueva, lint, typecheck, build, formato, `git diff --check`, enlaces de archivos tocados y escaneo básico de secretos. Pendiente: documentación operativa de suspensión/reactivación, exportador lógico, monitoreo de drift y carrera de idempotencia concurrente. No hubo endpoints ni cambios de contrato OpenAPI.

### 2026-12-10 — ADR 0020 implementado: schema por institución

Se implementó completa la separación control plane/data plane en la rama `dev`, integrando el trabajo de varios frentes de la misma fecha (infraestructura de schemas, drivers, módulos de negocio, seed, importador y tests). La línea activa de migraciones pasó a `db/migrations/global/*.sql` (control plane) y `db/migrations/tenant/*.sql` (templates tenant con packs núcleo, legajos y portal); `supabase/migrations/` quedó como referencia legacy no operativa. Los drivers PGlite/Neon resuelven el schema dentro de la transacción (`tenant_id` → `public.tenants.schema_nombre`, solo tenants `activo`), fijan `SET LOCAL ROLE app_user` y `search_path` transaccional `<schema>,app,public`; sin schema activo, `ErrorTenantSinSchema` → HTTP 503. La configuración operativa vive en `<schema>.configuracion(datos)` —`public.tenants.configuracion` ya no se crea en la línea nueva— y la auditoría operativa en `<schema>.auditoria`, escrita por la función `registrar_auditoria` del propio schema; sin tenant se usa `app.registrar_auditoria`/`public.auditoria_plataforma`. `app.membresias_de_usuario` ya no une `profesionales`: el guard resuelve `profesional_id` en una consulta tenant aparte. Las funciones públicas (padrón, perfiles, contenidos, verificación de credencial) viven en el schema tenant; el índice opaco `public.ruteo_credenciales` rutea el QR. `src/cli/migrar.ts` aplica globales, sincroniza permisos, provisiona pendientes y hace fan-out en activos; `scripts/apply-migrations.sh` es el camino psql/CI y `scripts/db-smoke.sh` verifica aislamiento A/B, CHECK/RLS, padrón, credencial y ruteo en Postgres 16 y 18. Se verificó además el modo estricto con owner migrador `CREATEROLE` sin superuser ni `BYPASSRLS`, lo que exigió políticas `*_definidor` para las funciones `SECURITY DEFINER`. Nuevos tests de arquitectura prohíben `public.<tabla tenant>` y `public.auditoria` en `src/`. No hubo endpoints nuevos ni cambios de contrato OpenAPI. Limitación registrada: las migraciones legacy públicas no se copian a los schemas tenant; como no hay producción ni datos reales, la operación recomendada en dev es reprovisionar y sembrar datos ficticios. La corrida completa de la suite al cierre la registra el responsable. Pendiente: reprovisionar la branch cloud `dev` (hoy en línea legacy) y el endurecimiento operativo (exportaciones lógicas, runbooks, drift).

### 2026-12-10 — Sincronización documental de ADR 0020

Pasada solo documental: se actualizaron cerebro, guía de agentes, README, glosario, ADR 0020 (notas de implementación y aclaración temporal de una consecuencia), notas de estado de ADR 0012/0015, análisis 08, arquitectura, modelo de datos, backlog de etapa 0, contribución, índice y ER de análisis, visión y alcance, plan de fase 1, roles y permisos (el guard ya existe) y las specs de las seis etapas con sus anexos (notas de arquitectura y rutas de migración sugeridas apuntando a `db/migrations/global|tenant`), para que la guía operativa apunte a los schemas tenant en vez de `supabase/migrations` y tablas de negocio en `public`. El SQL de referencia de specs ya implementadas y de la línea legacy quedó enmarcado como registro histórico, sin reescribirlo. No se tocó código, tests, scripts, OpenAPI ni migraciones. Verificado: `npm run format:check`, enlaces locales de los archivos tocados, `git diff --check` y grep básico de secretos; la suite de tests la corre el responsable aparte. Pendiente: la reprovisión de Neon `dev` y las verificaciones de cierre de la integración.

### 2026-12-10 — PA-0.12 resuelta: schema por institución adoptado

El responsable cerró PA-0.12 y se creó ADR 0020: arquitectura destino con un schema lógico por institución, `public` como control plane, roles/asignaciones en control plane, aislamiento efectivo por membresía/contexto/RLS, auditorías separadas y políticas de backup/exportación/retención por institución mediante exports lógicos. Se actualizó el análisis 08, preguntas abiertas, índices de ADR/diagramas, backlog de etapas 0/6, notas de las specs de etapas 0/2/6, glosario y guía operativa. ADR 0002 quedó reemplazada en la ubicación compartida y ADR 0013 parcialmente actualizada. No se implementaron migraciones, código ni contrato; el estado actual sigue siendo schema compartido hasta ejecutar las fases. Verificado: `format:check`, enlaces locales en 19 archivos, whitespace de los documentos nuevos, `git diff --check` y ausencia de secretos literales; no se corrió la suite porque el cambio fue solo documental. Pendiente: implementar la migración antes de producción/datos reales y cerrar PA-0.4/custodia de backups.

### 2026-12-10 — Análisis de schema por institución

Se documentó la propuesta no adoptada de schema por institución en `docs/analisis-y-diseno/08-schema-por-institucion.md`: distribución `public`/control plane vs schemas tenant, auditoría separada, ruteo por `search_path`, índices para tokens opacos, provisión, migraciones fan-out, riesgos, verificación y plan por fases. Se agregó PA-0.12 y el índice de análisis. La conclusión objetiva es que schema-per-tenant no es necesario solo para seguridad ni da aislamiento físico/PITR independiente; si se adopta por separación lógica, debe hacerse antes de producción/datos reales y con ADR nuevo que confronte ADR 0002/0013/0015. No se implementaron migraciones, código ni cambios de contrato. Verificado: `format:check`, enlaces locales, whitespace del documento nuevo, `git diff --check` y ausencia de secretos literales; no se corrió la suite porque el cambio fue solo documental. Pendiente: decisión del responsable sobre nivel de aislamiento, frontera de roles y momento.

### 2026-12-10 — Cierre documental de Google Calendar y matriz de permisos

Se completó la pasada de consistencia del diseño de Calendar: el anexo y la spec ahora precisan refresh tokens cifrados con envelope encryption, access tokens solo en memoria, revocación acotada, reconexión sin sobrescribir secretos, limpieza de cuenta/email al desconectar, manejo de KMS, outbox idempotente con leases y tablas planificadas en el modelo ER. Se agregó `integracion.conectar` a la matriz ejecutable y al documento generado como permiso propio del profesional; no habilita ningún endpoint. `openapi/v1.yaml` sigue sin cambios porque el contrato se actualizará junto con la implementación de la etapa 2. Verificado: `docs:matriz`, tests de permisos 5/5 suites y 41/41 tests, suite completa 47/47 suites y 682/682 tests, lint, formato, typecheck, build, `git diff --check` y enlaces locales. Pendiente: PA-2.10, configuración/verificación real de Google Cloud y la implementación de etapa 2.

### 2026-12-09 — Diseño documental de Google Calendar por profesional

Se cerró PA-2.7: la integración será opcional por profesional, con OAuth/PKCE, calendario secundario de aplicación, sincronización unidireccional base → Google, evento mínimo `Turno` y refresh tokens cifrados con envelope encryption. Se creó el anexo completo de etapa 2 y el ADR 0019; se actualizaron spec, roadmap, módulo, backlog, preguntas abiertas, índice de specs, roles, glosario y placeholders documentales de `.env.example`. Quedó explícito que no se derivan claves de DNI/matrícula ni se guardan tokens en claro. Nueva pregunta abierta PA-2.10: proveedor de KMS/secret manager para producción. No se implementaron endpoints, migraciones ni cliente Google; `openapi/v1.yaml` se actualizará cuando se implemente la etapa 2, como manda la guía. Pendiente para esa etapa: configuración real de Google Cloud, verificación OAuth y KMS.

### 2026-12-09 — Driver Neon y provisión cloud de desarrollo

Se implementó el driver Neon con `pg`, se retiró Supabase como driver de base, se separó la URL directa de operación y se endureció la verificación del rol (`session_user`, sin superuser, `BYPASSRLS` ni `neon_superuser`; en producción debe ser `app_user`). Los CLI cargan `.env` sin pisar variables exportadas. Se creó el proyecto Neon administrado por Vercel en `gru1`/`aws-sa-east-1` con Postgres 18, Neon Auth y Realtime deshabilitados; se creó la branch `dev`, se habilitó `app_user` restringido y se dejaron credenciales solo en `.env` local ignorado. `main` no recibió migraciones ni seed. Verificado: migraciones/seed contra Neon `dev`, conteos 30/5 por tenant, arranque real con health/readiness, padrón público, `auth/me` y legajos; suite completa 47/47 suites y 682/682 tests, lint/formato/typecheck/build en verde. Las credenciales iniciales fueron rotadas por precaución y la verificación posterior de runtime, migraciones y readiness volvió a pasar. Pendiente: producción gobernada, runbooks, Supabase Auth JWKS, almacén de archivos y cierre legal/operativo de región, transferencia y backups.

### 2026-12-09 — Skill cerebro y sincronización documental de contexto

Se instaló la skill canónica en `.devin/skills/cerebro/SKILL.md` y se sincronizó la copia legacy `.cursor` por compatibilidad. Se actualizaron guía de agentes, README, roadmap, specs/encabezados de estado, glosario, plan de fase 1, migración de datos y avisos de documentos históricos para reflejar PGlite, auth dev, RBAC, auditoría, borrado lógico, fase 1, importador y seed de dos tenants. También se actualizó `docs/backlog/`, con una nueva entrada de etapa 0, para separar lo hecho en local de lo pendiente de demo/producción y dejar explícito que las etapas 2, 4, 5 y 6 siguen sin iniciarse. No se tocó lógica de negocio, endpoints ni migraciones. Verificado en esta sesión: migración y seed PGlite corren con variables exportadas, `importar --ayuda` responde, formato/lint/typecheck/build pasan y Jest cierra 46/46 suites con 664/664 tests; el descubridor actual no encuentra la skill si solo está en `.devin`, así que la copia `.cursor` queda como puente. Pendientes: WI-H, WI-R, WI-K, revisión de vulnerabilidades moderadas y sincronización completa de documentación de arquitectura/contrato/modelo.

### 2026-12-09 — Specs de seguridad, historia clínica genérica y código de afecciones

Rama `docs/specs-etapas`: anexos de etapa 0 (auditoría, borrado lógico, usuarios y roles), matriz completa sin `comision`, anexo B de plantillas y anexo C del código interno de afecciones. Plan en [specs/plan-specs-etapas.md](specs/plan-specs-etapas.md). Pendiente: reescribir el núcleo de la etapa 4 (H1) y bajar a las specs de etapas 1–5 los cambios de borrado lógico.

### 2026-12-08 — Fundación

Se armó el esqueleto NestJS, la migración multi-tenant y la documentación de las cinco etapas, incluido el módulo de turnos. No se implementó ninguna regla de negocio. Queda pendiente el guard, la conexión `app_user` y la etapa 1.

### 2026-12-08 — Postgres local sin clave en el repo

El compose y el CI usan autenticación `trust`. No queda ninguna clave de base en los archivos. Eso es solo para desarrollo local.

### 2026-12-08 — Specs por etapa

Se escribieron `docs/specs/` (etapas 0 a 5 con historias, reglas, modelo, endpoints, seguridad, tests y tareas) y los ADR 0007, 0008 y 0009. Se sumaron preguntas PA-0.x a PA-5.x. No se tocó código, migraciones ni el YAML. En la revisión 1 se sumaron la credencial imprimible (`CredencialDetalle`, sin DNI, vencimiento ni estado), la lectura propia del profesional en etapa 1 (solo lectura; edición y presentación en PA-1.2) y el contrato consolidado en `specs/README.md`, fuente única para el frontend. Después se especificaron las llamadas directas del navegador y `TRUST_PROXY` para Vercel (PA-0.10 resuelta, equivale a P-42 del frontend) y se fijó `profesional` como código de rol en ambos repos. El despliegue en Vercel deja abiertas en PA-0.2 cuatro consecuencias: runtime Node, store compartido de rate limit, cron en vez de worker y driver. Queda pendiente: aplicar los cambios de contrato al implementar, alinear con el frontend las inconsistencias listadas en `specs/README.md` y cerrar PA-0.3 (región y transferencia internacional) antes de producción. Frontend alinea el código de rol `profesional` (docs).

### 2026-12-08 — Anexo mapa corporal y afecciones

Se agregó `docs/specs/etapa-4-anexo-mapa-corporal-y-afecciones.md` (catálogo CIE-10 podológico verificado contra el ClaML de la OMS, catálogo de zonas, registro append-only de afecciones, SSE) y los ADR 0010 (CIE-10 sobre CIE-11 y SNOMED CT, con licencias) y 0011 (SSE). Preguntas PA-4A.1 a PA-4A.8. Sin código ni datos de pacientes.

### 2026-12-08 — Análisis y diseño

Se creó `docs/analisis-y-diseno/` con 34 diagramas Mermaid validados con mermaid-cli, coherentes con la migración inicial, las specs (incluido el anexo 4A) y el YAML. Las diferencias entre el YAML vigente y las specs quedaron en sus notas de coherencia. No se tocó código ni el contrato. En la revisión final se corrigió la secuencia de historia clínica y afecciones (03): las escrituras con sesión, el delta `desde=<seq>` y el sondeo de respaldo pasan por el servidor de Next, igual que el stream, porque el token nunca llega al navegador.

### 2026-12-08 — Llamadas del navegador y corrección sobre cuotas

- Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next (RN-0.37 acota el navegador a verificación, disponibilidad y reserva; riesgo de IP compartida en PA-0.11).
- Corrección del responsable: las cuotas que pagan los asociados se siguen registrando en la etapa 5, con su auditoría (lista blanca de RN-0.21 para `estado` y `monto` de cuotas). Un commit anterior las había pasado por error a la etapa 6; se restauraron.
- Lo que sí queda para unos 12 meses después es la comisión que cobra el desarrollador por el uso del sistema. La etapa 6 queda como [etapa 6, comisión por uso](specs/etapa-6-comision-por-uso.md), solo planificada.

### 2026-12-08 — Etapa 6: respuestas sobre la comisión por uso

- PA-6.1 resuelta: «uso» es el cobro de una cuota por asociado para poder usar el sistema, una suscripción de plataforma por asociado activo, replicada a los asociados de otras instituciones (cada tenant). Se cuenta por tenant y por período, con un concepto de arancel configurable por tenant y sin valores en el repo.
- PA-6.2 resuelta: el reporte lo consulta solo el responsable, como administrador de la plataforma. Se propone el rol `administrador_plataforma`, fuera de `membresias` y de la RLS por tenant; hoy no existe ninguno.
- Quedan abiertas PA-6.3 a PA-6.8 (asociado activo, período, medio de cobro, identificación del administrador, avisos al tenant, auditoría de plataforma). Sigue siendo un plan: sin tablas ni endpoints.

### 2026-12-08 — Etapa 6: contratos, facturas mensuales, Mercado Pago y visibilidad del tenant

- PA-6.3 resuelta: un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece. Cómo se registra esa validación queda para la aprobación.
- PA-6.4 resuelta: contrato semestral o anual entre el responsable y cada institución, que detalla el monto mensual por asociado (campo configurable, sin valor en el repo). Facturación mensual bajo ese contrato.
- PA-6.5 resuelta: Mercado Pago, con destino a la cuenta del responsable. Integración solo planificada: abstracción de proveedor, webhook idempotente, estados de pago y credenciales solo en variables de entorno.
- PA-6.7 resuelta: la institución ve sus contratos y sus facturas mensuales con el detalle de cada asociado por el que paga. Dentro del tenant se propone `tesoreria`, en solo lectura y bajo RLS del tenant. Solo `administrador_plataforma` crea y edita contratos y facturas y ve el reporte entre instituciones.
- Esbozo de modelo planificado: `contrato_plataforma`, `factura_plataforma`, `factura_plataforma_lineas` (foto de los asociados activos del mes) y `pago_plataforma_eventos`. Sin tablas ni endpoints.
- Siguen abiertas PA-6.6 y PA-6.8. La etapa 5 (cuotas del Colegio) no cambia.

### 2026-12-08 — Etapa 6: rol de plataforma, auditoría, validación de usuarios y conteo

- PA-6.6 resuelta: el administrador de la plataforma se identifica con roles en la base de datos. Tabla `roles_plataforma` (planificada), sin `tenant_id`, fuera de `membresias`; función `app.es_administrador_plataforma()` SECURITY DEFINER. RLS forzada en las tablas de plataforma con políticas para ese rol, sin `BYPASSRLS`.
- PA-6.8 resuelta: sus acciones se auditan igual que las de todos los roles. Tabla aparte `auditoria_plataforma` (planificada), misma estructura que `auditoria`, `tenant_id` opcional y `alcance`. `auditoria` no cambia. Las lecturas de contratos y facturas por roles del tenant van a la `auditoria` de su tenant.
- Validación del registro: la hace un administrador de la institución (`administrador_institucion`, rol de tenant planificado porque no existe) o un secretario/encargado (`secretaria`, existente). Registro en `validaciones_registro_usuario` (quién, rol, cuándo, historial), separado de la habilitación de la etapa 1.
- Conteo: corrida entre el día 1 y el día 7 de cada mes, en la zona horaria del tenant, con el estado en el momento de la corrida. Altas posteriores: mes siguiente. Bajas posteriores: siguen en la factura del mes.
- Visibilidad: `presidencia`, `secretaria` y `tesoreria` ven contratos y facturas de su institución, solo lectura; toda vista auditada.
- Quedan detalles menores para la aprobación: quién asigna `administrador_plataforma`, si presidencia lee `auditoria_plataforma` y qué pasa si no hubo corrida en los días 1 a 7. Etapa 5 sin cambios.

### 2026-12-08 — Etapa 6: el administrador de la institución también ve contratos y facturas

- El responsable confirmó que `administrador_institucion` (rol de tenant planificado) también ve los contratos y las facturas de su institución, en solo lectura y auditado igual que presidencia, secretaría y tesorería.
- Actualizados la tabla de permisos, la tabla de auditoría, el diagrama de casos de uso D35, la secuencia D36 y el ER D37, además de roles y permisos, glosario, backlog y roadmap. Etapa 5 sin cambios.

### 2026-12-08 — Etapa 6: solicitudes de alta de socios

- El responsable aclaró que `administrador_institucion` envía solicitudes para agregar nuevos socios al sistema o al contrato, y `administrador_plataforma` las aprueba o rechaza, siempre respetando las fechas acordadas.
- Fechas acordadas interpretadas como la vigencia del contrato, la ventana de conteo de los días 1 a 7 y la regla de corte de las altas fuera de fecha.
- Altas fuera de fecha (2026-12-08): la solicitud se puede enviar en cualquier momento y el socio obtiene acceso al aprobarse. Aprobación hasta el día 15 inclusive: mes completo como línea `alta_extraordinaria` en la factura siguiente. Después del día 15: desde el conteo mensual siguiente. La regla figura en el contrato: `dia_corte_altas`, configurable, por defecto 15. Reemplaza la propuesta de fecha efectiva. A confirmar: aprobación entre el día 1 y el 7 antes de la corrida, para no cobrar dos veces.
- Relación con la validación (decidido): la institución valida la cuenta; cuenta como activo el socio con solicitud de alta aprobada, validación vigente y acceso. Resuelto el 2026-12-08: el personal administrativo no cuenta ni se factura salvo que también sea socio.
- Entidad planificada `solicitudes_alta_socio`; diagramas D40 (estados) y D41 (actividad). Auditoría: alta y anulación del tenant en `auditoria`; aprobación o rechazo en `auditoria_plataforma`.

### 2026-12-08 — Etapa 6: personal administrativo

- El personal administrativo de una institución no es necesariamente un socio activo. `administrador_institucion` lo designa directamente (roles de personal como `secretaria` o `tesoreria`), sin solicitud de alta ni aprobación del administrador de la plataforma.
- Las cuentas de personal no cuentan como socios activos y no se facturan. Si una persona del personal también es socia, pasa por la solicitud de alta normal y se factura como cualquier socio.
- Designaciones y retiros de roles de personal auditados en la `auditoria` del tenant. Diagrama D42 (qué usuarios cuentan como socios activos). Etapa 5 sin cambios.

### 2026-12-08 — Mapa de afecciones 3D aprobado (frontend)

- El usuario aprobó el prototipo 3D del mapa corporal de afecciones: <https://colegio-podologos-prototipo-mapa.netlify.app>. El frontend lo especifica con three.js en su anexo A de la etapa 4.
- El backend no cambia: catálogos de códigos y zonas, afecciones y stream siguen igual. Cada zona del modelo corresponde a un `catalogo_zonas.codigo`.
- Tobillo: no tiene código propio; forma parte de `PIE-RETROPIE-DORSAL`, que se muestra como «Retropié y tobillo». Nueva pregunta abierta PA-4A.12: si hace falta un código `PIE-TOBILLO`. PA-4A.11: validar la anatomía del modelo con la podóloga.
- Los títulos en español de la CIE-10 siguen pendientes de la fuente oficial de la DEIS (RN-4A.14).
