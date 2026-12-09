# Etapa 6 — Cuotas y auditoría de pagos

Estado: **planificada, no implementar hasta su aprobación (~1 año después de la puesta en marcha).**

Decisión del responsable del 2026-12-08: el registro de los pagos de cuotas de cada asociado y su auditoría salen de la etapa 5 y quedan para una sexta etapa. Es solo un plan: no hay código, endpoints, migraciones, seeds ni registros de pagos de cuotas.

## Objetivo

Cuando se apruebe, llevar el estado de la cuota de cada matriculado por período y auditar sus cambios.

## Alcance previsto

- Alta y consulta de cuotas por matriculado y período, con estado `pendiente` o `pagada`.
- Auditoría de los cambios de cada cuota, con el alcance que decida el Colegio (PA-6.2).
- Eventual vínculo entre el pago de una cuota y un movimiento de ingreso (PA-6.1).

Esta etapa no fija aranceles. El repositorio no documenta montos.

## Criterios de aceptación previstos

- Se puede consultar el estado de las cuotas de cada matriculado (antes CA-5.2).
- Cada cambio de una cuota queda auditado.

## Notas para esta API

La tabla `cuotas` existe vacía en la migración inicial y no se usa hasta que esta etapa se apruebe. Detalle en la [spec de la etapa 6](../specs/etapa-6-cuotas-y-auditoria.md).
