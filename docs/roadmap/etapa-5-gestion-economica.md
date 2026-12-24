# Etapa 5 — Gestión económica del Colegio

Estado al 2026-12-24: no iniciada. Solo stubs/contrato objetivo donde aplique; no implementar hasta orden explícita.

## Objetivo

Llevar un control ordenado de los fondos, la recaudación y los gastos del Colegio.

## Alcance

- Registro de recaudación y gastos.
- Control de fondos y estado de cuotas de los matriculados.
- Pruebas y capacitación breve.

Qué cuotas, qué fondos y qué gastos entran, y de qué manera, es un punto abierto de la propuesta. Esta etapa no fija aranceles. El repositorio no documenta montos.

## Historias de usuario

- Como tesorería, quiero registrar ingresos y gastos y consultar el estado de los fondos.
- Como tesorería, quiero ver el estado de la cuota de cada matriculado.
- Como tesorería, quiero validar lo cargado contra los datos reales del Colegio.

## Criterios de aceptación

- Tesorería puede registrar ingresos y gastos y consultar el estado de los fondos.
- Se puede consultar el estado de las cuotas de cada matriculado.
- Tesorería valida la información con datos reales cargados.

## Notas para esta API

Un ingreso o un gasto es una fila de `movimientos`. El estado de fondos es la diferencia entre ingresos y gastos, no un saldo guardado aparte. `app_user` no puede corregir una fila: si la validación con datos reales pide editar, primero se cierra esa pregunta. `cuotas.monto` queda nulo mientras no exista el valor definido por el Colegio.
