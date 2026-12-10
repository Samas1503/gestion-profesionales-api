# Backlog — Etapa 2, agenda de turnos

Estado al 2026-12-09: **no iniciada** y fuera del entregable de la fase 1. Solo existe base de schema inicial y la garantía de exclusión contra solapes en `ocupaciones_agenda`; no hay flujos ni endpoints implementados. No arrancar esta etapa hasta que se pida el próximo entregable.

## Antes de implementar

- [ ] Confirmar el alcance de la segunda entrega después de la demo de la fase 1.
- [ ] Revisar la spec vigente y cerrar las preguntas PA-2.x pendientes: duración/prestaciones, horario de recordatorios, límites de reserva, canal de tiempo real, cancelación pública, plantillas de WhatsApp, operadores de la agenda, ventana de reserva y KMS/secretos de Calendar (PA-2.10). PA-2.7 ya está resuelta.
- [ ] Definir proveedor de WhatsApp y email; configurar Google Cloud OAuth/Calendar API y el KMS/secret manager antes de escribir los adapters reales.

## Implementación pendiente

- [ ] Disponibilidad: horario del profesional menos ocupaciones, en la zona del tenant.
- [ ] Reserva con DNI que inserta el turno y responde 409 si el hueco ya no está.
- [ ] Vista del profesional: fecha y quién reservó.
- [ ] Horarios y bloqueos.
- [ ] Historial de turnos por paciente.
- [ ] Recordatorio por WhatsApp el día anterior, más el esquema de 24 h y 2 h si se confirma.
- [ ] Reintento de envíos fallidos, con el tope que se acuerde.
- [ ] Webhook firmado e idempotente: Confirmo y Reprogramar.
- [ ] Chatbot, cuando exista el guion.
- [ ] Reflejo opcional en Google Calendar por profesional: OAuth con PKCE, calendario secundario de aplicación, refresh tokens cifrados con envelope encryption y access tokens solo en memoria, outbox de sincronización, revocación y tests del [anexo](../specs/etapa-2-anexo-google-calendar.md).
- [ ] Cancelar libera el hueco.

Spec: [turnos](../modulos/turnos.md). Criterios: [etapa 2](../roadmap/etapa-2-agenda-de-turnos.md) y [spec](../specs/etapa-2-agenda-de-turnos.md).
