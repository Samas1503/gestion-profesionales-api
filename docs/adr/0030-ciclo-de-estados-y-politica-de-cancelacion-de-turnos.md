# ADR 0030 — Ciclo canónico de estados y política de cancelación de turnos

- Estado: aceptada como decisión de producto; implementación pendiente
- Fecha: 2026-12-26

## Contexto

La Oleada 1 de agenda ya está implementada y desplegada con el enum físico `nuevo`, `reservado`, `confirmado` y `cancelado`. En la práctica `reservar_turno` inserta `nuevo`, reprogramar vuelve a `nuevo` y `reservado` existe solo por compatibilidad. No existen `realizado`, `vencido` ni `modificado`, y la autogestión del paciente solo exige que el inicio sea futuro para cancelar o reprogramar.

El responsable decidió que `nuevo` no hace falta y que el ciclo debe representar los estados reales del turno: reservada, confirmada, realizada, vencida, modificada y cancelada. También pidió políticas de cancelación para no perjudicar al profesional, sin fijar todavía horas exactas ni consecuencias económicas.

## Decisión

- El modelo objetivo elimina `nuevo`. El enum técnico propuesto usa masculino singular por coherencia con el código existente: `reservado`, `confirmado`, `realizado`, `vencido`, `modificado` y `cancelado`. Las etiquetas de interfaz pueden usar las formas femeninas si UX las decide; no se mezclan ambas formas dentro del enum técnico.
- El estado inicial canónico es `reservado`. El camino principal es `reservado → confirmado → realizado`; `cancelado` es terminal. `modificado` y `vencido` quedan documentados como interpretación propuesta, no como semántica cerrada: si el primero es estado persistente o solo historial, y cómo se regulariza el segundo, quedan en PA-2.14.
- Los datos implementados deberán migrar `nuevo → reservado` cuando se haga la PR de implementación. No se inventan valores históricos `realizado`, `vencido` o `modificado` sin regla verificable.
- La cancelación y reprogramación por autogestión del paciente tendrán una ventana mínima de anticipación parametrizable. La política debe comunicarse antes de reservar y repetirse o enlazarse en recordatorios/portal cuando corresponda.
- Las cancelaciones tardías, los turnos vencidos y las inasistencias no se mezclan silenciosamente con una cancelación anticipada. Sus consecuencias exactas, la cantidad de horas y el ámbito fino de parametrización quedan en PA-2.13. No se documentan importes, multas ni penalidades económicas.

El detalle normativo completo, el diagrama y la matriz de transiciones propuesta están en la [spec de etapa 2, sección 17](../specs/etapa-2-agenda-de-turnos.md).

## Consecuencias

- La implementación vigente y `docs/openapi/v1.yaml` no cambian por esta ADR. La alineación exigirá migración del CHECK y de datos, funciones SQL, services, DTOs, contrato, portal del paciente, recordatorios, chatbot, integración Calendar y frontend.
- `docs/analisis-y-diseno/07-estados-y-actividades.md` conserva el ciclo implementado como documentación física actual; no debe leerse como el objetivo.
- La ventana de reserva de 15 días no cambia: controla hasta cuándo se puede sacar un turno nuevo y es independiente de la anticipación mínima para autogestionar un turno ya reservado.
- El profesional conserva control operativo de su agenda. Toda cancelación, reprogramación, cierre o regularización debe quedar auditada con actor y canal.

## Alternativas descartadas

- **Conservar `nuevo` y `reservado` como estados ambiguos:** reproduce la duda original sin aportar una transición real y obliga a documentar excepciones permanentes.
- **Fijar una cantidad de horas sin decisión del responsable:** inventaría una regla de negocio todavía abierta.
- **Documentar multas o penalidades económicas:** prohibido por falta de decisión y por las reglas de privacidad/condiciones comerciales del repositorio.
