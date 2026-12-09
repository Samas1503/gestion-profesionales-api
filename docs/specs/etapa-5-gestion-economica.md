# Etapa 5 — Gestión económica: ingresos, gastos y fondos

Estado: especificada, sin implementar.  
Fecha: 2026-12-08.

Referencias: [roadmap de la etapa](../roadmap/etapa-5-gestion-economica.md), [backlog](../backlog/etapa-5.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [roles y permisos](../roles-y-permisos.md).

> **Cambio de alcance (2026-12-08, decisión del responsable).** El registro de los pagos de cuotas de cada asociado y su auditoría salieron de esta etapa y pasaron a la [etapa 6](etapa-6-cuotas-y-auditoria.md), planificada para unos 12 meses después de la puesta en marcha y sin implementar. Esta etapa no crea, lee ni audita ningún registro de cuotas. Las historias HU-5.5 a HU-5.8, las reglas RN-5.6 a RN-5.8, el criterio CA-5.2 y las tareas T-5.4 y T-5.10 se retiraron de aquí; su numeración no se reutiliza.

## 1. Objetivo y alcance

Permitir a tesorería registrar ingresos y gastos y consultar el estado de fondos calculado desde movimientos, con validación operativa contra datos reales fuera del repo.

Criterios de la propuesta:

- CA-5.1 Tesorería puede registrar ingresos y gastos y consultar el estado de los fondos.
- ~~CA-5.2 Se puede consultar el estado de las cuotas de cada matriculado.~~ Trasladado a la etapa 6 (CA-6.1), planificada.
- CA-5.3 Tesorería valida la información con datos reales cargados.

Esta spec no fija cuotas, aranceles ni valores. Ningún ejemplo contiene montos. Un movimiento no se asocia a ningún asociado (RN-5.13).

## 2. Dentro / fuera de alcance

| Dentro                                    | Fuera                                     | Lo cubre                                 |
| ----------------------------------------- | ----------------------------------------- | ---------------------------------------- |
| Alta idempotente y listado de movimientos | Corrección/edición de movimientos         | PA-5.1, bloqueada                        |
| Resumen de fondos calculado               | Guardar saldo como tabla separada         | Rechazado; se calcula                    |
| Importador CLI de movimientos reales      | Planillas dentro del repo                 | Nunca se versionan                       |
| RLS y auditoría de movimientos            | Catálogo de conceptos                     | PA-5.2                                   |
|                                           | Registro de pagos de cuotas por asociado  | [Etapa 6](etapa-6-cuotas-y-auditoria.md) |
|                                           | Auditoría con valores anteriores y nuevos | RN-0.21; etapa 6 (PA-6.2)                |
|                                           | Vínculo cuota → movimiento                | Etapa 6 (PA-6.1)                         |
|                                           | Valores de cuotas o aranceles             | Fuera del repo                           |
|                                           | Cobro en línea o pasarela                 | Fuera del proyecto                       |
|                                           | Acceso de presidencia/secretaría/comisión | A definir en matriz                      |

## 3. Roles

| Rol         | Qué hace en esta etapa                 | Fuente                     |
| ----------- | -------------------------------------- | -------------------------- |
| tesoreria   | Registra movimientos y consulta fondos | Matriz: finanzas en Sí     |
| presidencia | Sin acceso                             | A definir; deny by default |
| secretaria  | Sin acceso                             | A definir; deny by default |
| comision    | Sin acceso                             | A definir; deny by default |
| profesional | Sin acceso                             | Matriz: No                 |
| paciente    | Sin acceso                             | Matriz: No                 |
| público     | Sin acceso                             | Matriz: No                 |

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-5.1 — Registrar ingreso

Traza a CA-5.1.

**Dado** tesorería autenticada.  
**Cuando** envía `POST /v1/finanzas/movimientos` con `Idempotency-Key` y body `{"tipo":"ingreso","concepto":"Concepto de prueba","monto":"<monto>","fecha":"<aaaa-mm-dd>"}`.  
**Entonces** recibe `201 Movimiento` con `id` y `registradoEn`.  
**Y cuando** reintenta con la misma clave y cuerpo, **entonces** recibe la misma respuesta y la base contiene exactamente una fila para esa clave de idempotencia.  
**Y cuando** reintenta sin clave, **entonces** recibe `428 IDEMPOTENCIA_REQUERIDA`.

En los DTOs `<monto>` representa un string decimal con hasta 2 decimales en entradas y exactamente 2 decimales en respuestas. No se documentan valores concretos.

### HU-5.2 — Registrar gasto

Traza a CA-5.1.

**Dado** tesorería autenticada.  
**Cuando** envía `POST /v1/finanzas/movimientos` con tipo `gasto` y una `Idempotency-Key` nueva.  
**Entonces** recibe `201 Movimiento` y una consulta posterior con `tipo=gasto` devuelve `200` incluyendo ese `id`.

### HU-5.3 — Listar movimientos por rango y tipo

Traza a CA-5.1.

**Dado** movimientos de ingreso y gasto dentro y fuera de un rango.  
**Cuando** tesorería envía `GET /v1/finanzas/movimientos?desde=<fecha>&hasta=<fecha>&tipo=gasto`.  
**Entonces** recibe `200 Pagina<Movimiento>` solo con gastos del rango, ordenados por `fecha desc, id`.

### HU-5.4 — Estado de fondos

Traza a CA-5.1.

**Dado** movimientos cargados.  
**Cuando** tesorería envía `GET /v1/finanzas/resumen?desde=<fecha>&hasta=<fecha>`.  
**Entonces** recibe `200 ResumenFondos` con `totalIngresos`, `totalGastos`, `saldo` del rango y `saldoAcumulado` hasta `hasta`, todos como string decimal exacto.

### HU-5.9 — Validación con datos reales

Traza a CA-5.3.

**Dado** un CSV real fuera del repo.  
**Cuando** el responsable ejecuta el importador en simulación y después en aplicación con resoluciones completas.  
**Entonces** el modo `aplicar` termina con código 0 e imprime el conteo de movimientos; el conteo en base coincide con el reporte; existe una fila de auditoría `finanzas.importar` con ese conteo y sin montos; `GET /v1/finanzas/resumen` devuelve totales iguales a los del reporte del importador. La validación de tesorería con datos reales es una nota operativa de aceptación fuera de este criterio. Ningún dato real queda en git ni en evidencia del repo.

### HU-5.10 — Otros roles sin acceso

Traza a CA-5.1.

**Dado** secretaría o profesional autenticado.  
**Cuando** envía `GET /v1/finanzas/movimientos`.  
**Entonces** recibe `403 SIN_PERMISO`.  
**Y dado** una request sin token, **cuando** consulta, **entonces** recibe `401 NO_AUTENTICADO`.

## 5. Reglas de negocio

- RN-5.1 Monto de entrada: string decimal `^[0-9]{1,12}(\.[0-9]{1,2})?$`. En movimientos debe ser mayor que cero; la base admite cero pero la API lo rechaza como propuesta. Las respuestas usan forma canónica con exactamente 2 decimales; `saldo` y `saldoAcumulado` pueden ser negativos y cumplen `^-?[0-9]+\.[0-9]{2}$`. Nunca float; se transporta como string y se suma como `numeric` en Postgres.
- RN-5.2 Movimientos append-only: sin UPDATE ni DELETE. Corrección bloqueada por PA-5.1.
- RN-5.3 Estado de fondos = suma de ingresos menos suma de gastos calculada en SQL sobre `movimientos` del tenant. No se guarda saldo. `saldo` es del rango y `saldoAcumulado` llega hasta `hasta`.
- RN-5.4 `fecha` es date de negocio. Fechas futuras se permiten como la base permite hoy; restricción queda bloqueada por PA-5.4.
- RN-5.5 `concepto` texto de 2 a 200. Catálogo: PA-5.2.
- RN-5.9 `Idempotency-Key` requerida en alta de movimiento.
- RN-5.10 Toda escritura se audita (`movimiento.registrar`, `finanzas.importar`). `detalle` tiene solo nombres de campos y conteos, nunca valores ni montos (RN-0.21, sin excepción). La auditoría vive únicamente en la tabla `auditoria` (RLS, lectura solo presidencia), nunca en logs.
- RN-5.11 `monto` de los movimientos es siempre un dato cargado por tesorería (POST o importador). Nunca hay default, cálculo ni valor tomado de configuración. Los ejemplos solo usan el placeholder `<monto>`.
- RN-5.12 Importador: mismas reglas que etapa 1. CSV fuera del repo, simular/aplicar, corre como `app_user`, no escribe rutas dentro del repo, una transacción por corrida. No se arrastra saldo sin conciliar: se cargan movimientos y el saldo sale de la suma. El importador no lee ni crea filas de `cuotas`.
- RN-5.13 Un movimiento no se asocia a un asociado: no hay campo de profesional, matrícula ni documento, y `concepto` no debe nombrar a un asociado ni registrar el pago de la cuota de una persona. Si el Colegio quiere reflejar la recaudación, lo hace como un ingreso agregado sin desglose por asociado. El control por asociado es de la etapa 6.

`matriculados.csv` y cualquier planilla nunca entran al repo.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `supabase/migrations/<timestamp>_etapa5_finanzas_roles.sql`.

Cambios:

1. Política RESTRICTIVE en `movimientos`: todas las operaciones solo si `app.tiene_rol('tesoreria')`.
2. Índice `movimientos (tenant_id, fecha)` si no existe uno equivalente.
3. Sin columnas nuevas ni tablas nuevas.

La tabla `cuotas` de la migración inicial queda **vacía y sin uso**: esta etapa no la escribe, no la lee, no la expone y ninguna migración, seed ni fixture la llena. Pertenece a la [etapa 6](etapa-6-cuotas-y-auditoria.md) (PA-6.3 decide qué se hace con ella).

Diseño tentativo no migrado: `revierte_movimiento_id` para correcciones. Solo se implementa cuando se cierre PA-5.1.

Si aparecieran tablas nuevas, deben cumplir tenant NOT NULL, FK compuestas, índice de FK, ENABLE/FORCE RLS, política por tenant, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

## 7. Endpoints de la API

Todos requieren rol `tesoreria` y throttler `global`.

| Método | Ruta                       | Descripción       |
| ------ | -------------------------- | ----------------- |
| GET    | `/v1/finanzas/movimientos` | lista movimientos |
| POST   | `/v1/finanzas/movimientos` | alta idempotente  |
| GET    | `/v1/finanzas/resumen`     | estado de fondos  |

DTOs:

`MovimientoAlta`:

| Campo    | Tipo                 | Regla                                        |
| -------- | -------------------- | -------------------------------------------- |
| tipo     | enum `ingreso/gasto` | requerido                                    |
| concepto | string               | 2 a 200                                      |
| monto    | string decimal       | requerido, mayor que cero, hasta 2 decimales |
| fecha    | date                 | requerida                                    |

`Movimiento`: `id`, `tipo`, `concepto`, `monto` string decimal canónico `^[0-9]+\.[0-9]{2}$`, `fecha`, `registradoEn`.

`ResumenFondos`: `desde`, `hasta`, `totalIngresos`, `totalGastos`, `saldo`, `saldoAcumulado`; todos los montos como string decimal canónico con 2 decimales, y `saldo`/`saldoAcumulado` con signo negativo permitido.

Fichas:

- `GET /v1/finanzas/movimientos`: operationId `listMovimientos`; query `desde`, `hasta`, `tipo`, `limite`, `cursor`. Orden `fecha desc,id`. 200 `Pagina<Movimiento>`.
- `POST /v1/finanzas/movimientos`: `Idempotency-Key` requerida. 201 `Movimiento`; errores 400, 401, 403, 409, 428.
- `GET /v1/finanzas/resumen`: operationId `getResumenFondos`; query `desde`, `hasta` requeridas. 200 `ResumenFondos`.

### Cambios al contrato `docs/openapi/v1.yaml`

Agregar header `Idempotency-Key` en `createMovimiento`. Separar `MovimientoAlta` de `Movimiento` y agregar `id`, `registradoEn`. Agregar schemas `ResumenFondos` y `Pagina`. Errores a `Problema`. Se quitó `GET /v1/finanzas/cuotas` (`listCuotas`) de `openapi/v1.yaml`: la API de cuotas es de la etapa 6 y su contrato planificado vive en esa spec.

## 8. Validaciones y errores

| Campo            | Regla                                                  |
| ---------------- | ------------------------------------------------------ |
| tipo movimiento  | `ingreso` o `gasto`                                    |
| concepto         | 2 a 200 caracteres                                     |
| monto movimiento | entrada mayor que cero; respuesta `^[0-9]+\.[0-9]{2}$` |
| saldos           | respuesta canónica `^-?[0-9]+\.[0-9]{2}$`              |
| fecha            | date válido                                            |
| Idempotency-Key  | UUID; requerida en alta de movimiento                  |

| Código                 | Status | Cuándo                            |
| ---------------------- | ------ | --------------------------------- |
| IDEMPOTENCIA_CONFLICTO | 409    | misma clave con cuerpo distinto   |
| IDEMPOTENCIA_REQUERIDA | 428    | falta clave en alta de movimiento |
| SIN_PERMISO            | 403    | rol distinto de tesorería         |

## 9. Seguridad y privacidad

| Amenaza                            | Mitigación concreta                                                                              | Test                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Manipulación de montos             | decimal string validado, sin float, sumas SQL                                                    | `test/unit/monto-decimal.spec.ts`                                                     |
| Doble registro por reintento       | Idempotency-Key requerida                                                                        | `test/e2e/movimientos-idempotencia.e2e-spec.ts`                                       |
| Alteración o repudio               | append-only y auditoría con actor                                                                | `test/rls/movimientos-append-only.spec.ts`                                            |
| Acceso de otros roles              | RLS RESTRICTIVE y RolesGuard                                                                     | `test/rls/finanzas.rls-spec.ts`                                                       |
| IDOR entre tenants                 | RLS, FK compuestas y 404                                                                         | `test/rls/finanzas.rls-spec.ts`                                                       |
| Fuga de montos en logs o auditoría | auditoría solo con nombres de campos y conteos, sin valores; cuerpos y montos prohibidos en logs | `test/unit/logging.interceptor.spec.ts`, `test/e2e/auditoria-sin-valores.e2e-spec.ts` |
| Registro de pagos por asociado     | sin tabla, endpoint ni campo de asociado en movimientos (RN-5.13); `cuotas` vacía                | `test/rls/finanzas.rls-spec.ts`, revisión de contrato                                 |
| Datos reales en git                | importador fuera del repo y `.gitignore`                                                         | test del importador                                                                   |
| Exportación indebida               | no hay endpoint de export                                                                        | revisión de contrato                                                                  |

Marco legal: Ley 25.326. Los movimientos son datos contables del Colegio y no se asocian a matriculados (RN-5.13); aun así el acceso queda restringido a tesorería. Los datos de cuotas por asociado, que sí son personales, no se tratan en esta etapa.

## 10. Requisitos no funcionales

| Requisito | Objetivo propuesto                           |
| --------- | -------------------------------------------- |
| Listados  | p95 ≤ 300 ms                                 |
| Alta      | p95 ≤ 500 ms                                 |
| Resumen   | p95 ≤ 500 ms con 10.000 movimientos          |
| Exactitud | resumen igual a suma exacta, tolerancia cero |

## 11. Estrategia de tests

- Unit: validación decimal como tabla de casos válidos e inválidos.
- Integración: suma SQL con `numeric` e idempotencia.
- RLS: solo tesorería; UPDATE/DELETE de movimientos rechazado por privilegio.
- E2E: cada HU.
- Contrato: operations y schemas; no existe ninguna ruta `/v1/finanzas/cuotas`.
- Seguridad: matriz de roles; doble POST con misma clave produce una sola fila; la fila de auditoría de un movimiento no contiene monto ni concepto.
- Datos: ningún seed, fixture, migración ni importador de esta etapa inserta filas en `cuotas` (test que cuenta filas en 0 tras la suite).
- Propiedades si PA-0.7: para listas generadas de movimientos como enteros de centavos convertidos a string, `saldo = ingresos - gastos` exacto; el resumen no depende del orden; rangos disjuntos se suman; roundtrip usando la forma canónica de exactamente 2 decimales.

## 12. Dependencias

- Etapa 0 para tenant, roles, idempotencia y auditoría. Ya no depende de la etapa 1.
- Frontend `/panel/finanzas`.

Inconsistencia con el frontend: el frontend espera `/v1/movimientos`; el backend define `/v1/finanzas/movimientos`. La guardia actual del panel no distingue tesorería, mientras la API responde 403 a otros roles.

## 13. Riesgos y mitigaciones

| Riesgo                                                                  | Mitigación                                                                         |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Necesidad de corregir errores de carga                                  | PA-5.1 antes de implementar corrección; mientras tanto operación manual controlada |
| Conceptos inconsistentes                                                | PA-5.2                                                                             |
| Que el concepto de un movimiento termine registrando pagos por asociado | RN-5.13, advertencia en el frontend y revisión de tesorería                        |
| Fecha futura accidental                                                 | PA-5.4; por ahora permitida y auditada                                             |
| Valores económicos en documentación                                     | prohibición explícita; `monto` nullable                                            |

## 14. Preguntas abiertas

- [PA-5.1](../preguntas-abiertas.md#economia): corrección por contra-asiento o edición.
- [PA-5.2](../preguntas-abiertas.md#economia): catálogo de conceptos o texto libre.
- [PA-5.4](../preguntas-abiertas.md#economia): movimientos con fecha futura.
- Existente: [qué fondos y gastos se controlan](../preguntas-abiertas.md#economia).
- Trasladadas a la etapa 6: PA-6.1 (antes PA-5.3), PA-6.2 y PA-6.3, formato de período y vista del profesional. Ver [preguntas abiertas](../preguntas-abiertas.md#cuotas-y-auditoría-etapa-6-planificada).

## 15. Desglose de tareas

| Tarea  | Trabajo                                    | Terminado cuando                             |
| ------ | ------------------------------------------ | -------------------------------------------- |
| T-5.1  | Migración de política RESTRICTIVE e índice | RLS de tesorería pasa en CI                  |
| T-5.2  | Movimientos repository/service/controller  | HU-5.1 a HU-5.3 pasan                        |
| T-5.3  | Resumen de fondos                          | HU-5.4 pasa con exactitud decimal            |
| T-5.4  | _(retirada, pasó a la etapa 6)_            | —                                            |
| T-5.5  | Idempotencia de movimientos                | Doble POST con misma clave produce una fila  |
| T-5.6  | Importador en simulación y aplicación      | HU-5.9 pasa sin escribir datos en repo       |
| T-5.7  | Contrato YAML                              | `openapi:diff` sin diferencias implementadas |
| T-5.8  | Corrección de movimientos                  | Bloqueada por PA-5.1                         |
| T-5.9  | Catálogo de conceptos                      | Bloqueada por PA-5.2                         |
| T-5.10 | _(retirada, pasó a la etapa 6)_            | —                                            |
| T-5.11 | Restricción de fechas futuras              | Bloqueada por PA-5.4                         |
