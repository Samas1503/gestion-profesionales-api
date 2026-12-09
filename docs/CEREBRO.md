# Cerebro

Contexto corto para la próxima sesión. El detalle está enlazado, no copiado. La skill es `.cursor/skills/cerebro/SKILL.md`.

## Qué es

API multi-tenant, en NestJS, para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con [su propio cerebro](https://github.com/Samas1503/colegio-podologos-jujuy-web/blob/main/docs/CEREBRO.md). El contrato entre los dos es [openapi/v1.yaml](openapi/v1.yaml).

## Etapas

| #   | Etapa                                         | Estado                                                   |
| --- | --------------------------------------------- | -------------------------------------------------------- |
| 1   | Legajos y credencial QR                       | No iniciada                                              |
| 2   | Agenda de turnos                              | No iniciada                                              |
| 3   | Portal público                                | No iniciada                                              |
| 4   | Historia clínica                              | No iniciada                                              |
| 5   | Gestión económica (ingresos, gastos y fondos) | No iniciada                                              |
| 6   | Cuotas y auditoría de pagos                   | Planificada (~1 año); no implementar hasta su aprobación |

La fundación (esqueleto, schema, docs) no cuenta como etapa cerrada. Specs verificables por etapa, incluida la etapa 0 de fundación técnica (prerequisito de la 1), en [specs/README.md](specs/README.md). Están especificadas, sin implementar. La etapa 6 (cuotas por asociado y su auditoría) es solo un plan: ni endpoints, ni seeds, ni registros de pagos de cuotas. Diagramas de análisis y diseño (casos de uso, secuencias, ER, capas, despliegue, estados) en [analisis-y-diseno](analisis-y-diseno/README.md).

## Decisiones

En [docs/adr](adr/README.md). Registro:

| Fecha      | Decisión                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | NestJS 11, no Fastify suelto ni la lógica en el Next.js del frontend. [ADR 0001](adr/0001-nestjs-como-framework.md)                                                                                                                                                                                                                                                                         |
| 2026-12-08 | Schema compartido, `tenant_id`, RLS, rol `app_user`. [ADR 0002](adr/0002-multitenant-y-rls.md)                                                                                                                                                                                                                                                                                              |
| 2026-12-08 | Supabase Auth. No autorizar con `user_metadata`. [ADR 0003](adr/0003-supabase-auth-y-jwt.md)                                                                                                                                                                                                                                                                                                |
| 2026-12-08 | Contrato en `/v1`. [ADR 0004](adr/0004-api-versionada-en-v1.md)                                                                                                                                                                                                                                                                                                                             |
| 2026-12-08 | WhatsApp (Twilio o Meta) y email (Resend o Brevo) detrás de una interfaz. [ADR 0005](adr/0005-proveedores-de-notificacion.md)                                                                                                                                                                                                                                                               |
| 2026-12-08 | Sin superposición de turnos: exclusión `gist` en `ocupaciones_agenda`. [ADR 0006](adr/0006-turnos-sin-superposicion.md)                                                                                                                                                                                                                                                                     |
| 2026-12-08 | MVC en capas por módulo, verificado por lint y test de arquitectura. [ADR 0007](adr/0007-arquitectura-mvc-en-capas.md)                                                                                                                                                                                                                                                                      |
| 2026-12-08 | Base de negocio en Neon (pooled para la app, directa para migraciones, `pg` + Kysely). Supabase solo para Auth. Worker propio en vez de `pg_cron`. [ADR 0008](adr/0008-neon-como-base-postgres.md)                                                                                                                                                                                          |
| 2026-12-08 | Swagger en `/docs` y Scalar en `/reference`; test de CI contra `openapi/v1.yaml`, que sigue siendo la fuente. [ADR 0009](adr/0009-swagger-y-scalar-sincronizados.md)                                                                                                                                                                                                                        |
| 2026-12-08 | Solo verificación, disponibilidad y reserva se llaman directo desde el navegador, con CORS por lista y límite por IP; `TRUST_PROXY=1` en Vercel, nunca `true`, sin encabezados de IP alternativos. Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next con caché de 60 s o 300 s. [Etapa 0, RN-0.23 y RN-0.37](specs/etapa-0-fundacion-arquitectura.md) |
| 2026-12-08 | Cuotas por asociado y su auditoría pasan a la etapa 6, planificada (~1 año), sin implementar ni registros. RN-0.21 sin excepción: la auditoría no guarda valores ni montos en las etapas 0 a 5. [Etapa 6](specs/etapa-6-cuotas-y-auditoria.md)                                                                                                                                              |

## Convenciones

Todo query de negocio lleva el tenant del contexto. Migración nueva, no se edita la ya aplicada. `TODO(etapa-n)`. Sin secretos, precios ni datos personales. Preguntas sin respaldo en los documentos: [preguntas-abiertas.md](preguntas-abiertas.md). Guía operativa: [AGENT.md](AGENT.md). Términos: [GLOSARY.md](GLOSARY.md).

## Estado del código

- Arranca. `GET /health` responde ok. El resto de los módulos responde 501.
- No hay pool a Postgres ni guard de JWT. No desplegar.
- La migración `20261208120000_init_multitenant.sql` aplica en Postgres 16. `scripts/db-smoke.sh` cubre RLS, verificación mínima y el rechazo del turno solapado.
- Seed: solo el tenant `dev`.

## Próximo paso

Implementar la etapa 0 de [specs](specs/etapa-0-fundacion-arquitectura.md) y después la etapa 1, cuando se pida. Los cambios al contrato que listan las specs se aplican al YAML en el mismo PR que cada endpoint. Antes, no hay datos reales. Las preguntas que traban el alcance de la primera entrega y el plazo están en el archivo de preguntas.

## Bitácora de sesiones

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

### 2026-12-08 — Alcance de la etapa 5 y llamadas del navegador

Dos decisiones del responsable. 1) Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next (RN-0.37 acota el navegador a verificación, disponibilidad y reserva; riesgo de IP compartida en PA-0.11). 2) El registro de pagos de cuotas por asociado y su auditoría salen de la etapa 5 y quedan planificados en la etapa 6 (~1 año): se retiraron `/v1/finanzas/cuotas` del YAML, la excepción de RN-0.21 y las historias HU-5.5 a HU-5.8. La etapa 5 conserva movimientos, resumen de fondos e importador de movimientos. La tabla `cuotas` sigue vacía en la migración inicial; PA-6.3 decide su destino. Pendiente: confirmar con el Colegio el cambio del criterio CA-5.2 de la propuesta.
