# Módulo de turnos

Especificación para la etapa 2. Junta el criterio de la propuesta con la referencia de producto (el video de la agenda). Donde las dos fuentes no dicen lo mismo, no se elige: queda en [preguntas abiertas](../preguntas-abiertas.md).

La UI es del frontend. Acá está el comportamiento que la API tiene que sostener.

**Estado de implementación al 2026-12-23:** la agenda base de la etapa 2 está implementada en backend: horarios/bloqueos, disponibilidad, reserva pública idempotente anti-solape, cancelación/reprogramación, recordatorios 24 h/2 h, chatbot de WhatsApp, portal del paciente con OTP, enlaces firmados, SSE de disponibilidad, integración opcional con Google Calendar y workers con disparo serverless. También están implementadas las extensiones de agenda propia `GET /v1/pacientes` (listado paginado de pacientes que ya comparten agenda) y `POST /v1/turnos` (alta manual propia fuera de hueco exacto, con 409 por solape); el contrato exacto está en la [spec](../specs/etapa-2-agenda-de-turnos.md). Las secciones de tipos de turno configurables y validación/código único de pacientes describen la iteración especificada del 2026-12-14 y **todavía no están implementadas**. Las decisiones del 2026-12-26 sobre validación manual, migración total desde Geblix, ciclo canónico de estados y políticas de cancelación son objetivo documental pendiente de implementación; no cambian el runtime vigente.

## Flujo de quien reserva

Pensado para celular, con pocos pasos. Muchos pacientes son adultos mayores y a menudo reserva un familiar.

1. Elige al profesional. Cada profesional tiene su horario.
2. Ve los días y los horarios libres. En la referencia, los horarios se agrupan en mañana y tarde y el servicio tiene una duración. La propuesta no describe un catálogo de prestaciones. 2026-12-14: la duración ya no es una sola por franja — el paciente elige antes un **tipo de turno** del profesional y la duración la define ese tipo. Ver «Tipos de turno por profesional» más abajo. El turno igual guarda `inicio` y `fin`.
3. Confirma. La reserva pide el DNI. Teléfono y nombre hacen falta para el recordatorio y para mostrar "quién lo pidió"; en qué paso se cargan no está escrito paso a paso. Las columnas existen y son opcionales.
4. Si otra persona tomó el hueco, desaparece. No se ofrece un horario ya ocupado.
5. Queda una pantalla de confirmación con el día y la hora.

La referencia muestra una confirmación al instante por el canal elegido. La propuesta fija WhatsApp para el recordatorio. No se agrega otro canal como requisito.

## Estados

### Implementación vigente

| En la agenda | En la base              | Ocupa el hueco            |
| ------------ | ----------------------- | ------------------------- |
| Libre        | No hay fila             | No                        |
| Nuevo        | `turnos.estado = nuevo` | Sí                        |
| Reservado    | `reservado`             | Sí                        |
| Confirmado   | `confirmado`            | Sí                        |
| Cancelado    | `cancelado`             | No: se borra la ocupación |

La reserva nace en `nuevo`; `reservado` existe en el CHECK solo por compatibilidad y ninguna transición actual lo asigna. Ambos valores ocuparían el hueco si existieran. Confirmar —por endpoint interno, enlace firmado o chatbot— pasa `nuevo`/`reservado` a `confirmado`. Cancelar libera el hueco borrando la ocupación y marca `cancelado`. Reprogramar valida el hueco destino y actualiza el mismo turno a `nuevo` con el nuevo intervalo. Hoy cancelar/reprogramar por autogestión solo exige que el inicio sea futuro: no hay ventana mínima parametrizable ni estados de realizado, vencido o modificado.

### Ciclo canónico objetivo decidido el 2026-12-26

El modelo objetivo elimina `nuevo` y adopta seis estados técnicos: `reservado`, `confirmado`, `realizado`, `vencido`, `modificado` y `cancelado`. El camino principal es `reservado → confirmado → realizado`; `reservado` deja de ser compatibilidad inerte y pasa a ser el estado inicial. La migración pendiente traduce los datos actuales `nuevo → reservado` sin inventar realizados/vencidos/modificados históricos. La matriz completa, la convención de etiquetas femeninas de interfaz y las dudas abiertas de `modificado`/`vencido` están en la [sección 17.3 de la spec](../specs/etapa-2-agenda-de-turnos.md).

### Política de cancelación objetivo

También quedó decidido que la autogestión del paciente tendrá una ventana mínima de anticipación para cancelar o reprogramar, comunicada antes de reservar y parametrizable por profesional o institución. Las horas exactas, las consecuencias de cancelación tardía/inasistencia y el ámbito fino de la parametrización siguen abiertos en PA-2.13. No se documentan importes ni penalidades. Hasta implementarlo, el comportamiento vigente sigue siendo el descripto arriba.

La agenda en vivo lee la misma base. El paciente puede gestionar por portal OTP/enlaces y por el flujo guiado de WhatsApp («mis turnos», «cancelar N», «reprogramar N»); la reprogramación por chatbot sí continúa dentro de WhatsApp con elección numerada de día y hueco.

## Concurrencia

No se usa un control en memoria. La transacción de reserva inserta el turno; el trigger inserta la ocupación; la exclusión `gist` rechaza el solape con `23P01`, también contra un bloqueo. La API responde 409.

Dos reservas del mismo hueco pueden entrar juntas. Una commitea y la otra no. El cliente tiene que volver a pedir disponibilidad.

La disponibilidad se calcula con la zona horaria del tenant: las franjas de `horarios` son `time` sin zona, los turnos son `timestamptz`.

## Agenda de administración

Vista del día, en vivo: hora, paciente, profesional, estado. El profesional ve rápido la fecha y quién pidió. Horarios y bloqueos se administran aparte. Hay historial por paciente (sus turnos en el tenant).

Quién, además del profesional, administra la agenda del Colegio está abierto. Ver la matriz de roles.

El acceso de quien reserva y el de quien administra son distintos. La reserva por DNI no exige el mismo permiso que ver el legajo.

## Recordatorios

Implementación vigente: se programan dos recordatorios (`recordatorio_24h` y `recordatorio_2h`) en la tabla `notificaciones`, una fila por envío con `programada_para`. El worker propio barre los tenants activos en contexto sistema; en serverless un cron externo puede llamar `POST /v1/interno/worker-tick` con `x-worker-clave` para ejecutar un ciclo. Ese endpoint operativo no forma parte del contrato público del frontend y, sin `WORKER_TICK_CLAVE`, responde como no encontrado.

El proveedor actual es Meta Cloud API; si faltan credenciales queda un proveedor simulado para desarrollo/tests. Un fallo reintentable reprograma hasta 3 reintentos con esperas crecientes (5 minutos, 30 minutos y 2 horas); el definitivo o el agotamiento deja `fallida` con `ultimo_error_codigo` y sin datos personales. El envío externo se hace fuera de la transacción y la resolución es condicionada para no pisar cancelaciones ni envíos concurrentes.

El chatbot implementado entra por el mismo webhook, con conversación persistida por tenant/teléfono y vencimiento de 15 minutos. Flujo de reserva: documento → profesional → día → hueco → confirmación. También implementa «mis turnos», cancelación y reprogramación guiadas. Las respuestas se encolan como notificaciones `chatbot` para heredar la cola y los reintentos.

El webhook `POST /v1/webhooks/whatsapp/{tenantSlug}`:

- implementa handshake `GET` de Meta y validación `X-Hub-Signature-256` con el cuerpo crudo;
- es idempotente ante reintentos por `webhook_eventos`;
- ata Confirmo/Reprogramar al turno con tokens opacos de `acciones_turno` guardados por hash, con vencimiento y un solo uso;
- no confía en el teléfono como prueba absoluta fuera de ese canal verificado por Meta y de los tokens firmados/opacos;
- responde rápido y deja el envío de respuestas al worker.

Deuda técnica conocida: el código conserva un TODO de infraestructura porque el `useBodyParser` de `app.setup` puede impedir que llegue `rawBody` primario; existe un fallback de verificación sobre el JSON re-serializado, pero el arreglo de infraestructura sigue pendiente. No es un cambio de contrato.

## Google Calendar

Decidido el 2026-12-09: la conexión es opcional y por profesional. Cada profesional puede autorizar su propia cuenta de Google con OAuth; no se usa una cuenta del Colegio ni una compartida. La aplicación crea un calendario secundario propio con el scope `calendar.app.created`, sincroniza solo desde la base hacia Google y escribe eventos mínimos (`Turno`, inicio, fin y zona horaria, sin datos del paciente).

Los refresh tokens no se guardan en texto plano ni se hashean: se cifran con envelope encryption; los access tokens no se persisten. DNI y matrícula quedan prohibidos como material criptográfico. El diseño completo está en [el anexo de Google Calendar de la etapa 2](../specs/etapa-2-anexo-google-calendar.md) y en [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md).

Implementación vigente: existen `GET/POST/DELETE /v1/agenda/calendario/conexion` para el profesional y el callback público `GET /v1/agenda/calendario/google/callback`, que siempre redirige al frontend configurado con un resultado opaco. El inicio OAuth usa PKCE y `state` de un solo uso con índice de ruteo por hash; la conexión crea un calendario secundario propio y el outbox `sincronizaciones_calendario` copia altas/cambios/cancelaciones hacia Google. El evento espejo contiene solo `Turno`, inicio, fin, zona horaria y visibilidad privada. La desconexión es idempotente, cancela pendientes y revoca en best effort; si el calendario desaparece se recrea y se reconstruyen los eventos futuros/vigentes.

La integración requiere las cuatro variables OAuth junto con la clave de cifrado. La configuración real de Google Cloud, la verificación de la app OAuth y la decisión de KMS/secret manager para producción siguen pendientes; la clave local documentada es solo desarrollo/tests. `google_event_id` ya se usa como referencia externa del evento espejo.

## Tipos de turno por profesional (2026-12-14)

Decidido en la reunión del 13/12 con el Colegio, con diseño en [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md) y detalle completo en la [sección 16 de la spec](../specs/etapa-2-agenda-de-turnos.md). Es especificación para la próxima iteración: lo implementado hoy sigue siendo duración fija por franja.

Cada profesional define sus propios tipos de turno con nombre y duración en minutos: consultas de 40 (la mayoría), controles más cortos, verruga plantar de 15 a 20, infecciones que pasan de 40, primera visita más larga por la historia clínica inicial. La lista real la define el Colegio con los profesionales (PA-2.11); el sistema no precarga ninguna.

Lo que cambia en el comportamiento que la API sostiene:

- El flujo de quien reserva suma un paso al principio: profesional → tipo de turno → día y horario → confirmación. Los tipos visibles viajan dentro de la respuesta de profesionales con agenda, así que el flujo móvil sigue siendo de tres llamadas.
- Los inicios posibles se anclan a la unidad de grilla de la franja (lo que hoy es `duracion_turno_minutos` de `horarios`) y la duración del hueco la pone el tipo. La ocupación del turno sigue siendo un intervalo exacto: la exclusión anti-solape no se toca.
- Un tipo puede ser solo interno (`visible_en_reserva` en falso): el profesional lo usa al gestionar turnos, pero el paciente no lo elige. Sirve para duraciones de criterio clínico, como una infección larga.
- Cambiar, desactivar o borrar un tipo nunca toca los turnos ya agendados, igual que el resto de la configuración de agenda.
- El chatbot de WhatsApp agrega la elección de tipo numerada después del profesional.

## Validación de pacientes y código de acceso único (2026-12-14, corregido 2026-12-26)

Punto 8 de la misma reunión: los pacientes reciben un código de acceso único. PA-2.12 quedó cerrada el 2026-12-26: **la validación organizativa la hace manualmente cada profesional sobre sus propios pacientes**, con el flujo explícito de una reserva hecha por WhatsApp. La mecánica objetivo quedó así, sin duplicar el portal ya implementado:

- El OTP de WhatsApp sigue verificando la posesión del canal/contacto y habilitando el portal; por sí solo no marca la validación organizativa ni emite el código.
- Cuando el profesional que atiende el turno valida manualmente al paciente, se registra actor/fecha y se emite o conserva un **código de acceso único**: 10 caracteres aleatorios sin ambiguos, opaco, que no es el DNI ni se deriva de él.
- El código no es una contraseña ni crea una cuenta permanente: sirve para iniciar el mismo portal de siempre en lugar del DNI, y la prueba de identidad sigue siendo el OTP de un solo uso. Ingresar un código inexistente da exactamente la misma respuesta que uno existente.
- El paciente ve su código en el portal y puede rotarlo; la rotación invalida el anterior al instante. Todo queda auditado sin guardar el valor del código en el diff.
- `paciente.validar` es un permiso conceptual que todavía no existe en la matriz implementada. Al implementarse debe quedar `profesional` con alcance propio; secretaría, administración y los demás roles no quedan habilitados por esta decisión salvo una expansión futura explícita.

## Fuera de este módulo

El envío concreto es `notificaciones`. La ficha clínica es la etapa 4. Copiar la historia desde Geblix no es parte de la reserva: ver [migración de datos](../migracion-de-datos.md).
