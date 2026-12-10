# gestion-profesionales-api

API multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. Otro colegio o servicio se configura como un tenant más, sin un fork del código.

El frontend de ese Colegio está en [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) (Next.js) y consume `/v1`. Tiene su propio cerebro en `docs/CEREBRO.md` de ese repositorio. El contexto vivo de esta API es [docs/CEREBRO.md](docs/CEREBRO.md).

## Estado actual

La rama `dev` tiene la fase 1 en curso: base técnica, etapa 1 con la adenda de legajo y etapa 3 implementadas en gran parte **en local sobre PGlite**, con la arquitectura de schema por institución de ADR 0020 ya implementada (control plane en `public`, datos operativos en schemas `tenant_<slug_seguro>_<uuid12>`). No es una versión de producción.

Implementado y cubierto por tests:

- Pipeline HTTP seguro, problem+json, throttling, idempotencia, paginación por cursor y readiness.
- Migraciones SQL, RLS, borrado lógico, auditoría global y permisos como datos.
- Autenticación de desarrollo, selección de tenant por membresía, usuarios, validación y roles.
- Legajos, datos personales por rol, formación, documentos, faltantes, credenciales QR y verificación pública.
- Contenidos del portal, padrón público y perfiles públicos.
- Importador CLI conciliado y seed ficticio de demo.

Pendiente antes de producción: promoción gobernada a `main`, Supabase Auth por JWKS, alojamiento, runbooks, almacén de archivos, cierre legal/operativo de región y backups, Swagger/Scalar, sincronización del OpenAPI y matriz endpoint × rol completa. Turnos, historia clínica y finanzas no están implementados.

La orden de trabajo y las fechas de la demo están en [docs/plan-fase-1.md](docs/plan-fase-1.md).

## Etapas

El orden es el de la propuesta acordada. El detalle, con objetivo, alcance, historias y criterios de aceptación, está en [docs/roadmap.md](docs/roadmap.md).

| Etapa | Nombre                                | Estado al 2026-12-10                                                                             |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 0     | Fundación técnica                     | Implementada en local en gran parte, con schema por institución; pendiente producción y contrato |
| 1     | Legajos digitales y credencial con QR | Núcleo implementado en local; no cerrada                                                         |
| 2     | Agenda de turnos                      | No iniciada; próxima después de este entregable                                                  |
| 3     | Portal público, cursos y eventos      | Implementación inicial en local; no cerrada                                                      |
| 4     | Historia clínica digital              | No iniciada; specs actualizadas                                                                  |
| 5     | Gestión económica                     | No iniciada                                                                                      |
| 6     | Comisión por uso del sistema          | Planificada (~1 año); no implementar hasta su aprobación                                         |

## Stack

- Node.js 22 o superior y TypeScript estricto.
- NestJS 11 sobre Express.
- PostgreSQL como modelo de datos y RLS. En desarrollo/tests corre embebido con PGlite; Neon tiene driver implementado con `pg` y es el destino de entornos reales. El recurso gestionado por Vercel usa Postgres 18 y CI verifica compatibilidad con Postgres 16/18. La branch cloud `dev` ya existe para desarrollo; `main` queda reservada para producción y sus secretos no van al repo.
- SQL plano en `db/migrations/global` (control plane) y `db/migrations/tenant` (templates por institución); runner propio y camino psql en `scripts/`. `supabase/migrations` queda solo como referencia legacy histórica. Sin ORM por ahora.
- Auth de desarrollo implementada; Supabase Auth es el destino previsto y hoy es un stub.
- WhatsApp, email y Google Calendar quedan para la etapa 2.
- Lint y formato: ESLint y Prettier. Tests: Jest.

## Arquitectura, en breve

Una sola base Postgres, dividida en control plane y data plane ([ADR 0020](docs/adr/0020-schema-por-institucion-con-control-plane-en-public.md)). En `public` vive solo el control plane: tenants, usuarios, membresías, catálogos de roles y permisos, auditoría de plataforma e índices opacos de ruteo. Los datos operativos de cada institución —legajos, documentos, credenciales, contenidos, configuración y su auditoría— viven en un schema propio `tenant_<slug_seguro>_<uuid12>`, provisionado al alta del tenant. La API corre con el rol lógico `app_user`, que no saltea RLS: dentro de cada transacción resuelve el schema del tenant, fija `search_path` transaccional y el contexto tenant/usuario/roles después de validar el JWT. Las tablas tenant conservan `tenant_id` con CHECK fijo y RLS forzada como defensa en profundidad. `user_metadata` no autoriza. La autorización de aplicación usa la matriz de permisos como datos y `deny by default`.

La convención física es `tenant_<slug_seguro>_<uuid12>`: el slug del alta con `-` convertido en `_`, más los últimos 12 hex del UUID interno ([ADR 0021](docs/adr/0021-nombres-legibles-de-schemas-tenant.md)). Ejemplo ficticio: `tenant_colegio_demo_b_000000000002`.

El contrato público es `/v1`. Las rutas públicas de un tenant llevan el slug en la ruta; `X-Tenant-Slug` solo selecciona una membresía autenticada. El cliente nunca envía un schema: el servidor lo resuelve internamente.

Las decisiones están en [docs/arquitectura.md](docs/arquitectura.md) y [docs/adr](docs/adr/README.md). El estado real corto está en [docs/CEREBRO.md](docs/CEREBRO.md).

## Requisitos

- Node.js 22 o superior y npm.
- Para desarrollo normal no hace falta Docker ni Postgres: se usa PGlite.
- Opcional: Docker Compose para verificar las migraciones contra Postgres 16; CI las verifica contra Postgres 16 y 18.

## Puesta en marcha local

```bash
npm ci
cp .env.example .env
# Completá DEV_AUTH_SECRET en .env con un valor local generado, por ejemplo:
# openssl rand -base64 32
# Los CLI cargan .env sin pisar variables ya exportadas.
npm run db:migrate
npm run db:seed
npm run start:dev
```

La API escucha por defecto en `http://localhost:3001`.

`npm run db:migrate` aplica las migraciones globales de `db/migrations/global/` con el driver configurado (`pglite` por defecto), sincroniza la matriz de permisos, provisiona los schemas de los tenants pendientes y aplica el fan-out de migraciones tenant en los activos. `npm run db:seed` registra dos tenants ficticios (`colegio-podologos-jujuy` y `colegio-demo-b`), los provisiona y siembra dentro de sus schemas usuarios dev por rol, legajos y contenidos inventados. No hay datos reales.

Si tu `.data/` viene de la línea de migraciones legacy anterior a ADR 0020, no hay migración de datos entre líneas: borralo y volvé a correr `db:migrate` y `db:seed`.

Sonda:

```bash
curl http://localhost:3001/health
```

Login de desarrollo:

```bash
curl -X POST http://localhost:3001/v1/auth/dev/sesion \
  -H 'Content-Type: application/json' \
  -d '{"usuario":"secretaria"}'
```

La respuesta devuelve `accessToken`. Usarlo como `Authorization: Bearer <token>`. Las claves dev están en `src/modules/auth/drivers/usuarios-dev.ts`; son ficticias y no sirven en producción.

## Verificación contra Postgres local

El camino normal de desarrollo es PGlite. Para verificar compatibilidad con Postgres real, como hace CI:

```bash
docker compose up -d
export DATABASE_URL_UNPOOLED=postgresql://postgres@localhost:5432/gestion
export DATABASE_URL=postgresql://app_user@localhost:5432/gestion
bash scripts/apply-migrations.sh
bash scripts/db-smoke.sh
```

`apply-migrations.sh` aplica las migraciones globales por psql, siembra el tenant mínimo `dev` de CI (UUID fijo e inventado, embebido en el script) y provisiona los schemas tenant con fan-out. `db-smoke.sh` verifica aislamiento entre dos tenants, CHECK/RLS, padrón, credencial y ruteo opaco. Es un smoke de infraestructura: no sincroniza la matriz `rol_permiso`; antes de usar la API sobre una base armada solo por shell, corré `npm run db:migrate` contra esa base. El compose acepta conexiones locales sin clave (`trust`). No uses esa configuración fuera de tu máquina.

## Neon cloud de desarrollo

Existe una branch `dev` de Neon creada desde `main`, con Postgres 18 en `aws-sa-east-1` y solo datos ficticios del seed. Neon Auth y Realtime están deshabilitados porque la autenticación prevista sigue siendo Supabase Auth/JWKS. La branch ya fue reprovisionada con la línea de schemas de ADR 0020 —incluida la cuarentena de objetos legacy— y sembrada de nuevo con datos ficticios; la verificación pública de credenciales respondió correctamente. No hay migración de datos desde la línea legacy ni datos reales.

Para usarla en esta máquina, `.env` tiene que contener `DB_DRIVER=neon`, `DATABASE_URL` pooled del rol `app_user` y `DATABASE_URL_UNPOOLED` directa del rol owner/migración, solo para CLI/migraciones/provisión/seed/importación. Ese rol administrador tiene ownership/bypass suficiente sobre la branch; no es rol runtime y sus valores son secretos operativos: no se commitean ni se copian a documentación. `main` no tiene migraciones ni seed; no uses datos reales en `dev` hasta cerrar el circuito legal y operativo.

## Scripts

| Script                             | Qué hace                                                        |
| ---------------------------------- | --------------------------------------------------------------- |
| `npm run start`                    | Arranca Nest                                                    |
| `npm run start:dev`                | Arranca en modo watch                                           |
| `npm run start:prod`               | Corre `dist/main.js`                                            |
| `npm run lint`                     | ESLint                                                          |
| `npm run format`                   | Prettier escribe                                                |
| `npm run format:check`             | Prettier solo verifica                                          |
| `npm run typecheck`                | TypeScript sin emitir                                           |
| `npm test`                         | Jest                                                            |
| `npm run test:e2e`                 | Jest sobre `test/e2e`                                           |
| `npm run build`                    | Compila a `dist/`                                               |
| `npm run db:migrate`               | Migraciones globales, permisos, provisión y fan-out tenant      |
| `npm run db:seed`                  | Carga la demo ficticia con el driver configurado                |
| `npm run importar`                 | Importador CLI de legajos                                       |
| `npm run docs:matriz`              | Regenera `docs/seguridad/matriz-roles-permisos.md`              |
| `bash scripts/apply-migrations.sh` | Camino psql/CI: globales, seed mínimo `dev` y fan-out tenant    |
| `bash scripts/db-smoke.sh`         | Smoke de aislamiento A/B, CHECK/RLS, padrón, credencial y ruteo |

CI corre lint, formato, tests y build, y aplica las migraciones en Postgres 16 y 18.

## Variables de entorno

El modelo está en [`.env.example`](.env.example). No tiene secretos. Copialo a `.env` y no commitees ese archivo.

Variables principales:

| Variable                | Uso                                                                    |
| ----------------------- | ---------------------------------------------------------------------- |
| `PORT`                  | Puerto HTTP. Default 3001                                              |
| `DB_DRIVER`             | `pglite` en desarrollo/tests; `neon` implementado para entornos reales |
| `PGLITE_DATA_DIR`       | Datos locales de PGlite. Default `.data/pglite`                        |
| `DATABASE_URL`          | Runtime pooled de Neon con el rol `app_user`                           |
| `DATABASE_URL_UNPOOLED` | Directa de Neon; solo CLI/migraciones/operación, no la lee la API      |
| `AUTH_DRIVER`           | `dev` en fase 1; `supabase` es stub                                    |
| `DEV_AUTH_SECRET`       | Firma de tokens dev, mínimo 32 caracteres                              |
| `SUPABASE_URL`          | Solo para el driver Supabase futuro                                    |
| `CORS_ORIGINS`          | Lista exacta de orígenes, sin comodín                                  |
| `TRUST_PROXY`           | Entero de saltos o CIDR; nunca `true` ni `*`                           |
| `DB_POOL_MAX`           | Máximo de conexiones del pool Neon. Default 10                         |
| `CURSOR_SECRET`         | Firma de cursores; obligatoria en producción                           |
| `THROTTLE_*`            | Límites por minuto de global, auth, público y verificación             |

No hay `SUPABASE_SERVICE_ROLE_KEY` en el ejemplo: ese rol saltea RLS y esta API no lo usa.

## Estructura

```text
src/                    API NestJS
  common/               Contexto, errores, guards, paginación, pipeline
  config/               Configuración validada
  database/             DbDriver, PGlite/Neon, transacciones, migraciones
  docs/                 Montaje futuro de Swagger/Scalar (WI-H)
  health/               GET /health y /health/ready
  modules/              auth, tenants, usuarios, permisos, auditoría,
                        profesionales, formación, documentos, credenciales,
                        contenidos, portal-publico y stubs de etapas siguientes
  cli/                  migrar, seed e importador
db/migrations/global/   Control plane en SQL plano (public y app)
db/migrations/tenant/   Templates del schema tenant (placeholders {{schema}}/{{tenant_id}})
supabase/               Línea legacy de migraciones/seed, solo referencia histórica
scripts/                Camino psql de migraciones y smoke en Postgres local/CI
test/                   unit, e2e, RLS, permisos, auditoría e importador
docs/                   Especificación en español
.github/                CI, issues por etapa y plantilla de PR
```

## Documentación

- [Cerebro](docs/CEREBRO.md) — contexto vivo, decisiones, bitácora
- [Guía para agentes](docs/AGENT.md)
- [Glosario](docs/GLOSARY.md)
- [Plan de la fase 1](docs/plan-fase-1.md)
- [Visión y alcance](docs/vision-y-alcance.md)
- [Arquitectura](docs/arquitectura.md)
- [Análisis y diseño](docs/analisis-y-diseno/README.md) — diagramas Mermaid
- [Modelo de datos](docs/modelo-de-datos.md) — detalle de columnas parcialmente histórico
- [Contrato de la API](docs/contrato-api.md) y [OpenAPI /v1](docs/openapi/v1.yaml) — pendientes de sincronización con lo implementado
- [Roles y permisos](docs/roles-y-permisos.md) y [matriz generada](docs/seguridad/matriz-roles-permisos.md)
- [Roadmap](docs/roadmap.md)
- [Migración de datos](docs/migracion-de-datos.md)
- [Preguntas abiertas](docs/preguntas-abiertas.md)
- [Cómo contribuir](docs/CONTRIBUTING.md)
- [ADRs](docs/adr/README.md)
- Specs verificables: [docs/specs/README.md](docs/specs/README.md)

## Contribución

Ramas `tipo/descripcion-corta`, commits convencionales, PR con lint, format, typecheck, test y build en verde. Guía: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

Para una sesión de agente, el punto de entrada es [AGENTS.md](AGENTS.md) y la skill `.devin/skills/cerebro/SKILL.md`.

## Estado del contrato

`docs/openapi/v1.yaml` es el contrato objetivo compartido con el frontend, pero todavía describe partes del borrador inicial con respuestas 501 y no cubre todos los endpoints implementados. La sincronización del YAML, Swagger `/docs`, Scalar `/reference` y el test de contrato es el work item WI-H de la fase 1. Mientras tanto, la fuente del comportamiento real es el código junto con [docs/CEREBRO.md](docs/CEREBRO.md).
