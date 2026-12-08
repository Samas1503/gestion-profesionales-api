# Etapa 2 — Agenda de turnos

Estado: no iniciada. Spec: [módulo de turnos](../modulos/turnos.md).

## Objetivo

Reunir en el sistema las funciones de agenda que hoy se resuelven con Geblix y Google Calendar, de manera simple para pacientes y profesionales.

## Alcance

- Agenda de turnos centralizada, con vistas de días y horarios libres.
- Reserva simple con DNI.
- Recordatorios por WhatsApp el día anterior y chatbot de WhatsApp para solicitar turnos.
- Conexión con Google Calendar para recibir avisos en el celular.
- Uso cómodo desde teléfonos celulares.
- Pruebas y capacitación breve.

La referencia de producto suma, como comportamiento a tener en cuenta, recordatorios a las 24 h y a las 2 h con Confirmo / Reprogramar, reintento si falla el envío, horarios y bloqueos, historial por paciente y agenda en vivo. Qué parte de eso entra en el criterio de aceptación está abierto: el criterio escrito pide el recordatorio del día anterior.

## Historias de usuario

- Como paciente, quiero pedir un turno con mi DNI eligiendo entre los días y horarios libres, sin que me ofrezcan un hueco ya tomado.
- Como profesional, quiero ver enseguida la fecha del turno y quién lo pidió.
- Como paciente, quiero recibir el recordatorio por WhatsApp el día anterior.
- Como profesional, quiero que el turno aparezca en el Google Calendar configurado.
- Como paciente o como profesional, quiero usar la agenda desde el celular sin trabarme.

La última historia se prueba en el frontend. La API tiene que responder con un flujo corto: disponibilidad, reserva, confirmación.

## Criterios de aceptación

- Una persona puede solicitar un turno ingresando su DNI y eligiendo entre los días y horarios libres.
- No se asignan dos turnos en el mismo horario.
- El profesional ve rápidamente la fecha del turno y quién lo solicitó.
- Se envía el recordatorio por WhatsApp el día anterior al turno.
- Los turnos se reflejan en el calendario de Google configurado.
- La agenda se usa sin dificultad desde un teléfono celular.

## Notas para esta API

El segundo criterio ya tiene respaldo en la base: `ocupaciones_agenda` rechaza el solape. Falta el caso de uso que inserta el turno y traduce el error a 409. El calendario de Google y el envío de WhatsApp no están conectados.
