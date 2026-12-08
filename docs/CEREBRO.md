# Cerebro

Contexto corto para la próxima sesión. El detalle está enlazado, no copiado. La skill es `.cursor/skills/cerebro/SKILL.md`.

## Qué es

API multi-tenant, en NestJS, para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con [su propio cerebro](https://github.com/Samas1503/colegio-podologos-jujuy-web/blob/main/docs/CEREBRO.md). El contrato entre los dos es [openapi/v1.yaml](openapi/v1.yaml).

## Etapas

| #   | Etapa                   | Estado      |
| --- | ----------------------- | ----------- |
| 1   | Legajos y credencial QR | No iniciada |
| 2   | Agenda de turnos        | No iniciada |
| 3   | Portal público          | No iniciada |
| 4   | Historia clínica        | No iniciada |
| 5   | Gestión económica       | No iniciada |

La fundación (esqueleto, schema, docs) es esta entrega. No cuenta como etapa cerrada. Specs en [roadmap](roadmap.md).

## Decisiones

En [docs/adr](adr/README.md). Registro:

| Fecha      | Decisión                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | NestJS 11, no Fastify suelto ni la lógica en el Next.js del frontend. [ADR 0001](adr/0001-nestjs-como-framework.md)           |
| 2026-12-08 | Schema compartido, `tenant_id`, RLS, rol `app_user`. [ADR 0002](adr/0002-multitenant-y-rls.md)                                |
| 2026-12-08 | Supabase Auth. No autorizar con `user_metadata`. [ADR 0003](adr/0003-supabase-auth-y-jwt.md)                                  |
| 2026-12-08 | Contrato en `/v1`. [ADR 0004](adr/0004-api-versionada-en-v1.md)                                                               |
| 2026-12-08 | WhatsApp (Twilio o Meta) y email (Resend o Brevo) detrás de una interfaz. [ADR 0005](adr/0005-proveedores-de-notificacion.md) |
| 2026-12-08 | Sin superposición de turnos: exclusión `gist` en `ocupaciones_agenda`. [ADR 0006](adr/0006-turnos-sin-superposicion.md)       |

## Convenciones

Todo query de negocio lleva el tenant del contexto. Migración nueva, no se edita la ya aplicada. `TODO(etapa-n)`. Sin secretos, precios ni datos personales. Preguntas sin respaldo en los documentos: [preguntas-abiertas.md](preguntas-abiertas.md). Guía operativa: [AGENT.md](AGENT.md). Términos: [GLOSARY.md](GLOSARY.md).

## Estado del código

- Arranca. `GET /health` responde ok. El resto de los módulos responde 501.
- No hay pool a Postgres ni guard de JWT. No desplegar.
- La migración `20261208120000_init_multitenant.sql` aplica en Postgres 16. `scripts/db-smoke.sh` cubre RLS, verificación mínima y el rechazo del turno solapado.
- Seed: solo el tenant `dev`.

## Próximo paso

Implementar la etapa 1 cuando se pida: guard de JWT, transacción con `app.current_tenant_id`, legajos y verificación del QR. Antes, no hay datos reales. Las preguntas que traban el alcance de la primera entrega y el plazo están en el archivo de preguntas.

## Bitácora de sesiones

### 2026-12-08 — Fundación

Se armó el esqueleto NestJS, la migración multi-tenant y la documentación de las cinco etapas, incluido el módulo de turnos. No se implementó ninguna regla de negocio. Queda pendiente el guard, la conexión `app_user` y la etapa 1.

### 2026-12-08 — Postgres local sin clave en el repo

El compose y el CI usan autenticación `trust`. No queda ninguna clave de base en los archivos. Eso es solo para desarrollo local.
