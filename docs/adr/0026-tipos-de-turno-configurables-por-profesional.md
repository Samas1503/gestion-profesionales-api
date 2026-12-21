# ADR 0026 — Tipos de turno configurables por profesional

- Estado: aceptada
- Fecha: 2026-12-14

## Contexto

En la reunión del 2026-12-13 el Colegio pidió que los tipos y las duraciones de turno sean configurables **por profesional**. Los ejemplos dados fueron: turnos de 15, 30 y 40 minutos (la mayoría de 40); la primera visita más larga porque incluye la historia clínica inicial; controles más cortos; una verruga plantar lleva al menos 15 a 20 minutos; algunas infecciones más de 40 minutos; el tratamiento de una segunda uña alarga el turno. Ver [reunión 2026-12-13](../referencias/reunion-2026-12-13.md).

Esto entra en tensión con la resolución de PA-2.1 del 2026-12-11, que fijó «la duración la define cada franja horaria del profesional (`horarios.duracion_turno_minutos`), sin catálogo de prestaciones» y que **ya está implementada**: la disponibilidad parte cada franja en huecos de tamaño fijo y la reserva exige un intervalo exactamente igual a uno de esos huecos. Un solo tamaño por franja no representa la práctica descripta, donde un mismo profesional mezcla duraciones distintas dentro del mismo día.

La invariante que no se negocia es la de ADR 0006: la exclusión `gist` de `ocupaciones_agenda` rechaza cualquier solape por profesional y nunca se debilita.

## Decisión

- **Esta ADR reemplaza en parte la resolución de PA-2.1 del 2026-12-11.** Queda reemplazada la parte «la duración la define cada franja horaria, sin tipos»: la duración de un turno la define su **tipo de turno**. Queda **vigente** la parte «sin catálogo de prestaciones»: no hay un catálogo clínico ni arancelado detrás del tipo; el tipo es solo un nombre con una duración, definido por cada profesional. Siguen vigentes sin cambio todas las demás decisiones del 2026-12-11: las reglas de negocio de agenda (RN-2.x), la exclusión de solapes como garantía final, la ventana de reserva de 15 días sin antelación mínima, el tope de turnos por documento, la invariante de que ningún cambio de configuración afecta turnos ya agendados, los recordatorios de 24 h y 2 h, el portal del paciente, el chatbot, la lectura institucional y la integración con Google Calendar.
- Cada profesional define sus propios tipos de turno en una tabla tenant `tipos_turno` (`profesional_id`, `nombre`, `duracion_minutos`, `es_primera_visita`, `visible_en_reserva`, `activo`, `orden`), con RLS, borrado lógico y auditoría como toda tabla operativa. Un turno reservado referencia un tipo (`turnos.tipo_turno_id`).
- La columna `horarios.duracion_turno_minutos` se mantiene sin cambio físico y pasa a ser la **unidad de grilla** de la franja: cuantifica los horarios de inicio posibles, ya no la duración del turno. Los inicios se anclan a `hora_inicio + n × unidad` dentro de la franja vigente, igual que hoy.
- La duración del tipo es libre entre 5 y 240 minutos y **no tiene que ser múltiplo** de la unidad de grilla. El hueco de un tipo es el intervalo exacto `[inicio, inicio + duración)`; tiene que entrar completo dentro de la franja y no solapar ocupaciones. La ocupación sigue siendo una sola fila con el intervalo exacto en `ocupaciones_agenda`, así que la exclusión de solapes no se toca.
- La disponibilidad pública se calcula **por tipo**: el paciente elige primero el tipo de turno y después ve los horarios de inicio posibles para ese tipo. La reserva exige `tipoTurnoId`. Detalle completo en la [sección 16 de la spec de etapa 2](../specs/etapa-2-agenda-de-turnos.md).
- Un tipo puede marcarse como primera visita (`es_primera_visita`): es más larga porque ahí se genera la historia clínica inicial. El dato queda disponible para la etapa 4, que especifica la generación de la historia en la primera visita; esta etapa solo conserva la marca en el turno.
- La lista completa de tipos y duraciones la define el Colegio con los profesionales (PA-2.11). El sistema no precarga ningún tipo de negocio.
- Es especificación para la próxima iteración de una etapa ya implementada: no se implementa desde esta decisión y la transición de franjas y turnos existentes queda documentada en la spec.

## Consecuencias

- El cálculo de disponibilidad cambia de «huecos de tamaño fijo por división entera de la franja» a «posiciones de inicio ancladas a la grilla, filtradas por el intervalo exacto del tipo». La función `disponibilidad` y la validación de la reserva (RN-2.3) se reescriben en esa iteración; la exclusión `gist`, los triggers de ocupación y el resto del pack de agenda no cambian.
- Un tipo cuya duración no es múltiplo de la grilla puede dejar fragmentos de minutos no aprovechables entre turnos. Se acepta: es acotado, la alternativa (exigir divisibilidad) puede dejar tipos imposibles de reservar en alguna franja, que es un fallo peor. Se recomienda documentar al profesional que elija unidades de grilla que dividan sus duraciones habituales.
- El flujo público suma la elección del tipo antes de la disponibilidad. Para no agregar una llamada más al flujo móvil, los tipos visibles viajan dentro de la respuesta de profesionales con agenda, que ya se cachea en el servidor de Next.
- Los turnos históricos sin tipo conviven con los nuevos: la columna es nullable y la visualización no depende del tipo.
- Al no haber catálogo de prestaciones, el tipo de turno no lleva precio, arancel ni codificación clínica: nada de eso entra por esta puerta.
- El permiso `tipo_turno.configurar` es Propio del profesional; presidencia y secretaría no configuran tipos, como tampoco escriben la agenda.

## Alternativas descartadas

- **Divisibilidad obligatoria con ocupación en N filas de grilla** (el turno ocupa N huecos contiguos exactos de la grilla y la duración debe ser múltiplo de la unidad): acopla cada tipo a la unidad de cada franja. Los tipos son globales del profesional y las franjas pueden tener unidades distintas; un tipo de 15 minutos quedaría imposible de reservar en una franja con unidad de 40, que es exactamente el caso de uso de la reunión. Además, partir la ocupación en N filas complica los triggers y la cancelación sin ganar nada: la exclusión opera sobre intervalos continuos exactos y no depende de la alineación.
- **Inicio en cualquier minuto, sin anclaje**: máxima flexibilidad, pero rompe el modelo de huecos exactos, multiplica las posiciones de inicio ofrecidas (payload y ruido de interfaz) y aumenta la fragmentación.
- **Grilla única por profesional** en lugar de por franja: simplifica la divisibilidad pero exige cambiar la semántica de una columna ya implementada y usada por franja, sin resolver ningún caso real mejor que la decisión adoptada.
- **Disponibilidad sin tipo, como intervalos libres máximos** (el cliente arma el hueco): traslada lógica de dominio al navegador, agranda el payload y rompe el flujo corto de tres llamadas.
- **Catálogo de prestaciones del tenant** con duración por prestación: era la alternativa original de PA-2.1. Sigue descartado: el Colegio no lo pidió y los profesionales definen sus propios nombres y duraciones.
