# Etapa 2 — Agenda de turnos

Estado al 2026-12-24: **Oleada 1 implementada y desplegada en producción** (ver [backlog](../backlog/etapa-2.md)); la actualización del 2026-12-14 especifica la Oleada 2, sin implementar. WhatsApp/chatbot y Google Calendar están implementados en backend pero pendientes de activación operativa con credenciales productivas si el Colegio decide habilitarlos.
Fecha: 2026-12-08.

Referencias: [roadmap de la etapa](../roadmap/etapa-2-agenda-de-turnos.md), [módulo de turnos](../modulos/turnos.md), [backlog](../backlog/etapa-2.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

**2026-12-23 — Extensiones implementadas de agenda propia.** Se agregan dos operaciones autenticadas, sin cambiar el circuito público de reserva:

- `GET /v1/pacientes` (`listMisPacientes`): solo profesional vinculado, con alcance propio. Devuelve pacientes del tenant que ya tienen al menos un turno no eliminado con el profesional de la sesión; no incluye teléfono ni datos clínicos. La respuesta es `Pagina<PacienteProfesionalResumen>` con `id`, `nombreCompleto`, `documentoTipo`, `documentoNumero`, `telefonoContactoCargado`, `totalTurnos`, `ultimoTurnoEn` y `proximoTurnoEn`; el orden es alfabético normalizado y estable, con búsqueda `q` y cursor opaco.
- `POST /v1/turnos` (`createTurnoManual`): alta manual solo del profesional vinculado a la sesión; el `profesionalId` nunca se acepta del body. El intervalo debe ser futuro pero no necesita coincidir con un hueco exacto ni cumplir la ventana de 15 días ni el tope de autoservicio; un intervalo que no coincide con un hueco reservable queda marcado `fueraDeHorario`. Todo solape con turno vigente o bloqueo responde `409 TURNO_SUPERPUESTO`. Crea o reutiliza el paciente por documento sin abrir escritura directa de `pacientes`, usa el teléfono como contacto de la reserva; si crea la ficha nueva queda también como teléfono mínimo de la ficha, sin pisar el de una ficha existente. Usa `origen: "admin"` y admite `estadoInicial: "nuevo" | "confirmado"` (`nuevo` por defecto, respetando RN-2.9). `Idempotency-Key` es opcional y reutiliza el interceptor general de 24 h; siguiendo la convención existente para claves opcionales, un valor que no es UUID se trata como ausente.

**2026-12-14 — Reunión del 13/12 con el Colegio.** Tipos y duraciones de turno configurables por profesional ([ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md)), que reemplaza en parte la resolución de PA-2.1 del 2026-12-11; confirmación de los recordatorios de WhatsApp ya especificados; validación de pacientes con código de acceso único (punto 8 de la reunión). Todo el detalle está en la sección 16. **Donde una sección anterior difiere, manda esta actualización.** Es especificación para la próxima iteración de una etapa ya implementada: nada de esto se implementa desde esta rama. Preguntas abiertas nuevas de esa tanda: PA-2.11 (lista completa de tipos y duraciones) y PA-2.12 (quién valida a los pacientes; cerrada el 2026-12-26 en la sección 17). Fuente: [reunión 2026-12-13](../referencias/reunion-2026-12-13.md).

**2026-12-11 — Decisiones del responsable.** Se cerraron todas las preguntas abiertas de la etapa (PA-2.1 a PA-2.10) y esta spec quedó actualizada: duración por franja horaria sin catálogo de prestaciones; recordatorios a las 24 h y 2 h antes con botones Confirmo/Reprogramar; tope de 2 turnos activos por documento sin CAPTCHA; SSE propio para disponibilidad en vivo; autogestión del paciente por portal web con DNI + código OTP de WhatsApp y por enlaces firmados; presidencia y secretaría con lectura de agendas sin cambios; ventana de reserva de 15 días sin antelación mínima; cambios de disponibilidad que nunca afectan turnos agendados; proveedor Meta Cloud API directo; chatbot de WhatsApp dentro del alcance; 3 reintentos con espera creciente; KMS a decidir antes de producción. Donde una sección anterior difiere, manda esta actualización.

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó schemas por institución y ya está implementado. En la implementación vigente las tablas operativas de agenda, notificaciones, integraciones e idempotencia pertenecen al schema tenant; solo los índices opacos de ruteo y el control plane quedan en `public`. Las referencias de esta spec a tablas compartidas son diseño previo a esa separación y se interpretan corregidas por ella.

## 1. Objetivo y alcance

Permitir que una persona reserve un turno con DNI entre horarios libres, garantizar que no haya dos turnos en el mismo horario, mostrar al profesional quién reservó y cuándo, enviar recordatorios por WhatsApp a las 24 h y 2 h antes con botones Confirmo/Reprogramar, permitir que el paciente gestione sus turnos por la web o por el chatbot de WhatsApp, mantener la disponibilidad actualizada en vivo por SSE y, cuando el profesional conecta su propia cuenta, reflejar turnos en Google Calendar.

Criterios de la propuesta:

- CA-2.1 Una persona puede solicitar un turno ingresando su DNI y eligiendo días y horarios libres.
- CA-2.2 No se asignan dos turnos en el mismo horario.
- CA-2.3 El profesional ve rápidamente la fecha del turno y quién lo solicitó.
- CA-2.4 Se envían los recordatorios por WhatsApp a las 24 h y 2 h antes del turno.
- CA-2.5 Los turnos se reflejan en el calendario de Google configurado.
- CA-2.6 La agenda se usa sin dificultad desde un teléfono celular; se prueba en frontend y la API aporta flujo corto y payloads chicos.

La fuente funcional adicional es [modulos/turnos.md](../modulos/turnos.md). Esta spec no la contradice; donde hay diferencia abierta, se enlaza la pregunta.

## 2. Dentro / fuera de alcance

| Dentro                                                                              | Fuera                                                | Lo cubre                                                  |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| Horarios con vigencia por período, bloqueos, disponibilidad y reserva pública       | Catálogo de prestaciones y duración por prestación   | Descartado el 2026-12-11 (PA-2.1)                         |
| Agenda propia del profesional                                                       | Escritura de agenda por secretaría/presidencia       | Solo lectura, PA-2.8 resuelta el 2026-12-11               |
| Lectura de turnos de cualquier profesional por presidencia y secretaría             | Acceso de tesorería a agenda                         | PA-2.8 resuelta el 2026-12-11                             |
| Confirmar, cancelar, reprogramar por profesional                                    | Videoconsultas                                       | Fuera del proyecto                                        |
| Autogestión del paciente: portal web con DNI + código OTP y enlaces firmados        | Cuentas permanentes de paciente con contraseña       | PA-2.5 resuelta el 2026-12-11                             |
| Historial de turnos de un paciente con ese profesional                              | Historia clínica                                     | Etapa 4                                                   |
| Notificaciones 24 h/2 h, worker, 3 reintentos con espera creciente, webhook firmado | Envío por email                                      | ADR 0005 lo prevé, pero ningún CA lo pide                 |
| Chatbot de WhatsApp para solicitar turnos con flujo guiado                          | Respuestas libres fuera del flujo del chatbot        | Dentro desde el 2026-12-11                                |
| SSE propio de invalidación de disponibilidad                                        | Supabase Realtime                                    | PA-2.4 resuelta el 2026-12-11                             |
| Google Calendar unidireccional por profesional                                      | Lectura o escritura de otros calendarios del usuario | [Anexo Google Calendar](etapa-2-anexo-google-calendar.md) |
| Reserva sin cuenta                                                                  | Migración desde Geblix                               | Migración de datos/pregunta existente                     |

## 3. Roles

| Rol         | Qué hace en esta etapa                                                                                                                                       | Fuente                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| profesional | Propio: agenda, horarios, bloqueos, turnos, historial de pacientes, notificaciones y conexión Google Calendar                                                | Matriz: configurar/ver agenda e `integracion.conectar` en Propio |
| paciente    | Sin cuenta: reserva como público con DNI, entra al portal con DNI + código OTP de WhatsApp y gestiona sus turnos propios; por WhatsApp usa botones y chatbot | PA-2.5 resuelta el 2026-12-11                                    |
| público     | Lista profesionales con agenda, consulta disponibilidad (incluso por SSE), reserva, webhook del proveedor y redirect OAuth de Google                         | Criterio de reserva simple y anexo Calendar                      |
| presidencia | Lectura de los turnos de cualquier profesional del tenant, sin ninguna escritura                                                                             | PA-2.8 resuelta el 2026-12-11                                    |
| secretaria  | Lectura de los turnos de cualquier profesional del tenant, sin ninguna escritura                                                                             | PA-2.8 resuelta el 2026-12-11                                    |
| tesoreria   | Sin acceso a agenda                                                                                                                                          | PA-2.8 resuelta el 2026-12-11                                    |

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

> Nota de estados (2026-12-26): los ejemplos de las secciones 1 a 15 usan `nuevo` porque describen la Oleada 1 implementada y el contrato vigente. El ciclo canónico decidido en la sección 17.3 elimina `nuevo`, adopta `reservado` como estado inicial y agrega `realizado`, `vencido` y `modificado`; esa alineación está pendiente de implementación y no debe leerse como ya desplegada.

### HU-2.1 — Profesionales con agenda

Traza a CA-2.1 y CA-2.6.

**Dado** un profesional habilitado con una franja horaria en el tenant `dev`.  
**Cuando** el público envía `GET /v1/publico/dev/turnos/profesionales`.  
**Entonces** recibe `200 Pagina<ProfesionalAgenda>` con `id` y `nombreCompleto`, sin incluir profesionales no habilitados ni sin franjas.

### HU-2.2 — Disponibilidad

Traza a CA-2.1.

**Dado** una franja futura de 09:00 a 10:00 con duración de 30 minutos y un turno ocupando el primer hueco.  
**Cuando** el público envía `GET /v1/publico/dev/turnos/disponibilidad?profesionalId=<uuid>&desde=<fecha>&hasta=<fecha>`.  
**Entonces** recibe `200 Disponibilidad` con solo huecos libres futuros; el hueco ocupado no aparece.

### HU-2.3 — Reserva con DNI

Traza a CA-2.1.

**Dado** un hueco libre calculado.  
**Cuando** el público envía `POST /v1/publico/dev/turnos` con `Idempotency-Key` y body `{"profesionalId":"<uuid>","documentoNumero":"00000000","nombreCompleto":"Ana Ejemplo","telefono":"+540000000000","inicio":"<iso>","fin":"<iso>"}`.  
**Entonces** recibe `201 ReservaConfirmada` con `turnoId`, `inicio`, `fin`, `estado: "nuevo"` y profesional; no recibe otros turnos ni indica si el documento ya existía.

### HU-2.4 — Carrera de reservas

Traza a CA-2.2.

**Dado** un único hueco libre.  
**Cuando** dos clientes envían simultáneamente `POST /v1/publico/dev/turnos` para el mismo `inicio` y `fin`.  
**Entonces** exactamente una request recibe `201` y la otra `409 TURNO_SUPERPUESTO`.

### HU-2.5 — Reintento idempotente

Traza a CA-2.2.

**Dado** una reserva creada con una `Idempotency-Key`.  
**Cuando** el cliente reintenta el mismo `POST /v1/publico/dev/turnos` con la misma clave y cuerpo.  
**Entonces** recibe la misma respuesta `201` y la base contiene exactamente un turno para esa clave de idempotencia.  
**Y cuando** usa la misma clave con cuerpo distinto, **entonces** recibe `409 IDEMPOTENCIA_CONFLICTO`.

### HU-2.6 — Agenda del día

Traza a CA-2.3.

**Dado** el profesional autenticado con turnos propios y otro profesional con turnos.  
**Cuando** envía `GET /v1/turnos?desde=<fecha>&hasta=<fecha>`.  
**Entonces** recibe `200 Pagina<TurnoAgenda>` solo con sus turnos, cada uno con hora, nombre o documento y estado.  
**Y cuando** `paciente` envía la misma ruta, **entonces** recibe `403`.

### HU-2.7 — Horarios y bloqueos

Traza a CA-2.1.

**Dado** el profesional autenticado.  
**Cuando** envía `PUT /v1/agenda/horarios` con franjas sin solape, algunas con `vigenciaDesde`/`vigenciaHasta`.  
**Entonces** recibe `200 HorarioSemanal` y la disponibilidad solo usa cada franja dentro de su vigencia.  
**Y cuando** acorta la vigencia de una franja que ya tiene turnos agendados, **entonces** esos turnos siguen firmes y se muestran con la marca «fuera de horario actual».  
**Y cuando** envía `POST /v1/agenda/bloqueos` sobre un intervalo ocupado por un turno, **entonces** recibe `409 INTERVALO_OCUPADO` y el turno queda intacto.

### HU-2.8 — Cancelar y reprogramar

Traza a CA-2.1, CA-2.2 y CA-2.3.

**Dado** un turno propio `nuevo`.  
**Cuando** el profesional envía `POST /v1/turnos/{turnoId}/cancelar`.  
**Entonces** recibe `200`, el turno queda con `estado: "cancelado"` y una consulta posterior de disponibilidad incluye ese hueco.  
**Y cuando** envía `POST /v1/turnos/{turnoId}/reprogramar` con un hueco ocupado, **entonces** recibe `409 TURNO_SUPERPUESTO`; con uno libre recibe `200` y estado `nuevo`.

### HU-2.9 — Historial por paciente

Traza a CA-2.3.

**Dado** un paciente con turnos con el profesional del contexto y con otro profesional.  
**Cuando** el profesional envía `GET /v1/pacientes/{pacienteId}/turnos`.  
**Entonces** recibe `200 Pagina<TurnoAgenda>` solo con los turnos compartidos con él.

### HU-2E.1 — Listado de pacientes de la agenda propia (implementado el 2026-12-23)

**Dado** un profesional autenticado y pacientes que ya comparten agenda con él, algunos también con otros profesionales.  
**Cuando** envía `GET /v1/pacientes?q=ana&limite=20`.  
**Entonces** recibe `200 Pagina<PacienteProfesionalResumen>` solo con pacientes del tenant que tienen al menos un turno no eliminado con él, ordenados alfabéticamente de forma normalizada y estable, con `totalTurnos`, `ultimoTurnoEn` y `proximoTurnoEn` calculados solo sobre esa relación.  
**Y** la respuesta nunca incluye teléfono ni datos clínicos; `telefonoContactoCargado` es solo un booleano.  
**Y cuando** usa un cursor válido, **entonces** la página siguiente continúa sin duplicados; con cursor inválido recibe `400 SOLICITUD_INVALIDA`.  
**Y cuando** otro rol o un profesional sin legajo vinculado lo consulta, **entonces** recibe 403 según la matriz y el contexto propio.

### HU-2E.2 — Alta manual de turno por el profesional (implementado el 2026-12-23)

**Dado** un profesional autenticado con legajo vinculado.  
**Cuando** envía `POST /v1/turnos` con documento, nombre para paciente nuevo, intervalo futuro y sin solape.  
**Entonces** recibe `201 TurnoAgenda` con `origen: "admin"` y estado `nuevo` por defecto, o `confirmado` si envió `estadoInicial: "confirmado"`; nunca acepta `profesionalId` del body ni crea turnos de otro profesional.  
**Y** si el intervalo no coincide con un hueco reservable de la configuración vigente, el turno se permite pero queda `fueraDeHorario: true`; no se aplican la ventana de 15 días ni el tope de autoservicio porque no es una reserva pública.  
**Y cuando** el intervalo solapa con un turno vigente o bloqueo, **entonces** recibe `409 TURNO_SUPERPUESTO` sin crear nada.  
**Y cuando** reintenta con la misma `Idempotency-Key` UUID y el mismo cuerpo dentro de 24 horas, **entonces** recibe la misma respuesta sin duplicar el turno; la clave documenta la convención transversal aunque el solape ya impida duplicar exactamente el mismo intervalo.  
**Y cuando** el documento ya tiene agenda con ese profesional y falta `nombreCompleto`, **entonces** se reutiliza la ficha; si el documento no comparte agenda y falta el nombre, recibe `400 SOLICITUD_INVALIDA`.

### HU-2.10 — Recordatorios 24 h y 2 h

Traza a CA-2.4.

**Dado** un turno con `telefono_contacto` que empieza dentro de más de 24 horas.  
**Cuando** se crea el turno.  
**Entonces** existen dos notificaciones `pendiente` de WhatsApp: una `recordatorio_24h` para inicio − 24 h y una `recordatorio_2h` para inicio − 2 h, en la zona del tenant.  
**Y cuando** el worker las procesa, **entonces** cada envío lleva los botones/enlaces de Confirmo y Reprogramar; si el envío falla la fila incrementa `intentos`, guarda `ultimo_error_codigo` sin datos personales y reprograma a +5 minutos, +30 minutos y +2 horas; tras el tercer reintento fallido queda con `estado: "fallida"`.  
**Y dado** un turno creado a menos de 2 horas del inicio, **cuando** se crea, **entonces** no se programa ninguna notificación.

### HU-2.11 — Confirmo idempotente

Traza a CA-2.4, condicionado por plantillas de proveedor.

**Dado** una acción `confirmar` vigente para un turno.  
**Cuando** el proveedor entrega el webhook firmado con el token de acción.  
**Entonces** responde `200` o `202` y el turno pasa a `confirmado`.  
**Y cuando** el mismo evento o el mismo token llega de nuevo, **entonces** la respuesta sigue siendo `200` o `202`, existe una sola fila de `webhook_eventos` para ese evento y `acciones_turno.usado_en` no cambia.  
**Y dado** token vencido, usado o ajeno, **cuando** llega el webhook, **entonces** responde `200` o `202`, los conteos de filas de `turnos`, `webhook_eventos` y `acciones_turno` no cambian y el estado del turno queda igual.

### HU-2.12 — Conexión OAuth de Google Calendar

Traza a CA-2.5. El diseño completo está en [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

**Dado** un profesional autenticado, vinculado a su profesional del tenant y sin conexión activa.\
**Cuando** envía `POST /v1/agenda/calendario/conexion`.\
**Entonces** recibe `200 InicioConexionCalendario` con `urlAutorizacion` de Google y `expiraEn`; el backend conserva solo el hash del `state` y el verifier PKCE cifrado.\
**Y cuando** Google redirige a `GET /v1/agenda/calendario/google/callback` con `code` y `state` válidos, **entonces** la API intercambia el código, crea o reutiliza el calendario secundario de aplicación, guarda solo metadata mínima y el refresh token cifrado, encola la sincronización inicial y redirige al frontend con resultado `conectado`.\
**Y dado** un `state` inválido, vencido, reutilizado o ajeno, **cuando** llega el callback, **entonces** redirige con resultado genérico `error`, no crea conexión ni guarda tokens y la auditoría no contiene `state`, `code`, verifier ni secretos.

### HU-2.13 — Sincronización unidireccional de Google Calendar

Traza a CA-2.5.

**Dado** un profesional con Calendar conectado.\
**Cuando** se crea, cambia o cancela un turno.\
**Entonces** la operación de agenda responde sin esperar a Google y el worker/cliente mockeado recibe la llamada de crear, actualizar o borrar con título exactamente `"Turno"` y solo inicio, fin y zona horaria, sin nombre, DNI, teléfono, motivo ni asistentes; al confirmarse, `turnos.google_event_id` queda guardado.\
**Y cuando** Google falla de forma transitoria, **entonces** el cambio del turno igual responde `200`/`201` y queda una sincronización pendiente para reintento.\
**Y cuando** Google responde `invalid_grant` o acceso revocado, **entonces** la conexión queda `requiere_reconexion` y las sincronizaciones pendientes se cancelan.

### HU-2.14 — Flujo móvil corto

Traza a CA-2.6.

**Dado** un cliente móvil.  
**Cuando** ejecuta profesionales → disponibilidad → reserva.  
**Entonces** completa el flujo en tres llamadas públicas, sin sesión (la de profesionales la hace el servidor de Next al renderizar `/reservar`; disponibilidad y reserva, el navegador), y la disponibilidad de 14 días pesa menos de 10 kB en condiciones normales.

### HU-2.15 — Ingreso del paciente al portal con OTP

Traza a PA-2.5 (resuelta el 2026-12-11).

**Dado** un documento con turnos que registraron teléfono y otro documento sin turnos.  
**Cuando** cualquiera de los dos envía `POST /v1/publico/dev/turnos/paciente/otp` con ese documento.  
**Entonces** ambas respuestas son `202` idénticas en cuerpo y tiempo razonable; solo el primer caso dispara un WhatsApp con el código de 6 dígitos, sin revelar existencia.  
**Y cuando** envía `POST /v1/publico/dev/turnos/paciente/sesion` con el código correcto, **entonces** recibe `200` con un token de portal de 30 minutos.  
**Y cuando** usa un código incorrecto por quinta vez o vencido, **entonces** recibe `401` uniforme y el código queda invalidado.

### HU-2.16 — Gestión de turnos propios en el portal

**Dado** un paciente con token de portal vigente y dos turnos futuros, más un turno de otro documento.  
**Cuando** envía `GET /v1/publico/dev/turnos/mios` con ese token.  
**Entonces** recibe `200` solo con sus dos turnos, cada uno con profesional, inicio, fin y estado, nunca el del otro documento.  
**Y cuando** envía `POST /v1/publico/dev/turnos/mios/{turnoId}/cancelar`, **entonces** el turno queda `cancelado` y el hueco vuelve a la disponibilidad.  
**Y cuando** reprograma a un hueco ocupado, **entonces** recibe `409 TURNO_SUPERPUESTO`; con uno libre recibe `200` y los recordatorios se recalculan.  
**Y cuando** el token venció, **entonces** cualquiera de estas rutas responde `401`.

### HU-2.17 — Enlace firmado del recordatorio

**Dado** un recordatorio enviado con tokens de Confirmo y Reprogramar.  
**Cuando** el paciente abre el enlace de Confirmo en el navegador.  
**Entonces** la página llama `POST /v1/publico/dev/turnos/acciones/{token}` y el turno pasa a `confirmado`; reabrir el mismo enlace muestra el estado ya confirmado sin error.  
**Y cuando** abre el de Reprogramar, **entonces** puede consultar la disponibilidad de ese profesional y elegir un hueco nuevo dentro de la ventana de 15 días; al confirmar, el turno queda reprogramado y el token usado.  
**Y cuando** abre un enlace inexistente, vencido o ya usado para otra acción, **entonces** ve «enlace no válido o vencido» sin más datos.

### HU-2.18 — Lectura institucional de agendas

Traza a PA-2.8 (resuelta el 2026-12-11).

**Dado** dos profesionales con turnos en el tenant.  
**Cuando** `secretaria` envía `GET /v1/turnos?profesionalId=<uuid del primero>`.  
**Entonces** recibe `200 Pagina<TurnoAgenda>` con los turnos de ese profesional, incluidos nombre y documento del paciente. Lo mismo `presidencia`.  
**Y cuando** cualquiera de las dos envía `POST /v1/turnos/{turnoId}/cancelar` o `PUT /v1/agenda/horarios` de ese profesional, **entonces** recibe `403`.  
**Y cuando** `tesoreria` envía el `GET`, **entonces** recibe `403`.

### HU-2.19 — Disponibilidad en vivo por SSE

Traza a PA-2.4 (resuelta el 2026-12-11).

**Dado** un navegador suscripto a `GET /v1/publico/dev/turnos/disponibilidad/eventos?profesionalId=<uuid>`.  
**Cuando** otra persona reserva un hueco de ese profesional.  
**Entonces** el stream emite un evento `{ profesionalId, fecha }` sin datos del paciente y el navegador reconsulta la disponibilidad; el hueco reservado ya no aparece.  
**Y cuando** no hay cambios, **entonces** el stream se mantiene con heartbeats y el cliente no consulta de más.

### HU-2.20 — Reserva por el chatbot de WhatsApp

**Dado** una persona que escribe «Hola, quiero un turno» al número del Colegio.  
**Cuando** el webhook entrega el mensaje.  
**Entonces** el bot responde pidiendo el documento; después ofrece profesionales numerados, días y huecos; al confirmar crea el turno con el teléfono del remitente y responde con fecha, hora y profesional.  
**Y cuando** escribe «cancelar» en cualquier paso, **entonces** el flujo se abandona sin crear nada.  
**Y cuando** elige un hueco que se ocupó en el ínterin, **entonces** el bot avisa que ese horario ya no está y ofrece los huecos actualizados.  
**Y cuando** el documento ya tiene 2 turnos activos, **entonces** el bot informa que no puede reservar más turnos por ahora, sin decir cuántos ni cuáles tiene.

## 5. Reglas de negocio

- RN-2.1 Libre se calcula: franja semanal vigente del día en zona horaria del tenant (una franja aplica si el día cae dentro de su `vigencia_desde`/`vigencia_hasta`, ambas inclusivas y nullables), partida en turnos de `duracion_turno_minutos` de esa franja, menos ocupaciones solapadas y menos el pasado. No se persiste.
- RN-2.2 Ventana: `desde` no anterior a hoy en la zona del tenant y ni la consulta ni la reserva admiten huecos posteriores a hoy + 15 días en la zona del tenant. No hay antelación mínima: se puede reservar un hueco del mismo día si está libre. Consulta fuera de ventana: `400 SOLICITUD_INVALIDA`; reserva fuera de ventana: `422 FUERA_DE_HORARIO`. Decidido el 2026-12-11 (PA-2.9).
- RN-2.3 La reserva acepta solo un intervalo exactamente igual a un hueco calculado. Si no coincide: `422 FUERA_DE_HORARIO`. La garantía final es la exclusión gist del ADR 0006.
- RN-2.4 `23P01` produce `409 TURNO_SUPERPUESTO` en turnos o `409 INTERVALO_OCUPADO` en bloqueos. Nunca se debilita la exclusión.
- RN-2.5 Paciente por `(documento_tipo, documento_numero)` normalizado. DNI: solo dígitos, 7 u 8, sin puntos; tipo en mayúsculas y default `DNI`. Si el paciente existe, la reserva pública no modifica nombre ni teléfono.
- RN-2.6 El teléfono de contacto de la reserva se guarda en `turnos.telefono_contacto` y los recordatorios van ahí. `pacientes.telefono` solo lo edita profesional/administración en etapa 4. Formato E.164.
- RN-2.7 La respuesta de reserva no revela si el documento existía ni muestra otros turnos del documento. Mostrar el próximo turno por DNI queda rechazado por enumeración.
- RN-2.8 Tope de 2 turnos futuros no cancelados por documento y tenant, decidido el 2026-12-11 (PA-2.3, sin CAPTCHA). El valor vive en `<schema>.configuracion` del tenant como `agenda.maxTurnosActivosPorDocumento` con default 2. Superado: `422 TOPE_DE_TURNOS`.
- RN-2.9 **Implementación vigente:** la reserva crea estado `nuevo`; Confirmo produce `confirmado`; cancelar produce `cancelado`; Cancelado es terminal; `reservado` existe solo por compatibilidad y ningún circuito lo asigna. Transición inválida: `422 TRANSICION_INVALIDA`. **Decisión 2026-12-26 pendiente de implementación:** el ciclo canónico de la sección 17.3 elimina `nuevo`, hace de `reservado` el estado inicial y agrega `realizado`, `vencido` y `modificado`. Mientras no se implemente, el contrato y el runtime siguen mostrando los estados implementados.
- RN-2.10 **Implementación vigente:** reprogramar actualiza `inicio/fin` del mismo turno en una transacción; el trigger sincroniza la ocupación; conflicto produce 409; el estado vuelve a `nuevo` y los recordatorios pendientes se recalculan. **Decisión 2026-12-26 pendiente de implementación:** la interpretación propuesta del ciclo canónico lleva la reprogramación a `modificado`, no nuevamente al estado inicial, pero esa semántica fina queda registrada en PA-2.14 antes de codificarla (sección 17.3).
- RN-2.11 Ningún cambio de disponibilidad cancela, mueve ni invalida turnos ya agendados: ni la edición de horarios, ni el acortamiento de la vigencia de una franja, ni la creación de un bloqueo. Las franjas llevan `vigencia_desde`/`vigencia_hasta` opcionales para que el profesional marque su disponibilidad por períodos. Franjas del mismo día de la semana con vigencias solapadas no se solapan entre sí, con validación y exclusión sobre rango de minutos desde medianoche. Un turno que queda fuera de la disponibilidad vigente se muestra al profesional con la marca «fuera de horario actual», sin cambiar su estado.
- RN-2.12 Un bloqueo no puede crearse sobre una ocupación existente: la respuesta es `409 INTERVALO_OCUPADO` y el profesional decide si cancela esos turnos antes (cancelación explícita, nunca automática). Esto no contradice RN-2.11: el bloqueo simplemente no se crea.
- RN-2.13 Al crear un turno con teléfono, el service programa dos notificaciones WhatsApp: `recordatorio_24h` para inicio − 24 h y `recordatorio_2h` para inicio − 2 h, calculadas en la zona del tenant. En la reserva pública pasan como parámetros a `app.reservar_turno`, que las inserta en la misma transacción. Un recordatorio cuyo instante ya pasó al crear el turno no se programa (ej. turno para dentro de 3 horas: solo va el de 2 h; turno para dentro de 1 hora: ninguno). Decidido el 2026-12-11 (PA-2.2). Sin teléfono no hay filas y la agenda lo indica.
- RN-2.14 Cancelar o reprogramar cancela o recalcula notificaciones `pendiente` del turno.
- RN-2.15 Worker cada minuto: `app.notificaciones_vencidas(p_limite)` devuelve solo ids y tenants; por cada una usa `FOR UPDATE SKIP LOCKED` en contexto sistema. Antes de enviar cada recordatorio crea las filas de `acciones_turno` con los tokens de Confirmo y Reprogramar ligados a esa notificación, envía la plantilla con ambos botones y sus enlaces firmados, marca `enviada` o incrementa intentos. Reintentos: hasta 3 después del envío inicial, con esperas crecientes de 5 minutos, 30 minutos y 2 horas (decidido el 2026-12-11); al agotarlos la fila queda `fallida` y es visible para el profesional. No envía turnos cancelados ni pasados.
- RN-2.16 Webhook: el proveedor es Meta Cloud API directo (decidido el 2026-12-11). La firma `X-Hub-Signature-256` se valida sobre el body crudo antes de parsear, con el app secret, en comparación de tiempo constante. Firma inválida: 401 sin trabajo. La verificación del endpoint usa el handshake `hub.mode`/`hub.verify_token`/`hub.challenge`.
- RN-2.17 Idempotencia del webhook por id de evento del proveedor en `webhook_eventos`. Respuesta rápida 200/202. El número de teléfono no prueba identidad.
- RN-2.18 Token de acción: 32 bytes aleatorios base64url generados por el worker al enviar el recordatorio. Solo se guarda SHA-256, un solo uso, vence al inicio del turno y está ligado a `(turno, accion)`. Cada token sirve por dos vías: como respuesta de botón dentro del webhook de WhatsApp y como enlace firmado `https://<frontend>/turnos/accion/<token>` que abre la gestión web de ese turno sin sesión (PA-2.5, 2026-12-11).
- RN-2.19 Google Calendar: integración opcional por profesional, unidireccional base → Calendar. El evento lleva exactamente “Turno”, inicio, fin y zona horaria, sin nombre, DNI, teléfono, motivo ni asistentes. `google_event_id` se guarda. Si calendario y base difieren, manda la base. Diseño completo en [anexo Google Calendar](etapa-2-anexo-google-calendar.md).
- RN-2.20 Operaciones auditadas: horarios, bloqueos, cancelación/reprogramación por profesional, confirmación por webhook como actor sistema, conexión/desconexión de calendario, callback OAuth y fallo definitivo de sincronización. La auditoría nunca contiene tokens, ciphertext, `state`, `code`, verifier, email de Google ni datos del paciente.
- RN-2.21 La autorización usa OAuth 2.0 de Google con PKCE, `state` aleatorio de un solo uso guardado solo como hash y scope de Calendar mínimo `https://www.googleapis.com/auth/calendar.app.created`. La aplicación crea un calendario secundario propio; no lee ni escribe el calendario principal ni otros calendarios. También solicita `openid email`, sin `profile`, solo para mostrar la cuenta conectada al propio profesional.
- RN-2.22 Los refresh tokens se cifran con envelope encryption: DEK aleatoria por conexión, AES-256-GCM, nonce único y AAD ligado a tenant/usuario/conexión/proveedor/tipo de secreto. Los access tokens son efímeros y no se persisten. La KEK vive fuera de la base; en producción exige KMS o secret manager. Está prohibido usar DNI, matrícula, email o hashes de esos datos como claves o material de derivación.
- RN-2.23 La reserva, reprogramación o cancelación no falla por una falla de Google. El cambio y el encolado se confirman en la base; el worker reintenta con backoff. `invalid_grant`, revocación o scopes insuficientes pasan la conexión a `requiere_reconexion` y disparan revocación/limpieza best effort del secreto inutilizable.
- RN-2.24 Al desconectar, la API intenta revocar el token en Google y cancela sincronizaciones pendientes. Si la revocación falla de forma transitoria, el material cifrado queda retenido solo para reintentarla durante un máximo de 24 horas; al confirmarse o agotarse se elimina y la metadata queda sin secretos. No borra automáticamente el calendario ni eventos ya copiados en la cuenta del profesional.
- RN-2.25 El callback OAuth es público solo como redirect de Google, pero no acepta `returnUrl` arbitrario ni expone detalles; redirige al frontend configurado con `calendario=conectado` o `calendario=error`.
- RN-2.26 Como `notificaciones.canal` admite solo WhatsApp/email, el reintento de Calendar usa la tabla nueva `sincronizaciones_calendario`.
- RN-2.27 Lectura institucional: presidencia y secretaría leen los turnos de cualquier profesional del tenant con `GET /v1/turnos?profesionalId=` y el detalle, incluidos nombre y documento del paciente. No pueden confirmar, cancelar, reprogramar, editar horarios ni bloqueos: toda escritura responde `403`. Tesorería no accede. Decidido el 2026-12-11 (PA-2.8).
- RN-2.28 Portal del paciente: el ingreso pide `documento` y dispara un código OTP de 6 dígitos al WhatsApp registrado en los turnos de ese documento, con respuesta uniforme que no revela si el documento tiene turnos ni teléfono. El código se guarda solo como hash, vence a los 10 minutos, admite 5 intentos y un solo uso; el envío está limitado por documento y por IP. Validado el código, la API emite un token de portal corto (30 minutos) ligado a `(tenant, documento)` que solo permite listar, cancelar y reprogramar los turnos futuros propios. Cancelar o reprogramar desde el portal tiene exactamente los mismos efectos y validaciones que la acción del profesional.
- RN-2.29 Enlaces firmados: el token de acción `confirmar` resuelve la confirmación del turno al abrirse; el de `reprogramar` habilita solo la consulta de disponibilidad del profesional de ese turno y la elección de un hueco nuevo, dentro de la misma ventana de 15 días. Un token usado, vencido o inexistente produce la misma pantalla de «enlace no válido o vencido» sin más datos.
- RN-2.30 SSE de disponibilidad: `GET /v1/publico/{tenantSlug}/turnos/disponibilidad/eventos?profesionalId=` es un stream público Server-Sent Events que emite eventos mínimos `{ profesionalId, fecha }` cuando cambia la ocupación de ese profesional (reserva, cancelación, reprogramación o bloqueo). No lleva huecos ni datos de pacientes: el cliente reconsulta la disponibilidad al recibir el evento. Sin eventos, el comportamiento sigue siendo sondeo + 409.
- RN-2.31 Chatbot de WhatsApp: cualquier mensaje libre entrante que no sea respuesta de botón inicia o continúa el flujo guiado de reserva guardado en `conversaciones_chatbot` por `(tenant, telefono)`. Flujo: documento → profesional → día → hueco → confirmación → reserva con las mismas validaciones de la web (hueco exacto, ventana, tope por documento). El teléfono del remitente queda como `telefono_contacto`. La conversación vence a los 15 minutos de inactividad y `cancelar` la abandona en cualquier paso. El bot nunca muestra turnos existentes ni confirma si un documento ya tiene reservas. Los textos del flujo son los de la sección 7 bis; el responsable los aprueba antes de producción.
- RN-2.32 La reserva del chatbot usa el mismo service y la misma función `app.reservar_turno` que la web, incluida la programación de recordatorios al teléfono del remitente. No hay camino de reserva que saltee validaciones.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `db/migrations/tenant/<timestamp>_etapa2_agenda.sql` como pack tenant del template (las tablas operativas de agenda viven en el schema de cada institución desde ADR 0020; si algo fuera catálogo global o índice opaco de ruteo, va en `db/migrations/global/`). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica.

Cambios:

1. `horarios.duracion_turno_minutos smallint NOT NULL CHECK (duracion_turno_minutos BETWEEN 5 AND 240)`. Sin default. Si la tabla no está vacía al implementar, la migración falla a propósito. Además `horarios.vigencia_desde date` y `horarios.vigencia_hasta date` nullables, con `CHECK (vigencia_hasta IS NULL OR vigencia_desde IS NULL OR vigencia_hasta >= vigencia_desde)` (2026-12-11, PA-2.9).
2. Constraint de exclusión de franjas del mismo día usando minutos desde medianoche `int4range(hora_inicio_min, hora_fin_min)` por `(tenant_id, profesional_id, dia_semana)`. Como las franjas ahora tienen vigencia, la exclusión se aplica entre franjas cuyas vigencias se solapan: se implementa con las columnas de rango de minutos y la comparación de vigencias en la condición del constraint o con validación en service más exclusión simple cuando ambas vigencias son abiertas; el detalle exacto se fija en la migración y se prueba con franjas de vigencias disjuntas permitidas.
3. `turnos.telefono_contacto text CHECK (telefono_contacto ~ '^\+[1-9][0-9]{7,14}$')`.
4. `pacientes`: CHECK de DNI normalizado cuando `documento_tipo = 'DNI'`: `^[0-9]{7,8}$`. Verificar tabla vacía.
5. Nueva `acciones_turno`: `id`, `tenant_id`, `turno_id` con FK compuesta, `accion` check `confirmar|reprogramar`, `token_hash` único, `expira_en`, `usado_en`, `created_at`. RLS tenant, FORCE, índices de FK, grants `SELECT, INSERT, UPDATE` a `app_user`.
6. Nueva `webhook_eventos`: PK `(tenant_id, proveedor, evento_id)`, `recibido_en`. RLS tenant, FORCE, grants `SELECT, INSERT` a `app_user`.
7. `app.reservar_turno(..., p_recordatorio_24h_en timestamptz, p_recordatorio_2h_en timestamptz) RETURNS uuid` SECURITY DEFINER: upsert mínimo de paciente sin pisar datos existentes, insert de turno con `origen` (`web` o `whatsapp`) e insert de las filas de `notificaciones` en la misma transacción para cada instante no nulo. Excepción explícita a la regla de lógica en services porque la reserva pública no debe tener SELECT general sobre pacientes ni INSERT directo sobre `notificaciones`. Validaciones de hueco, tope y ventana se hacen antes en service, en la misma transacción.
8. `app.profesionales_con_agenda(p_tenant_id uuid)` SECURITY DEFINER en schema `app`, `search_path = ''`, grant solo a `app_user`; devuelve `(id, nombre_completo)` de profesionales `habilitado` con al menos una franja. La usan `GET /v1/publico/{slug}/turnos/profesionales`, la validación 404 de disponibilidad y el nombre en `ReservaConfirmada`. Es necesaria porque la RLS por rol de etapa 1 impide al contexto público leer `profesionales`.
9. `app.notificaciones_vencidas(p_limite int)` SECURITY DEFINER, devuelve solo `(tenant_id,id)`.
10. `app.resolver_accion_turno(p_token_hash text)` DEFINER, devuelve `(tenant_id, turno_id, accion)` si vigente y no usado.
11. Políticas RESTRICTIVE: profesional ve/escribe solo filas con su `profesional_id` en `turnos`, `bloqueos`, `horarios`, `notificaciones`, `acciones_turno`. Las políticas de `turnos` (SELECT, UPDATE), `notificaciones` (SELECT, UPDATE), `acciones_turno` (SELECT, INSERT, UPDATE) y `webhook_eventos` (SELECT, INSERT) admiten `app.tiene_rol('profesional')` con su condición de propiedad o `app.tiene_rol('sistema')`. Pacientes solo si existe turno o historia con ese profesional, con `EXISTS`. `horarios` y `ocupaciones_agenda` tienen SELECT pública limitada al tenant para disponibilidad porque no contienen datos personales. `bloqueos.motivo` no se usa en disponibilidad. Desde el 2026-12-11 (PA-2.8), el SELECT de `turnos` también admite `app.tiene_rol('presidencia')` o `app.tiene_rol('secretaria')` dentro del tenant, sin ninguna política de escritura para esos roles; los INSERT/UPDATE/DELETE de agenda quedan solo para el profesional propio y sistema.
12. `idempotencia` y `auditoria` solo tienen política por tenant, sin restricción adicional por rol; por eso el contexto público puede insertarlas en su transacción.
13. Google Calendar agrega `conexiones_calendario` (metadata sin secretos), `conexiones_calendario_secretos` (material cifrado, excepción técnica al borrado lógico), `oauth_inicios_calendario` (state/PKCE efímero) y `sincronizaciones_calendario` (outbox). Columnas, invariantes y políticas exactas en [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

14. Autogestión y chatbot agregan (2026-12-11):

- `otp_paciente`: `id`, `tenant_id`, `documento_tipo`, `documento_numero`, `codigo_hash`, `expira_en`, `intentos smallint`, `usado_en`, `creado_en`. Sin RLS de rol: solo la tocan functions `SECURITY DEFINER` del schema tenant, porque el contexto público no puede leer turnos por documento. Nunca guarda el código en claro.
- `conversaciones_chatbot`: `id`, `tenant_id`, `telefono`, `paso`, `datos jsonb` (solo selecciones del flujo: profesional, día, hueco, documento), `ultimo_mensaje_en`, `expira_en`. `telefono` se guarda porque es la clave de conversación entrante; no se expone en ninguna respuesta de API. Acceso solo por functions del worker/webhook, sin grants directos a `app_user` de lectura general.
- `acciones_turno` suma la columna `notificacion_id` nullable para ligar el token al envío que lo originó.
- Índice de `turnos` por `(tenant_id, documento_tipo, documento_numero)` a través de la FK de paciente solo si el portal lo exige por volumen; la consulta del portal filtra por token, no por búsqueda libre.

15. Todas las tablas nuevas cumplen tenant NOT NULL, FK compuesta, índice, ENABLE/FORCE RLS, política con `app.current_tenant_id()`, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

## 7. Endpoints de la API

Esta sección describe la Oleada 1 implementada al 2026-12-24. Los cambios de tipos de turno y validación de pacientes de la sección 16 son objetivo de Oleada 2 y todavía no forman parte del runtime ni del contrato publicado.

### Resumen

| Método | Ruta                                                         | Acceso                                                  | Throttler |
| ------ | ------------------------------------------------------------ | ------------------------------------------------------- | --------- |
| GET    | `/v1/publico/{tenantSlug}/turnos/profesionales`              | público                                                 | `publico` |
| GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad`             | público                                                 | `publico` |
| POST   | `/v1/publico/{tenantSlug}/turnos`                            | público                                                 | `reserva` |
| POST   | `/v1/webhooks/whatsapp/{tenantSlug}`                         | público proveedor                                       | `webhook` |
| GET    | `/v1/webhooks/whatsapp/{tenantSlug}`                         | público proveedor Meta                                  | `webhook` |
| GET    | `/v1/pacientes`                                              | profesional propio                                      | `global`  |
| GET    | `/v1/turnos`                                                 | profesional propio; presidencia/secretaria solo lectura | `global`  |
| POST   | `/v1/turnos`                                                 | profesional propio, alta manual                         | `global`  |
| GET    | `/v1/turnos/{turnoId}`                                       | profesional propio; presidencia/secretaria solo lectura | `global`  |
| POST   | `/v1/turnos/{turnoId}/confirmar`                             | profesional propio                                      | `global`  |
| POST   | `/v1/turnos/{turnoId}/cancelar`                              | profesional propio                                      | `global`  |
| POST   | `/v1/turnos/{turnoId}/reprogramar`                           | profesional propio                                      | `global`  |
| GET    | `/v1/pacientes/{pacienteId}/turnos`                          | profesional propio                                      | `global`  |
| GET    | `/v1/agenda/calendario/conexion`                             | profesional propio                                      | `global`  |
| POST   | `/v1/agenda/calendario/conexion`                             | profesional propio                                      | `global`  |
| DELETE | `/v1/agenda/calendario/conexion`                             | profesional propio                                      | `global`  |
| GET    | `/v1/agenda/calendario/google/callback`                      | público desde Google                                    | `webhook` |
| GET    | `/v1/agenda/horarios`                                        | profesional propio                                      | `global`  |
| PUT    | `/v1/agenda/horarios`                                        | profesional propio                                      | `global`  |
| GET    | `/v1/agenda/bloqueos`                                        | profesional propio                                      | `global`  |
| POST   | `/v1/agenda/bloqueos`                                        | profesional propio                                      | `global`  |
| DELETE | `/v1/agenda/bloqueos/{bloqueoId}`                            | profesional propio                                      | `global`  |
| GET    | `/v1/notificaciones`                                         | profesional propio                                      | `global`  |
| GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad/eventos`     | público SSE                                             | `publico` |
| POST   | `/v1/publico/{tenantSlug}/turnos/paciente/otp`               | público                                                 | `reserva` |
| POST   | `/v1/publico/{tenantSlug}/turnos/paciente/sesion`            | público                                                 | `reserva` |
| GET    | `/v1/publico/{tenantSlug}/turnos/mios`                       | portal paciente                                         | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/mios/{turnoId}/cancelar`    | portal paciente                                         | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/mios/{turnoId}/reprogramar` | portal paciente                                         | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/acciones/{token}`           | público con enlace firmado                              | `publico` |

### DTOs

`ProfesionalAgenda`: `id` uuid, `nombreCompleto` string.

`Disponibilidad`:

| Campo       | Tipo   | Regla                                       |
| ----------- | ------ | ------------------------------------------- |
| zonaHoraria | string | IANA del tenant                             |
| huecos      | array  | objetos `inicio`, `fin` ISO 8601 con offset |

`Reserva`:

| Campo           | Tipo      | Regla                                    |
| --------------- | --------- | ---------------------------------------- |
| profesionalId   | uuid      | requerido                                |
| documentoTipo   | string    | opcional, default `DNI`, mayúsculas      |
| documentoNumero | string    | requerido; DNI normalizado 7 u 8 dígitos |
| nombreCompleto  | string    | opcional, 2 a 200                        |
| telefono        | string    | opcional, E.164                          |
| inicio          | date-time | requerido                                |
| fin             | date-time | requerido, posterior a inicio            |

`ReservaConfirmada`: `turnoId`, `inicio`, `fin`, `estado`, `profesional: {id,nombreCompleto}`.

`TurnoAgenda`: `id`, `inicio`, `fin`, `estado`, `origen`, `profesionalId`, `paciente: {id,nombreCompleto|null,documentoTipo,documentoNumero}`, `telefonoContactoCargado` boolean y `fueraDeHorario` boolean. En turnos de agenda, `telefonoContactoCargado` indica únicamente que ese turno tiene teléfono de contacto; nunca expone el número.

`PacienteProfesionalResumen`: `id`, `nombreCompleto|null`, `documentoTipo`, `documentoNumero`, `telefonoContactoCargado`, `totalTurnos`, `ultimoTurnoEn|null`, `proximoTurnoEn|null`. En este listado el booleano significa que la ficha del paciente o alguno de sus turnos con el profesional tiene teléfono cargado; nunca expone el número.

`TurnoManualAlta`: `documentoTipo` opcional (default `DNI`, normalizado a mayúsculas), `documentoNumero` requerido, `nombreCompleto` obligatorio cuando el documento todavía no comparte agenda con ese profesional, `telefono` opcional normalizado, `inicio`/`fin` date-time requeridos y `estadoInicial` opcional `nuevo|confirmado` (default `nuevo`).

`ReprogramacionTurno`: `inicio` y `fin` date-time requeridos.

`HorarioSemanal`: `franjas: [{diaSemana,horaInicio,horaFin,duracionTurnoMinutos}]`.

`BloqueoAlta`: `inicio` y `fin` date-time requeridos, `motivo` string opcional.

`Bloqueo`: `id`, `inicio`, `fin`, `motivo`.

`Notificacion`: `id`, `turnoId`, `canal`, `plantilla`, `programadaPara`, `estado`, `intentos`, `enviadaEn`, `ultimoErrorCodigo`.

`ConexionCalendario`: `estado` (`sin_conexion`, `conectada`, `requiere_reconexion`), `cuentaEmail` nullable, `conectadaEn` nullable, `ultimoErrorCodigo` nullable. No incluye tokens, ciphertext, calendario interno ni scopes.

`InicioConexionCalendario`: `urlAutorizacion` uri y `expiraEn` date-time. El `state` viaja dentro de la URL de Google y no se devuelve como campo separado.

### Fichas

- `GET /v1/publico/{tenantSlug}/turnos/profesionales`: `Pagina<ProfesionalAgenda>`, cache `public, max-age=300`, solo habilitados con franja. Nuevo, operationId `listProfesionalesAgenda`. Se pide desde el servidor de Next al renderizar `/reservar`, con esa caché de 300 s (RN-0.37, decisión del 2026-12-08); no se llama desde el navegador.
- `GET /v1/publico/{tenantSlug}/turnos/disponibilidad`: query `profesionalId`, `desde`, `hasta`; `200 Disponibilidad`; cache `no-store`; 404 si profesional no existe, no habilitado o sin agenda; operationId `getDisponibilidadPublica`. Reemplaza `GET /v1/turnos/disponibilidad`. Se llama directo desde el navegador (RN-0.37). Límite por IP con `req.ip` según `TRUST_PROXY`; `X-Forwarded-For` falsificado no evade el límite (HU-0.14).
- `POST /v1/publico/{tenantSlug}/turnos`: `Idempotency-Key` requerida; body `Reserva`; 201 `ReservaConfirmada`; errores 400, 404, 409, 422, 428, 429; operationId `createReservaPublica`. Reemplaza `POST /v1/turnos` público. Se llama directo desde el navegador (RN-0.37); su preflight CORS incluye `Idempotency-Key`. Límite por IP con `req.ip` según `TRUST_PROXY`; `X-Forwarded-For` falsificado no evade el límite (HU-0.14).
- `POST /v1/webhooks/whatsapp/{tenantSlug}`: firma válida, idempotente, 200/202; operationId `receiveWhatsappWebhook` con cambio de ruta.
- `GET /v1/webhooks/whatsapp/{tenantSlug}`: handshake Meta con `hub.mode`, `hub.verify_token`, `hub.challenge`, solo si proveedor Meta; nuevo `verifyWhatsappWebhook`.
- `GET /v1/pacientes`: operationId `listMisPacientes`; query `q` opcional (máximo 100), `limite` y `cursor`; `200 Pagina<PacienteProfesionalResumen>` de pacientes que ya tienen al menos un turno no eliminado con el profesional autenticado. Orden alfabético normalizado por nombre, insensible a acentos/mayúsculas; la búsqueda cubre nombre y documento ignorando puntos/espacios. No es una búsqueda clínica ni un padrón de pacientes del tenant: devuelve solo la relación de agenda propia.
- `POST /v1/turnos`: operationId `createTurnoManual`; Bearer profesional propio; body `TurnoManualAlta`; `201 TurnoAgenda`. El intervalo debe ser futuro y `inicio < fin`; no exige hueco exacto, ventana de 15 días ni tope de autoservicio. Todo solape con ocupación vigente responde `409 TURNO_SUPERPUESTO`. `Idempotency-Key` es opcional y sigue la convención general de 24 h; una clave no UUID se trata como ausente.
- `GET /v1/turnos`: query `desde`, `hasta`, `estado`; profesional sale del contexto. Desde la lectura institucional, presidencia y secretaría pueden enviar `profesionalId` para filtrar u omitirlo para leer todas las agendas del tenant en solo lectura; si un profesional envía ese parámetro, se ignora y sigue viendo solo la agenda propia.
- `GET /v1/turnos/{turnoId}`: 200 o 404 uniforme si es de otro profesional.
- Acciones `confirmar`, `cancelar`, `reprogramar`: Bearer obligatorio; 200 `TurnoAgenda`; 404 ajeno; 409 solape en reprogramar; 422 transición inválida o fuera de horario.
- `GET /v1/pacientes/{pacienteId}/turnos`: solo turnos del paciente con el profesional del contexto.
- `GET/PUT /v1/agenda/horarios`: operationIds `listHorarios` y `replaceHorarios`; lectura y reemplazo total transaccional. PUT 400 si franjas se solapan.
- `GET/POST /v1/agenda/bloqueos`: operationIds `listBloqueos` y `createBloqueo`; listado paginado y alta; alta 409 `INTERVALO_OCUPADO`.
- `DELETE /v1/agenda/bloqueos/{bloqueoId}`: 204; 404 si no existe.
- `GET /v1/notificaciones`: operationId `listNotificaciones`; filtros `estado`, `desde`, `hasta`; solo de turnos propios; no expone `ultimo_error` crudo.
- `GET /v1/agenda/calendario/conexion`: operationId `getCalendarConnection`; Bearer profesional propio; `200 ConexionCalendario`; si nunca conectó responde `estado: "sin_conexion"`.
- `POST /v1/agenda/calendario/conexion`: operationId `startCalendarConnection`; Bearer profesional propio; `200 InicioConexionCalendario`; `409 INTEGRACION_YA_CONECTADA` si ya está activa. En `desconectada` o `requiere_reconexion` inicia reconexión.
- `DELETE /v1/agenda/calendario/conexion`: operationId `deleteCalendarConnection`; Bearer profesional propio; `204` idempotente. Revoca en Google en best effort, cancela pendientes y limpia secretos operativos al confirmar o agotar la revocación.
- `GET /v1/agenda/calendario/google/callback`: operationId `finishGoogleCalendarCallback`; público solo como redirect de Google; query `code`, `state` o `error`; `302` al frontend configurado con resultado opaco. No entra al navegador como API de negocio ni acepta `returnUrl` arbitrario.

### Fichas de autogestión, SSE y chatbot (2026-12-11)

- `GET /v1/turnos`: además del profesional propio, admite `profesionalId` solo para presidencia y secretaría, en solo lectura (RN-2.27). Si un profesional lo envía, se ignora porque su alcance queda forzado a `propio`.
- `GET /v1/publico/{tenantSlug}/turnos/disponibilidad/eventos`: stream SSE; query `profesionalId` requerido; eventos `cambio` con `{ profesionalId, fecha }`; heartbeat cada 30 s; 404 uniforme si el profesional no existe o no tiene agenda; operationId `streamDisponibilidadPublica`.
- `POST /v1/publico/{tenantSlug}/turnos/paciente/otp`: body `{ documentoTipo?, documentoNumero }`; respuesta `202` uniforme siempre, sin indicar existencia; limitado por documento y por IP; operationId `solicitarOtpPaciente`.
- `POST /v1/publico/{tenantSlug}/turnos/paciente/sesion`: body `{ documentoTipo?, documentoNumero, codigo }`; `200 { tokenPortal, expiraEn }`; `401` uniforme para código incorrecto, vencido, usado o documento inexistente; operationId `crearSesionPaciente`.
- `GET /v1/publico/{tenantSlug}/turnos/mios`: Bearer token de portal; `200 Pagina<TurnoPaciente>` con `id, inicio, fin, estado, profesional: { id, nombreCompleto }`; operationId `listTurnosPacientePortal`.
- `POST /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/cancelar`: Bearer portal; `200 TurnoPaciente`; 404 uniforme si el turno no es del documento del token; operationId `cancelTurnoPacientePortal`.
- `POST /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/reprogramar`: Bearer portal; body `ReprogramacionTurno`; 200/404/409/422 como el profesional; operationId `reprogramarTurnoPacientePortal`.
- `POST /v1/publico/{tenantSlug}/turnos/acciones/{token}`: sin sesión; resuelve el token de acción: para `confirmar` confirma el turno, para `reprogramar` acepta body opcional `{ inicio, fin }` y reprograma validando hueco y ventana; respuesta 200 con estado resultante o `404`/`410` uniforme para token inexistente, usado o vencido; la consulta de disponibilidad ligada al token usa el endpoint público habitual con el `profesionalId` que devuelve esta acción en una primera llamada sin cuerpo; operationId `resolverAccionTurno`.
- Chatbot: no expone endpoints de API nuevos; su entrada es el webhook de WhatsApp ya especificado y sus respuestas salen por el mismo worker de notificaciones con plantillas interactivas de Meta (listas y botones).

### Textos guía del chatbot y plantillas WhatsApp (borrador a aprobar por el responsable antes de producción)

- `recordatorio_24h`: «Hola, le recordamos su turno de mañana: {{fecha}} {{hora}} con {{profesional}}. ¿Lo confirma?» botones «Confirmo» / «Reprogramar».
- `recordatorio_2h`: «Su turno es hoy a las {{hora}} con {{profesional}}. ¿Lo confirma?» botones «Confirmo» / «Reprogramar».
- `otp_paciente`: «Su código para gestionar sus turnos es {{codigo}}. Vence en 10 minutos. Si no lo pidió, ignore este mensaje.»
- Chatbot: saludo y pedido de documento; lista numerada de profesionales; días próximos; huecos del día; resumen y confirmación; despedida con fecha/hora/profesional; aviso de hueco ocupado con oferta actualizada; aviso de tope sin detalle. Tono de usted, español claro, sin datos clínicos en ningún mensaje.

### Estado del contrato `docs/openapi/v1.yaml` al 2026-12-24

El contrato publicado ya refleja la Oleada 1 implementada: las rutas públicas `/v1/publico/{tenantSlug}/turnos/profesionales`, `/disponibilidad` y reserva reemplazaron a las rutas legacy `/v1/turnos*` públicas; existen la agenda autenticada, acciones de turno, horarios, bloqueos, notificaciones, portal del paciente, SSE, enlaces firmados, webhook de WhatsApp y Google Calendar, con sus schemas, errores e `operationId` documentados. Desde las extensiones del 2026-12-23 también están publicados `GET /v1/pacientes` (`listMisPacientes`) y `POST /v1/turnos` (`createTurnoManual`) como operaciones implementadas.

Los cambios de Oleada 2 —tipos de turno, `tipoTurnoId`, validación manual y código de acceso de pacientes— todavía no están implementados ni publicados. Al implementarlos se agregarán al YAML con `x-implementado: false` en el primer PR contractual o junto con la implementación, según el flujo aprobado, y solo pasarán a implementados cuando el runtime los exponga.

## 8. Validaciones y errores

| Campo                | Regla                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| tenantSlug           | slug resuelto en servidor; desconocido 404                                                                                           |
| profesionalId        | uuid, habilitado y con agenda                                                                                                        |
| documentoTipo        | mayúsculas; default DNI                                                                                                              |
| documentoNumero DNI  | exactamente 7 u 8 dígitos tras normalizar                                                                                            |
| nombreCompleto       | 2 a 200 si viene                                                                                                                     |
| telefono             | E.164 si viene                                                                                                                       |
| inicio/fin           | en reserva pública/reprogramación coinciden exactamente con hueco libre; en alta manual solo deben ser futuros, válidos y sin solape |
| desde/hasta          | dentro de ventana de consulta                                                                                                        |
| diaSemana            | entero 1 a 7                                                                                                                         |
| duracionTurnoMinutos | entero 5 a 240                                                                                                                       |
| motivo bloqueo       | máximo 200 caracteres                                                                                                                |
| Idempotency-Key      | UUID requerido en reserva pública; opcional en alta manual (no UUID = ausente)                                                       |

| Código                   | Status | Cuándo                                                           |
| ------------------------ | ------ | ---------------------------------------------------------------- |
| TURNO_SUPERPUESTO        | 409    | solape de turno u ocupación                                      |
| INTERVALO_OCUPADO        | 409    | bloqueo sobre ocupación                                          |
| FUERA_DE_HORARIO         | 422    | intervalo no coincide con hueco libre o reserva fuera de ventana |
| SOLICITUD_INVALIDA       | 400    | consulta de disponibilidad fuera de ventana                      |
| TOPE_DE_TURNOS           | 422    | supera máximo de turnos activos por documento                    |
| TRANSICION_INVALIDA      | 422    | cambio de estado no permitido                                    |
| IDEMPOTENCIA_CONFLICTO   | 409    | clave repetida con cuerpo distinto                               |
| INTEGRACION_YA_CONECTADA | 409    | ya existe una conexión Google Calendar activa                    |
| IDEMPOTENCIA_REQUERIDA   | 428    | falta clave en reserva                                           |
| NO_AUTENTICADO           | 401    | webhook con firma inválida o Bearer ausente                      |
| NO_ENCONTRADO            | 404    | turno/profesional inexistente o ajeno                            |
| DEMASIADAS_SOLICITUDES   | 429    | throttler superado                                               |

## 9. Seguridad y privacidad

Las rutas públicas de disponibilidad y reserva se llaman directo desde el navegador (RN-0.37). El límite por IP usa `req.ip` según `TRUST_PROXY`; `X-Forwarded-For` falsificado no evade el límite (HU-0.14).

| Amenaza                                                 | Mitigación concreta                                                             | Test                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------- |
| Enumeración de DNI                                      | reserva sin indicar existencia ni otros turnos; sin búsqueda pública            | `test/e2e/reserva-privacidad.e2e-spec.ts`      |
| Desvío de recordatorios                                 | reserva no modifica teléfono de paciente existente                              | `test/integration/reservar-turno.spec.ts`      |
| Inundación de agenda                                    | throttler `reserva`, tope por documento e idempotencia; sin CAPTCHA (PA-2.3)    | `test/e2e/reserva-rate-limit.e2e-spec.ts`      |
| Evasión del límite de reserva rotando `X-Forwarded-For` | `TRUST_PROXY` por saltos y clave `req.ip`; headers de IP alternativos ignorados | `test/e2e/ip-cliente.e2e-spec.ts`              |
| IDOR de turnos                                          | Bearer, RLS por profesional y 404 uniforme                                      | `test/rls/turnos.rls-spec.ts`                  |
| Webhook falsificado                                     | firma sobre body crudo y tiempo constante                                       | vectores en `test/unit/whatsapp-firma.spec.ts` |
| Replay del proveedor                                    | `webhook_eventos`                                                               | `test/e2e/whatsapp-webhook.e2e-spec.ts`        |
| Token de acción adivinable/reutilizable                 | 256 bits, hash, un uso, vencimiento                                             | `test/e2e/acciones-turno.e2e-spec.ts`          |
| Datos clínicos en WhatsApp/Calendar                     | plantillas mínimas y evento sin identificación                                  | revisión de contrato y test de payload         |
| Robo de refresh token de Google                         | envelope encryption, KEK fuera de la base, revocación al desconectar            | tests de cifrado del anexo Calendar            |
| CSRF/replay del callback OAuth                          | `state` aleatorio, hash, vencimiento, un solo uso y PKCE S256                   | tests OAuth del anexo Calendar                 |
| Open redirect después del callback                      | redirect final solo a URL configurada del frontend                              | test de callback sin `returnUrl` arbitrario    |
| Ciphertext reubicado en otra conexión o tenant          | AES-GCM con AAD tenant/usuario/conexión/proveedor/tipo                          | test de AAD incorrecto                         |
| Carrera de reservas                                     | exclusión gist                                                                  | `test/e2e/turnos-concurrencia.e2e-spec.ts`     |
| Zona horaria incorrecta                                 | cálculo en base con `AT TIME ZONE` y tests de cambio horario                    | `test/unit/disponibilidad.spec.ts`             |
| Abuso del OTP (enumeración o fuerza bruta)              | respuesta uniforme, hash, 10 minutos, 5 intentos, límite por documento/IP       | `test/e2e/portal-paciente.e2e-spec.ts`         |
| Token de portal usado fuera de su documento             | 404/401 uniforme; el token lleva `(tenant, documento)` y todo filtra por él     | `test/e2e/portal-paciente.e2e-spec.ts`         |
| SSE como canal de datos personales                      | eventos solo `{ profesionalId, fecha }`; test de payload del stream             | `test/e2e/sse-disponibilidad.e2e-spec.ts`      |
| Chatbot revela turnos o abusa del flujo                 | nunca lista turnos existentes; mismas validaciones y tope; conversación expira  | `test/e2e/chatbot.e2e-spec.ts`                 |
| Escritura institucional en agenda                       | policies sin INSERT/UPDATE/DELETE para presidencia/secretaría y 403 en service  | `test/rls/turnos.rls-spec.ts`                  |
| Datos personales en logs                                | DNI y teléfono prohibidos en logs; `instance` sin query                         | `test/unit/logging.interceptor.spec.ts`        |

Marco legal: Ley 25.326 para DNI y teléfono, con finalidad de gestión del turno y recordatorio. Ley 26.529 art. 2: la existencia de un turno con un profesional de salud es información confidencial. WhatsApp y Google actúan como encargados/terceros según contrato; el evento de Calendar lleva solo “Turno” y horario. Textos finales de plantilla: PA-2.6. Las garantías de OAuth, cifrado, revocación y minimización de Calendar son las del [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

## 10. Requisitos no funcionales

| Requisito                            | Objetivo propuesto                                                    |
| ------------------------------------ | --------------------------------------------------------------------- |
| Disponibilidad de consulta de huecos | p95 ≤ 400 ms para 14 días                                             |
| Reserva                              | p95 ≤ 500 ms                                                          |
| Agenda del día                       | p95 ≤ 300 ms                                                          |
| Worker                               | procesa vencidas en ≤ 2 minutos desde `programada_para`               |
| Disponibilidad de reserva            | 99,5 % mensual propuesta                                              |
| Concurrencia                         | N reservas del mismo hueco producen exactamente 1 éxito               |
| Payload                              | disponibilidad de 14 días < 10 kB en condiciones normales             |
| Reflejo en Google Calendar           | p95 < 2 minutos con Google saludable; nunca bloquea la agenda interna |

## 11. Estrategia de tests

- Unit: cálculo de huecos con tablas, transiciones como tabla, normalización de DNI, cálculo de programación por zona horaria, verificación de firmas con vectores de proveedor, backoff, OAuth/PKCE, payload de evento Calendar y cifrado AES-GCM con AAD.
- Integración: `reservar_turno`, exclusión, triggers, worker con `FOR UPDATE SKIP LOCKED` en dos conexiones, callback OAuth mockeado, desconexión con limpieza de secretos y sincronización Calendar crear/actualizar/borrar.
- RLS: profesional A no ve turnos/pacientes ni conexión de B; público solo horarios/ocupaciones; roles del Colegio sin acceso; solo contexto sistema lee secretos/outbox de Calendar y el profesional nunca lee ciphertext.
- E2E: cada HU; concurrencia con N reservas simultáneas.
- Contrato: operations y schemas.
- Seguridad: firma inválida, replay, token vencido/usado/ajeno, respuesta idéntica para DNI nuevo/existente, replay de callback OAuth, open redirect, fuga de secretos en logs/auditoría y ciphertext con AAD incorrecto.
- Propiedades si PA-0.7: huecos dentro de franja, sin solape, alineados a duración, no pasados y no solapados entre sí; reservar un hueco devuelto sin concurrencia nunca da 409; disponibilidad después de reservar pierde exactamente ese hueco; normalización idempotente.

## 12. Dependencias

- Etapa 0 y etapa 1 con profesionales habilitados.
- Frontend `/reservar`, `/panel/agenda`, `/profesional/mi-agenda`.
- Proveedor WhatsApp contratado y plantillas aprobadas.
- Google Cloud proyecto OAuth, Calendar API y gestor de secretos/KMS. El proveedor de KMS es PA-2.10.

Inconsistencias con el frontend (actualizadas el 2026-12-11):

- Tiempo real: resuelto con SSE propio (PA-2.4); el frontend se suscribe al stream y reconsulta.
- Paso “prestación” y disponibilidad por prestación: confirmado que no hay catálogo (PA-2.1); el flujo no tiene paso de prestación.
- Mostrar próximo turno por DNI: sigue rechazado por privacidad en la reserva; el portal del paciente sí lista turnos propios, pero solo tras validar el código OTP (PA-2.5).
- `/v1/disponibilidad` del frontend vs `/v1/publico/{tenantSlug}/turnos/disponibilidad`.
- Tenant por header en frontend vs slug en ruta pública.
- UX no pide teléfono en el formulario de reserva, pero el recordatorio lo necesita: pregunta existente “en qué momento se piden teléfono y foto”. Sin teléfono el turno se crea igual y no hay recordatorios (RN-2.13).
- Cancelación/reprogramación del paciente por web: resuelta, entra al alcance (PA-2.5).

## 13. Riesgos y mitigaciones

| Riesgo                                       | Mitigación                                                            |
| -------------------------------------------- | --------------------------------------------------------------------- |
| Hueco mostrado se reserva antes de confirmar | cliente vuelve a consultar y API responde 409                         |
| Verificación del negocio ante Meta demora    | empezar el trámite temprano; desarrollo con proveedor simulado        |
| Calendar expone datos personales             | evento mínimo, scope acotado y test de payload                        |
| Token de Google robado de la base            | cifrado envelope, KEK fuera de la base y revocación                   |
| Callback OAuth reutilizado o redirigido      | state de un solo uso, PKCE y redirect configurado                     |
| Google no disponible                         | agenda interna opera igual y outbox reintenta                         |
| Zona horaria produce huecos erróneos         | cálculo centralizado con zona del tenant                              |
| Agenda accesible a roles no definidos        | deny by default hasta PA-2.8                                          |
| Chatbot sin textos aprobados                 | borrador en esta spec; el responsable los aprueba antes de producción |

## 14. Preguntas abiertas

PA-2.1 a PA-2.9 están resueltas al 2026-12-11 y aplicadas en la Oleada 1: duración por franja sin catálogo (PA-2.1, luego reemplazada en parte por [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md) para la Oleada 2), recordatorios 24 h/2 h (PA-2.2), tope 2 sin CAPTCHA (PA-2.3), SSE propio (PA-2.4), autogestión completa del paciente (PA-2.5), Meta Cloud API con plantillas redactadas acá y aprobadas antes de producción (PA-2.6), conexión Calendar opcional por profesional (PA-2.7), lectura institucional sin escritura (PA-2.8) y ventana de 15 días sin antelación mínima e invariante de turnos agendados (PA-2.9).

Siguen abiertas: PA-2.10 (KMS/secret manager antes de activar Google Calendar real), PA-2.11 (lista de tipos de turno), PA-2.13 (plazos, consecuencias y ámbito de parametrización de la política de cancelación), PA-2.14 (semántica fina de `modificado`/`vencido`) y PA-2.15 (si secretaría/administración también podrán validar pacientes). PA-2.12 y la duda `nuevo`/`reservado` quedaron cerradas el 2026-12-26; las resoluciones y el detalle vigente están centralizados en [preguntas abiertas](../preguntas-abiertas.md#turnos).

Pendientes que no bloquean el desarrollo ya implementado, pero sí la activación externa o la Oleada 2:

- Aprobación del responsable de los textos guía del chatbot y las plantillas, y aprobación de Meta de las plantillas.
- Proveedor de KMS/secret manager y verificación del negocio ante Meta/Google Cloud.
- Insumo PA-2.11 para tipos de turno; PA-2.12 ya está cerrada y habilita el diseño de validación manual propia.
- Insumos PA-2.13 y PA-2.14 para cerrar política de cancelación/inasistencia y semántica fina de estados antes de codificar esas partes; PA-2.15 solo si se evalúa una validación por secretaría/administración distinta de la validación propia ya decidida.
- Alineación pendiente del estado implementado `nuevo` con el ciclo canónico decidido el 2026-12-26 (sección 17.3).

## 15. Desglose de tareas

| Tarea  | Trabajo                                  | Terminado cuando                                          |
| ------ | ---------------------------------------- | --------------------------------------------------------- |
| T-2.1  | Migración de agenda y tests RLS          | Columnas, tablas y políticas aplican en CI                |
| T-2.2  | Horarios propios                         | PUT/GET pasan y franjas solapadas dan 400                 |
| T-2.3  | Bloqueos                                 | Alta/listado/borrado pasan y bloqueo sobre turno da 409   |
| T-2.4  | Cálculo de disponibilidad                | Tabla de casos de huecos pasa y respeta zona horaria      |
| T-2.5  | Reserva pública e idempotencia           | HU-2.3 a HU-2.5 pasan                                     |
| T-2.6  | Agenda y acciones del profesional        | HU-2.6 y HU-2.8 pasan                                     |
| T-2.7  | Historial por paciente                   | HU-2.9 pasa                                               |
| T-2.8  | Notificaciones y worker                  | HU-2.10 pasa con proveedor mockeado                       |
| T-2.9  | Webhook firmado e idempotente            | HU-2.11 y tests de firma/replay pasan                     |
| T-2.10 | Contrato YAML de turnos                  | `openapi:diff` no muestra diferencias implementadas       |
| T-2.11 | Pruebas de concurrencia                  | N reservas simultáneas producen exactamente un 201        |
| T-2.12 | Google Calendar, diseño e implementación | OAuth, cifrado, outbox y tests del anexo pasan            |
| T-2.13 | SSE de invalidación de disponibilidad    | HU-2.19 pasa; eventos sin datos personales                |
| T-2.14 | Lectura institucional de agendas         | HU-2.18 pasa; escritura institucional da 403              |
| T-2.15 | Prueba móvil con frontend                | Flujo de tres llamadas validado en `/reservar`            |
| T-2.16 | Operación Google/KMS de Calendar         | Bloqueada por PA-2.10 y verificación/configuración Google |
| T-2.17 | Portal del paciente con OTP              | HU-2.15 y HU-2.16 pasan                                   |
| T-2.18 | Enlaces firmados de acciones             | HU-2.17 pasa                                              |
| T-2.19 | Chatbot de WhatsApp                      | HU-2.20 pasa con proveedor simulado                       |
| T-2.20 | Vigencia de franjas e invariante         | HU-2.7 actualizada pasa; turnos nunca se alteran          |

## 16. Actualización 2026-12-14 — reunión del 13/12 con el Colegio

Todo lo de esta sección es especificación para la **próxima iteración** de la etapa: la implementación vigente al 2026-12-24 es la de las secciones 1 a 15 y no se modifica desde esta rama. Donde una sección anterior difiere de esta, manda esta actualización. Fuente: [reunión 2026-12-13](../referencias/reunion-2026-12-13.md), sección «Turnos y notificaciones» y punto 8 de requerimientos.

### 16.1 Tipos y duraciones de turno configurables por profesional

Decisión de arquitectura en [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md). **Reemplaza en parte la resolución de PA-2.1 del 2026-12-11**: queda reemplazada «la duración la define cada franja horaria»; queda vigente «sin catálogo de prestaciones» (el tipo es solo un nombre con una duración, sin precio, arancel ni codificación clínica) y todo el resto de las decisiones del 2026-12-11.

Lo que pidió el Colegio: cada profesional define sus propios tipos de turno, cada uno con nombre y duración en minutos. Ejemplos dados en la reunión: turnos de 15, 30 y 40 minutos (la mayoría de 40); la primera visita más larga porque incluye la historia clínica inicial; controles más cortos; una verruga plantar lleva al menos 15 a 20 minutos; algunas infecciones llevan más de 40 minutos; el tratamiento de una segunda uña alarga el turno. La lista completa de tipos y duraciones la define el Colegio con los profesionales: **PA-2.11** (sección 16.6). El sistema no precarga ningún tipo de negocio.

#### Modelo de datos (migración tenant nueva, sin implementar)

Nueva tabla tenant `tipos_turno`:

| Columna                 | Regla                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`                    | uuid PK, default `gen_random_uuid()`                                                                  |
| `tenant_id`             | uuid NOT NULL, FK a `public.tenants`, CHECK fijo del tenant como toda tabla tenant                    |
| `profesional_id`        | uuid NOT NULL, FK compuesta `(tenant_id, profesional_id)` a `profesionales`                           |
| `nombre`                | text NOT NULL, `CHECK (char_length(nombre) BETWEEN 2 AND 80)`                                         |
| `duracion_minutos`      | smallint NOT NULL, `CHECK (duracion_minutos BETWEEN 5 AND 240)` (mismo rango que la unidad de grilla) |
| `es_primera_visita`     | boolean NOT NULL default false                                                                        |
| `visible_en_reserva`    | boolean NOT NULL default true                                                                         |
| `activo`                | boolean NOT NULL default true                                                                         |
| `orden`                 | smallint NOT NULL default 0 (orden de exhibición dentro del profesional)                              |
| `created_at/updated_at` | timestamps habituales con trigger                                                                     |

Borrado lógico con `app.habilitar_borrado_logico`, RLS con `ENABLE` y `FORCE`, política de aislamiento por tenant, grants explícitos a `app_user` y nada a `anon`/`authenticated`, índice de la FK de profesional. Índices únicos parciales sobre filas vivas (`WHERE eliminado_en IS NULL`):

- Un solo tipo `es_primera_visita` activo por profesional: `UNIQUE (tenant_id, profesional_id) WHERE es_primera_visita AND activo AND eliminado_en IS NULL`.
- Nombre no repetido por profesional entre tipos vivos: `UNIQUE (tenant_id, profesional_id, lower(nombre)) WHERE eliminado_en IS NULL`.

Política de lectura como la de `horarios`: SELECT abierto dentro del tenant (el nombre y la duración de un tipo no son datos personales y la reserva pública los necesita). Escritura restrictiva: solo el profesional propio (`app.current_profesional_id()`) y sistema. Presidencia y secretaría no escriben tipos, igual que no escriben agenda (RN-2.27).

Cambios en tablas existentes:

- `turnos.tipo_turno_id uuid` nullable, con FK compuesta `(tenant_id, tipo_turno_id)` a `tipos_turno` e índice. Nullable porque conviven los turnos históricos anteriores a la iteración (ver «Transición de lo ya implementado» más abajo).
- `turnos.es_primera_visita boolean` nullable: copia de la marca del tipo **al momento de la reserva** (snapshot), para que una edición posterior del tipo no reinterprete turnos históricos. Es el dato que la etapa 4 consume para generar la historia clínica en la primera visita.
- `horarios` no cambia físicamente. La columna `duracion_turno_minutos` pasa a interpretarse como **unidad de grilla** de la franja (ver «Cálculo de disponibilidad con duraciones heterogéneas»).

#### Cálculo de disponibilidad con duraciones heterogéneas

Mecánica implementada hoy: `disponibilidad()` parte cada franja vigente en huecos de tamaño fijo `duracion_turno_minutos` con `generate_series`, anclados al inicio de la franja; la reserva exige un intervalo exactamente igual a uno de esos huecos (RN-2.3); la garantía final anti-solape es la exclusión `gist` de `ocupaciones_agenda` sobre intervalos exactos `[inicio, fin)` (RN-2.4, ADR 0006).

Decisión de diseño adoptada (justificación y alternativas descartadas en ADR 0026): **anclaje a la grilla de la franja + duración libre del tipo, con el intervalo exacto en la ocupación**.

- La grilla de la franja (`horarios.duracion_turno_minutos`, renombrada conceptualmente a «unidad de grilla», sin cambio de columna) cuantifica los **horarios de inicio posibles**: `hora_inicio + n × unidad`, con `n = 0, 1, 2…`. Es la misma serie de inicios que genera la implementación actual.
- Para un tipo de duración `d`, un inicio `p` es hueco ofrecible si el intervalo completo `[p, p + d)` entra dentro de la franja (`p + d <= hora_fin`) y no solapa ninguna ocupación. El filtro de solapes es el mismo `NOT EXISTS` de hoy sobre `ocupaciones_agenda`.
- La duración del tipo **no tiene que ser múltiplo** de la unidad de grilla. Cuando lo es, el turno cubre exactamente N posiciones contiguas de la grilla; cuando no lo es, el turno ocupa su intervalo exacto y puede quedar un fragmento de minutos no aprovechable hasta la próxima posición anclada. Ese desperdicio acotado se acepta como costo de no exigir divisibilidad, y se mitiga recomendando al profesional unidades de grilla que dividan sus duraciones habituales (el CRUD puede advertirlo sin bloquear).
- La ocupación sigue siendo **una sola fila** en `ocupaciones_agenda` con el intervalo exacto del turno: los triggers no cambian y la invariante de exclusión de solapes queda intacta, porque la exclusión opera sobre intervalos continuos arbitrarios y nunca dependió de la alineación a la grilla.
- Compatibilidad hacia atrás del cálculo: cuando `duracion_minutos` del tipo es igual a la unidad de grilla de la franja, la serie de huecos resultante es **idéntica** a la de la implementación actual. Un profesional que migra con un solo tipo por franja no ve cambio alguno en su disponibilidad.
- La disponibilidad se calcula **por tipo**: `GET …/turnos/disponibilidad` exige `tipoTurnoId` además de `profesionalId`, `desde` y `hasta`. El formato de respuesta no cambia (`huecos` con `inicio`/`fin` ISO). Impacto en payload: las posiciones de inicio se multiplican cuando la unidad de grilla es chica; el presupuesto de 10 kB de HU-2.14 se mantiene en condiciones normales con unidades de grilla de 10 minutos o más y queda registrado para revisar si un profesional configura unidades muy finas.
- SSE de invalidación (RN-2.30) no cambia: el evento sigue siendo `{ profesionalId, fecha }` y el cliente reconsulta con el tipo elegido.

#### Reglas de negocio nuevas y actualizadas

- RN-2.33 Los tipos de turno son propios de cada profesional. Los crea, edita, desactiva y borra (lógico) solo él con el permiso `tipo_turno.configurar` en alcance Propio. Validaciones: nombre de 2 a 80 caracteres, duración entre 5 y 240 minutos, un solo tipo de primera visita activo, nombre no repetido entre sus tipos vivos (insensible a mayúsculas). `orden` ordena la exhibición; `activo = false` o `visible_en_reserva = false` quita el tipo de la reserva pública sin borrarlo.

**Cotejo de permisos 2026-12-24.** `tipo_turno.configurar` no existe todavía en `src/modules/permisos/matriz.ts` porque la Oleada 2 no está implementada. Al implementarla debe agregarse como etapa 2 con `profesional: propio` y denegado para el resto, junto con su migración de sincronización y la regeneración de la matriz de permisos.

- RN-2.34 Queda derogada la parte de RN-2.1 que parte la franja en turnos de `duracion_turno_minutos` como tamaño del turno. El resto de RN-2.1 sigue: libre se calcula, no se persiste; franjas vigentes en la zona del tenant, menos ocupaciones solapadas, menos el pasado.
- RN-2.35 La reserva exige `tipoTurnoId` de un tipo activo y visible del mismo profesional. El intervalo tiene que cumplir: `inicio` anclado a la grilla de una franja vigente del día, `fin = inicio + duración del tipo`, completo dentro de la franja y dentro de la ventana de 15 días. Si no cumple: `422 FUERA_DE_HORARIO`. Si el tipo no existe, está inactivo, no es visible en reserva o es de otro profesional: `422 TIPO_DE_TURNO_INVALIDO` (error nuevo). La garantía final sigue siendo la exclusión gist (RN-2.4 sin cambio). Esto reemplaza la regla de «intervalo exactamente igual a un hueco calculado» de RN-2.3; el resto de RN-2.3 sigue.
- RN-2.36 La invariante de RN-2.11 se extiende a los tipos: desactivar, borrar o editar un tipo —incluida su duración— y cambiar la unidad de grilla de una franja nunca cancelan, mueven ni invalidan turnos ya agendados. El turno conserva su `inicio`/`fin` exactos, su referencia al tipo y su marca de primera visita copiada al reservar. Como el borrado es lógico, la referencia nunca queda colgada.
- RN-2.37 En la reserva pública el paciente elige el tipo de turno entre los visibles del profesional, como paso anterior a la disponibilidad. Decisión documentada: los casos de la reunión que distingue el paciente (primera visita, control, consulta general) son autoidentificables, y mantener la elección en el paciente preserva el flujo corto sin intervención del profesional. El profesional conserva el control: puede cambiar el tipo de cualquier turno propio y puede mantener tipos solo internos con `visible_en_reserva = false` (por ejemplo una infección de más de 40 minutos, que es criterio clínico y no autodiagnóstico). Si PA-2.11 trae una lista que contradice este circuito, se revisa.
- RN-2.38 Cambiar el tipo de un turno existente es una reprogramación si la duración cambia: el profesional elige un hueco que contenga el intervalo nuevo y valen las mismas validaciones de RN-2.10. Si la duración es la misma y se mantiene el intervalo, es solo reclasificación y no mueve el horario. `ReprogramacionTurno` acepta `tipoTurnoId` opcional en todos los circuitos (profesional, portal del paciente, enlace firmado); la marca `es_primera_visita` del turno se recalcula con el tipo nuevo.
- RN-2.39 La marca de primera visita es declarativa: el sistema no exige que el paciente carezca de turnos o historia previos para reservarla (el paciente puede ser nuevo en el sistema pero no del consultorio, y viceversa). El profesional puede corregirla reclasificando el turno. La etapa 4 define cómo se genera la historia clínica en la primera visita; esta etapa solo conserva la marca en el turno.
- RN-2.40 El chatbot de WhatsApp agrega el paso de elección de tipo después de elegir profesional: lista numerada de los tipos visibles y activos con su duración. El resto del flujo no cambia; los textos quedan dentro del mismo borrador pendiente de aprobación del responsable.

#### Endpoints y DTOs de la iteración

Acceso profesional propio, permiso `tipo_turno.configurar` (Propio), throttler `global`:

| Método | Ruta                                   | Acceso             | operationId       |
| ------ | -------------------------------------- | ------------------ | ----------------- |
| GET    | `/v1/agenda/tipos-turno`               | profesional propio | `listTiposTurno`  |
| POST   | `/v1/agenda/tipos-turno`               | profesional propio | `createTipoTurno` |
| PUT    | `/v1/agenda/tipos-turno/{tipoTurnoId}` | profesional propio | `updateTipoTurno` |
| DELETE | `/v1/agenda/tipos-turno/{tipoTurnoId}` | profesional propio | `deleteTipoTurno` |

- `GET` lista los tipos propios ordenados por `orden` y nombre, incluidos inactivos y no visibles (query opcional `incluirInactivos`, default true); nunca eliminados.
- `POST` crea; 422 con nombre repetido o segunda primera visita activa.
- `PUT` edición total del tipo: nombre, duración, `esPrimeraVisita`, `visibleEnReserva`, `activo`, `orden`. Editar la duración no toca turnos existentes (RN-2.36).
- `DELETE` es borrado lógico con motivo opcional; 204 idempotente. Los turnos existentes conservan la referencia (RN-2.36).

Cambios en endpoints existentes:

- `GET /v1/publico/{tenantSlug}/turnos/profesionales`: `ProfesionalAgenda` suma `tiposTurno`, array de `{ id, nombre, duracionMinutos, esPrimeraVisita }` ordenado por `orden`, solo tipos activos y visibles. Así el flujo móvil sigue siendo corto: profesional (con tipos) → disponibilidad → reserva, sin una llamada extra, y aprovecha la caché de 300 s del servidor de Next. Un profesional sin tipos visibles activos aparece con el array vacío (ver «Transición de lo ya implementado»).
- `GET …/turnos/disponibilidad`: suma query `tipoTurnoId` requerido; 400 si falta, `422 TIPO_DE_TURNO_INVALIDO` si no es reservable para ese profesional. El resto de la ficha no cambia.
- `POST …/turnos` (reserva pública): `Reserva` suma `tipoTurnoId` requerido.
- `POST /v1/turnos/{turnoId}/reprogramar`, `POST …/turnos/mios/{turnoId}/reprogramar` y `POST …/turnos/acciones/{token}`: body admite `tipoTurnoId` opcional (RN-2.38).
- `TurnoAgenda` y `TurnoPaciente` suman `tipoTurno: { id, nombre, duracionMinutos } | null` y `esPrimeraVisita: boolean | null`. Nulo en turnos históricos sin tipo.

DTOs nuevos:

`TipoTurno`: `id` uuid, `nombre` string, `duracionMinutos` int, `esPrimeraVisita` boolean, `visibleEnReserva` boolean, `activo` boolean, `orden` int.

`TipoTurnoAlta`/`TipoTurnoEdicion`: `nombre` 2 a 80 requerido, `duracionMinutos` int 5 a 240 requerido, `esPrimeraVisita` boolean opcional default false, `visibleEnReserva` boolean opcional default true, `activo` boolean opcional default true, `orden` int opcional default 0.

Errores nuevos: `TIPO_DE_TURNO_INVALIDO` (422) cuando el tipo no existe, está inactivo, no es visible en reserva o pertenece a otro profesional; `TIPO_DE_TURNO_DUPLICADO` (422) para nombre repetido o segunda marca de primera visita activa al crear o editar.

#### Historias de usuario de la iteración

##### HU-2.21 — Tipos propios del profesional

**Dado** el profesional autenticado sin tipos.  
**Cuando** envía `POST /v1/agenda/tipos-turno` con `{"nombre":"Consulta","duracionMinutos":40}` y después otro con `{"nombre":"Control","duracionMinutos":20,"orden":1}`.  
**Entonces** ambas respuestas son `201 TipoTurno` y `GET /v1/agenda/tipos-turno` los lista en orden.  
**Y cuando** envía un segundo tipo con `nombre: "consulta"` en otra capitalización, **entonces** recibe `422 TIPO_DE_TURNO_DUPLICADO`.  
**Y cuando** marca dos tipos activos como primera visita, **entonces** el segundo recibe `422 TIPO_DE_TURNO_DUPLICADO`.  
**Y cuando** `secretaria` envía el `POST`, **entonces** recibe `403`.

##### HU-2.22 — Disponibilidad por tipo con duraciones heterogéneas

**Dado** una franja de lunes de 09:00 a 12:00 con unidad de grilla 20 y los tipos «Consulta» de 40 minutos y «Control» de 20 minutos, sin ocupaciones.  
**Cuando** el público envía `GET …/turnos/disponibilidad?profesionalId=<uuid>&tipoTurnoId=<consulta>&desde=<lunes>&hasta=<lunes>`.  
**Entonces** los huecos ofrecidos empiezan 09:00, 09:20, 09:40, … y duran 40 minutos cada uno, y ninguno termina después de las 12:00.  
**Y cuando** consulta con el tipo «Control», **entonces** los inicios son los mismos de la grilla y la duración es 20 minutos.  
**Y cuando** un turno de 40 minutos ocupa 09:00–09:40, **entonces** en la disponibilidad de «Control» no aparecen los inicios 09:00 ni 09:20 pero sí el 09:40.

##### HU-2.23 — Reserva con tipo

**Dado** el escenario anterior con el hueco 09:40–10:20 libre para «Consulta».  
**Cuando** el público reserva con `tipoTurnoId` de «Consulta», `inicio` 09:40 y `fin` 10:20.  
**Entonces** recibe `201` y el turno guarda el tipo y `esPrimeraVisita` según la marca del tipo.  
**Y cuando** envía `fin` 10:00 (no coincide con la duración del tipo), **entonces** recibe `422 FUERA_DE_HORARIO`.  
**Y cuando** envía un `tipoTurnoId` de otro profesional o inactivo, **entonces** recibe `422 TIPO_DE_TURNO_INVALIDO`.  
**Y cuando** dos clientes reservan a la vez inicios solapados aunque sean de tipos distintos, **entonces** exactamente uno recibe `201` y el otro `409 TURNO_SUPERPUESTO`.

##### HU-2.24 — Los cambios de configuración no tocan turnos agendados

**Dado** un turno reservado con el tipo «Control» de 20 minutos.  
**Cuando** el profesional edita la duración del tipo a 30 minutos, lo desactiva o lo borra.  
**Entonces** el turno sigue con su `inicio`/`fin` original, su estado no cambia y la agenda lo muestra igual, con el nombre actual del tipo o la marca «fuera de horario actual» si corresponde por RN-2.11.

##### HU-2.25 — Reprogramación con cambio de tipo

**Dado** un turno propio con tipo «Control».  
**Cuando** el profesional reprograma cambiando al tipo «Consulta» de 40 minutos hacia un hueco donde no entran los 40 minutos completos dentro de la franja.  
**Entonces** recibe `422 FUERA_DE_HORARIO`; con un hueco donde entra, recibe `200` y el turno queda con el tipo y la duración nuevos.  
**Y cuando** reprograma al mismo intervalo solo cambiando el tipo por otro de igual duración, **entonces** recibe `200` sin mover el horario.

#### Transición de lo ya implementado (nota, sin implementar)

La Oleada 1 está implementada con duración por franja y ya desplegada en producción. La migración de la Oleada 2 debe diseñarse como una migración productiva normal: preservar turnos, agendas, pacientes, configuración e integraciones existentes, sin asumir que las tablas están vacías ni que solo contienen seed ficticio:

1. Se crean `tipos_turno`, `turnos.tipo_turno_id` y `turnos.es_primera_visita` en una migración tenant nueva. Nunca se edita la migración aplicada.
2. Backfill: por cada profesional con franjas se crea un tipo «Consulta» por cada duración distinta presente en sus franjas (nombre genérico editable, visible y activo), y cada turno existente cuyo `(fin - inicio)` coincida en minutos con una de esas duraciones queda referenciado al tipo correspondiente. Los turnos que no coinciden quedan con tipo nulo: se muestran igual en la agenda y no bloquean nada.
3. `horarios.duracion_turno_minutos` no se migra ni se renombra: pasa a operar como unidad de grilla con el mismo valor, así la disponibilidad de un profesional migrado queda idéntica a la de antes (la duración del tipo backfill es la misma de la grilla).
4. Los endpoints públicos pasan a exigir `tipoTurnoId` en el mismo despliegue del backend; el frontend se actualiza en la misma iteración (el contrato se versiona en `docs/openapi/v1.yaml` cuando se implemente). Como ya existe producción, la coordinación de despliegue y la ventana de compatibilidad —si la hubiera— se decide al implementar la Oleada 2, no se presume inexistente por diseño.
5. Un profesional sin tipos activos y visibles figura con `tiposTurno` vacío y la reserva pública no le ofrece huecos hasta que configure al menos uno. Tras el backfill esto solo ocurre en profesionales nuevos sin franjas o sin tipos: el alta de agenda del frontend los guía a crear sus tipos.

### 16.2 Recordatorios de WhatsApp: confirmación y contexto de uso

La reunión **confirmó** los recordatorios ya especificados el 2026-12-11: WhatsApp un día antes (24 h) y dos horas antes del turno, con botón para confirmar asistencia (Confirmo/Reprogramar). No hay cambio: RN-2.13, RN-2.14, RN-2.15 y HU-2.10/HU-2.11 quedan como están.

Dato de contexto de uso registrado en la reunión: la anticipación habitual de reserva es de **una semana** y las agendas se llenan a unos **cinco días**. No contradice la ventana máxima de 15 días de RN-2.2 y PA-2.9: la ventana es un máximo y el uso habitual queda dentro, así que no cambia. Se registra como insumo para los recordatorios y para futuras métricas de ocupación.

### 16.3 Validación de pacientes y código de acceso único

Punto 8 de la reunión: los pacientes son «validados por el sistema» y reciben «un código de acceso único». Esta sección especifica la mecánica técnica, corregida por la decisión organizativa del 2026-12-26: **cada profesional valida manualmente a sus propios pacientes cuando el paciente ya sacó turno usando WhatsApp** (PA-2.12 cerrada; ver sección 17.1). El OTP sigue verificando la posesión del canal de contacto para el portal, pero no reemplaza la validación organizativa ni emite por sí solo el código. Cotejo 2026-12-26: `paciente.validar` **no existe todavía** en la matriz implementada. Al implementar la Oleada 2 debe incorporarse ese permiso conceptual ya especificado con `profesional` en alcance propio y el resto de los roles denegados/`a_definir` salvo una decisión expansiva futura; mientras tanto, cualquier circuito manual sigue denegado porque no hay permiso ni endpoint.

#### Mecánica técnica especificada

- **Verificación técnica del canal por OTP**: la primera verificación OTP exitosa del portal del paciente (PA-2.5, RN-2.28, ya implementada) prueba la posesión del WhatsApp registrado en los turnos de ese documento y habilita el ingreso al portal. Desde el cierre de PA-2.12 no se la trata como validación organizativa completa ni como emisión automática del código.
- **Validación manual decidida**: cuando el profesional que atiende un turno valida a su paciente, el sistema registra `validado_en` = instante de la acción, `validado_medio` = `manual` y `validado_por` = usuario profesional actor. El caso de uso concreto decidido es el paciente que ya reservó por WhatsApp; la pantalla/endpoint exactos son pendientes de implementación.
- **Código de acceso único**: al validarse manualmente, el paciente recibe un código de acceso opaco, único por tenant, que identifica su cuenta de paciente para la autogestión. Se integra al portal OTP existente **sin duplicar mecanismos**: no hay un segundo login ni una credencial persistente que autentique por sí sola. El código es el identificador de entrada del circuito: el paciente puede iniciar el portal ingresando su código de acceso en lugar del DNI, y la verificación sigue siendo el OTP de WhatsApp de un solo uso con el token de portal de 30 minutos, exactamente como hoy.
- **El código nunca es el DNI** ni se deriva de él. Se genera aleatorio al validar: 10 caracteres sobre un alfabeto de 32 sin caracteres ambiguos (`A–Z` sin `I/L/O` y `2–9`, ejemplo ficticio de formato `KX7TF4PQ2M`), unos 50 bits de entropía de un generador criptográfico. No es secuencial ni enumerable.
- **El código por sí solo no autentica ni revela nada**: igual que el DNI hoy, solo inicia el pedido de OTP, con respuesta uniforme que no revela existencia. Quien ingrese un código inexistente recibe exactamente la misma respuesta y el mismo tiempo que con uno existente. La prueba de identidad sigue siendo la posesión del WhatsApp.
- **Rotación**: el paciente puede rotar su código desde el portal autenticado; el sistema emite uno nuevo, invalida el anterior en el mismo instante y muestra el nuevo una vez. También puede rotarlo o revocarlo el profesional propio con `paciente.validar` cuando la iteración se implemente. La revocación deja al paciente sin código hasta una nueva validación, sin tocar sus turnos.
- **Rate limit**: el pedido de OTP por código se cuenta dentro del mismo límite del endpoint por documento y por IP (RN-2.28); la clave de conteo es el documento o el código presentado, lo que venga, para que el código no abra una vía de fuerza bruta paralela. Los intentos de sesión OTP siguen limitados a 5 por código de un solo uso.
- **Auditoría de validaciones**: quedan auditadas la validación manual cuando se implemente, las rotaciones (propias e institucionales) y las revocaciones, con actor, resultado e IP. La verificación OTP se audita como acceso/OTP del portal, no como validación organizativa. El diff nunca contiene el valor del código ni del documento: lista blanca de campos (`validado`, `codigo_rotado`, `codigo_revocado`), como en el resto de la auditoría.
- Los efectos organizativos de ser «validado» más allá de recibir el código no se agregan por inferencia: esta iteración no restringe la reserva pública y cualquier efecto futuro requiere una decisión separada.

#### Modelo de datos (misma migración de la iteración)

En `pacientes`:

| Columna                    | Regla                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `validado_en`              | timestamptz nullable                                                                                                                                          |
| `validado_medio`           | text nullable; en el objetivo cerrado se usa `manual` para la validación organizativa. Otro medio futuro exige decisión y migración                           |
| `validado_por`             | uuid nullable, FK a `public.usuarios (id)`; en la validación manual guarda el usuario profesional actor. Nullable solo para compatibilidad con medios futuros |
| `codigo_acceso`            | text nullable, `CHECK (codigo_acceso ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$')`, `UNIQUE (tenant_id, codigo_acceso)`                                       |
| `codigo_acceso_emitido_en` | timestamptz nullable                                                                                                                                          |

La unicidad sobre nullable admite cualquier cantidad de pacientes sin código. El código se guarda en la fila del paciente dentro del schema tenant, protegido por la misma RLS: no aparece en ninguna respuesta de API salvo al propio paciente autenticado en su portal. No se indexa para búsqueda libre: la resolución es por coincidencia exacta dentro del tenant. `otp_paciente` no cambia: el pedido por código se resuelve al documento del paciente dentro del service y sigue el mismo circuito ya implementado.

#### Endpoints y DTOs de validación y código

| Método | Ruta                                                       | Acceso                                                   | operationId                        |
| ------ | ---------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| POST   | `/v1/publico/{tenantSlug}/turnos/paciente/otp`             | público (cambiado)                                       | `solicitarOtpPaciente`             |
| GET    | `/v1/publico/{tenantSlug}/turnos/mios/perfil`              | portal paciente                                          | `getPerfilPacientePortal`          |
| POST   | `/v1/publico/{tenantSlug}/turnos/mios/codigo-acceso/rotar` | portal paciente                                          | `rotarCodigoAccesoPaciente`        |
| POST   | `/v1/pacientes/{pacienteId}/validar`                       | `paciente.validar` — profesional propio, sin implementar | `validarPaciente`                  |
| POST   | `/v1/pacientes/{pacienteId}/codigo-acceso/rotar`           | `paciente.validar` — profesional propio, sin implementar | `rotarCodigoAccesoPacienteInterno` |
| POST   | `/v1/pacientes/{pacienteId}/codigo-acceso/revocar`         | `paciente.validar` — profesional propio, sin implementar | `revocarCodigoAccesoPaciente`      |

- `POST …/paciente/otp`: el body admite `{ documentoTipo?, documentoNumero }` (como hoy) **o** `{ codigoAcceso }`; exactamente una de las dos formas. Respuesta `202` uniforme en ambos casos, sin revelar existencia del documento ni del código.
- `GET …/turnos/mios/perfil`: Bearer de portal; `200 PerfilPacientePortal` con `{ validado: boolean, validadoEn: date-time | null, codigoAcceso: string | null }`. Es la única vía por la que el paciente vuelve a ver su código.
- `POST …/turnos/mios/codigo-acceso/rotar`: Bearer de portal; `200 { codigoAcceso }` con el código nuevo, mostrado una sola vez en la respuesta; el anterior queda invalidado en la misma transacción. Requiere paciente validado: si no tiene código, `422 TRANSICION_INVALIDA`.
- Las tres rutas internas documentan el circuito manual objetivo. Mientras la Oleada 2 no se implemente no existen en el runtime y cualquier uso queda denegado porque `paciente.validar` no está incorporado a la matriz. La decisión cerrada habilita conceptualmente al profesional sobre sus propios pacientes; secretaría y administración no quedan habilitadas por defecto.

#### Historias de usuario de validación

##### HU-2.26 — Validación manual y emisión del código

**Dado** un paciente que ya reservó un turno por WhatsApp, con teléfono registrado y nunca validado.  
**Cuando** el profesional que atiende ese turno envía la acción interna de validación de ese paciente.  
**Entonces** el paciente queda `validado_en` con medio `manual` y `validado_por` del usuario profesional actor, se genera su código de acceso único y la auditoría registra la validación sin el valor del código ni del documento.  
**Y cuando** entra a `GET …/turnos/mios/perfil` con su token de portal, **entonces** ve `validado: true` y su código.  
**Y cuando** completa el OTP del portal sin esa validación manual, **entonces** accede al portal pero el OTP por sí solo no lo marca como validado ni genera/regenera el código.  
**Y cuando** otro profesional que no comparte agenda con ese paciente intenta validarlo, **entonces** recibe `403` o `404` uniforme según el diseño de minimización que se implemente.

##### HU-2.27 — Ingreso al portal con código de acceso

**Dado** una paciente validada con código, y un código inexistente inventado.  
**Cuando** envía `POST …/turnos/paciente/otp` con `{ "codigoAcceso": "<el suyo>" }` y, en paralelo, alguien lo envía con el código inventado.  
**Entonces** ambas respuestas son `202` idénticas y solo el primer caso dispara el WhatsApp al teléfono registrado.  
**Y cuando** completa la sesión con el OTP correcto, **entonces** recibe el token de portal de 30 minutos igual que con DNI.  
**Y cuando** supera el límite de pedidos por IP o por clave, **entonces** recibe `429` igual que en el circuito por documento.

##### HU-2.28 — Rotación del código por el paciente

**Dado** un paciente validado con token de portal vigente.  
**Cuando** envía `POST …/turnos/mios/codigo-acceso/rotar`.  
**Entonces** recibe `200` con el código nuevo, el código viejo ya no inicia pedidos de OTP (respuesta uniforme de inexistente) y la rotación queda auditada.  
**Y cuando** el token de portal venció, **entonces** recibe `401` y el código no cambia.

#### Seguridad y privacidad de la iteración (se suman a la tabla de la sección 9)

| Amenaza                                                     | Mitigación concreta                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Enumeración de códigos de acceso                            | respuesta `202` uniforme, entropía de ~50 bits, rate limit compartido con el circuito por documento     |
| El código se convierte en credencial persistente de acceso  | decisión documentada: el código solo inicia el circuito; la autenticación siempre es OTP de un solo uso |
| Reutilización de un código rotado                           | invalidación inmediata en la misma transacción de rotación; sin período de gracia                       |
| Exposición del código en respuestas, logs o auditoría       | solo se devuelve al propio paciente en su portal o una vez al rotar; diff de auditoría por lista blanca |
| Escritura de tipos de turno por otros roles o profesionales | RLS restrictiva por profesional propio y 403 en service, como el resto de la agenda                     |
| Reserva de un tipo ajeno, inactivo o interno                | `422 TIPO_DE_TURNO_INVALIDO` uniforme y validación en la misma transacción de la reserva                |
| Cambios de configuración que alteren turnos agendados       | invariante RN-2.36 testeada: edición, desactivación y borrado de tipos no tocan turnos                  |

#### Contrato, tests y desglose de la iteración

Contrato `docs/openapi/v1.yaml` (cuando se implemente): agregar operations `listTiposTurno`, `createTipoTurno`, `updateTipoTurno`, `deleteTipoTurno`, `getPerfilPacientePortal`, `rotarCodigoAccesoPaciente` y los schemas `TipoTurno`, `TipoTurnoAlta`, `TipoTurnoEdicion`, `PerfilPacientePortal`; modificar `ProfesionalAgenda` (suma `tiposTurno`), `Reserva` (suma `tipoTurnoId` requerido), `ReprogramacionTurno` (suma `tipoTurnoId` opcional), `TurnoAgenda` y `TurnoPaciente` (suman `tipoTurno` y `esPrimeraVisita`); parámetro `tipoTurnoId` requerido en `getDisponibilidadPublica`; body de `solicitarOtpPaciente` con la alternativa `codigoAcceso`. Las rutas internas de validación quedan documentadas como objetivo pendiente de implementación, con acceso conceptual del profesional propio.

Tests: cálculo de disponibilidad por tipo con duraciones heterogéneas y tabla de casos de anclaje (dentro/fuera de franja, solapes parciales, unidades no múltiplas); reserva con tipo en cada circuito (web, chatbot, portal, reprogramación); concurrencia con tipos distintos sobre inicios solapados (exactamente un `201`); invariante de configuración (HU-2.24); RLS de `tipos_turno`; verificación OTP sin validación organizativa automática; validación manual con actor profesional propio; uniformidad de respuesta por código inexistente; rotación con invalidación inmediata; rate limit compartido; auditoría sin valores de código ni documento.

| Tarea  | Trabajo                                                               | Terminado cuando                                                           |
| ------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| T-2.21 | Migración `tipos_turno`, columnas de turno y validación, con backfill | Columnas, políticas e invariantes aplican en CI con seed migrado           |
| T-2.22 | CRUD de tipos propios                                                 | HU-2.21 pasa; 403 para otros roles                                         |
| T-2.23 | Disponibilidad y reserva por tipo                                     | HU-2.22 y HU-2.23 pasan, incluso concurrencia mixta                        |
| T-2.24 | Invariante de configuración de tipos                                  | HU-2.24 pasa                                                               |
| T-2.25 | Reprogramación con cambio de tipo                                     | HU-2.25 pasa en los tres circuitos                                         |
| T-2.26 | Validación manual y código de acceso                                  | HU-2.26 y HU-2.27 pasan                                                    |
| T-2.27 | Rotación del código en el portal                                      | HU-2.28 pasa                                                               |
| T-2.28 | Paso de tipo en el chatbot                                            | Flujo guiado ofrece tipos y reserva con el elegido, con proveedor simulado |
| T-2.29 | Contrato YAML de la iteración                                         | `openapi:diff` sin diferencias contra lo implementado                      |

### 16.4 Alcance de la iteración respecto de la sección 2

Se suma al «Dentro»: tipos de turno propios del profesional y su CRUD, elección de tipo en la reserva pública, validación de pacientes con código de acceso único. Siguen «Fuera»: catálogo de prestaciones (confirmado por ADR 0026), cuentas permanentes de paciente con contraseña (el código no es una contraseña ni crea una cuenta: el portal sigue siendo por OTP) y la implementación de la validación manual de pacientes hasta que se pida la Oleada 2.

### 16.5 Dependencias y riesgos de la iteración

- Depende de la implementación vigente de la etapa 2 y de la etapa 4 solo para el consumo futuro de la marca de primera visita (la etapa 4 especifica cómo se genera la historia en la primera visita; esta iteración no lo implementa).
- Riesgo de fragmentación de grilla: mitigado por la recomendación de unidades que dividan las duraciones habituales y por la advertencia no bloqueante del CRUD.
- Riesgo de payload de disponibilidad con unidades de grilla muy finas: registrado en «Cálculo de disponibilidad con duraciones heterogéneas»; se revisa con datos de uso reales antes de producción.
- Riesgo de confusión del paciente al elegir tipo: mitigado con nombres claros configurados por el propio profesional y con la corrección por reclasificación (RN-2.38).

### 16.6 Preguntas y trazabilidad de la iteración

- **PA-2.11** Lista completa de tipos de turno y duraciones. La define el Colegio con los profesionales; es insumo de configuración de cada profesional, no del sistema. Incluye revisar el circuito de elección por el paciente (RN-2.37) si la lista trae tipos que el paciente no puede autoidentificar.
- **PA-2.12** quedó cerrada el 2026-12-26: valida manualmente cada profesional a sus propios pacientes cuando el paciente ya sacó turno usando WhatsApp. El OTP verifica el canal/contacto y habilita el portal, pero no reemplaza la validación organizativa. `paciente.validar` es un permiso conceptual que todavía no existe en la matriz implementada; al incorporarse debe quedar `profesional: propio` y el resto denegado/`a_definir` salvo decisión expansiva futura. La implementación de permisos, endpoints y pantallas queda pendiente.

## 17. Actualización 2026-12-26 — decisiones de validación, migración, estados y cancelación

Las decisiones de esta sección vienen del responsable y mandan sobre las secciones anteriores cuando difieren. **No describen el runtime ya desplegado.** Al 2026-12-26 la implementación y `docs/openapi/v1.yaml` siguen usando `nuevo`, `reservado`, `confirmado` y `cancelado`; la reserva inserta `nuevo`, reprogramar vuelve a `nuevo`, no existen `realizado`, `vencido` ni `modificado`, no hay ventana parametrizable de cancelación y las rutas de validación manual no existen. Toda esta sección es objetivo documental para la PR de implementación correspondiente; no se edita el contrato implementado en esta actualización.

### 17.1 Validación manual de pacientes (PA-2.12 cerrada)

Decisión del responsable, 2026-12-26: **los pacientes los valida manualmente cada profesional cuando el paciente ya sacó turno usando WhatsApp**.

Flujo decidido:

1. el paciente reserva un turno por WhatsApp/chatbot;
2. el turno queda asignado a un profesional;
3. el profesional que atiende ese turno revisa al paciente dentro de su propia relación de agenda;
4. la validación queda registrada con actor, fecha/hora y auditoría, y recién entonces se emite o se conserva el código de acceso único previsto para el portal.

Consecuencias de diseño:

- El OTP de WhatsApp sigue siendo la prueba técnica de posesión del canal/contacto y la puerta del portal de autogestión. No reemplaza la validación organizativa manual ni emite por sí solo el código de acceso.
- `paciente.validar` ya existe como permiso conceptual de esta especificación, pero **no existe en la matriz implementada**. No se inventa otro permiso: al implementar la Oleada 2 se incorpora ese permiso con `profesional` en alcance propio. Secretaría, presidencia, tesorería y administración institucional no quedan habilitadas por esta decisión. Si algún día deben validar, hace falta una decisión expansiva explícita; esa extensión posible queda registrada como PA-2.15. Mientras no exista la implementación, las rutas internas de validación permanecen inexistentes o denegadas.
- La decisión no agrega una restricción nueva a la reserva pública ni otros efectos organizativos no declarados. Cualquier efecto adicional de estar validado —por ejemplo, limitar alguna operación futura— requiere una decisión separada.
- Pantalla, endpoint, alcance exacto de «propio» y experiencia de validación son pendientes de implementación. La interpretación documental mínima de «propio» es que el profesional solo puede validar pacientes con los que ya comparte agenda, coherente con el flujo decidido.

### 17.2 Migración total desde Geblix, sin convivencia objetivo

Decisión del responsable, 2026-12-26: la adopción **no es convivir con Geblix**, sino **migrar completamente a este sistema**. La coexistencia acotada que pueda existir durante la transición operativa no es un estado objetivo ni una doble carga permanente.

Consecuencias documentales:

- Los turnos nuevos nacen en esta agenda y esta base es la fuente de verdad después del corte.
- La migración histórica depende de insumos operativos reales y no se promete sin export verificable. Quedan abiertos solo la fecha de corte, la existencia/formato del export de Geblix, el mapeo conciliado de pacientes/turnos y la verificación de la carga.
- La novedad de Geblix sobre historias clínicas sigue siendo una pregunta separada de la etapa 4: no se mezcla con esta decisión de agenda ni autoriza a copiar historias clínicas sin análisis propio.

### 17.3 Ciclo canónico objetivo de estados del turno

Cotejo técnico previo: hoy no existe un proceso de cierre de turnos pasados. Las consultas del módulo usan los estados activos implementados (`nuevo`, `reservado`, `confirmado`) tanto para el último turno pasado/en curso como para el próximo futuro; por eso un turno que ya pasó puede seguir figurando operativamente como activo si no fue cancelado. Esta diferencia es parte del desajuste que la migración del enum y del ciclo deberá resolver.

Decisión del responsable, 2026-12-26: el estado `nuevo` no hace falta. El ciclo debe respetar los estados reales del turno, con camino principal `reservada → confirmada → realizada`, más `vencida`, `modificada` y `cancelada`.

**Convención técnica documental propuesta.** El enum técnico se escribe en masculino singular porque el sustantivo de dominio es «turno» y porque el código existente ya usa esa forma (`reservado`, `confirmado`, `cancelado`). Las etiquetas de interfaz pueden conservar la forma femenina usada por el responsable si se refieren a «la reserva» o si el diseño de UX así lo decide. Si el responsable prefiere otra convención antes de implementar, se ajusta; en esta spec no se mezclan ambas formas dentro del enum técnico.

| Enum técnico propuesto | Etiqueta de interfaz | Significado operativo propuesto                                                              | Activo/ocupa el hueco |
| ---------------------- | -------------------- | -------------------------------------------------------------------------------------------- | --------------------- |
| `reservado`            | Reservada            | Estado inicial de todo turno creado; reemplaza a `nuevo`. Todavía no confirmado.             | Sí                    |
| `confirmado`           | Confirmada           | El paciente o un circuito autorizado confirmó asistencia.                                    | Sí                    |
| `modificado`           | Modificada           | Interpretación propuesta: el turno vigente fue reprogramado o modificado antes de su cierre. | Sí                    |
| `realizado`            | Realizada            | El profesional cerró el turno como atendido.                                                 | No activo             |
| `vencido`              | Vencida              | Interpretación propuesta: pasó el horario sin cancelación ni cierre de atención.             | No activo             |
| `cancelado`            | Cancelada            | El turno fue cancelado según la política aplicable y libera el hueco.                        | No                    |

«No activo» significa que ya no representa una reserva futura gestionable; la conservación histórica de la fila y de su ocupación física es un detalle de implementación/migración y no cambia el cálculo de huecos futuros.

Camino principal y excepciones operativas propuestas:

```mermaid
stateDiagram-v2
  [*] --> reservado: alta o reserva inicial
  reservado --> confirmado: confirmación
  modificado --> confirmado: confirmación posterior a modificación
  reservado --> modificado: reprogramación o modificación válida
  confirmado --> modificado: reprogramación o modificación válida
  reservado --> cancelado: cancelación
  confirmado --> cancelado: cancelación
  modificado --> cancelado: cancelación
  reservado --> realizado: atendido sin confirmación previa
  confirmado --> realizado: atendido
  modificado --> realizado: atendido
  reservado --> vencido: pasó el horario sin cierre
  confirmado --> vencido: pasó el horario sin cierre
  modificado --> vencido: pasó el horario sin cierre
  vencido --> realizado: regularización propuesta si se certifica atención
  realizado --> [*]
  cancelado --> [*]
```

Matriz de transiciones objetivo propuesta:

| Evento                                             | Orígenes permitidos                     | Destino      | Efectos y límites                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta/reserva inicial                               | —                                       | `reservado`  | Todo turno nace reservado; la ocupación se crea con las mismas garantías anti-solape.                                                                                     |
| Confirmación                                       | `reservado`, `modificado`               | `confirmado` | No cambia el intervalo. La repetición técnica de un mismo webhook/enlace sigue cubierta por la deduplicación del canal; no se inventa aquí una reconfirmación de negocio. |
| Reprogramación/modificación válida                 | `reservado`, `confirmado`, `modificado` | `modificado` | Interpretación propuesta, no cerrada: actualiza intervalo/tipo/datos permitidos, conserva identidad del turno, sincroniza ocupación y recalcula recordatorios.            |
| Cancelación                                        | `reservado`, `confirmado`, `modificado` | `cancelado`  | Terminal. Libera el hueco y cancela recordatorios pendientes. Sujeta a la política de anticipación cuando la hace el paciente.                                            |
| Cierre como atendido                               | `reservado`, `confirmado`, `modificado` | `realizado`  | El camino canónico es `reservado → confirmado → realizado`, pero el profesional también puede cerrar como atendido un turno que no llegó a confirmarse.                   |
| Vencimiento                                        | `reservado`, `confirmado`, `modificado` | `vencido`    | Cuando pasó el horario sin cancelación ni cierre. El mecanismo exacto —job, transición derivada o cierre operativo— es parte de la implementación.                        |
| Regularización de atención posterior               | `vencido`                               | `realizado`  | Solo como interpretación propuesta si el profesional certifica que el turno sí fue atendido; ventana, permisos finos y traza quedan en PA-2.14.                           |
| Cualquier transición desde `realizado`/`cancelado` | `realizado`, `cancelado`                | —            | No permitida: ambos son terminales.                                                                                                                                       |

Lo que sí quedó cerrado:

- `nuevo` desaparece del modelo objetivo.
- El valor legacy `reservado` **sí sobrevive** y deja de ser compatibilidad inerte: pasa a ser el estado inicial canónico.
- La migración de datos existentes debe traducir `nuevo → reservado`; los valores `reservado`, `confirmado` y `cancelado` ya existentes conservan su significado. No se inventan valores históricos `realizado`, `vencido` o `modificado` sin una regla de backfill verificable.
- La implementación pendiente incluye migración del CHECK y de datos, funciones SQL, services, DTOs, OpenAPI, portal del paciente, recordatorios, chatbot, integración Calendar, documentación y frontend. El `estadoInicial` actual del alta manual (`nuevo|confirmado`) también debe traducirse o rediseñarse en esa PR; no se presume acá una excepción contractual nueva.

Lo que no se cierra por inferencia y queda en **PA-2.14**:

- si `modificado` es realmente un estado persistente, como propone esta matriz, o debe ser solo evento/historial conservando `reservado`/`confirmado`;
- si modificar un turno confirmado exige una nueva confirmación del paciente;
- si un turno `vencido` puede regularizarse como `realizado` o tiene otro cierre administrativo, en qué ventana, por quién y con qué traza de inasistencia.

### 17.4 Políticas de cancelación, reprogramación, vencimiento e inasistencia

Decisión de alcance del responsable, 2026-12-26: la agenda debe tener políticas de cancelación para no perjudicar al profesional en sus horarios y su trabajo. Todavía no se fijó una cantidad de horas ni una penalidad; por eso la política se especifica como marco parametrizable y las consecuencias finas quedan en **PA-2.13**. No se documentan importes, multas ni condiciones económicas.

- RN-2.41 **Comunicación previa y visible.** Antes de confirmar la reserva, el paciente debe ver la política de cancelación/reprogramación aplicable. Los recordatorios y el portal deben repetirla o enlazarla cuando corresponda. Ninguna consecuencia puede existir solo como regla oculta de backend.
- RN-2.42 **Ventana mínima parametrizable.** La cancelación o reprogramación por autogestión del paciente exige una anticipación mínima configurable. La cantidad de horas no queda hardcodeada ni decidida en esta spec. El modelo objetivo debe admitir parametrización por profesional o por institución; el ámbito exacto —solo profesional, solo institución o institución con valor por defecto y excepción profesional— queda en PA-2.13. También queda ahí si cancelar y reprogramar comparten la misma ventana.
- RN-2.43 **Cancelación/reprogramación dentro de la ventana permitida.** Si la acción del paciente se realiza con la anticipación configurada, cancelar libera el hueco y reprogramar mueve el turno al nuevo hueco válido, con recálculo de recordatorios como ya hace la implementación vigente.
- RN-2.44 **Cancelación tardía.** Si la acción llega dentro de la ventana mínima, el sistema no la trata como una cancelación temprana libre: debe distinguirla y dejar traza del canal, actor e instante. Si se bloquea, si requiere intervención del profesional o si queda marcada como cancelación tardía/inasistencia es una consecuencia concreta todavía abierta en PA-2.13; no se inventa una penalidad ni una regla económica.
- RN-2.45 **Turno vencido e inasistencia.** Un turno activo cuyo horario pasó sin cancelación ni cierre queda dentro de la semántica propuesta de `vencido` (17.3). La inasistencia no debe mezclarse silenciosamente con una cancelación anticipada. La clasificación fina, sus efectos visibles y cualquier consecuencia operativa quedan en PA-2.13/PA-2.14.
- RN-2.46 **Control del profesional.** La ventana mínima se define para la autogestión del paciente. El profesional conserva el control operativo de su propia agenda; toda cancelación, reprogramación, cierre o regularización debe quedar auditada con actor y canal. El alcance exacto de acciones tardías del profesional se implementa junto con PA-2.13/PA-2.14.
- RN-2.47 **Separación de ventanas.** La ventana de reserva de 15 días controla hasta cuándo se puede sacar un turno nuevo y no cambia. La ventana de cancelación/reprogramación de esta sección es independiente: controla con cuánta anticipación al inicio el paciente puede autogestionar un turno ya reservado.

### 17.5 Pendientes de implementación desbloqueados

Estas decisiones habilitan, pero no ejecutan, el trabajo posterior:

1. incorporar `paciente.validar` a la matriz y al contrato cuando se implemente la Oleada 2, con pantalla/endpoint de validación manual propia;
2. migrar el enum y los datos de turnos (`nuevo → reservado`), funciones SQL, servicios, DTOs, OpenAPI, portal del paciente, recordatorios, chatbot, Calendar y frontend;
3. implementar la configuración, comunicación y enforcement de la política de cancelación/reprogramación cuando PA-2.13 cierre plazos, consecuencias y ámbito;
4. preparar el plan operativo de migración total desde Geblix cuando exista fecha de corte y export verificable.
