# ADR 0005 — Proveedores de notificación intercambiables

- Estado: aceptada. El disparo con pg_cron fue reemplazado por [ADR 0008](0008-neon-como-base-postgres.md)
- Fecha: 2026-12-08

## Contexto

La etapa 2 pide recordatorios por WhatsApp y la referencia de turnos también contempla email. Los proveedores nombrados son Twilio o la API de WhatsApp de Meta, y Resend o Brevo. No está elegido cuál de cada par se contrata, y las condiciones del envío dependen del proveedor.

## Decisión

- El módulo `notificaciones` define dos interfaces: `WhatsappProvider` y `EmailProvider`.
- El esqueleto registra implementaciones que fallan con 501. No hay SDK de Twilio, Meta, Resend ni Brevo instalado.
- Cada envío previsto es una fila en `notificaciones` (`pendiente`, `enviada`, `fallida`, `cancelada`) con `intentos` y `ultimo_error`. El reintento se apoya en esa fila. Cuántas veces y con qué demora no está definido.
- En Supabase, el disparo previsto es `pg_cron`. No hay job creado en la migración: la extensión no está en el Postgres local de desarrollo y el horario de los recordatorios sigue abierto.
- El webhook de WhatsApp entra por `POST /v1/webhooks/whatsapp`. Tiene que validar la firma del proveedor y ser idempotente. No está implementado.

## Consecuencias

- Se puede cambiar Twilio por Meta (o Resend por Brevo) sin tocar turnos, siempre que el mensaje quepa en la interfaz.
- Los secretos del proveedor viven en variables de entorno, por tenant o por instalación. No van en `tenants.configuracion`. Cómo se parte un secreto por tenant si dos colegios usan cuentas distintas de WhatsApp queda abierto.
- El texto de las plantillas y los botones Confirmo / Reprogramar se especifican en [el módulo de turnos](../modulos/turnos.md). La diferencia entre "el día anterior" (propuesta) y "24 h y 2 h" (video) no está cerrada.
