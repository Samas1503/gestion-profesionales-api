# Etapa 2 — Agenda de turnos

Estado: especificada, sin implementar.  
Fecha: 2026-12-08.

Referencias: [roadmap de la etapa](../roadmap/etapa-2-agenda-de-turnos.md), [módulo de turnos](../modulos/turnos.md), [backlog](../backlog/etapa-2.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [anexo Google Calendar](etapa-2-anexo-google-calendar.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó schemas por institución y ya está implementado. Cuando esta etapa se implemente, las tablas operativas de agenda, notificaciones, integraciones e idempotencia pertenecen al schema tenant; solo los índices opacos de ruteo y el control plane quedan en `public`. Las referencias de esta spec a tablas compartidas son diseño previo a esa separación y se interpretan corregidas por ella.

## 1. Objetivo y alcance

Permitir que una persona reserve un turno con DNI entre horarios libres, garantizar que no haya dos turnos en el mismo horario, mostrar al profesional quién reservó y cuándo, enviar recordatorios por WhatsApp el día anterior y, cuando el profesional conecta su propia cuenta, reflejar turnos en Google Calendar.

Criterios de la propuesta:

- CA-2.1 Una persona puede solicitar un turno ingresando su DNI y eligiendo días y horarios libres.
- CA-2.2 No se asignan dos turnos en el mismo horario.
- CA-2.3 El profesional ve rápidamente la fecha del turno y quién lo solicitó.
- CA-2.4 Se envía el recordatorio por WhatsApp el día anterior.
- CA-2.5 Los turnos se reflejan en el calendario de Google configurado.
- CA-2.6 La agenda se usa sin dificultad desde un teléfono celular; se prueba en frontend y la API aporta flujo corto y payloads chicos.

La fuente funcional adicional es [modulos/turnos.md](../modulos/turnos.md). Esta spec no la contradice; donde hay diferencia abierta, se enlaza la pregunta.

## 2. Dentro / fuera de alcance

| Dentro                                                 | Fuera                                                | Lo cubre                                                  |
| ------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------- |
| Horarios, bloqueos, disponibilidad y reserva pública   | Catálogo de prestaciones y duración por prestación   | PA-2.1                                                    |
| Agenda propia del profesional                          | Acceso de secretaría/presidencia a agenda            | PA-2.8 y pregunta existente de roles                      |
| Confirmar, cancelar, reprogramar por profesional       | Cancelación/reprogramación del paciente por web      | PA-2.5                                                    |
| Historial de turnos de un paciente con ese profesional | Historia clínica                                     | Etapa 4                                                   |
| Notificaciones, worker, reintentos y webhook firmado   | Chatbot con conversación                             | Pregunta existente: guion no definido                     |
| Acción Confirmo por token                              | Reprogramar dentro del chat                          | Pregunta existente                                        |
| Google Calendar unidireccional por profesional         | Lectura o escritura de otros calendarios del usuario | [Anexo Google Calendar](etapa-2-anexo-google-calendar.md) |
| Tiempo real rechazado por ahora; refresco y 409        | Supabase Realtime o SSE propio                       | PA-2.4                                                    |
| Reserva sin cuenta                                     | Videoconsultas                                       | Fuera del proyecto                                        |
|                                                        | Envío por email                                      | ADR 0005 lo prevé, pero ningún CA lo pide                 |
|                                                        | Migración desde Geblix                               | Migración de datos/pregunta existente                     |

## 3. Roles

| Rol         | Qué hace en esta etapa                                                                                             | Fuente                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| profesional | Propio: agenda, horarios, bloqueos, turnos, historial de pacientes, notificaciones y conexión Google Calendar      | Matriz: configurar/ver agenda e `integracion.conectar` en Propio |
| paciente    | Sin cuenta reserva como público con DNI. Con cuenta no tiene endpoints nuevos                                      | Matriz y pregunta existente                                      |
| público     | Lista profesionales con agenda, consulta disponibilidad, reserva, webhook del proveedor y redirect OAuth de Google | Criterio de reserva simple y anexo Calendar                      |
| presidencia | Sin acceso a agenda                                                                                                | A definir; PA-2.8                                                |
| secretaria  | Sin acceso a agenda                                                                                                | A definir; PA-2.8                                                |
| tesoreria   | Sin acceso a agenda                                                                                                | A definir; PA-2.8                                                |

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
**Cuando** envía `PUT /v1/agenda/horarios` con franjas sin solape.  
**Entonces** recibe `200 HorarioSemanal`.  
**Y cuando** envía `POST /v1/agenda/bloqueos` sobre un intervalo ocupado por un turno, **entonces** recibe `409 INTERVALO_OCUPADO`.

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

### HU-2.10 — Recordatorio del día anterior

Traza a CA-2.4.

**Dado** un turno con `telefono_contacto`.  
**Cuando** se crea el turno.  
**Entonces** existe una notificación `pendiente` de WhatsApp con plantilla `recordatorio_dia_anterior` para el día anterior a la hora configurada del tenant.  
**Y cuando** el worker la procesa y el envío falla, **entonces** la fila incrementa `intentos`, guarda `ultimo_error_codigo` sin datos personales y actualiza `programada_para` al próximo reintento; al llegar al tope la fila queda con `estado: "fallida"`.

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

## 5. Reglas de negocio

- RN-2.1 Libre se calcula: franja semanal del día en zona horaria del tenant, partida en turnos de `duracion_turno_minutos`, menos ocupaciones solapadas y menos el pasado. No se persiste.
- RN-2.2 Ventana de consulta: `desde` no anterior a hoy en la zona del tenant, `hasta - desde` máximo 31 días. Reserva hasta 60 días hacia adelante, propuesta sujeta a PA-2.9. Consulta fuera de ventana: `400 SOLICITUD_INVALIDA`; reserva fuera de ventana: `422 FUERA_DE_HORARIO`.
- RN-2.3 La reserva acepta solo un intervalo exactamente igual a un hueco calculado. Si no coincide: `422 FUERA_DE_HORARIO`. La garantía final es la exclusión gist del ADR 0006.
- RN-2.4 `23P01` produce `409 TURNO_SUPERPUESTO` en turnos o `409 INTERVALO_OCUPADO` en bloqueos. Nunca se debilita la exclusión.
- RN-2.5 Paciente por `(documento_tipo, documento_numero)` normalizado. DNI: solo dígitos, 7 u 8, sin puntos; tipo en mayúsculas y default `DNI`. Si el paciente existe, la reserva pública no modifica nombre ni teléfono.
- RN-2.6 El teléfono de contacto de la reserva se guarda en `turnos.telefono_contacto` y los recordatorios van ahí. `pacientes.telefono` solo lo edita profesional/administración en etapa 4. Formato E.164.
- RN-2.7 La respuesta de reserva no revela si el documento existía ni muestra otros turnos del documento. Mostrar el próximo turno por DNI queda rechazado por enumeración.
- RN-2.8 Tope de turnos futuros no cancelados por documento y tenant en `tenants.configuracion.agenda.maxTurnosActivosPorDocumento`, propuesta inicial 2 sujeta a PA-2.3. Superado: `422 TOPE_DE_TURNOS`.
- RN-2.9 Reserva crea estado `nuevo`. Confirmo produce `confirmado`; cancelar produce `cancelado`. Cancelado es terminal. `reservado` no se asigna hasta cerrar la pregunta existente Nuevo/Reservado. Transición inválida: `422 TRANSICION_INVALIDA`.
- RN-2.10 Reprogramar actualiza `inicio/fin` del mismo turno en una transacción. El trigger sincroniza la ocupación; conflicto produce 409. Estado vuelve a `nuevo`; recordatorios pendientes se recalculan.
- RN-2.11 Cambiar horarios no cancela turnos existentes. Franjas del mismo día no se solapan, con validación y exclusión sobre rango de minutos desde medianoche.
- RN-2.12 Un bloqueo no puede crearse sobre una ocupación. Primero se cancela el turno.
- RN-2.13 Al crear un turno con teléfono, el service calcula la notificación WhatsApp `recordatorio_dia_anterior` para el día anterior a la hora `tenants.configuracion.recordatorios.horaEnvio` (PA-2.2). En la reserva pública pasa ese instante como `p_recordatorio_en` y `app.reservar_turno` inserta la fila en la misma transacción. Si ya pasó, no se programa; la confirmación en pantalla basta. Sin teléfono no hay fila y la agenda lo indica.
- RN-2.14 Cancelar o reprogramar cancela o recalcula notificaciones `pendiente` del turno.
- RN-2.15 Worker cada minuto: `app.notificaciones_vencidas(p_limite)` devuelve solo ids y tenants; por cada una usa `FOR UPDATE SKIP LOCKED` en contexto sistema. Antes de enviar el recordatorio crea la fila de `acciones_turno` con el token de Confirmo, envía, marca `enviada` o incrementa intentos con backoff exponencial. Al tope queda `fallida`. No envía turnos cancelados ni pasados.
- RN-2.16 Webhook: firma del proveedor validada sobre body crudo antes de parsear. Twilio usa `X-Twilio-Signature`; Meta usa `X-Hub-Signature-256`. Comparación en tiempo constante. Firma inválida: 401 sin trabajo.
- RN-2.17 Idempotencia del webhook por id de evento del proveedor en `webhook_eventos`. Respuesta rápida 200/202. El número de teléfono no prueba identidad.
- RN-2.18 Token de acción: 32 bytes aleatorios base64url generados por el worker al enviar el recordatorio. Solo se guarda SHA-256, un solo uso, vence al inicio del turno y está ligado a `(turno, accion)`.
- RN-2.19 Google Calendar: integración opcional por profesional, unidireccional base → Calendar. El evento lleva exactamente “Turno”, inicio, fin y zona horaria, sin nombre, DNI, teléfono, motivo ni asistentes. `google_event_id` se guarda. Si calendario y base difieren, manda la base. Diseño completo en [anexo Google Calendar](etapa-2-anexo-google-calendar.md).
- RN-2.20 Operaciones auditadas: horarios, bloqueos, cancelación/reprogramación por profesional, confirmación por webhook como actor sistema, conexión/desconexión de calendario, callback OAuth y fallo definitivo de sincronización. La auditoría nunca contiene tokens, ciphertext, `state`, `code`, verifier, email de Google ni datos del paciente.
- RN-2.21 La autorización usa OAuth 2.0 de Google con PKCE, `state` aleatorio de un solo uso guardado solo como hash y scope de Calendar mínimo `https://www.googleapis.com/auth/calendar.app.created`. La aplicación crea un calendario secundario propio; no lee ni escribe el calendario principal ni otros calendarios. También solicita `openid email`, sin `profile`, solo para mostrar la cuenta conectada al propio profesional.
- RN-2.22 Los refresh tokens se cifran con envelope encryption: DEK aleatoria por conexión, AES-256-GCM, nonce único y AAD ligado a tenant/usuario/conexión/proveedor/tipo de secreto. Los access tokens son efímeros y no se persisten. La KEK vive fuera de la base; en producción exige KMS o secret manager. Está prohibido usar DNI, matrícula, email o hashes de esos datos como claves o material de derivación.
- RN-2.23 La reserva, reprogramación o cancelación no falla por una falla de Google. El cambio y el encolado se confirman en la base; el worker reintenta con backoff. `invalid_grant`, revocación o scopes insuficientes pasan la conexión a `requiere_reconexion` y disparan revocación/limpieza best effort del secreto inutilizable.
- RN-2.24 Al desconectar, la API intenta revocar el token en Google y cancela sincronizaciones pendientes. Si la revocación falla de forma transitoria, el material cifrado queda retenido solo para reintentarla durante un máximo de 24 horas; al confirmarse o agotarse se elimina y la metadata queda sin secretos. No borra automáticamente el calendario ni eventos ya copiados en la cuenta del profesional.
- RN-2.25 El callback OAuth es público solo como redirect de Google, pero no acepta `returnUrl` arbitrario ni expone detalles; redirige al frontend configurado con `calendario=conectado` o `calendario=error`.
- RN-2.26 Como `notificaciones.canal` admite solo WhatsApp/email, el reintento de Calendar usa la tabla nueva `sincronizaciones_calendario`.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `db/migrations/tenant/<timestamp>_etapa2_agenda.sql` como pack tenant del template (las tablas operativas de agenda viven en el schema de cada institución desde ADR 0020; si algo fuera catálogo global o índice opaco de ruteo, va en `db/migrations/global/`). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica.

Cambios:

1. `horarios.duracion_turno_minutos smallint NOT NULL CHECK (duracion_turno_minutos BETWEEN 5 AND 240)`. Sin default. Si la tabla no está vacía al implementar, la migración falla a propósito.
2. Constraint de exclusión de franjas del mismo día usando minutos desde medianoche `int4range(hora_inicio_min, hora_fin_min)` por `(tenant_id, profesional_id, dia_semana)`.
3. `turnos.telefono_contacto text CHECK (telefono_contacto ~ '^\+[1-9][0-9]{7,14}$')`.
4. `pacientes`: CHECK de DNI normalizado cuando `documento_tipo = 'DNI'`: `^[0-9]{7,8}$`. Verificar tabla vacía.
5. Nueva `acciones_turno`: `id`, `tenant_id`, `turno_id` con FK compuesta, `accion` check `confirmar|reprogramar`, `token_hash` único, `expira_en`, `usado_en`, `created_at`. RLS tenant, FORCE, índices de FK, grants `SELECT, INSERT, UPDATE` a `app_user`.
6. Nueva `webhook_eventos`: PK `(tenant_id, proveedor, evento_id)`, `recibido_en`. RLS tenant, FORCE, grants `SELECT, INSERT` a `app_user`.
7. `app.reservar_turno(..., p_recordatorio_en timestamptz) RETURNS uuid` SECURITY DEFINER: upsert mínimo de paciente sin pisar datos existentes, insert de turno con `origen='web'` e insert de la fila de `notificaciones` en la misma transacción cuando `p_recordatorio_en` no es null. Recibe null si no corresponde programar recordatorio. Excepción explícita a la regla de lógica en services porque la reserva pública no debe tener SELECT general sobre pacientes ni INSERT directo sobre `notificaciones`. Validaciones de hueco, tope y ventana se hacen antes en service, en la misma transacción.
8. `app.profesionales_con_agenda(p_tenant_id uuid)` SECURITY DEFINER en schema `app`, `search_path = ''`, grant solo a `app_user`; devuelve `(id, nombre_completo)` de profesionales `habilitado` con al menos una franja. La usan `GET /v1/publico/{slug}/turnos/profesionales`, la validación 404 de disponibilidad y el nombre en `ReservaConfirmada`. Es necesaria porque la RLS por rol de etapa 1 impide al contexto público leer `profesionales`.
9. `app.notificaciones_vencidas(p_limite int)` SECURITY DEFINER, devuelve solo `(tenant_id,id)`.
10. `app.resolver_accion_turno(p_token_hash text)` DEFINER, devuelve `(tenant_id, turno_id, accion)` si vigente y no usado.
11. Políticas RESTRICTIVE: profesional ve/escribe solo filas con su `profesional_id` en `turnos`, `bloqueos`, `horarios`, `notificaciones`, `acciones_turno`. Las políticas de `turnos` (SELECT, UPDATE), `notificaciones` (SELECT, UPDATE), `acciones_turno` (SELECT, INSERT, UPDATE) y `webhook_eventos` (SELECT, INSERT) admiten `app.tiene_rol('profesional')` con su condición de propiedad o `app.tiene_rol('sistema')`. Pacientes solo si existe turno o historia con ese profesional, con `EXISTS`. `horarios` y `ocupaciones_agenda` tienen SELECT pública limitada al tenant para disponibilidad porque no contienen datos personales. `bloqueos.motivo` no se usa en disponibilidad. Roles del Colegio sin acceso hasta PA-2.8.
12. `idempotencia` y `auditoria` solo tienen política por tenant, sin restricción adicional por rol; por eso el contexto público puede insertarlas en su transacción.
13. Google Calendar agrega `conexiones_calendario` (metadata sin secretos), `conexiones_calendario_secretos` (material cifrado, excepción técnica al borrado lógico), `oauth_inicios_calendario` (state/PKCE efímero) y `sincronizaciones_calendario` (outbox). Columnas, invariantes y políticas exactas en [anexo Google Calendar](etapa-2-anexo-google-calendar.md).
14. Todas las tablas nuevas cumplen tenant NOT NULL, FK compuesta, índice, ENABLE/FORCE RLS, política con `app.current_tenant_id()`, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

## 7. Endpoints de la API

### Resumen

| Método | Ruta                                             | Acceso                 | Throttler |
| ------ | ------------------------------------------------ | ---------------------- | --------- |
| GET    | `/v1/publico/{tenantSlug}/turnos/profesionales`  | público                | `publico` |
| GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad` | público                | `publico` |
| POST   | `/v1/publico/{tenantSlug}/turnos`                | público                | `reserva` |
| POST   | `/v1/webhooks/whatsapp/{tenantSlug}`             | público proveedor      | `webhook` |
| GET    | `/v1/webhooks/whatsapp/{tenantSlug}`             | público proveedor Meta | `webhook` |
| GET    | `/v1/turnos`                                     | profesional propio     | `global`  |
| GET    | `/v1/turnos/{turnoId}`                           | profesional propio     | `global`  |
| POST   | `/v1/turnos/{turnoId}/confirmar`                 | profesional propio     | `global`  |
| POST   | `/v1/turnos/{turnoId}/cancelar`                  | profesional propio     | `global`  |
| POST   | `/v1/turnos/{turnoId}/reprogramar`               | profesional propio     | `global`  |
| GET    | `/v1/pacientes/{pacienteId}/turnos`              | profesional propio     | `global`  |
| GET    | `/v1/agenda/calendario/conexion`                 | profesional propio     | `global`  |
| POST   | `/v1/agenda/calendario/conexion`                 | profesional propio     | `global`  |
| DELETE | `/v1/agenda/calendario/conexion`                 | profesional propio     | `global`  |
| GET    | `/v1/agenda/calendario/google/callback`          | público desde Google   | `webhook` |
| GET    | `/v1/agenda/horarios`                            | profesional propio     | `global`  |
| PUT    | `/v1/agenda/horarios`                            | profesional propio     | `global`  |
| GET    | `/v1/agenda/bloqueos`                            | profesional propio     | `global`  |
| POST   | `/v1/agenda/bloqueos`                            | profesional propio     | `global`  |
| DELETE | `/v1/agenda/bloqueos/{bloqueoId}`                | profesional propio     | `global`  |
| GET    | `/v1/notificaciones`                             | profesional propio     | `global`  |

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

### Cambios al contrato `docs/openapi/v1.yaml`

Quitar `getDisponibilidad` y `createTurno` de las rutas actuales `/v1/turnos*` públicas. Agregar `listProfesionalesAgenda`, `getDisponibilidadPublica`, `createReservaPublica`, `getTurno`, `listTurnosPaciente`, `listBloqueos`, `deleteBloqueo`, `verifyWhatsappWebhook`. Cambiar ruta de `receiveWhatsappWebhook`. Agregar bearerAuth a `confirmTurno`, `cancelTurno`, `rescheduleTurno`. Agregar schemas `Reserva`, `ReservaConfirmada`, `Disponibilidad`, `TurnoAgenda`, `HorarioSemanal`, `ReprogramacionTurno`, `BloqueoAlta`, `Bloqueo`, `Notificacion`, `ProfesionalAgenda`, `ConexionCalendario`, `InicioConexionCalendario`, parámetro `Idempotency-Key`, `Pagina` y `Problema`. Agregar `getCalendarConnection`, `startCalendarConnection`, `deleteCalendarConnection` y `finishGoogleCalendarCallback`.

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

| Amenaza                                                 | Mitigación concreta                                                              | Test                                           |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| Enumeración de DNI                                      | reserva sin indicar existencia ni otros turnos; sin búsqueda pública             | `test/e2e/reserva-privacidad.e2e-spec.ts`      |
| Desvío de recordatorios                                 | reserva no modifica teléfono de paciente existente                               | `test/integration/reservar-turno.spec.ts`      |
| Inundación de agenda                                    | throttler `reserva`, tope por documento, idempotencia, posible CAPTCHA en PA-2.3 | `test/e2e/reserva-rate-limit.e2e-spec.ts`      |
| Evasión del límite de reserva rotando `X-Forwarded-For` | `TRUST_PROXY` por saltos y clave `req.ip`; headers de IP alternativos ignorados  | `test/e2e/ip-cliente.e2e-spec.ts`              |
| IDOR de turnos                                          | Bearer, RLS por profesional y 404 uniforme                                       | `test/rls/turnos.rls-spec.ts`                  |
| Webhook falsificado                                     | firma sobre body crudo y tiempo constante                                        | vectores en `test/unit/whatsapp-firma.spec.ts` |
| Replay del proveedor                                    | `webhook_eventos`                                                                | `test/e2e/whatsapp-webhook.e2e-spec.ts`        |
| Token de acción adivinable/reutilizable                 | 256 bits, hash, un uso, vencimiento                                              | `test/e2e/acciones-turno.e2e-spec.ts`          |
| Datos clínicos en WhatsApp/Calendar                     | plantillas mínimas y evento sin identificación                                   | revisión de contrato y test de payload         |
| Robo de refresh token de Google                         | envelope encryption, KEK fuera de la base, revocación al desconectar             | tests de cifrado del anexo Calendar            |
| CSRF/replay del callback OAuth                          | `state` aleatorio, hash, vencimiento, un solo uso y PKCE S256                    | tests OAuth del anexo Calendar                 |
| Open redirect después del callback                      | redirect final solo a URL configurada del frontend                               | test de callback sin `returnUrl` arbitrario    |
| Ciphertext reubicado en otra conexión o tenant          | AES-GCM con AAD tenant/usuario/conexión/proveedor/tipo                           | test de AAD incorrecto                         |
| Carrera de reservas                                     | exclusión gist                                                                   | `test/e2e/turnos-concurrencia.e2e-spec.ts`     |
| Zona horaria incorrecta                                 | cálculo en base con `AT TIME ZONE` y tests de cambio horario                     | `test/unit/disponibilidad.spec.ts`             |
| Datos personales en logs                                | DNI y teléfono prohibidos en logs; `instance` sin query                          | `test/unit/logging.interceptor.spec.ts`        |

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

Inconsistencias con el frontend:

- Tiempo real por Supabase Realtime no aplica con Neon: PA-2.4. La API usa refresco y rechazo 409.
- Paso “prestación” y disponibilidad por prestación: no hay catálogo; PA-2.1.
- Mostrar próximo turno por DNI: rechazado por privacidad.
- `/v1/disponibilidad` del frontend vs `/v1/publico/{tenantSlug}/turnos/disponibilidad`.
- Tenant por header en frontend vs slug en ruta pública.
- UX no pide teléfono en el formulario de reserva, pero el recordatorio lo necesita: pregunta existente “en qué momento se piden teléfono y foto”.
- Cancelación/reprogramación del paciente por web: PA-2.5.

## 13. Riesgos y mitigaciones

| Riesgo                                       | Mitigación                                           |
| -------------------------------------------- | ---------------------------------------------------- |
| Hueco mostrado se reserva antes de confirmar | cliente vuelve a consultar y API responde 409        |
| Proveedor WhatsApp no elegido                | interfaz y firma por proveedor; plantillas en PA-2.6 |
| Calendar expone datos personales             | evento mínimo, scope acotado y test de payload       |
| Token de Google robado de la base            | cifrado envelope, KEK fuera de la base y revocación  |
| Callback OAuth reutilizado o redirigido      | state de un solo uso, PKCE y redirect configurado    |
| Google no disponible                         | agenda interna opera igual y outbox reintenta        |
| Zona horaria produce huecos erróneos         | cálculo centralizado con zona del tenant             |
| Agenda accesible a roles no definidos        | deny by default hasta PA-2.8                         |
| Chatbot sin guion                            | webhook no inventa respuestas fuera de Confirmo      |

## 14. Preguntas abiertas

- [PA-2.1](../preguntas-abiertas.md#turnos): duración por profesional/franja y catálogo de prestaciones.
- [PA-2.2](../preguntas-abiertas.md#turnos): hora de envío del recordatorio.
- [PA-2.3](../preguntas-abiertas.md#turnos): tope de turnos por documento y CAPTCHA.
- [PA-2.4](../preguntas-abiertas.md#turnos): canal de tiempo real/SSE.
- [PA-2.5](../preguntas-abiertas.md#turnos): cancelación o reprogramación por el paciente.
- [PA-2.6](../preguntas-abiertas.md#turnos): plantillas de WhatsApp aprobadas.
- [PA-2.8](../preguntas-abiertas.md#roles): acceso de roles del Colegio a agenda.
- [PA-2.9](../preguntas-abiertas.md#turnos): antelación mínima y máxima.
- [PA-2.10](../preguntas-abiertas.md#turnos): proveedor de KMS/secret manager para la KEK y custodia de secretos OAuth en producción.
- Resuelta: [PA-2.7, cuenta y contenido de Google Calendar](../preguntas-abiertas.md#turnos), por conexión opcional por profesional y evento mínimo.
- Existentes: [recordatorios, Nuevo/Reservado, chatbot, reintentos y teléfono](../preguntas-abiertas.md#turnos).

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
| T-2.13 | SSE o tiempo real                        | Bloqueada por PA-2.4                                      |
| T-2.14 | Acceso de roles del Colegio a agenda     | Bloqueada por PA-2.8                                      |
| T-2.15 | Prueba móvil con frontend                | Flujo de tres llamadas validado en `/reservar`            |
| T-2.16 | Operación Google/KMS de Calendar         | Bloqueada por PA-2.10 y verificación/configuración Google |
