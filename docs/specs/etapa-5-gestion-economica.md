# Etapa 5 — Gestión económica del Colegio

Estado al 2026-12-24: especificada, sin implementar. El runtime solo expone stubs denegados/501 y el contrato marca las operaciones objetivo con `x-implementado: false`.\
Fecha de especificación inicial: 2026-12-08.

Referencias: [roadmap de la etapa](../roadmap/etapa-5-gestion-economica.md), [backlog](../backlog/etapa-5.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 ya está implementado: cuando esta etapa se implemente, `movimientos` y `cuotas` pertenecen al schema tenant de cada institución. Las referencias a tablas en `public` de esta spec son del diseño compartido original y se interpretan corregidas por esa separación.

## 1. Objetivo y alcance

Permitir a tesorería registrar ingresos y gastos, consultar el estado de fondos calculado desde movimientos y controlar el estado de cuotas de cada matriculado, con validación operativa contra datos reales fuera del repo.

Criterios de la propuesta:

- CA-5.1 Tesorería puede registrar ingresos y gastos y consultar el estado de los fondos.
- CA-5.2 Se puede consultar el estado de las cuotas de cada matriculado.
- CA-5.3 Tesorería valida la información con datos reales cargados.

Esta spec no fija cuotas, aranceles ni valores. Ningún ejemplo contiene montos.

## 2. Dentro / fuera de alcance

| Dentro                                    | Fuera                                     | Lo cubre                                              |
| ----------------------------------------- | ----------------------------------------- | ----------------------------------------------------- |
| Alta idempotente y listado de movimientos | Corrección/edición de movimientos         | PA-5.1, bloqueada                                     |
| Resumen de fondos calculado               | Guardar saldo como tabla separada         | Rechazado; se calcula                                 |
| Cuotas por período, estado y profesional  | Valores de cuotas o aranceles             | Fuera del repo; `monto` nulo hasta definición externa |
| Alta y cambio de estado de cuota          | Cobro en línea o pasarela                 | Fuera del proyecto                                    |
| Importador CLI de datos reales            | Planillas dentro del repo                 | Nunca se versionan                                    |
| RLS y auditoría                           | Catálogo de conceptos                     | PA-5.2                                                |
|                                           | Vínculo automático cuota → movimiento     | PA-5.3                                                |
|                                           | Profesional viendo su cuota               | Pregunta existente                                    |
|                                           | Acceso de presidencia/secretaría/comisión | A definir en matriz                                   |

## 3. Roles

| Rol         | Qué hace en esta etapa                                  | Fuente                     |
| ----------- | ------------------------------------------------------- | -------------------------- |
| tesoreria   | Registra movimientos, consulta fondos y gestiona cuotas | Matriz: finanzas en Sí     |
| presidencia | Sin acceso                                              | A definir; deny by default |
| secretaria  | Sin acceso                                              | A definir; deny by default |
| profesional | Sin acceso, incluso a su cuota                          | Pregunta existente         |
| paciente    | Sin acceso                                              | Matriz: No                 |
| público     | Sin acceso                                              | Matriz: No                 |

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

### HU-5.5 — Cuotas por período y estado

Traza a CA-5.2.

**Dado** cuotas de distintos profesionales.  
**Cuando** tesorería envía `GET /v1/finanzas/cuotas?periodo=<periodo>&estado=pendiente`.  
**Entonces** recibe `200 Pagina<Cuota>` con matriculado, período, estado y `monto` nullable.

### HU-5.6 — Cuotas de un matriculado

Traza a CA-5.2.

**Dado** un matriculado con varias cuotas.  
**Cuando** tesorería envía `GET /v1/finanzas/cuotas?profesionalId=<uuid>`.  
**Entonces** recibe `200` solo con cuotas de ese matriculado.

### HU-5.7 — Registrar cuota

Traza a CA-5.2.

**Dado** un matriculado sin cuota para un período.  
**Cuando** tesorería envía `POST /v1/finanzas/cuotas` con `{"profesionalId":"<uuid>","periodo":"PERIODO-PRUEBA"}`.  
**Entonces** recibe `201 Cuota` con `estado: "pendiente"` y `monto: null`.  
**Y cuando** repite el mismo período para ese matriculado, **entonces** recibe `409 CUOTA_EXISTENTE`.

### HU-5.8 — Cambiar estado de cuota

Traza a CA-5.2.

**Dado** una cuota pendiente.  
**Cuando** tesorería envía `PATCH /v1/finanzas/cuotas/{cuotaId}` con `{"estado":"pagada"}`.  
**Entonces** recibe `200 Cuota` y existe una fila de auditoría `cuota.cambiar_estado` con `detalle.cambios.estado.anterior = "pendiente"` y `detalle.cambios.estado.nuevo = "pagada"`. Si también cambia `monto`, la acción es `cuota.actualizar` y `detalle.cambios.monto` contiene `anterior` y `nuevo`.

### HU-5.9 — Validación con datos reales

Traza a CA-5.3.

**Dado** un CSV real fuera del repo.  
**Cuando** el responsable ejecuta el importador en simulación y después en aplicación con resoluciones completas.  
**Entonces** el modo `aplicar` termina con código 0 e imprime conteos de movimientos y cuotas; los conteos en base coinciden con el reporte; existe una fila de auditoría `finanzas.importar` con esos conteos y sin montos; `GET /v1/finanzas/resumen` devuelve totales iguales a los del reporte del importador. La validación de tesorería con datos reales es una nota operativa de aceptación fuera de este criterio. Ningún dato real queda en git ni en evidencia del repo.

### HU-5.10 — Otros roles sin acceso

Traza a CA-5.1 y CA-5.2.

**Dado** secretaría o profesional autenticado.  
**Cuando** envía `GET /v1/finanzas/movimientos` o `GET /v1/finanzas/cuotas`.  
**Entonces** recibe `403 SIN_PERMISO`.  
**Y dado** una request sin token, **cuando** consulta, **entonces** recibe `401 NO_AUTENTICADO`.

## 5. Reglas de negocio

- RN-5.1 Monto de entrada: string decimal `^[0-9]{1,12}(\.[0-9]{1,2})?$`. En movimientos debe ser mayor que cero; la base admite cero pero la API lo rechaza como propuesta. En cuotas puede ser cero o nulo. Las respuestas usan forma canónica con exactamente 2 decimales; `saldo` y `saldoAcumulado` pueden ser negativos y cumplen `^-?[0-9]+\.[0-9]{2}$`. Nunca float; se transporta como string y se suma como `numeric` en Postgres.
- RN-5.2 Movimientos append-only: sin UPDATE ni DELETE. Corrección bloqueada por PA-5.1.
- RN-5.3 Estado de fondos = suma de ingresos menos suma de gastos calculada en SQL sobre `movimientos` del tenant. No se guarda saldo. `saldo` es del rango y `saldoAcumulado` llega hasta `hasta`.
- RN-5.4 `fecha` es date de negocio. Fechas futuras se permiten como la base permite hoy; restricción queda bloqueada por PA-5.4.
- RN-5.5 `concepto` texto de 2 a 200. Catálogo: PA-5.2.
- RN-5.6 Cuota única por `(tenant, profesional, período)`. Repetida: `409 CUOTA_EXISTENTE`.
- RN-5.7 `periodo` texto de 1 a 20 con `^[0-9A-Za-z-]+$` hasta cerrar la pregunta existente de formato.
- RN-5.8 Estados de cuota: `pendiente` y `pagada`. No existe `vencida` porque no está pedida.
- RN-5.9 `Idempotency-Key` requerida en alta de movimiento; opcional en alta de cuota y cambio de estado.
- RN-5.10 Toda escritura se audita (`movimiento.registrar`, `cuota.registrar`, `cuota.cambiar_estado` o `cuota.actualizar`). En cuotas, `detalle` tiene solo los campos cambiados con la forma `{ "cambios": { "estado": { "anterior": …, "nuevo": … }, "monto": { "anterior": …, "nuevo": … } } }`. Esa información va únicamente en la tabla `auditoria` (RLS, lectura solo presidencia), nunca en logs.
- RN-5.11 `monto` de movimientos y cuotas es siempre un dato cargado por tesorería (POST/PATCH o importador). Nunca hay default, cálculo ni valor tomado de configuración. En la cuota es null hasta que tesorería lo cargue. Los ejemplos solo usan `null` o el placeholder `<monto>`.
- RN-5.12 Importador: mismas reglas que etapa 1. CSV fuera del repo, simular/aplicar, corre como `app_user`, no escribe rutas dentro del repo, una transacción por corrida. No se arrastra saldo sin conciliar: se cargan movimientos y cuotas y el saldo sale de la suma.

`matriculados.csv` y cualquier planilla nunca entran al repo.

## 6. Cambios al modelo de datos

**Corrección de cotejo 2026-12-24:** las tablas `movimientos` y `cuotas` **no existen** en las migraciones tenant vigentes. Por eso la primera migración de la etapa no puede limitarse a políticas/CHECK/índices: debe crear el pack completo. La referencia original a `supabase/migrations/` y a tablas compartidas de la línea legacy no se aplica; desde ADR 0020 el pack se crea como `db/migrations/tenant/<timestamp>_etapa5_finanzas.sql` dentro del schema de cada institución.

Diseño conceptual —no crear en esta rama—:

```sql
CREATE TABLE {{schema}}.movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  tipo text NOT NULL CHECK (tipo IN ('ingreso','gasto')),
  concepto text NOT NULL CHECK (char_length(concepto) BETWEEN 2 AND 200),
  monto numeric(14,2) NOT NULL CHECK (monto >= 0),
  fecha date NOT NULL,
  registrado_por uuid,                  -- usuario tesorería; nulo en importación sistema
  registrado_en timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CONSTRAINT movimientos_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);

CREATE TABLE {{schema}}.cuotas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  profesional_id uuid NOT NULL,
  periodo text NOT NULL CHECK (periodo ~ '^[0-9A-Za-z-]{1,20}$'),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','pagada')),
  monto numeric(14,2) CHECK (monto IS NULL OR monto >= 0),
  registrada_por uuid,
  actualizada_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, profesional_id, periodo),
  FOREIGN KEY (tenant_id, profesional_id)
    REFERENCES {{schema}}.profesionales (tenant_id, id),
  CONSTRAINT cuotas_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid)
);
```

Reglas físicas mínimas:

- `movimientos` es append-only: `GRANT SELECT, INSERT` y `REVOKE UPDATE, DELETE` para `app_user`; no lleva borrado lógico ni corrección hasta cerrar PA-5.1. La base admite cero porque puede venir de una conciliación histórica, pero la API lo rechaza según RN-5.1.
- `cuotas` admite `INSERT`/`UPDATE` acotado por aplicación y RLS; `REVOKE DELETE` para `app_user`. No hay borrado lógico mientras `cuota.eliminar` siga `a_definir` en la matriz.
- Índices mínimos: `movimientos (tenant_id, fecha DESC, id)`, `cuotas (tenant_id, periodo, estado)` y la unicidad `(tenant_id, profesional_id, periodo)`; `cuotas` además índice de su FK de profesional.
- `registrado_por`, `registrada_por` y `actualizada_por` son referencias lógicas a `public.usuarios.id`, no FK: siguen la convención de enlaces a control plane usada en legajos. La trazabilidad completa queda en auditoría.
- Ambas tablas llevan `ENABLE` y `FORCE ROW LEVEL SECURITY`, política de aislamiento por tenant y políticas restrictivas por rol. Lectura/escritura solo si `app.tiene_rol('tesoreria')` o `app.tiene_rol('sistema')`; `sistema` existe para importación/operación controlada, no como rol de usuario.
- Grants explícitos a `app_user` y ninguno a `anon`/`authenticated`. Si el pack necesita funciones definidor, recibe sus políticas `*_definidor` como el resto de los templates tenant.
- Ningún seed crea montos ni cuotas: los valores solo entran por tesorería o por importación conciliada fuera del repo.

Diseño tentativo no migrado: `revierte_movimiento_id` para correcciones y `cuotas.movimiento_id` para vínculo automático. Solo se implementan cuando se cierren PA-5.1 y PA-5.3. El vínculo de cobros de inscripciones de la etapa 3 se decide junto con ese diseño para no crear dos mecanismos de conciliación distintos.

## 7. Endpoints de la API

Todos requieren rol `tesoreria` y throttler `global`.

| Método | Ruta                            | Descripción            |
| ------ | ------------------------------- | ---------------------- |
| GET    | `/v1/finanzas/movimientos`      | lista movimientos      |
| POST   | `/v1/finanzas/movimientos`      | alta idempotente       |
| GET    | `/v1/finanzas/resumen`          | estado de fondos       |
| GET    | `/v1/finanzas/cuotas`           | lista cuotas           |
| POST   | `/v1/finanzas/cuotas`           | alta de cuota          |
| PATCH  | `/v1/finanzas/cuotas/{cuotaId}` | cambio de estado/monto |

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

`CuotaAlta`:

| Campo         | Tipo                    | Regla                         |
| ------------- | ----------------------- | ----------------------------- |
| profesionalId | uuid                    | requerido                     |
| periodo       | string                  | 1 a 20, `^[0-9A-Za-z-]+$`     |
| estado        | enum `pendiente/pagada` | opcional, default `pendiente` |
| monto         | string decimal o null   | opcional, hasta 2 decimales   |

`Cuota`: `id`, `profesional: {id,nombreCompleto,matricula}`, `periodo`, `estado`, `monto` string decimal canónico `^[0-9]+\.[0-9]{2}$` o null, `actualizadaEn`.

`CuotaCambios`: `estado` opcional con valores `pendiente` o `pagada`; `monto` opcional. Al menos un campo requerido.

Fichas:

- `GET /v1/finanzas/movimientos`: operationId `listMovimientos`; query `desde`, `hasta`, `tipo`, `limite`, `cursor`. Orden `fecha desc,id`. 200 `Pagina<Movimiento>`.
- `POST /v1/finanzas/movimientos`: `Idempotency-Key` requerida. 201 `Movimiento`; errores 400, 401, 403, 409, 428.
- `GET /v1/finanzas/resumen`: operationId `getResumenFondos`; query `desde`, `hasta` requeridas. 200 `ResumenFondos`.
- `GET /v1/finanzas/cuotas`: operationId `listCuotas`; query `periodo`, `estado`, `profesionalId`, `limite`, `cursor`. 200 `Pagina<Cuota>`.
- `POST /v1/finanzas/cuotas`: `Idempotency-Key` opcional. 201; `409 CUOTA_EXISTENTE`; `422 REFERENCIA_INVALIDA`.
- `PATCH /v1/finanzas/cuotas/{cuotaId}`: 200; 404 si no existe o es de otro tenant.

### Cambios al contrato `docs/openapi/v1.yaml`

Estado verificado al 2026-12-24: el YAML ya contiene `GET/POST /v1/finanzas/movimientos`, `GET /v1/finanzas/resumen` y `GET /v1/finanzas/cuotas`, todos con `x-implementado: false`. No contiene todavía `POST /v1/finanzas/cuotas` ni `PATCH /v1/finanzas/cuotas/{cuotaId}`, y sus operaciones existentes son resúmenes mínimos sin schemas completos. Esas diferencias son deuda contractual de la etapa, no implementación vigente.

Cuando se implemente, el mismo cambio debe completar el contrato: header `Idempotency-Key` en `createMovimiento`; separación de `MovimientoAlta`/`Movimiento`; schemas `ResumenFondos`, `Cuota`, `CuotaAlta`, `CuotaCambios` y `Pagina`; operaciones `createCuota` y `updateCuota`; filtros, cursores, errores `Problema` y respuestas exactas. Mientras no exista runtime, cualquier operación agregada antes debe conservar `x-implementado: false`.

## 8. Validaciones y errores

| Campo            | Regla                                                  |
| ---------------- | ------------------------------------------------------ |
| tipo movimiento  | `ingreso` o `gasto`                                    |
| concepto         | 2 a 200 caracteres                                     |
| monto movimiento | entrada mayor que cero; respuesta `^[0-9]+\.[0-9]{2}$` |
| saldos           | respuesta canónica `^-?[0-9]+\.[0-9]{2}$`              |
| monto cuota      | null o respuesta canónica `^[0-9]+\.[0-9]{2}$`         |
| fecha            | date válido                                            |
| periodo          | 1 a 20, caracteres permitidos                          |
| estado cuota     | `pendiente` o `pagada`                                 |
| Idempotency-Key  | UUID; requerida en alta de movimiento                  |

| Código                 | Status | Cuándo                                 |
| ---------------------- | ------ | -------------------------------------- |
| CUOTA_EXISTENTE        | 409    | misma cuota para profesional y período |
| IDEMPOTENCIA_CONFLICTO | 409    | misma clave con cuerpo distinto        |
| IDEMPOTENCIA_REQUERIDA | 428    | falta clave en alta de movimiento      |
| REFERENCIA_INVALIDA    | 422    | profesional inexistente en tenant      |
| SIN_PERMISO            | 403    | rol distinto de tesorería              |
| NO_ENCONTRADO          | 404    | cuota inexistente o de otro tenant     |

## 9. Seguridad y privacidad

| Amenaza                      | Mitigación concreta                                                                 | Test                                            |
| ---------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| Manipulación de montos       | decimal string validado, sin float, sumas SQL                                       | `test/unit/monto-decimal.spec.ts`               |
| Doble registro por reintento | Idempotency-Key requerida                                                           | `test/e2e/movimientos-idempotencia.e2e-spec.ts` |
| Alteración o repudio         | append-only y auditoría con actor                                                   | `test/rls/movimientos-append-only.spec.ts`      |
| Acceso de otros roles        | RLS RESTRICTIVE y RolesGuard                                                        | `test/rls/finanzas.rls-spec.ts`                 |
| IDOR entre tenants           | RLS, FK compuestas y 404                                                            | `test/rls/finanzas.rls-spec.ts`                 |
| Fuga de montos en logs       | auditoría solo en tabla; cuerpos, montos y datos del matriculado prohibidos en logs | `test/unit/logging.interceptor.spec.ts`         |
| Datos reales en git          | importador fuera del repo y `.gitignore`                                            | test del importador                             |
| Exportación indebida         | no hay endpoint de export                                                           | revisión de contrato                            |

Marco legal: Ley 25.326. Estado de cuota y movimientos asociados a matriculados son datos personales con finalidad administrativa del Colegio; acceso restringido a tesorería.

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
- Contrato: operations y schemas.
- Seguridad: matriz de roles; doble POST con misma clave produce una sola fila.
- Propiedades si PA-0.7: para listas generadas de movimientos como enteros de centavos convertidos a string, `saldo = ingresos - gastos` exacto; el resumen no depende del orden; rangos disjuntos se suman; roundtrip usando la forma canónica de exactamente 2 decimales.

## 12. Dependencias

- Etapa 0 y etapa 1 para tenant, roles y profesionales.
- Frontend `/panel/finanzas`.

Cotejo frontend al 2026-12-24: la spec actual del frontend ya usa `/v1/finanzas/movimientos` y `/v1/finanzas/cuotas`, por lo que la inconsistencia histórica de rutas quedó superada. Sigue pendiente como punto espejo que esa documentación puede decir que las operaciones no existen en `v1.yaml`, mientras el backend ya las conserva como objetivos explícitos con `x-implementado: false`; al implementar la etapa hay que sincronizar ambos lados. La guardia/visibilidad del panel debe seguir saliendo de `/v1/auth/me` y no de una suposición local de rol.

## 13. Riesgos y mitigaciones

| Riesgo                                      | Mitigación                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Necesidad de corregir errores de carga      | PA-5.1 antes de implementar corrección; mientras tanto operación manual controlada |
| Conceptos inconsistentes                    | PA-5.2                                                                             |
| Duplicación entre cuota pagada y movimiento | PA-5.3                                                                             |
| Fecha futura accidental                     | PA-5.4; por ahora permitida y auditada                                             |
| Valores económicos en documentación         | prohibición explícita; `monto` nullable                                            |

## 14. Preguntas abiertas

- [PA-5.1](../preguntas-abiertas.md#economía): corrección por contra-asiento o edición.
- [PA-5.2](../preguntas-abiertas.md#economía): catálogo de conceptos o texto libre.
- [PA-5.3](../preguntas-abiertas.md#economía): pago de cuota generando movimiento automático.
- [PA-5.4](../preguntas-abiertas.md#economía): movimientos con fecha futura.
- Existentes: [qué se controla, formato de período y si el profesional ve su cuota](../preguntas-abiertas.md#economía).

## 15. Desglose de tareas

| Tarea  | Trabajo                                         | Terminado cuando                                                  |
| ------ | ----------------------------------------------- | ----------------------------------------------------------------- |
| T-5.1  | Migración tenant completa de movimientos/cuotas | RLS, checks, índices y grants pasan en CI                         |
| T-5.2  | Movimientos repository/service/controller       | HU-5.1 a HU-5.3 pasan                                             |
| T-5.3  | Resumen de fondos                               | HU-5.4 pasa con exactitud decimal                                 |
| T-5.4  | Cuotas                                          | HU-5.5 a HU-5.8 pasan                                             |
| T-5.5  | Idempotencia de movimientos                     | Doble POST con misma clave produce una fila                       |
| T-5.6  | Importador en simulación y aplicación           | HU-5.9 pasa sin escribir datos en repo                            |
| T-5.7  | Contrato YAML                                   | Operaciones/schemas completos y verificación de contrato en verde |
| T-5.8  | Corrección de movimientos                       | Bloqueada por PA-5.1                                              |
| T-5.9  | Catálogo de conceptos                           | Bloqueada por PA-5.2                                              |
| T-5.10 | Vínculo automático cuota-movimiento             | Bloqueada por PA-5.3                                              |
| T-5.11 | Restricción de fechas futuras                   | Bloqueada por PA-5.4                                              |
