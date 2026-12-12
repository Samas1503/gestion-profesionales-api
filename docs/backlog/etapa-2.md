# Backlog — Etapa 2, agenda de turnos

Estado al 2026-12-11: **preguntas cerradas, implementación pedida por el responsable**. Las PA-2.1 a PA-2.10 quedaron resueltas (ver [preguntas abiertas](../preguntas-abiertas.md)); la spec quedó actualizada con el alcance ampliado: autogestión del paciente (portal con OTP + enlaces firmados), SSE de disponibilidad, chatbot de WhatsApp, lectura institucional de agendas, ventana de 15 días, recordatorios 24 h/2 h con reintentos 5 min/30 min/2 h y proveedor Meta Cloud API. No existe nada implementado: ni pack tenant de agenda ni endpoints.

## Antes de implementar

- [x] Confirmar el alcance: el responsable pidió implementar la etapa 2 el 2026-12-11.
- [x] Cerrar las preguntas PA-2.x: resueltas el 2026-12-11.
- [ ] Insumos previos a producción, sin bloqueo de desarrollo: aprobación de textos del chatbot/plantillas por el responsable, verificación del negocio ante Meta, proyecto Google Cloud OAuth/Calendar API, KMS/secret manager (PA-2.10).

## Implementación pendiente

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
- [ ] Reflejo opcional en Google Calendar por profesional: OAuth con PKCE, calendario secundario de aplicación, refresh tokens cifrados con envelope encryption y access tokens solo en memoria, outbox de sincronización, revocación y tests del [anexo](../specs/etapa-2-anexo-google-calendar.md).
- [ ] Cancelar libera el hueco.

Spec: [turnos](../modulos/turnos.md). Criterios: [etapa 2](../roadmap/etapa-2-agenda-de-turnos.md) y [spec](../specs/etapa-2-agenda-de-turnos.md).
