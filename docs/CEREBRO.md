# Cerebro

Contexto corto para la próxima sesión. El detalle está enlazado, no copiado. La skill es `.cursor/skills/cerebro/SKILL.md`.

## Qué es

API multi-tenant, en NestJS, para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con [su propio cerebro](https://github.com/Samas1503/colegio-podologos-jujuy-web/blob/main/docs/CEREBRO.md). El contrato entre los dos es [openapi/v1.yaml](openapi/v1.yaml).

## Etapas

| #   | Etapa                        | Estado                                                   |
| --- | ---------------------------- | -------------------------------------------------------- |
| 1   | Legajos y credencial QR      | No iniciada                                              |
| 2   | Agenda de turnos             | No iniciada                                              |
| 3   | Portal público               | No iniciada                                              |
| 4   | Historia clínica             | No iniciada                                              |
| 5   | Gestión económica            | No iniciada                                              |
| 6   | Comisión por uso del sistema | Planificada (~1 año); no implementar hasta su aprobación |

La fundación (esqueleto, schema, docs) no cuenta como etapa cerrada. Specs verificables por etapa, incluida la etapa 0 de fundación técnica (prerequisito de la 1), en [specs/README.md](specs/README.md). Están especificadas, sin implementar. Diagramas de análisis y diseño (casos de uso, secuencias, ER, capas, despliegue, estados) en [analisis-y-diseno](analisis-y-diseno/README.md).

## Decisiones

En [docs/adr](adr/README.md). Registro:

| Fecha      | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | NestJS 11, no Fastify suelto ni la lógica en el Next.js del frontend. [ADR 0001](adr/0001-nestjs-como-framework.md)                                                                                                                                                                                                                                                                                                                            |
| 2026-12-08 | Schema compartido, `tenant_id`, RLS, rol `app_user`. [ADR 0002](adr/0002-multitenant-y-rls.md)                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-08 | Supabase Auth. No autorizar con `user_metadata`. [ADR 0003](adr/0003-supabase-auth-y-jwt.md)                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-08 | Contrato en `/v1`. [ADR 0004](adr/0004-api-versionada-en-v1.md)                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-08 | WhatsApp (Twilio o Meta) y email (Resend o Brevo) detrás de una interfaz. [ADR 0005](adr/0005-proveedores-de-notificacion.md)                                                                                                                                                                                                                                                                                                                  |
| 2026-12-08 | Sin superposición de turnos: exclusión `gist` en `ocupaciones_agenda`. [ADR 0006](adr/0006-turnos-sin-superposicion.md)                                                                                                                                                                                                                                                                                                                        |
| 2026-12-08 | MVC en capas por módulo, verificado por lint y test de arquitectura. [ADR 0007](adr/0007-arquitectura-mvc-en-capas.md)                                                                                                                                                                                                                                                                                                                         |
| 2026-12-08 | Base de negocio en Neon (pooled para la app, directa para migraciones, `pg` + Kysely). Supabase solo para Auth. Worker propio en vez de `pg_cron`. [ADR 0008](adr/0008-neon-como-base-postgres.md)                                                                                                                                                                                                                                             |
| 2026-12-08 | Swagger en `/docs` y Scalar en `/reference`; test de CI contra `openapi/v1.yaml`, que sigue siendo la fuente. [ADR 0009](adr/0009-swagger-y-scalar-sincronizados.md)                                                                                                                                                                                                                                                                           |
| 2026-12-08 | Rutas públicas llamadas directo desde el navegador, con CORS por lista y límite por IP; `TRUST_PROXY=1` en Vercel, nunca `true`, sin encabezados de IP alternativos. [Etapa 0, RN-0.23 y RN-0.37](specs/etapa-0-fundacion-arquitectura.md)                                                                                                                                                                                                     |
| 2026-12-09 | Se elimina el rol `comision`. Auditoría global, borrado lógico y usuarios, roles y permisos ([ADR 0013](adr/0013-auditoria-global.md), [0014](adr/0014-borrado-logico.md), [0015](adr/0015-usuarios-roles-permisos.md)). Historia clínica genérica por plantillas ([anexo B](specs/etapa-4-anexo-b-plantillas-configurables.md)). Código interno de afecciones solo para profesionales ([ADR 0016](adr/0016-codigo-interno-de-afecciones.md)). |
| 2026-12-08 | Solo verificación, disponibilidad y reserva se llaman directo desde el navegador, con CORS por lista y límite por IP; `TRUST_PROXY=1` en Vercel, nunca `true`, sin encabezados de IP alternativos. Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next con caché de 60 s o 300 s. [Etapa 0, RN-0.23 y RN-0.37](specs/etapa-0-fundacion-arquitectura.md)                                                    |

## Convenciones

Todo query de negocio lleva el tenant del contexto. Migración nueva, no se edita la ya aplicada. `TODO(etapa-n)`. Sin secretos, precios ni datos personales. Preguntas sin respaldo en los documentos: [preguntas-abiertas.md](preguntas-abiertas.md). Guía operativa: [AGENT.md](AGENT.md). Términos: [GLOSARY.md](GLOSARY.md).

## Estado del código

- Arranca en desarrollo con PGlite y auth dev. `GET /health` responde ok; `/docs` y `/reference` están habilitadas fuera de producción.
- La fundación multi-tenant, usuarios/permisos, legajos/credencial y portal público tienen implementación de fase 1 en revisión; agenda, historia clínica y finanzas siguen stub.
- Las migraciones aplican en PGlite. La migración inicial también fue verificada antes en Postgres 16; Neon/Supabase todavía no tienen driver implementado.
- Seed: dos tenants ficticios con usuarios dev y datos ficticios.

## Próximo paso

Implementar la etapa 0 de [specs](specs/etapa-0-fundacion-arquitectura.md) y después la etapa 1, cuando se pida. Los cambios al contrato que listan las specs se aplican al YAML en el mismo PR que cada endpoint. Antes, no hay datos reales. Las preguntas que traban el alcance de la primera entrega y el plazo están en el archivo de preguntas.

## Bitácora de sesiones

### 2026-12-09 — Revisión de documentación y matriz endpoint × rol

Se dejó en verde la matriz e2e endpoint × rol, con expectativas acotadas al alcance propio real de la etapa 1; la carga de Scalar quedó perezosa para Jest y producción, con CSP limitada a jsDelivr en `/docs` y `/reference` porque el paquete instalado no trae un asset local autosuficiente. Se agregó el test de contrato de OpenAPI y se corrigieron README/contrato/runbook para que solo describan comportamiento implementado. `POST /v1/usuarios/registro` (`@SoloAutenticado`) ahora pasa con token válido aunque la persona ya tenga membresía o no mande `X-Tenant-Slug`; el tenant destino va en el cuerpo y duplicar da 409. PR #3 mergeado a `dev` en `4790648`.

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
