# Etapa 6 — Comisión por uso del sistema

> **Planificada — no implementar hasta su aprobación (~1 año).**

Estado: planificada, sin implementar. Fecha: 2026-12-08.

## 1. Qué es esta etapa

Decisión del responsable (2026-12-08): lo que queda para unos 12 meses después de la puesta en marcha es el cobro al que tiene derecho el desarrollador por el uso del sistema, es decir, la comisión comercial por el servicio.

Respuestas del responsable del mismo día:

- **PA-6.1 resuelta.** «Uso» es el cobro de una cuota por asociado para poder usar el sistema: una suscripción de plataforma por asociado activo. Se replica a los usuarios de otras instituciones que usen el sistema, es decir, a los asociados de cada tenant.
- **PA-6.2 resuelta.** El reporte entre instituciones lo consulta solo el responsable, como administrador de la plataforma. Nunca lo ven los usuarios de un tenant (presidencia, tesorería, secretaría, profesionales).
- **PA-6.3 resuelta.** Un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece.
- **PA-6.4 resuelta.** El período de facturación se fija en un contrato semestral o anual entre el responsable y cada institución. El contrato deja muy claro y de manera detallada el monto que se pagará mensualmente por cada asociado de la institución. La facturación es mensual, bajo ese contrato.
- **PA-6.5 resuelta.** El medio de cobro es Mercado Pago, con destino a la cuenta del responsable. La integración se configura más adelante; acá solo queda planificada.
- **PA-6.7 resuelta.** La institución tiene que poder ver los contratos y las facturas que va a pagar mes a mes, con el detalle de cada asociado por el que paga.

Este documento es solo un plan funcional. No hay código, tablas, endpoints, migraciones, seeds ni tareas de implementación. No se documentan porcentajes, importes, precios ni condiciones contractuales: los montos son campos configurables, sin valor en este repositorio.

## 2. Alcance funcional previsto

### 2.1 Usuario activo

- Un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece.
- En el modelo actual, «tener acceso» se corresponde con tener una cuenta vinculada al tenant por una membresía (`membresias`). Cómo se registra que la institución validó a ese usuario todavía no tiene columna ni flujo propios; se define al aprobar la etapa. El estado de habilitación del legajo (`habilitado`, `no_habilitado`, `pendiente`) es de la etapa 1 y no se toma como equivalente sin una decisión.
- También queda para la aprobación si cuentan los usuarios de la institución que no son asociados (por ejemplo, personal administrativo) o solo los asociados. Hasta entonces, la spec usa «asociado activo» con la definición de PA-6.3.

### 2.2 Contrato de plataforma

- El responsable firma con cada institución un contrato semestral o anual.
- El contrato deja muy claro y de manera detallada el monto mensual por cada asociado de la institución. En el sistema, ese monto es un campo configurable del contrato, con un valor que se carga fuera de este repositorio. El detalle contractual (texto, cláusulas) no se versiona acá.
- Vigencia: fecha de inicio y fecha de fin, coherentes con el tipo (semestral o anual).
- Solo `administrador_plataforma` crea y edita contratos.

### 2.3 Facturación mensual

- Bajo el contrato vigente, cada mes se emite una factura de plataforma por institución.
- Cada factura tiene una línea por cada asociado activo del mes. Las líneas son una foto (snapshot) de qué asociados estaban activos ese mes: si después cambia el acceso o la validación de un asociado, la factura ya emitida no cambia.
- El total de la factura es la cantidad de líneas por el monto mensual por asociado del contrato. Es una operación aritmética; los valores viven fuera del repositorio.
- Qué momento del mes define la foto (por ejemplo, el primer día, el último o cualquier día del mes) y qué pasa con altas y bajas dentro del mes no está dicho. Se define al aprobar la etapa.
- Solo `administrador_plataforma` crea y edita facturas.

### 2.4 Concepto de arancel configurable

- El monto mensual por asociado es un dato de configuración de cada contrato, no un valor escrito en el código ni en la documentación.
- Este repositorio no guarda ni muestra ningún valor de ese arancel.

### 2.5 Diferencia con las cuotas del Colegio (etapa 5)

| Tema             | Cuotas del Colegio (etapa 5)                               | Comisión por uso (etapa 6, planificada)                                              |
| ---------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Quién paga       | El asociado, al Colegio                                    | El tenant (por ejemplo, el Colegio), al desarrollador de la plataforma               |
| Por qué concepto | La cuota social o profesional del Colegio                  | El derecho a usar el sistema, por asociado activo                                    |
| Instrumento      | Registro de cuota por matriculado y período                | Contrato semestral o anual y facturas mensuales de plataforma                        |
| Quién registra   | Tesorería del tenant                                       | Solo el administrador de la plataforma                                               |
| Quién ve         | Tesorería del tenant                                       | El administrador de la plataforma; tesorería del tenant, solo lo suyo (solo lectura) |
| Dónde vive       | Tabla `cuotas` y pantallas de tesorería, dentro del tenant | Tablas de plataforma planificadas, fuera de la etapa 5                               |

Las dos cosas usan la palabra «cuota» en el lenguaje cotidiano. Para evitar confusión, en esta spec la etapa 6 se llama «comisión por uso» y la cuota del Colegio sigue siendo la de la etapa 5. Ninguna de las dos depende de la otra, y registrar una no crea ni modifica la otra. La etapa 5 no cambia por esta etapa.

### 2.6 Encaje en el modelo multi-tenant

- Cada institución es un tenant y firma su propio contrato con el responsable. La comisión se aplica igual al Colegio de Podólogos y a cualquier otra institución que use la plataforma.
- El aislamiento por RLS de los tenants no cambia. Cada tenant solo puede leer sus propios contratos y facturas.
- El reporte entre instituciones (todos los tenants) es solo del administrador de la plataforma.
- El Colegio de Podólogos es el primer tenant, no un caso especial: la regla es la misma para todos.

## 3. Acceso

### 3.1 Rol de plataforma

- Hoy no existe un rol de administrador de plataforma. La pregunta abierta «Quién crea tenants en la plataforma» ya lo señala: «No hay rol de administrador de plataforma».
- Los roles de `membresias` (`presidencia`, `secretaria`, `tesoreria`, `comision`, `profesional`, `paciente`) son todos roles dentro de un tenant. El administrador de la plataforma no es uno de ellos, porque un rol de tenant no debe poder ver datos de otros tenants.
- Se propone un rol nuevo, `administrador_plataforma`, fuera del alcance de la RLS por tenant. Su forma de identificarse (tabla propia de administradores de plataforma, claim de servidor o lista de usuarios) se decide al aprobar la etapa (PA-6.6). No se agrega al CHECK de `membresias`.
- `sistema` ya existe como contexto de ejecución interno y tampoco es un rol de `membresias`. El rol de plataforma es distinto: es una persona que consulta y administra, no un proceso interno.

### 3.2 Qué puede hacer cada uno

| Acción                                                               | `administrador_plataforma` | `tesoreria` del tenant | Otros roles del tenant | Público |
| -------------------------------------------------------------------- | -------------------------- | ---------------------- | ---------------------- | ------- |
| Crear y editar contratos de plataforma                               | Sí                         | No                     | No                     | No      |
| Crear y editar facturas mensuales de plataforma                      | Sí                         | No                     | No                     | No      |
| Consultar el reporte entre instituciones                             | Sí                         | No                     | No                     | No      |
| Ver contratos de su institución (solo lectura)                       | Sí                         | Sí                     | No                     | No      |
| Ver facturas mensuales de su institución y sus líneas (solo lectura) | Sí                         | Sí                     | No                     | No      |

- **Rol elegido para la visibilidad del tenant: `tesoreria`.** Es el rol que la propuesta y la etapa 5 asignan a fondos, recaudación, gastos y estado de cuotas; no existe un rol «administrador del Colegio» en la base, y en la conversación ese nombre agrupa a presidencia, secretaría y tesorería. Si presidencia también debe ver contratos y facturas, se decide al aprobar la etapa.
- Lectura del tenant siempre con la RLS por tenant: tesorería de una institución nunca ve contratos ni facturas de otra.
- Tesorería no puede crear, editar, anular ni marcar como pagadas las facturas de plataforma.
- Cualquier otro rol del tenant y el público reciben `403 SIN_PERMISO`. La respuesta no revela si el recurso existe.
- El rol de plataforma no se obtiene por membresía de un tenant ni por `user_metadata`. Si se usara un claim, va en datos que solo escribe el servidor.

### 3.3 Auditoría

- Cada consulta al reporte entre instituciones, cada alta o edición de contrato o factura y cada intento rechazado queda registrado: quién, cuándo, qué tenant, contrato o factura se consultó o modificó y el resultado (permitido o denegado). También las lecturas de tesorería de sus propios contratos y facturas.
- El registro no guarda valores de arancel ni importes. Sigue RN-0.21: solo nombres de campos y datos de contexto.
- La tabla `auditoria` de la etapa 0 exige `tenant_id NOT NULL` y RLS por tenant. Un evento de plataforma puede no pertenecer a un tenant, o abarcar varios. Al aprobar la etapa se decide si esa tabla admite eventos sin tenant o si se crea un registro de auditoría de plataforma aparte (PA-6.8). No se modifica nada ahora.

## 4. Medio de cobro: Mercado Pago (planificado)

- El medio de cobro es Mercado Pago, con destino a la cuenta del responsable. La integración se configura más adelante.
- Plan previsto, sin implementación:
  - **Abstracción de proveedor.** Un puerto de cobro (por ejemplo `ProveedorDeCobro`) con una implementación para Mercado Pago, igual que los proveedores intercambiables de notificaciones ([ADR 0005](../adr/0005-proveedores-de-notificacion.md)).
  - **Webhook.** Una ruta de webhook que valida la firma del proveedor y es idempotente: un mismo evento repetido no cambia dos veces el estado de la factura. Cada evento recibido se registra para poder reprocesarlo.
  - **Estados de pago** de la factura de plataforma: `pendiente`, `en_proceso`, `pagada`, `rechazada`, `vencida`, `anulada`. Son propuestos y se ajustan a los estados que devuelva Mercado Pago al configurar la integración.
  - **Credenciales** (token de acceso, secreto del webhook) solo en variables de entorno del entorno de despliegue, por ejemplo `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`. Nunca en el repositorio, en `tenants.configuracion`, en logs ni en la auditoría. No van en este documento más que sus nombres.
- El pago de una factura de plataforma no genera movimientos ni cuotas en la etapa 5.

## 5. Modelo de datos propuesto (planificado, no crear)

Esbozo solo para orientar una etapa futura. Ninguna tabla se crea ahora y ninguna migración se toca. Reemplaza el esbozo anterior (`COMISION_USO_PERIODOS` y `COMISION_USO_CONFIGURACION`), que queda absorbido por contratos y facturas.

```mermaid
erDiagram
  TENANTS ||--o{ CONTRATO_PLATAFORMA : "firma (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ FACTURA_PLATAFORMA : "factura cada mes (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ FACTURA_PLATAFORMA_LINEAS : "detalla (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ PAGO_PLATAFORMA_EVENTOS : "registra pagos (planificado etapa 6)"
  PROFESIONALES |o--o{ FACTURA_PLATAFORMA_LINEAS : "asociado activo (planificado etapa 6)"
  TENANTS {
    uuid id PK
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "cuenta del matriculado, si tiene"
  }
  CONTRATO_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    text tipo_vigencia "semestral o anual"
    date fecha_inicio
    date fecha_fin
    numeric arancel_mensual_por_asociado "configurable, sin valor en el repo"
    text estado "borrador, vigente, finalizado (propuesto)"
    timestamptz created_at
    timestamptz updated_at
  }
  FACTURA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    text periodo "mes facturado"
    integer asociados_activos "cantidad de líneas"
    text estado_pago "pendiente, en_proceso, pagada, rechazada, vencida, anulada"
    timestamptz emitida_en
  }
  FACTURA_PLATAFORMA_LINEAS {
    uuid id PK
    uuid tenant_id FK
    uuid factura_plataforma_id FK
    uuid profesional_id FK "opcional"
    uuid user_id "cuenta del asociado activo"
    text nombre_visible "foto del mes, sin datos reales en el repo"
    text matricula "foto del mes, si corresponde"
  }
  PAGO_PLATAFORMA_EVENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid factura_plataforma_id FK
    text proveedor "mercado_pago"
    text id_evento_proveedor "idempotencia"
    text estado_informado
    timestamptz recibido_en
  }
```

- `CONTRATO_PLATAFORMA`: un contrato por institución, semestral o anual, con vigencia y el monto mensual por asociado como campo configurable. El valor no se documenta.
- `FACTURA_PLATAFORMA`: una factura por contrato y mes. No guarda el monto unitario repetido si se puede leer del contrato; si se guarda una foto del monto para que la factura no cambie al editar el contrato, se decide al aprobar la etapa.
- `FACTURA_PLATAFORMA_LINEAS`: una línea por asociado activo del mes, como foto. Muestra el nombre y, si corresponde, la matrícula; no lleva DNI, contacto ni datos clínicos.
- `PAGO_PLATAFORMA_EVENTOS`: eventos del webhook de Mercado Pago, idempotentes por `id_evento_proveedor`. No guarda credenciales ni datos de la tarjeta.
- Acceso previsto: `administrador_plataforma` lee y escribe todas; tesorería del tenant solo lee contratos, facturas y líneas de su propio tenant, por RLS. La forma técnica del acceso de plataforma (rol de base propio, función DEFINER) se decide al aprobar la etapa.

## 6. Fuera de alcance

- Las cuotas de los asociados: se registran en la etapa 5 y no cambian.
- Cualquier tabla, endpoint, pantalla o rol nuevo antes de la aprobación.
- Configurar la integración con Mercado Pago (credenciales, cuenta, pruebas).
- Porcentajes, importes, precios y condiciones contractuales.

## 7. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Las preguntas PA-6.6 y PA-6.8 cerradas, y los detalles que quedan para la aprobación (secciones 2.1 y 2.3).
3. Una spec completa con historias, criterios, modelo y contrato, escrita en ese momento.

## 8. Preguntas abiertas

- PA-6.1 a PA-6.5 y PA-6.7: resueltas (ver sección 1).
- PA-6.6 (identificación del administrador de plataforma) y PA-6.8 (auditoría de plataforma): abiertas. Ver [preguntas abiertas](../preguntas-abiertas.md), sección «Comisión por uso (etapa 6, planificada)».
