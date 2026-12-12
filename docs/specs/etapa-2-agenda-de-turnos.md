# Etapa 2 — Agenda de turnos

Estado: especificada, sin implementar.  
Fecha: 2026-12-08.

Referencias: [roadmap de la etapa](../roadmap/etapa-2-agenda-de-turnos.md), [módulo de turnos](../modulos/turnos.md), [backlog](../backlog/etapa-2.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

**2026-12-11 — Decisiones del responsable.** Se cerraron todas las preguntas abiertas de la etapa (PA-2.1 a PA-2.10) y esta spec quedó actualizada: duración por franja horaria sin catálogo de prestaciones; recordatorios a las 24 h y 2 h antes con botones Confirmo/Reprogramar; tope de 2 turnos activos por documento sin CAPTCHA; SSE propio para disponibilidad en vivo; autogestión del paciente por portal web con DNI + código OTP de WhatsApp y por enlaces firmados; presidencia y secretaría con lectura de agendas sin cambios; ventana de reserva de 15 días sin antelación mínima; cambios de disponibilidad que nunca afectan turnos agendados; proveedor Meta Cloud API directo; chatbot de WhatsApp dentro del alcance; 3 reintentos con espera creciente; KMS a decidir antes de producción. Donde una sección anterior difiere, manda esta actualización.

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó schemas por institución y ya está implementado. Cuando esta etapa se implemente, las tablas operativas de agenda, notificaciones, integraciones e idempotencia pertenecen al schema tenant; solo los índices opacos de ruteo y el control plane quedan en `public`. Las referencias de esta spec a tablas compartidas son diseño previo a esa separación y se interpretan corregidas por ella.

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
- RN-2.9 Reserva crea estado `nuevo`. Confirmo produce `confirmado`; cancelar produce `cancelado`. Cancelado es terminal. `reservado` no se asigna hasta cerrar la pregunta existente Nuevo/Reservado. Transición inválida: `422 TRANSICION_INVALIDA`.
- RN-2.10 Reprogramar actualiza `inicio/fin` del mismo turno en una transacción. El trigger sincroniza la ocupación; conflicto produce 409. Estado vuelve a `nuevo`; recordatorios pendientes se recalculan.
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

### Resumen

| Método | Ruta                                                         | Acceso                     | Throttler |
| ------ | ------------------------------------------------------------ | -------------------------- | --------- |
| GET    | `/v1/publico/{tenantSlug}/turnos/profesionales`              | público                    | `publico` |
| GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad`             | público                    | `publico` |
| POST   | `/v1/publico/{tenantSlug}/turnos`                            | público                    | `reserva` |
| POST   | `/v1/webhooks/whatsapp/{tenantSlug}`                         | público proveedor          | `webhook` |
| GET    | `/v1/webhooks/whatsapp/{tenantSlug}`                         | público proveedor Meta     | `webhook` |
| GET    | `/v1/turnos`                                                 | profesional propio         | `global`  |
| GET    | `/v1/turnos/{turnoId}`                                       | profesional propio         | `global`  |
| POST   | `/v1/turnos/{turnoId}/confirmar`                             | profesional propio         | `global`  |
| POST   | `/v1/turnos/{turnoId}/cancelar`                              | profesional propio         | `global`  |
| POST   | `/v1/turnos/{turnoId}/reprogramar`                           | profesional propio         | `global`  |
| GET    | `/v1/pacientes/{pacienteId}/turnos`                          | profesional propio         | `global`  |
| GET    | `/v1/agenda/calendario/conexion`                             | profesional propio         | `global`  |
| POST   | `/v1/agenda/calendario/conexion`                             | profesional propio         | `global`  |
| DELETE | `/v1/agenda/calendario/conexion`                             | profesional propio         | `global`  |
| GET    | `/v1/agenda/calendario/google/callback`                      | público desde Google       | `webhook` |
| GET    | `/v1/agenda/horarios`                                        | profesional propio         | `global`  |
| PUT    | `/v1/agenda/horarios`                                        | profesional propio         | `global`  |
| GET    | `/v1/agenda/bloqueos`                                        | profesional propio         | `global`  |
| POST   | `/v1/agenda/bloqueos`                                        | profesional propio         | `global`  |
| DELETE | `/v1/agenda/bloqueos/{bloqueoId}`                            | profesional propio         | `global`  |
| GET    | `/v1/notificaciones`                                         | profesional propio         | `global`  |
| GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad/eventos`     | público SSE                | `publico` |
| POST   | `/v1/publico/{tenantSlug}/turnos/paciente/otp`               | público                    | `reserva` |
| POST   | `/v1/publico/{tenantSlug}/turnos/paciente/sesion`            | público                    | `reserva` |
| GET    | `/v1/publico/{tenantSlug}/turnos/mios`                       | portal paciente            | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/mios/{turnoId}/cancelar`    | portal paciente            | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/mios/{turnoId}/reprogramar` | portal paciente            | `global`  |
| POST   | `/v1/publico/{tenantSlug}/turnos/acciones/{token}`           | público con enlace firmado | `publico` |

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

`TurnoAgenda`: `id`, `inicio`, `fin`, `estado`, `origen`, `paciente: {id,nombreCompleto|null,documentoTipo,documentoNumero}`, `telefonoContactoCargado` boolean.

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
- `GET /v1/turnos`: query `desde`, `hasta`, `estado`; profesional sale del contexto; no se acepta `profesionalId` del cliente mientras PA-2.8 esté abierta.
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

- `GET /v1/turnos`: además del profesional propio, admite `profesionalId` solo para presidencia y secretaría, en solo lectura (RN-2.27). Sin ese permiso, el parámetro se ignora o responde 403 si se intenta usar.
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

### Cambios al contrato `docs/openapi/v1.yaml`

Quitar `getDisponibilidad` y `createTurno` de las rutas actuales `/v1/turnos*` públicas. Agregar `listProfesionalesAgenda`, `getDisponibilidadPublica`, `createReservaPublica`, `getTurno`, `listTurnosPaciente`, `listBloqueos`, `deleteBloqueo`, `verifyWhatsappWebhook`. Cambiar ruta de `receiveWhatsappWebhook`. Agregar bearerAuth a `confirmTurno`, `cancelTurno`, `rescheduleTurno`. Agregar schemas `Reserva`, `ReservaConfirmada`, `Disponibilidad`, `TurnoAgenda`, `HorarioSemanal`, `ReprogramacionTurno`, `BloqueoAlta`, `Bloqueo`, `Notificacion`, `ProfesionalAgenda`, `ConexionCalendario`, `InicioConexionCalendario`, parámetro `Idempotency-Key`, `Pagina` y `Problema`. Agregar `getCalendarConnection`, `startCalendarConnection`, `deleteCalendarConnection` y `finishGoogleCalendarCallback`. Desde el 2026-12-11 agregar además `streamDisponibilidadPublica`, `solicitarOtpPaciente`, `crearSesionPaciente`, `listTurnosPacientePortal`, `cancelTurnoPacientePortal`, `reprogramarTurnoPacientePortal`, `resolverAccionTurno` y los schemas `TurnoPaciente`; `HorarioSemanal` suma `vigenciaDesde`/`vigenciaHasta` opcionales.

## 8. Validaciones y errores

| Campo                | Regla                                      |
| -------------------- | ------------------------------------------ |
| tenantSlug           | slug resuelto en servidor; desconocido 404 |
| profesionalId        | uuid, habilitado y con agenda              |
| documentoTipo        | mayúsculas; default DNI                    |
| documentoNumero DNI  | exactamente 7 u 8 dígitos tras normalizar  |
| nombreCompleto       | 2 a 200 si viene                           |
| telefono             | E.164 si viene                             |
| inicio/fin           | coinciden exactamente con hueco libre      |
| desde/hasta          | dentro de ventana de consulta              |
| diaSemana            | entero 1 a 7                               |
| duracionTurnoMinutos | entero 5 a 240                             |
| motivo bloqueo       | máximo 200 caracteres                      |
| Idempotency-Key      | UUID requerido en reserva pública          |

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

Todas las PA-2.x están resueltas al 2026-12-11; las resoluciones están en [preguntas-abiertas](../preguntas-abiertas.md#turnos) y aplicadas en esta spec: duración por franja sin catálogo (PA-2.1), recordatorios 24 h/2 h (PA-2.2), tope 2 sin CAPTCHA (PA-2.3), SSE propio (PA-2.4), autogestión completa del paciente (PA-2.5), Meta Cloud API con plantillas redactadas acá y aprobadas antes de producción (PA-2.6), conexión Calendar opcional por profesional (PA-2.7), lectura institucional sin escritura (PA-2.8), ventana de 15 días sin antelación mínima e invariante de turnos agendados (PA-2.9) y KMS a elegir antes de producción (PA-2.10).

Pendientes que no bloquean el desarrollo, como insumos previos a producción:

- Aprobación del responsable de los textos guía del chatbot y las plantillas, y aprobación de Meta de las plantillas.
- Proveedor de KMS/secret manager y verificación del negocio ante Meta/Google Cloud.
- Pregunta existente menor sin cerrar: estado `reservado` vs `nuevo` (hoy no se asigna `reservado`).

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
