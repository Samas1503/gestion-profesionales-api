# ADR 0006 — Los turnos no se superponen

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

Hoy la agenda del consultorio y Google Calendar no se hablan, y llegaron a coincidir varios turnos a la misma hora. El criterio de aceptación de la etapa 2 dice que no se asignan dos turnos en el mismo horario. La referencia de producto muestra que, cuando alguien reserva, el hueco desaparece para el resto.

Un `SELECT` y después un `INSERT` pierde la carrera si dos pedidos entran juntos.

## Decisión

- El estado Libre no se guarda. Es un hueco del horario del profesional que no está en `ocupaciones_agenda`.
- Cada turno que no está cancelado y cada bloqueo insertan una fila en `ocupaciones_agenda` mediante un trigger.
- Esa tabla tiene una restricción de exclusión `gist` sobre `(tenant_id, profesional_id, tstzrange(inicio, fin))`. Dos intervalos solapados del mismo profesional en el mismo tenant no pueden commitear. Postgres responde `23P01`.
- Cancelar un turno borra su ocupación (el trigger, al pasar a `cancelado`). El turno queda como historia.
- La API, cuando se implemente, traduce `23P01` a HTTP 409. No alcanza con un lock en memoria del proceso.

Los bloqueos ocupan el mismo índice, así que un turno tampoco puede caer arriba de un bloqueo.

## Consecuencias

- La garantía vale aunque dos instancias de la API reserven a la vez.
- El horario semanal (`horarios`) no ocupa la agenda: solo dice qué huecos se ofrecen. Armar la grilla Libre es trabajo de la etapa 2 y tiene que usar la zona horaria del tenant.
- La diferencia entre los estados `nuevo` y `reservado` sigue abierta. Los dos ocupan el hueco. `confirmado` también. `cancelado` no.

## Nota posterior — 2026-12-26

La diferencia `nuevo`/`reservado` quedó cerrada en la documentación de producto por [ADR 0030](0030-ciclo-de-estados-y-politica-de-cancelacion-de-turnos.md): `nuevo` se elimina del modelo objetivo y `reservado` pasa a ser el estado inicial canónico, junto con `confirmado`, `realizado`, `vencido`, `modificado` y `cancelado`. Esta ADR conserva el contexto histórico y la garantía anti-solape sigue vigente; la migración de CHECK/datos y la semántica fina de `modificado`/`vencido` son implementación pendiente, no un cambio ya desplegado.
