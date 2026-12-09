# gestion-profesionales-api

API multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. Otro colegio o servicio se configura como un tenant más, sin un fork del código.

El frontend de ese Colegio está en [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) (Next.js) y consume `/v1`. Tiene su propio cerebro en `docs/CEREBRO.md` de ese repositorio. El contexto vivo de esta API es [docs/CEREBRO.md](docs/CEREBRO.md).

Quien mantiene el repositorio e implementa las etapas es Samuel Paredes. Esta entrega es la fundación: esqueleto, schema y documentación. Las funciones de negocio no están hechas.

## Etapas

El orden es el de la propuesta acordada. El detalle, con objetivo, alcance, historias y criterios de aceptación, está en [docs/roadmap.md](docs/roadmap.md).

1. **Legajos digitales y credencial con QR.** Acceso restringido, documentación presentada o faltante, verificación pública.
2. **Agenda de turnos.** Reemplaza el uso de Geblix y de Google Calendar: reserva por DNI, sin superposiciones, recordatorios y chatbot por WhatsApp.
3. **Portal público.** Cursos, eventos y padrón de habilitados, abierto a otras provincias.
4. **Historia clínica digital.** Con ficha gráfica.
5. **Gestión económica.** Fondos, recaudación, gastos y cuotas.
6. **Comisión por uso del sistema (planificada).** Suscripción de plataforma por asociado activo, con contratos semestrales o anuales por institución y facturas mensuales con detalle por asociado; reporte entre instituciones solo para el administrador de la plataforma; unos 12 meses después de la puesta en marcha. Solo está planificada: no se implementa hasta su aprobación. Ver [spec](docs/specs/etapa-6-comision-por-uso.md).

Ninguna etapa está implementada.

## Stack

- Node.js 22 y TypeScript.
- NestJS 11 (HTTP). Por qué no Fastify suelto ni la lógica en Next.js: [ADR 0001](docs/adr/0001-nestjs-como-framework.md).
- PostgreSQL 16, pensado para correr en Supabase. Migraciones en `supabase/migrations`.
- Auth prevista: Supabase Auth, JWT validado por esta API.
- WhatsApp: Twilio o Meta Cloud API, detrás de una interfaz. Email: Resend o Brevo. Nada de eso está conectado.
- Lint y formato: ESLint y Prettier. Tests: Jest.

## Arquitectura, en breve

Una base compartida. Cada tabla de negocio tiene `tenant_id` y Row Level Security. La API se conecta con el rol `app_user`, que no saltea la RLS, y fija el tenant de la transacción después de validar el JWT. `user_metadata` no autoriza. El contrato público es `/v1`.

El diagrama, el alta de un tenant nuevo y los límites de cada módulo están en [docs/arquitectura.md](docs/arquitectura.md).

## Requisitos

- Node.js 22 o superior y npm.
- Para la base local: Docker Compose, o un Postgres 16 con el rol `app_user`.
- Opcional: CLI de Supabase, cuando el proyecto esté enlazado. Las migraciones también se aplican con `psql`.

## Puesta en marcha

```bash
npm ci
cp .env.example .env
npm run start:dev
```

`GET http://localhost:3000/health` responde `{ "status": "ok", "service": "gestion-profesionales-api" }`.

Base local y prueba de RLS:

```bash
docker compose up -d
export DATABASE_MIGRATION_URL=postgresql://postgres@localhost:5432/gestion
export DATABASE_URL=postgresql://app_user@localhost:5432/gestion
APPLY_SEED=1 bash scripts/apply-migrations.sh
bash scripts/db-smoke.sh
```

Ese compose acepta conexiones locales sin clave (`trust`). No lo uses fuera de tu máquina. Las claves de un entorno real van en el almacén del host, no en el repositorio.

El proceso de la API todavía no abre un pool: el schema se aplica aparte. Los módulos de negocio responden 501. No despliegues este esqueleto con datos reales: el guard de JWT no está conectado.

## Scripts

| Script                             | Qué hace                                                   |
| ---------------------------------- | ---------------------------------------------------------- |
| `npm run start`                    | Arranca Nest                                               |
| `npm run start:dev`                | Arranca en modo watch                                      |
| `npm run start:prod`               | Corre `dist/main.js`                                       |
| `npm run lint`                     | ESLint                                                     |
| `npm run format`                   | Prettier escribe                                           |
| `npm run format:check`             | Prettier solo verifica                                     |
| `npm test`                         | Jest                                                       |
| `npm run build`                    | Compila a `dist/`                                          |
| `bash scripts/apply-migrations.sh` | Aplica `supabase/migrations` y, si `APPLY_SEED=1`, el seed |
| `bash scripts/db-smoke.sh`         | Prueba RLS, verificación y turnos solapados                |

El CI (`.github/workflows/ci.yml`) corre lint, format, test y build, y aplica la migración en Postgres 16.

## Variables de entorno

El modelo está en [`.env.example`](.env.example). No tiene secretos. Copialo a `.env` y no commitees ese archivo.

| Variable                                                   | Uso                                              |
| ---------------------------------------------------------- | ------------------------------------------------ |
| `PORT`                                                     | Puerto HTTP. Default 3000                        |
| `DATABASE_URL`                                             | Runtime, rol `app_user`                          |
| `DATABASE_MIGRATION_URL`                                   | DDL, solo migraciones                            |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET` | Auth. La anon key no autoriza sola               |
| `WHATSAPP_PROVIDER`                                        | `twilio` o `meta`, cuando se implemente          |
| `TWILIO_*`, `META_WHATSAPP_*`                              | Credenciales del proveedor. Vacías en el ejemplo |
| `EMAIL_PROVIDER`                                           | `resend` o `brevo`                               |
| `RESEND_API_KEY`, `BREVO_API_KEY`, `EMAIL_FROM`            | Mail                                             |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                 | Calendar, etapa 2                                |

No hay `SUPABASE_SERVICE_ROLE_KEY` en el ejemplo: ese rol saltea la RLS y esta API no lo usa.

## Estructura

```text
src/                    API NestJS
  health/               GET /health
  common/tenant/        Contexto de tenant (AsyncLocalStorage)
  database/             Módulo vacío: el pool es un TODO
  modules/              tenants, auth, profesionales, documentos,
                        credenciales, turnos, notificaciones,
                        contenidos, historia-clinica, finanzas
supabase/migrations/    Schema multi-tenant
supabase/seed.sql       Tenant dev, sin personas
scripts/                Aplicar migraciones y smoke de RLS
docker-compose.yml      Postgres 16 local
docs/                   Especificación en español
.github/                CI, issues por etapa y plantilla de PR
```

## Documentación

- [Cerebro](docs/CEREBRO.md) — contexto vivo, decisiones, bitácora
- [Guía para agentes](docs/AGENT.md)
- [Glosario](docs/GLOSARY.md)
- [Visión y alcance](docs/vision-y-alcance.md)
- [Arquitectura](docs/arquitectura.md)
- [Análisis y diseño](docs/analisis-y-diseno/README.md) — diagramas Mermaid
- [Modelo de datos](docs/modelo-de-datos.md)
- [Contrato de la API](docs/contrato-api.md) y [OpenAPI /v1](docs/openapi/v1.yaml)
- [Roles y permisos](docs/roles-y-permisos.md)
- [Roadmap](docs/roadmap.md)
  - [Etapa 1 — Legajos y credencial](docs/roadmap/etapa-1-legajos-y-credencial.md)
  - [Etapa 2 — Agenda de turnos](docs/roadmap/etapa-2-agenda-de-turnos.md)
  - [Etapa 3 — Portal público](docs/roadmap/etapa-3-portal-publico.md)
  - [Etapa 4 — Historia clínica](docs/roadmap/etapa-4-historia-clinica.md)
  - [Etapa 5 — Gestión económica](docs/roadmap/etapa-5-gestion-economica.md)
  - [Etapa 6 — Comisión por uso del sistema (planificada)](docs/roadmap/etapa-6-comision-por-uso.md)
- [Módulo de turnos](docs/modulos/turnos.md)
- [Migración de datos](docs/migracion-de-datos.md)
- [Preguntas abiertas](docs/preguntas-abiertas.md)
- [Cómo contribuir](docs/CONTRIBUTING.md)
- [ADRs](docs/adr/README.md)
  - [0001 NestJS](docs/adr/0001-nestjs-como-framework.md)
  - [0002 Multi-tenant y RLS](docs/adr/0002-multitenant-y-rls.md)
  - [0003 Supabase Auth y JWT](docs/adr/0003-supabase-auth-y-jwt.md)
  - [0004 API en /v1](docs/adr/0004-api-versionada-en-v1.md)
  - [0005 Proveedores de notificación](docs/adr/0005-proveedores-de-notificacion.md)
  - [0006 Turnos sin superposición](docs/adr/0006-turnos-sin-superposicion.md)
- Backlog: [etapa 1](docs/backlog/etapa-1.md), [etapa 2](docs/backlog/etapa-2.md), [etapa 3](docs/backlog/etapa-3.md), [etapa 4](docs/backlog/etapa-4.md), [etapa 5](docs/backlog/etapa-5.md), [etapa 6](docs/backlog/etapa-6.md)

## Contribución

Ramas `tipo/descripcion-corta` desde `main`, commits convencionales, PR con lint, test y build en verde. Guía: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

Para una sesión de agente, el punto de entrada es [AGENTS.md](AGENTS.md).

## Estado

Fundación lista para desarrollar la etapa 1 encima. Health check real. Módulos de negocio en 501. Schema aplicable y cubierto por un smoke de RLS. Sin despliegue, sin guard de autenticación y sin datos del Colegio. Las decisiones abiertas (permisos, plazo, portal, recordatorios, calendario, economía) están listadas y no se resolvieron en el código.
