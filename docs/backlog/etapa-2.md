# Backlog — Etapa 2, agenda de turnos

Estado al 2026-12-13: **implementada en local salvo Google Calendar, sin push**. Las PA-2.1 a PA-2.10 quedaron resueltas (ver [preguntas abiertas](../preguntas-abiertas.md)). El núcleo de agenda, las notificaciones WhatsApp con chatbot y el portal del paciente con SSE están implementados y verificados en `dev` local: suite completa 1581/1581 tests. Falta el reflejo en Google Calendar (en implementación), la aplicación del seed de agenda en Neon `dev` y el push coordinado.

## Antes de implementar

- [x] Confirmar el alcance: el responsable pidió implementar la etapa 2 el 2026-12-11.
- [x] Cerrar las preguntas PA-2.x: resueltas el 2026-12-11.
- [ ] Insumos previos a producción, sin bloqueo de desarrollo: aprobación de textos del chatbot/plantillas por el responsable, verificación del negocio ante Meta, proyecto Google Cloud OAuth/Calendar API, KMS/secret manager (PA-2.10).

## Implementación

Hecho (2026-12-12/13, verificado en la suite integrada):

- [x] Pack tenant de agenda en `db/migrations/tenant/`: pacientes, horarios con vigencia, bloqueos, turnos, ocupaciones con exclusión anti-solape, notificaciones como cola, acciones_turno, webhook_eventos, otp_paciente, conversaciones_chatbot, funciones de dominio `SECURITY DEFINER` y delta del worker. Las tablas de Calendar van en su propia migración.
- [x] Disponibilidad: franjas vigentes partidas por duración, menos ocupaciones, en la zona del tenant; ventana de 15 días.
- [x] Reserva con DNI que inserta el turno y responde 409 si el hueco ya no está; tope de 2 por documento; idempotencia con `Idempotency-Key` y límite `reserva`.
- [x] Vista del profesional: fecha y quién reservó; lectura institucional para presidencia/secretaría sin escritura (RN-2.27).
- [x] Horarios con vigencia y bloqueos; invariante: ningún cambio afecta turnos agendados.
- [x] Historial de turnos por paciente.
- [x] Recordatorios 24 h y 2 h con botones Confirmo/Reprogramar.
- [x] 3 reintentos con esperas de 5 min, 30 min y 2 h; fallida visible al profesional.
- [x] Webhook Meta firmado e idempotente: botones Confirmo/Reprogramar y mensajes del chatbot; fail-closed en producción sin app secret.
- [x] Portal del paciente: OTP por WhatsApp, token de 30 minutos, listar/cancelar/reprogramar turnos propios.
- [x] Enlaces firmados de Confirmo/Reprogramar en los recordatorios.
- [x] SSE de invalidación de disponibilidad.
- [x] Chatbot de reserva guiada por WhatsApp.
- [x] Cancelar libera el hueco.
- [x] Contrato `docs/openapi/v1.yaml` sincronizado con lo implementado y seed de agenda ficticia.

Pendiente:


- [ ] Pack tenant de agenda en `db/migrations/tenant/`: horarios con vigencia, bloqueos, turnos, ocupaciones, notificaciones, acciones_turno, webhook_eventos, otp_paciente, conversaciones_chatbot y tablas de Calendar, con RLS y políticas de lectura institucional.
- [ ] Disponibilidad: franjas vigentes partidas por duración, menos ocupaciones, en la zona del tenant; ventana de 15 días.
- [ ] Reserva con DNI que inserta el turno y responde 409 si el hueco ya no está; tope de 2 por documento.
- [ ] Vista del profesional: fecha y quién reservó; lectura institucional para presidencia/secretaría sin escritura.
- [ ] Horarios con vigencia y bloqueos; invariante: ningún cambio afecta turnos agendados.
- [ ] Historial de turnos por paciente.
- [ ] Recordatorios 24 h y 2 h con botones Confirmo/Reprogramar.
- [ ] 3 reintentos con esperas de 5 min, 30 min y 2 h; fallida visible al profesional.
- [ ] Webhook Meta firmado e idempotente: botones Confirmo/Reprogramar y mensajes del chatbot.
- [ ] Portal del paciente: OTP por WhatsApp, token de 30 minutos, listar/cancelar/reprogramar turnos propios.
- [ ] Enlaces firmados de Confirmo/Reprogramar en los recordatorios.
- [ ] SSE de invalidación de disponibilidad.
- [ ] Chatbot de reserva guiada por WhatsApp.
- [ ] Reflejo opcional en Google Calendar por profesional: OAuth con PKCE, calendario secundario de aplicación, refresh tokens cifrados con envelope encryption y access tokens solo en memoria, outbox de sincronización, revocación y tests del [anexo](../specs/etapa-2-anexo-google-calendar.md). **En implementación al 2026-12-13.**
- [ ] Fix de infra compartida: `useBodyParser` de `app.setup` pierde `rawBody` y `bodyLimit` (TODO(infra) documentado; hoy el webhook firma con fallback byte-idéntico).
- [ ] Push coordinado y aplicación del seed de agenda en Neon `dev`.

Spec: [turnos](../modulos/turnos.md). Criterios: [etapa 2](../roadmap/etapa-2-agenda-de-turnos.md) y [spec](../specs/etapa-2-agenda-de-turnos.md).
