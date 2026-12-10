# gestion-profesionales-api

API multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. Otro colegio o servicio se configura como un tenant más, sin un fork del código.

El frontend de ese Colegio está en [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) (Next.js) y consume `/v1`. Tiene su propio cerebro en `docs/CEREBRO.md` de ese repositorio. El contexto vivo de esta API es [docs/CEREBRO.md](docs/CEREBRO.md).

Quien mantiene el repositorio e implementa las etapas es Samuel Paredes.

## Estado actual

La rama `dev` tiene la fase 1 en curso: base técnica, etapa 1 con la adenda de legajo y etapa 3 implementadas en gran parte, con la arquitectura de schema por institución de ADR 0020/0021 aplicada también en la branch cloud `dev` de Neon. No es una versión de producción.

Implementado y cubierto por tests:

- Pipeline HTTP seguro, problem+json, throttling, idempotencia, paginación por cursor y readiness.
- Migraciones SQL, RLS, borrado lógico, auditoría separada por tenant/plataforma y permisos como datos.
- Autenticación de desarrollo, selección de tenant por membresía, usuarios, validación y roles.
- Legajos, datos personales por rol, formación, documentos, faltantes, credenciales QR y verificación pública.
- Contenidos del portal, padrón público y perfiles públicos.
- Swagger `/docs`, Scalar `/reference`, contrato OpenAPI sincronizado y matriz endpoint × rol ejecutable.
- Importador CLI conciliado y seed ficticio de demo.

Pendiente antes de producción: promoción gobernada a `main`, Supabase Auth por JWKS, alojamiento, runbooks completos, almacén de archivos, cierre legal/operativo de región y backups/exportaciones por tenant. Turnos, historia clínica y finanzas no están implementados.

La orden de trabajo y las fechas de la demo están en [docs/plan-fase-1.md](docs/plan-fase-1.md).

## Arquitectura, en breve

Una sola base Postgres, dividida en control plane y data plane ([ADR 0020](docs/adr/0020-schema-por-institucion-con-control-plane-en-public.md)). En `public` vive solo el control plane: tenants, usuarios, membresías, catálogos de roles y permisos, auditoría de plataforma e índices opacos de ruteo. Los datos operativos de cada institución —legajos, documentos, credenciales, contenidos, configuración y su auditoría— viven en un schema propio `tenant_<slug_seguro>_<uuid12>`, provisionado al alta del tenant.

La convención física es `tenant_<slug_seguro>_<uuid12>`: el slug del alta con `-` convertido en `_`, más los últimos 12 hex del UUID interno ([ADR 0021](docs/adr/0021-nombres-legibles-de-schemas-tenant.md)). Ejemplo ficticio: `tenant_colegio_demo_b_000000000002`. El slug queda inmutable una vez provisionado.

La API corre con el rol lógico `app_user`, que no saltea RLS. Dentro de cada transacción resuelve el schema del tenant, fija `search_path` transaccional y el contexto tenant/usuario/roles después de validar el JWT. Las tablas tenant conservan `tenant_id` con CHECK fijo y RLS forzada como defensa en profundidad. `user_metadata` no autoriza. La autorización de aplicación usa la matriz de permisos como datos y `deny by default`.

El contrato público es `/v1`. Las rutas públicas de un tenant llevan el slug en la ruta; `X-Tenant-Slug` solo selecciona una membresía autenticada. El cliente nunca envía un schema: el servidor lo resuelve internamente.

## Requisitos

- Node.js 22 o superior y npm.
- Para desarrollo normal no hace falta Docker ni Postgres instalado: se usa PGlite (Postgres embebido en WASM).
- Opcional: Docker Compose para verificar las migraciones contra Postgres 16; CI las verifica contra Postgres 16 y 18.

## Correr en local, paso a paso

```bash
npm ci
cp .env.example .env
```

Generar los dos secretos locales y completarlos en `.env`:

```bash
openssl rand -base64 32   # pegar el resultado en DEV_AUTH_SECRET
openssl rand -base64 32   # pegar el resultado en CURSOR_SECRET
```

Aplicar migraciones y datos de prueba:

```bash
npm run db:migrate   # migraciones globales, matriz de permisos y provisión/fan-out tenant
npm run db:seed      # datos 100 % ficticios en colegio-podologos-jujuy y colegio-demo-b
```

Levantar la API:

```bash
npm run start:dev
```

La API escucha en `http://localhost:3001`. La base de PGlite queda en `.data/pglite` (ignorada por git; para empezar de cero, borrar `.data` y repetir migración y seed). Los CLI cargan `.env` sin pisar variables ya exportadas.

`npm run db:migrate` aplica las migraciones globales de `db/migrations/global/` con el driver configurado (`pglite` por defecto), sincroniza la matriz de permisos, provisiona los schemas de los tenants pendientes y aplica el fan-out de migraciones tenant en activos y suspendidos sin reactivar a los suspendidos. `npm run db:seed` registra dos tenants ficticios (`colegio-podologos-jujuy` y `colegio-demo-b`), los provisiona y siembra dentro de sus schemas usuarios dev por rol, legajos y contenidos inventados. No hay datos reales.

Si tu `.data/` viene de la línea de migraciones legacy anterior a ADR 0020, no hay migración de datos entre líneas: borralo y volvé a correr `db:migrate` y `db:seed`.

### Documentación interactiva

| Qué                 | URL                                     |
| ------------------- | --------------------------------------- |
| Swagger UI          | http://localhost:3001/docs              |
| OpenAPI en JSON     | http://localhost:3001/docs/openapi.json |
| Scalar (referencia) | http://localhost:3001/reference         |

Sonda:

```bash
curl http://localhost:3001/health
```

## Usuarios de desarrollo

Con `AUTH_DRIVER=dev` no hay contraseñas ni Supabase: se inicia sesión con una clave de usuario. Todas las personas del seed son ficticias. Tenants del seed: `colegio-podologos-jujuy` y `colegio-demo-b` (segundo tenant, para probar el aislamiento).

| Clave (`usuario`)             | Rol                       | Tenant                  |
| ----------------------------- | ------------------------- | ----------------------- |
| `presidencia`                 | presidencia               | colegio-podologos-jujuy |
| `secretaria`                  | secretaria                | colegio-podologos-jujuy |
| `tesoreria`                   | tesoreria                 | colegio-podologos-jujuy |
| `profesional`                 | profesional (con legajo)  | colegio-podologos-jujuy |
| `profesional-sin-legajo`      | profesional (sin legajo)  | colegio-podologos-jujuy |
| `paciente`                    | paciente                  | colegio-podologos-jujuy |
| `multi-tenant`                | secretaria                | los dos tenants         |
| `administrador-institucion`   | administrador_institucion | colegio-podologos-jujuy |
| `pendiente-validacion`        | paciente sin validar      | colegio-podologos-jujuy |
| `administrador-plataforma`    | administrador_plataforma  | plataforma (sin tenant) |
| `presidencia-b`               | presidencia               | colegio-demo-b          |
| `secretaria-b`                | secretaria                | colegio-demo-b          |
| `tesoreria-b`                 | tesoreria                 | colegio-demo-b          |
| `administrador-institucion-b` | administrador_institucion | colegio-demo-b          |
| `profesional-b`               | profesional (con legajo)  | colegio-demo-b          |
| `paciente-b`                  | paciente                  | colegio-demo-b          |

### Cómo iniciar sesión

```bash
curl -X POST http://localhost:3001/v1/auth/dev/sesion \
  -H 'content-type: application/json' \
  -d '{"usuario":"presidencia"}'
```

Responde `{ "accessToken": "...", "expiraEn": ... }`. Después, en cada llamada:

```text
Authorization: Bearer <accessToken>
X-Tenant-Slug: colegio-podologos-jujuy
```

El header `X-Tenant-Slug` solo elige a cuál de los tenants del usuario se entra; el servidor verifica la membresía y no lo trata como credencial. Con un solo tenant se puede omitir. Ejemplo:

```bash
curl http://localhost:3001/v1/auth/me \
  -H "Authorization: Bearer <accessToken>" \
  -H "X-Tenant-Slug: colegio-podologos-jujuy"
```

Las claves dev están en `src/modules/auth/drivers/usuarios-dev.ts`; son ficticias y no sirven en producción.

## Correr junto al frontend

1. Esta API en el puerto 3001 (`npm run start:dev`).
2. El frontend [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) en el puerto 3000.
3. En el `.env` de esta API: `CORS_ORIGINS=http://localhost:3000`.
4. En el `.env.local` del frontend: `NEXT_PUBLIC_API_BASE_URL=http://localhost:3001`.

## Configuración de la base de datos

### PGlite, desarrollo y tests

`DB_DRIVER=pglite` con `PGLITE_DATA_DIR=.data/pglite`. Los tests usan `memory://`, una base en memoria que no toca el disco. No hay contenedores ni servicios que levantar.

### Neon

`DB_DRIVER=neon` está implementado con `pg` y es el destino de entornos reales. El proyecto cloud usa Postgres 18 en `aws-sa-east-1`; la branch `dev` ya está migrada/sembrada con datos ficticios y la convención de schemas ADR 0021. `main` sigue sin migraciones ni datos de negocio.

- `DATABASE_URL`: cadena pooled del rol **`app_user`**, sin `BYPASSRLS`; la usa la aplicación en runtime.
- `DATABASE_URL_UNPOOLED`: cadena directa del rol owner/migración, **solo para CLI, migraciones, provisión, seed e importación**. No la lee la API.
- El rol owner/migración es administrativo y nunca runtime; `app_user` sigue sin privilegios de provisión ni bypass.
- Como el pooler no conserva estado entre transacciones, tenant/schema/usuario/roles se fijan con `set_config(..., true)` dentro de cada transacción.
- Los valores reales nunca van en el repositorio.

### Supabase

Supabase queda solo como destino previsto de autenticación (`AUTH_DRIVER=supabase` por JWKS). Ya no existe driver Supabase de base de datos y no se usa `SUPABASE_SERVICE_ROLE_KEY` en esta API.

## Verificación contra Postgres local

El camino normal de desarrollo es PGlite. Para verificar compatibilidad con Postgres real, como hace CI:

```bash
docker compose up -d
export DATABASE_URL_UNPOOLED=postgresql://postgres@localhost:5432/gestion
export DATABASE_URL=postgresql://app_user@localhost:5432/gestion
bash scripts/apply-migrations.sh
bash scripts/db-smoke.sh
```

`apply-migrations.sh` aplica las migraciones globales por psql, siembra el tenant mínimo `dev` de CI y provisiona los schemas tenant con fan-out. `db-smoke.sh` verifica aislamiento entre dos tenants, CHECK/RLS, padrón, credencial y ruteo opaco. Es un smoke de infraestructura: no sincroniza la matriz `rol_permiso`; antes de usar la API sobre una base armada solo por shell, corré `npm run db:migrate` contra esa base. El compose acepta conexiones locales sin clave (`trust`). No uses esa configuración fuera de tu máquina.

## Comandos de calidad

```bash
npm run lint           # ESLint
npm run typecheck      # tsc sin emitir
npm test               # unitarios, integración y e2e con PGlite en memoria
npm run test:e2e       # extremo a extremo
npm run build          # build de Nest
npm run format:check   # Prettier
npm run docs:matriz    # regenera docs/seguridad/matriz-roles-permisos.md
```

CI corre lint, formato, tests y build, y aplica las migraciones en Postgres 16 y 18.

## Importador de planillas

El importador migra legajos desde planillas CSV (ver [docs/migracion-de-datos.md](docs/migracion-de-datos.md)):

```bash
npm run importar -- --ayuda
```

Las planillas se leen **solo desde rutas fuera del repositorio o desde `data-local/`** (ignorada por git). Nunca se commitean planillas reales: contienen datos personales. Tampoco se lee ni se versiona `matriculados.csv`.

## Variables de entorno

El modelo está en [`.env.example`](.env.example). No tiene secretos. Copialo a `.env` y no commitees ese archivo.

| Variable                | Uso                                                                    |
| ----------------------- | ---------------------------------------------------------------------- |
| `PORT`                  | Puerto HTTP. Default 3001                                              |
| `DB_DRIVER`             | `pglite` en desarrollo/tests; `neon` implementado para entornos reales |
| `PGLITE_DATA_DIR`       | Datos locales de PGlite. Default `.data/pglite`                        |
| `DATABASE_URL`          | Runtime pooled de Neon con el rol `app_user`                           |
| `DATABASE_URL_UNPOOLED` | Directa de Neon; solo CLI/migraciones/operación, no la lee la API      |
| `AUTH_DRIVER`           | `dev` en fase 1; `supabase` es stub                                    |
| `DEV_AUTH_SECRET`       | Firma de tokens dev, mínimo 32 caracteres                              |
| `SUPABASE_URL`          | Solo para el driver Supabase Auth futuro                               |
| `CORS_ORIGINS`          | Lista exacta de orígenes, sin comodín                                  |
| `TRUST_PROXY`           | Entero de saltos o CIDR; nunca `true` ni `*`                           |
| `DB_POOL_MAX`           | Máximo de conexiones del pool Neon. Default 10                         |
| `CURSOR_SECRET`         | Firma de cursores; obligatoria en producción                           |
| `THROTTLE_*`            | Límites por minuto de global, auth, público y verificación             |

## Estructura

```text
src/                    API NestJS
  common/               Contexto, errores, guards, paginación, pipeline
  config/               Configuración validada
  database/             DbDriver, PGlite/Neon, transacciones, migraciones
  docs/                 Montaje de Swagger/Scalar
  health/               GET /health y /health/ready
  modules/              auth, tenants, usuarios, permisos, auditoría,
                        profesionales, formación, documentos, credenciales,
                        contenidos, portal-publico y stubs de etapas siguientes
  cli/                  migrar, seed e importador
db/migrations/global/   Control plane en SQL plano (public y app)
db/migrations/tenant/   Templates del schema tenant (placeholders {{schema}}/{{tenant_id}})
supabase/               Línea legacy de migraciones/seed, solo referencia histórica
scripts/                Camino psql de migraciones y smoke en Postgres local/CI
test/                   unit, e2e, contrato, matriz de roles, RLS, permisos,
                        auditoría e importador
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
- [Contrato de la API](docs/contrato-api.md) y [OpenAPI /v1](docs/openapi/v1.yaml)
- [Matriz endpoint × rol](docs/matriz-endpoints-roles.md) y [matriz de permisos](docs/seguridad/matriz-roles-permisos.md)
- [Runbooks operativos](docs/runbooks/)
- [Roles y permisos](docs/roles-y-permisos.md)
- [Roadmap](docs/roadmap.md)
- [Migración de datos](docs/migracion-de-datos.md)
- [Preguntas abiertas](docs/preguntas-abiertas.md)
- [Cómo contribuir](docs/CONTRIBUTING.md)
- [ADRs](docs/adr/README.md)
- Specs verificables: [docs/specs/README.md](docs/specs/README.md)

## Etapas

El orden es el de la propuesta acordada. El detalle está en [docs/roadmap.md](docs/roadmap.md) y el plan de la fase 1 en [docs/plan-fase-1.md](docs/plan-fase-1.md).

| Etapa | Nombre                                | Estado al 2026-12-10                                                                             |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 0     | Fundación técnica                     | Implementada en local en gran parte, con schema por institución; pendiente producción y runbooks |
| 1     | Legajos digitales y credencial con QR | Núcleo implementado en local; no cerrada                                                         |
| 2     | Agenda de turnos                      | No iniciada; próxima después de este entregable                                                  |
| 3     | Portal público, cursos y eventos      | Implementación inicial en local; no cerrada                                                      |
| 4     | Historia clínica digital              | No iniciada; specs actualizadas                                                                  |
| 5     | Gestión económica                     | No iniciada                                                                                      |
| 6     | Comisión por uso del sistema          | Planificada (~1 año); no implementar hasta su aprobación                                         |

## Contribución

Ramas `tipo/descripcion-corta`, commits convencionales, PR con lint, format, typecheck, test y build en verde. Guía: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

Para una sesión de agente, el punto de entrada es [AGENTS.md](AGENTS.md) y la skill `.devin/skills/cerebro/SKILL.md`.
