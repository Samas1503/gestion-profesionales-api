# Etapa 5 — Gestión económica: ingresos, gastos y fondos

Estado: no iniciada.

El estado de las cuotas de cada matriculado y su auditoría pasaron a la [etapa 6](etapa-6-cuotas-y-auditoria.md), planificada (decisión del 2026-12-08).

## Objetivo

Llevar un control ordenado de los fondos y de los ingresos y gastos del Colegio.

## Alcance

- Registro de ingresos y gastos.
- Control de fondos.
- Pruebas y capacitación breve.

Qué fondos y qué gastos entran, y de qué manera, es un punto abierto de la propuesta. Esta etapa no fija aranceles. El repositorio no documenta montos.

## Historias de usuario

- Como tesorería, quiero registrar ingresos y gastos y consultar el estado de los fondos.
- Como tesorería, quiero validar lo cargado contra los datos reales del Colegio.

## Criterios de aceptación

- Tesorería puede registrar ingresos y gastos y consultar el estado de los fondos.
- Tesorería valida la información con datos reales cargados.

## Notas para esta API

Un ingreso o un gasto es una fila de `movimientos`. El estado de fondos es la diferencia entre ingresos y gastos, no un saldo guardado aparte. `app_user` no puede corregir una fila: si la validación con datos reales pide editar, primero se cierra esa pregunta. Ningún movimiento se asocia a un asociado, y esta etapa no escribe ni lee la tabla `cuotas`, que queda vacía hasta la etapa 6.
