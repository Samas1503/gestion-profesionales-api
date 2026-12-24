# Etapa 2 — Agenda de turnos

Estado al 2026-12-24: **Oleada 1 implementada y desplegada en producción** (`/v1/turnos`, `/v1/pacientes`, disponibilidad, reserva pública, acciones por token, horarios y bloqueos; la web productiva también normaliza teléfonos argentinos con `+549` opcional). La Oleada 2 —tipos de turno por profesional y validación/código de pacientes— está especificada sin implementar. WhatsApp/chatbot y Google Calendar existen en backend, pero su activación real depende de credenciales productivas y de la decisión del Colegio. Las decisiones del responsable del 2026-12-11 ampliaron el alcance: autogestión del paciente (portal OTP + enlaces), SSE, chatbot de WhatsApp, lectura institucional de agendas y ventana de 15 días. Spec: [etapa 2](../specs/etapa-2-agenda-de-turnos.md), [módulo de turnos](../modulos/turnos.md) y [anexo Google Calendar](../specs/etapa-2-anexo-google-calendar.md).

## Objetivo

Reunir en el sistema las funciones de agenda que hoy se resuelven con Geblix y Google Calendar, de manera simple para pacientes y profesionales.

## Alcance

- Agenda de turnos centralizada, con vistas de días y horarios libres.
- Reserva simple con DNI.
- Recordatorios por WhatsApp el día anterior y chatbot de WhatsApp para solicitar turnos.
- Conexión opcional de cada profesional con su propia cuenta de Google Calendar para recibir avisos en el celular.
- Uso cómodo desde teléfonos celulares.
- Pruebas y capacitación breve.

La referencia de producto quedó incorporada en la Oleada 1: recordatorios a las 24 h y a las 2 h con Confirmo/Reprogramar, reintentos si falla el envío, horarios y bloqueos, historial por paciente y agenda en vivo. La activación real de WhatsApp y Google Calendar sigue condicionada a credenciales/verificación externas y a la decisión operativa del Colegio.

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
- Se envía el recordatorio por WhatsApp el día anterior al turno cuando la integración de Meta esté activada operativamente.
- Los turnos se reflejan en el calendario secundario de aplicación dentro de la cuenta de Google del profesional que la conectó cuando OAuth/Calendar esté configurado y la conexión exista.
- La agenda se usa sin dificultad desde un teléfono celular.

## Notas para esta API

El segundo criterio está respaldado en la base y en el caso de uso: `ocupaciones_agenda` rechaza el solape y la API lo traduce a `409`. La agenda implementada incluye disponibilidad pública, reserva idempotente, agenda del profesional, lectura institucional, cancelación/reprogramación/confirmación, portal del paciente, SSE, recordatorios y chatbot por WhatsApp, workers internos/serverless y reflejo opcional en Google Calendar. Las integraciones externas reales dependen de insumos operativos (Meta, Google Cloud y KMS/secret manager) y del `WORKER_TICK_CLAVE`/cron correspondiente; la iteración posterior de tipos de turno y validación de pacientes sigue especificada sin implementar.

## Iteración 2026-12-14 (especificada, sin implementar)

De la reunión del 13/12 con el Colegio. Detalle en la [sección 16 de la spec](../specs/etapa-2-agenda-de-turnos.md) y en [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md).

Alcance que se suma:

- Tipos y duraciones de turno configurables por cada profesional (consulta, control, primera visita más larga, verruga plantar, infecciones largas; la lista real la define el Colegio, PA-2.11). El paciente elige el tipo al reservar y la duración del hueco sale del tipo, ya no solo de la franja.
- Marca de primera visita en el turno, que la etapa 4 usa para generar la historia clínica inicial.
- Validación de pacientes por el sistema con código de acceso único: el paciente validado por OTP recibe un código opaco que reemplaza al DNI como dato de entrada del portal, con rotación, revocación y auditoría. Quién valida organizativamente es PA-2.12.
- Los recordatorios de WhatsApp (24 h y 2 h, Confirmo/Reprogramar) quedaron confirmados tal como se implementaron. Contexto de uso: la reserva habitual es con una semana de anticipación y las agendas se llenan a unos cinco días, dentro de la ventana de 15 días vigente.

Historias de usuario que se suman:

- Como profesional, quiero definir mis propios tipos de turno con su duración, para que la agenda refleje cuánto lleva cada atención.
- Como paciente, quiero elegir el tipo de turno al reservar, para pedir el tiempo que corresponde a mi consulta.
- Como paciente, quiero entrar a gestionar mis turnos con mi código de acceso, sin exponer mi DNI cada vez.
