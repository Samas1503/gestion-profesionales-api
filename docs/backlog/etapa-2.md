# Backlog — Etapa 2, agenda de turnos

Estado al 2026-12-26: **Oleada 1 implementada y desplegada en producción**, con migraciones y tests. Incluye `/v1/turnos`, `/v1/pacientes`, disponibilidad, reserva pública, acciones por token, horarios y bloqueos. La Oleada 2 de tipos de turno y validación/código de pacientes está especificada sin implementar. WhatsApp/chatbot y Google Calendar están implementados en backend, pero su activación real depende de credenciales productivas y de la decisión del Colegio.

## Implementado

- [x] Pack tenant de agenda: pacientes, horarios con vigencia, bloqueos, turnos, ocupaciones con exclusión anti-solape, notificaciones como cola, acciones de turno, eventos de webhook, OTP, conversaciones de chatbot, funciones de dominio `SECURITY DEFINER` y tablas de Calendar.
- [x] Profesionales con agenda y disponibilidad pública: franjas vigentes partidas por duración, menos ocupaciones, en la zona del tenant y con ventana de 15 días.
- [x] Reserva pública con DNI, tope de 2 turnos futuros activos por documento, `Idempotency-Key` obligatoria, límite `reserva` y `409` si el hueco ya no está.
- [x] Vista del profesional con fecha y datos mínimos del paciente; lectura institucional para presidencia/secretaría sin escritura.
- [x] Horarios y bloqueos con invariante de no alterar turnos agendados.
- [x] Historial de turnos por paciente.
- [x] Listado propio y paginado de pacientes que ya comparten agenda con el profesional (`GET /v1/pacientes`).
- [x] Alta manual de turno propio (`POST /v1/turnos`) con idempotencia opcional, `origen: admin`, 409 por solape y marca `fueraDeHorario` fuera de hueco exacto.
- [x] Recordatorios 24 h y 2 h con Confirmo/Reprogramar.
- [x] Tres reintentos con esperas de 5 min, 30 min y 2 h; fallos visibles al profesional.
- [x] Webhook Meta firmado e idempotente, fail-closed en producción sin app secret.
- [x] Portal del paciente con OTP por WhatsApp, token de 30 minutos y gestión de turnos propios.
- [x] Enlaces firmados de Confirmo/Reprogramar en recordatorios.
- [x] SSE de invalidación de disponibilidad.
- [x] Chatbot de reserva guiada por WhatsApp.
- [x] Cancelar libera el hueco.
- [x] Reflejo opcional en Google Calendar por profesional: OAuth con PKCE, refresh tokens cifrados, access tokens solo en memoria, outbox transaccional, worker con leases/reintentos y revocación.
- [x] Workers en proceso persistente y disparo serverless `POST /v1/interno/worker-tick` protegido por clave propia, excluido del contrato público por diseño.
- [x] Contrato OpenAPI sincronizado con las rutas implementadas y seed ficticio de agenda.

## Pendiente de activación externa opcional y endurecimiento

- [ ] Aprobación final de textos/plantillas del chatbot y verificación del negocio ante Meta.
- [ ] Proyecto Google Cloud con OAuth/Calendar API configurado.
- [ ] KMS/secret manager para la KEK y custodia de secretos OAuth (PA-2.10); la clave por variable solo vale para desarrollo/tests.
- [ ] Variables y cron externos del entorno real, incluido `WORKER_TICK_CLAVE` y observación de los ciclos fallidos.
- [ ] Fix de infraestructura compartida: `useBodyParser` de `app.setup` pierde `rawBody` y `bodyLimit`; hoy el webhook firma con fallback byte-idéntico.
- [ ] Prueba end-to-end real de Meta, OTP, enlaces, SSE, worker y Google Calendar.

## Decisiones 2026-12-26 pendientes de implementación

- [ ] Migración tenant del enum/datos de turnos: `nuevo → reservado`, incorporación de `realizado`, `vencido` y `modificado`, y sincronización de funciones SQL, servicios, DTOs, OpenAPI, portal, chatbot, recordatorios, Calendar y frontend. La semántica fina de `modificado`/`vencido` queda condicionada por PA-2.14.
- [ ] Política parametrizable de cancelación/reprogramación para autogestión del paciente, incluida comunicación previa en reserva/recordatorios/portal. Bloqueada por PA-2.13 para horas, consecuencias y ámbito de parametrización; sin importes ni penalidades económicas.
- [ ] Plan operativo de migración total desde Geblix, una vez conocidos fecha de corte, export, mapeo y verificación. No hay convivencia objetivo ni doble carga permanente.

## Iteración 2026-12-14 — tipos de turno y validación de pacientes

Especificada tras la reunión del 13/12, **sin implementar**. Detalle en la [sección 16 de la spec](../specs/etapa-2-agenda-de-turnos.md) y en [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md).

Antes de implementar:

- [ ] Insumo PA-2.11: lista completa de tipos de turno y duraciones.
- [x] Decisión PA-2.12 cerrada el 2026-12-26: validación manual por el profesional propio; el OTP solo verifica el canal/contacto.

Implementación (cuando se pida):

- [ ] Migración tenant nueva: tabla `tipos_turno`, columnas `turnos.tipo_turno_id` y `turnos.es_primera_visita`, columnas de validación y `codigo_acceso` en `pacientes`, con backfill y referencias de turnos existentes.
- [ ] CRUD de tipos propios (`tipo_turno.configurar`, alcance propio).
- [ ] Disponibilidad y reserva por tipo en web, chatbot y portal, con concurrencia mixta de exactamente un 201.
- [ ] Reprogramación con cambio de tipo opcional.
- [ ] Tipos visibles en `GET …/turnos/profesionales`.
- [ ] Validación manual por el profesional propio, emisión del código de acceso único, rotación/revocación e ingreso alternativo al portal. El OTP ya no se cuenta como validación organizativa automática.
- [ ] Rutas internas detrás de `paciente.validar` cuando ese permiso conceptual se incorpore a la matriz con `profesional: propio`; el resto de los roles queda denegado/`a_definir` salvo decisión expansiva futura.
- [ ] Contrato `docs/openapi/v1.yaml` sincronizado con la iteración.

Spec: [turnos](../modulos/turnos.md). Criterios: [etapa 2](../roadmap/etapa-2-agenda-de-turnos.md) y [spec](../specs/etapa-2-agenda-de-turnos.md).
