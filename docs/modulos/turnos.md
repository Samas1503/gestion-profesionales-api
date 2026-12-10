# Módulo de turnos

Especificación para la etapa 2. Junta el criterio de la propuesta con la referencia de producto (el video de la agenda). Donde las dos fuentes no dicen lo mismo, no se elige: queda en [preguntas abiertas](../preguntas-abiertas.md).

La UI es del frontend. Acá está el comportamiento que la API tiene que sostener.

## Flujo de quien reserva

Pensado para celular, con pocos pasos. Muchos pacientes son adultos mayores y a menudo reserva un familiar.

1. Elige al profesional. Cada profesional tiene su horario.
2. Ve los días y los horarios libres. En la referencia, los horarios se agrupan en mañana y tarde y el servicio tiene una duración. La propuesta no describe un catálogo de prestaciones: si este Colegio tiene duraciones distintas, está abierto. El turno igual guarda `inicio` y `fin`.
3. Confirma. La reserva pide el DNI. Teléfono y nombre hacen falta para el recordatorio y para mostrar "quién lo pidió"; en qué paso se cargan no está escrito paso a paso. Las columnas existen y son opcionales.
4. Si otra persona tomó el hueco, desaparece. No se ofrece un horario ya ocupado.
5. Queda una pantalla de confirmación con el día y la hora.

La referencia muestra una confirmación al instante por el canal elegido. La propuesta fija WhatsApp para el recordatorio. No se agrega otro canal como requisito.

## Estados

| En la agenda | En la base              | Ocupa el hueco            |
| ------------ | ----------------------- | ------------------------- |
| Libre        | No hay fila             | No                        |
| Nuevo        | `turnos.estado = nuevo` | Sí                        |
| Reservado    | `reservado`             | Sí                        |
| Confirmado   | `confirmado`            | Sí                        |
| Cancelado    | `cancelado`             | No: se borra la ocupación |

`nuevo` es el default al reservar, porque la referencia muestra "Nuevo" en la agenda en vivo apenas entra la reserva. Qué hecho pasa un turno de Nuevo a Reservado no está dicho. Hasta que se defina, los dos se tratan como ocupados y distintos.

Confirmo, en el recordatorio, pasa el turno a `confirmado`. Es la lectura de la referencia, a confirmar.

Cancelar libera el hueco y el negocio se entera en el momento: la agenda en vivo lee la misma tabla. Reprogramar es cancelar la ocupación de ese intervalo y crear otra. Si el mensaje "Reprogramar" alcanza para elegir horario dentro de WhatsApp o solo devuelve a la reserva, está abierto.

## Concurrencia

No se usa un control en memoria. La transacción de reserva inserta el turno; el trigger inserta la ocupación; la exclusión `gist` rechaza el solape con `23P01`, también contra un bloqueo. La API responde 409.

Dos reservas del mismo hueco pueden entrar juntas. Una commitea y la otra no. El cliente tiene que volver a pedir disponibilidad.

La disponibilidad se calcula con la zona horaria del tenant: las franjas de `horarios` son `time` sin zona, los turnos son `timestamptz`.

## Agenda de administración

Vista del día, en vivo: hora, paciente, profesional, estado. El profesional ve rápido la fecha y quién pidió. Horarios y bloqueos se administran aparte. Hay historial por paciente (sus turnos en el tenant).

Quién, además del profesional, administra la agenda del Colegio está abierto. Ver la matriz de roles.

El acceso de quien reserva y el de quien administra son distintos. La reserva por DNI no exige el mismo permiso que ver el legajo.

## Recordatorios

La propuesta, en el criterio de aceptación, pide el recordatorio por WhatsApp el día anterior. La referencia muestra dos mensajes, 24 h y 2 h antes, con botones Confirmo y Reprogramar, y un reintento si el envío falla.

La tabla `notificaciones` puede guardar los dos (o solo uno): una fila por envío, con `programada_para`. No se sembró ningún offset. El procesamiento depende del worker propio/cron de plataforma previsto para la etapa 2, no de `pg_cron` ni Supabase como base. Si el envío falla, la fila pasa a `fallida`, guarda `ultimo_error_codigo` sin datos personales e incrementa `intentos`. Cuántos reintentos y cada cuánto se define con el proveedor.

También se pidió un chatbot de WhatsApp para solicitar turnos. Entra por el mismo webhook. No hay diálogo escrito: no se inventa el guion en el código.

El webhook `POST /v1/webhooks/whatsapp/{tenantSlug}`:

- valida la firma del proveedor (Twilio o Meta, el que se configure);
- es idempotente si el proveedor reintenta;
- Confirmo actualiza el estado;
- Reprogramar sigue el flujo que se acuerde;
- no confía en el número de teléfono como prueba de ser el paciente sin una regla explícita. Cómo se ata el botón al turno (token en el mensaje) se define al implementar, sin usar datos adivinables.

## Google Calendar

Decidido el 2026-12-09: la conexión es opcional y por profesional. Cada profesional puede autorizar su propia cuenta de Google con OAuth; no se usa una cuenta del Colegio ni una compartida. La aplicación crea un calendario secundario propio con el scope `calendar.app.created`, sincroniza solo desde la base hacia Google y escribe eventos mínimos (`Turno`, inicio, fin y zona horaria, sin datos del paciente).

Los refresh tokens no se guardan en texto plano ni se hashean: se cifran con envelope encryption; los access tokens no se persisten. DNI y matrícula quedan prohibidos como material criptográfico. El diseño completo de OAuth, cifrado, revocación, modelo de datos, endpoints y reintentos está en [el anexo de Google Calendar de la etapa 2](../specs/etapa-2-anexo-google-calendar.md) y en [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md).

La columna `google_event_id` sigue reservada para guardar el id externo cuando se implemente. No hay cliente de Google ni endpoints de conexión en el código actual.

## Fuera de este módulo

El envío concreto es `notificaciones`. La ficha clínica es la etapa 4. Copiar la historia desde Geblix no es parte de la reserva: ver [migración de datos](../migracion-de-datos.md).
