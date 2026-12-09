# Etapa 6 — Cuotas y auditoría de pagos

> **Planificada — no implementar hasta su aprobación (~1 año).**
> Decisión del responsable del 2026-12-08: el registro de los pagos de cuotas de cada asociado y su auditoría quedan para una sexta etapa, prevista unos 12 meses después de la puesta en marcha. Este documento es solo un plan. No hay endpoints, migraciones, seeds, fixtures, tareas de código ni registros de pagos de cuotas, y no se cargan hasta que el Colegio apruebe la etapa.

Estado: planificada, sin implementar, sin fecha de inicio.  
Fecha del plan: 2026-12-08.

Referencias: [etapa 5](etapa-5-gestion-economica.md) (de donde salió este alcance), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [preguntas abiertas](../preguntas-abiertas.md#cuotas-y-auditoría-etapa-6-planificada).

## 1. Objetivo y alcance

Cuando se apruebe, permitir a tesorería registrar el estado de la cuota de cada matriculado por período y auditar esos cambios.

Criterios previstos (antes CA-5.2 de la propuesta):

- CA-6.1 Se puede consultar el estado de las cuotas de cada matriculado.
- CA-6.2 Cada cambio de una cuota queda auditado (qué cambió, quién y cuándo). Qué datos guarda esa auditoría lo decide PA-6.2.

Esta spec no fija cuotas, aranceles ni valores. Ningún ejemplo contiene montos.

## 2. Qué hay hoy y qué no

| Hoy (etapas 0 a 5)                                                     | Pertenece a la etapa 6                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------ |
| La tabla `cuotas` existe **vacía** en la migración inicial, sin uso.   | Decidir si se conserva, se rediseña o se reemplaza.    |
| Ningún endpoint, módulo, seed, fixture ni importador la escribe o lee. | `GET/POST/PATCH /v1/finanzas/cuotas` (planificados).   |
| La auditoría guarda solo nombres de campos, sin valores (RN-0.21).     | Auditoría de cuotas, con o sin valores (PA-6.2).       |
| `GET /v1/finanzas/cuotas` fue retirado de `openapi/v1.yaml`.           | Su contrato planificado está en la sección 7 de abajo. |
| El importador de la etapa 5 carga solo movimientos.                    | Importar cuotas, si el Colegio lo pide.                |

## 3. Roles previstos

| Rol         | Qué haría en esta etapa                                 | Fuente                     |
| ----------- | ------------------------------------------------------- | -------------------------- |
| tesoreria   | Registra y consulta cuotas                              | Matriz: cuotas en Sí       |
| presidencia | Lee la auditoría (ya es el único lector de `auditoria`) | RN-0.21, PA-0.5            |
| secretaria  | Sin acceso                                              | A definir; deny by default |
| comision    | Sin acceso                                              | A definir; deny by default |
| profesional | Sin acceso a su cuota                                   | Pregunta abierta           |
| paciente    | Sin acceso                                              | Matriz: No                 |
| público     | Sin acceso                                              | Matriz: No                 |

## 4. Historias de usuario previstas

Las historias vienen de HU-5.5 a HU-5.8 de la etapa 5 y se confirman o se reescriben al aprobar la etapa. No hay tests ni tareas que dependan de ellas hoy.

- **HU-6.1 (antes HU-5.5) — Cuotas por período y estado.** Dado cuotas de distintos profesionales, cuando tesorería consulta `GET /v1/finanzas/cuotas?periodo=<periodo>&estado=pendiente`, recibe `200 Pagina<Cuota>` con matriculado, período, estado y `monto` nullable.
- **HU-6.2 (antes HU-5.6) — Cuotas de un matriculado.** Cuando consulta con `profesionalId=<uuid>`, recibe solo las cuotas de ese matriculado.
- **HU-6.3 (antes HU-5.7) — Registrar cuota.** Dado un matriculado sin cuota para un período, cuando envía `POST /v1/finanzas/cuotas` con `{"profesionalId":"<uuid>","periodo":"PERIODO-PRUEBA"}`, recibe `201 Cuota` con `estado: "pendiente"` y `monto: null`; repetir el período da `409 CUOTA_EXISTENTE`.
- **HU-6.4 (antes HU-5.8) — Cambiar estado de cuota.** Dado una cuota pendiente, cuando envía `PATCH /v1/finanzas/cuotas/{cuotaId}` con `{"estado":"pagada"}`, recibe `200 Cuota` y queda una fila de auditoría `cuota.cambiar_estado`. Si la auditoría guarda valores anterior/nuevo depende de PA-6.2.
- **HU-6.5 — Otros roles sin acceso.** Secretaría o profesional reciben `403 SIN_PERMISO` en las rutas de cuotas; sin token, `401`.

## 5. Reglas de negocio previstas

- RN-6.1 (antes RN-5.6) Cuota única por `(tenant, profesional, período)`. Repetida: `409 CUOTA_EXISTENTE`.
- RN-6.2 (antes RN-5.7) `periodo` texto de 1 a 20 con `^[0-9A-Za-z-]+$`, hasta cerrar la pregunta de formato del período.
- RN-6.3 (antes RN-5.8) Estados de cuota: `pendiente` y `pagada`. No existe `vencida` porque no está pedida.
- RN-6.4 `monto` en cuotas es siempre un dato cargado por tesorería, nunca un default ni un valor de configuración; es null hasta que lo cargue. Los ejemplos usan solo `null` o `<monto>`.
- RN-6.5 (antes parte de RN-5.10) Toda escritura de cuota se audita (`cuota.registrar`, `cuota.cambiar_estado`, `cuota.actualizar`).
- RN-6.6 **Condicional a PA-6.2.** Hoy RN-0.21 prohíbe guardar valores en la auditoría. Si el Colegio aprueba que la auditoría de cuotas guarde el valor anterior y el nuevo de `estado` y `monto`, hay que reabrir RN-0.21 con una lista blanca limitada a esos dos campos de `cuotas`, con la forma `{ "cambios": { "estado": { "anterior": …, "nuevo": … }, "monto": { "anterior": …, "nuevo": … } } }`, solo en la tabla `auditoria` (lectura de presidencia), nunca en logs. Mientras no se apruebe, la auditoría de cuotas guardaría solo nombres de campos.

## 6. Modelo de datos previsto

- Tabla `cuotas` (ya creada vacía en la migración inicial): `id`, `tenant_id`, `profesional_id`, `periodo`, `estado` (`pendiente` o `pagada`), `monto` numérico nulo, `actualizada_en`. Hoy tiene RLS por tenant (`cuotas_isolation`) y grants a `app_user`.
- Al aprobar la etapa: política RESTRICTIVE solo para `tesoreria`, CHECK de `periodo`, índice `(tenant_id, periodo, estado)` y, si PA-6.1 lo aprueba, `cuotas.movimiento_id` para el vínculo con un movimiento.
- Mientras tanto: **no se escribe en `cuotas` ni se agrega ninguna fila**. Ninguna migración, seed o fixture la llena. PA-6.3 decide si se conserva la tabla vacía o se reemplaza con una migración nueva (no se edita la migración inicial).

## 7. Endpoints planificados (no implementados, fuera de `openapi/v1.yaml`)

Todos requerirían rol `tesoreria` y throttler `global`.

| Método | Ruta                            | Descripción            |
| ------ | ------------------------------- | ---------------------- |
| GET    | `/v1/finanzas/cuotas`           | lista cuotas           |
| POST   | `/v1/finanzas/cuotas`           | alta de cuota          |
| PATCH  | `/v1/finanzas/cuotas/{cuotaId}` | cambio de estado/monto |

DTOs previstos:

- `CuotaAlta`: `profesionalId` uuid requerido, `periodo` 1 a 20 caracteres, `estado` opcional (`pendiente` por defecto), `monto` string decimal o null.
- `Cuota`: `id`, `profesional: {id,nombreCompleto,matricula}`, `periodo`, `estado`, `monto` string decimal canónico o null, `actualizadaEn`.
- `CuotaCambios`: `estado` y/o `monto`, al menos uno.
- Errores: `409 CUOTA_EXISTENTE`, `422 REFERENCIA_INVALIDA`, `404 NO_ENCONTRADO`, `403 SIN_PERMISO`.

Cuando se apruebe la etapa, estos endpoints se agregan a `openapi/v1.yaml` con `x-etapa: 6` y `x-implementado: false` y recién después se implementan.

## 8. Seguridad y privacidad previstas

- Las cuotas por asociado son datos personales (Ley 25.326): acceso solo de tesorería, RLS RESTRICTIVE, 404 entre tenants, sin export.
- Los montos nunca van a logs. Los valores en auditoría dependen de PA-6.2.
- Ninguna planilla real entra al repo.

## 9. Condiciones para empezar

1. Aprobación explícita del Colegio y del responsable, unos 12 meses después de la puesta en marcha.
2. Etapas 1 a 5 en producción y estables.
3. Respuesta a PA-6.1, PA-6.2 y PA-6.3.
4. Una migración nueva para lo que haga falta; no se edita la migración inicial.

## 10. Tareas

No hay tareas activas. Quedan listadas para planificar, todas **bloqueadas por la aprobación de la etapa**:

| Tarea | Trabajo                                                    | Estado                      |
| ----- | ---------------------------------------------------------- | --------------------------- |
| T-6.1 | Resolver PA-6.1, PA-6.2 y PA-6.3                           | Bloqueada por la aprobación |
| T-6.2 | Migración de política RESTRICTIVE, CHECK e índice          | Bloqueada por la aprobación |
| T-6.3 | Cuotas repository/service/controller                       | Bloqueada por la aprobación |
| T-6.4 | Auditoría de cuotas según PA-6.2 (y reapertura de RN-0.21) | Bloqueada por la aprobación |
| T-6.5 | Contrato YAML con `x-etapa: 6`                             | Bloqueada por la aprobación |
| T-6.6 | Vínculo cuota-movimiento (PA-6.1)                          | Bloqueada por la aprobación |

## 11. Preguntas abiertas

- [PA-6.1](../preguntas-abiertas.md#cuotas-y-auditoría-etapa-6-planificada): pago de cuota generando movimiento automático (antes PA-5.3).
- [PA-6.2](../preguntas-abiertas.md#cuotas-y-auditoría-etapa-6-planificada): qué se audita de una cuota y si se guardan valores.
- [PA-6.3](../preguntas-abiertas.md#cuotas-y-auditoría-etapa-6-planificada): fecha de aprobación y destino de la tabla `cuotas` vacía.
- Existentes, de economía: qué cuotas se controlan, formato del período y si el profesional ve su propia cuota.
