# Etapa 2 — Agenda de turnos

Estado: preguntas cerradas el 2026-12-11, en inicio de implementación. Las decisiones del responsable ampliaron el alcance: autogestión del paciente (portal OTP + enlaces), SSE, chatbot de WhatsApp, lectura institucional de agendas y ventana de 15 días. Spec: [etapa 2](../specs/etapa-2-agenda-de-turnos.md), [módulo de turnos](../modulos/turnos.md) y [anexo Google Calendar](../specs/etapa-2-anexo-google-calendar.md).

## Objetivo

Reunir en el sistema las funciones de agenda que hoy se resuelven con Geblix y Google Calendar, de manera simple para pacientes y profesionales.

## Alcance

- Agenda de turnos centralizada, con vistas de días y horarios libres.
- Reserva simple con DNI.
- Recordatorios por WhatsApp el día anterior y chatbot de WhatsApp para solicitar turnos.
- Conexión opcional de cada profesional con su propia cuenta de Google Calendar para recibir avisos en el celular.
- Uso cómodo desde teléfonos celulares.
- Pruebas y capacitación breve.

La referencia de producto suma, como comportamiento a tener en cuenta, recordatorios a las 24 h y a las 2 h con Confirmo / Reprogramar, reintento si falla el envío, horarios y bloqueos, historial por paciente y agenda en vivo. Qué parte de eso entra en el criterio de aceptación está abierto: el criterio escrito pide el recordatorio del día anterior.

## Historias de usuario

- Como paciente, quiero pedir un turno con mi DNI eligiendo entre los días y horarios libres, sin que me ofrezcan un hueco ya tomado.
- Como profesional, quiero ver enseguida la fecha del turno y quién lo pidió.
- Como paciente, quiero recibir el recordatorio por WhatsApp el día anterior.
- Como profesional, quiero que el turno aparezca en mi Google Calendar si decido conectar mi cuenta.
- Como paciente o como profesional, quiero usar la agenda desde el celular sin trabarme.

La última historia se prueba en el frontend. La API tiene que responder con un flujo corto: disponibilidad, reserva, confirmación.

## Criterios de aceptación

- Una persona puede solicitar un turno ingresando su DNI y eligiendo entre los días y horarios libres.
- No se asignan dos turnos en el mismo horario.
- El profesional ve rápidamente la fecha del turno y quién lo solicitó.
- Se envía el recordatorio por WhatsApp el día anterior al turno.
- Los turnos se reflejan en el calendario secundario de aplicación dentro de la cuenta de Google del profesional que la conectó.
- La agenda se usa sin dificultad desde un teléfono celular.

## Notas para esta API

El segundo criterio ya tiene respaldo en la base: `ocupaciones_agenda` rechaza el solape. Falta el caso de uso que inserta el turno y traduce el error a 409. El calendario de Google y el envío de WhatsApp no están conectados. La integración de Calendar ya tiene diseño cerrado, pero no implementación.
