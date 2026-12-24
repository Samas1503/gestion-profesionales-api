# Etapa 6 — Comisión por uso del sistema

> **Planificada — no implementar hasta su aprobación (~1 año).**

Estado al 2026-12-24: planificada, sin implementar. Fecha de la primera decisión: 2026-12-08.

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó schemas por institución y ya está implementado. Las tablas comerciales de plataforma siguen en control plane, pero el conteo cross-tenant de socios activos y cualquier reporte que necesite datos operativos tendrá que iterar schemas tenant o usar control plane validado; no debe asumir tablas de negocio compartidas. `public.auditoria_plataforma` ya existe en control plane, alineada con esa decisión.

## 1. Qué es esta etapa

Decisión del responsable (2026-12-08): lo que queda para unos 12 meses después de la puesta en marcha es el cobro al que tiene derecho el desarrollador por el uso del sistema, es decir, la comisión comercial por el servicio.

Respuestas del responsable del mismo día:

- **PA-6.1 resuelta.** «Uso» es el cobro de una cuota por asociado para poder usar el sistema: una suscripción de plataforma por asociado activo. Se replica a los usuarios de otras instituciones que usen el sistema, es decir, a los asociados de cada tenant.
- **PA-6.2 resuelta.** El reporte entre instituciones lo consulta solo el responsable, como administrador de la plataforma. Nunca lo ven los usuarios de un tenant (presidencia, tesorería, secretaría, profesionales).
- **PA-6.3 resuelta.** Un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece.
- **PA-6.4 resuelta.** El período de facturación se fija en un contrato semestral o anual entre el responsable y cada institución. El contrato deja muy claro y de manera detallada el monto que se pagará mensualmente por cada asociado de la institución. La facturación es mensual, bajo ese contrato.
- **PA-6.5 resuelta.** El medio de cobro es Mercado Pago, con destino a la cuenta del responsable. La integración se configura más adelante; acá solo queda planificada.
- **PA-6.7 resuelta.** La institución tiene que poder ver los contratos y las facturas que va a pagar mes a mes, con el detalle de cada asociado por el que paga.
- **PA-6.6 resuelta.** Al administrador de la plataforma se lo identifica con roles en la base de datos: una asignación de rol a nivel plataforma, en una tabla propia sin `tenant_id`, fuera de `membresias` (sección 3.1).
- **PA-6.8 resuelta.** Las acciones del administrador de la plataforma se auditan igual que las de todos los roles. Los eventos de plataforma van a una tabla `auditoria_plataforma` con la misma estructura que `auditoria`, y `tenant_id` opcional (sección 3.3).
- **Validación del registro (2026-12-08).** La validación del registro de un usuario la hace un administrador o un secretario/encargado de la institución. Solo los usuarios validados así cuentan como activos (sección 2.1).
- **Momento del conteo (2026-12-08).** Los asociados activos se cuentan siempre dentro de la primera semana de cada mes, con el estado en el momento del conteo (sección 2.3).
- **Visibilidad (2026-12-08).** Presidencia y secretaría también ven los contratos y las facturas de su institución, en solo lectura, además de tesorería. Toda consulta queda auditada (sección 3.2).
- **Visibilidad del administrador de la institución (2026-12-08).** El responsable confirmó que `administrador_institucion` (planificado) también ve los contratos y las facturas de su institución, en solo lectura y auditado igual que los demás roles (sección 3.2).
- **Solicitudes de alta de socios (2026-12-08).** `administrador_institucion` pide agregar nuevos socios al sistema o al contrato, y `administrador_plataforma` aprueba o rechaza, siempre respetando las fechas acordadas (sección 2.7).
- **Altas fuera de fecha y día de corte (2026-12-08).** Una solicitud de alta se puede enviar en cualquier momento, y el socio obtiene acceso apenas el administrador de la plataforma la aprueba. Si la aprobación es hasta el día 15 del mes inclusive, se cobra un mes completo como línea extra `alta_extraordinaria` en la factura siguiente; si es después del día 15, la facturación empieza recién con el conteo mensual siguiente. Esta regla tiene que figurar en el contrato. Reemplaza la propuesta anterior de «fecha efectiva» (sección 2.7).

- **Personal administrativo (2026-12-08).** El personal administrativo de una institución no es necesariamente un socio activo. `administrador_institucion` lo designa directamente: asignar un rol de personal, como `secretaria` o `tesoreria`, no requiere solicitud de alta ni aprobación del administrador de la plataforma. Las cuentas de personal no cuentan como socios activos y no se facturan. Si una persona del personal también es socia, pasa por la solicitud de alta normal y se factura como cualquier socio (sección 2.8).

Este documento es una spec conceptual completa, no una implementación. No hay endpoints ni flujos de contratos, facturas, cobros, solicitudes de alta de socios o conteo implementados. Sí existe preparación técnica de la fundación que esta etapa reutiliza: `administrador_institucion`, validación de usuarios, designación de personal, `public.roles_plataforma` y `public.auditoria_plataforma`. No se documentan porcentajes, importes, precios ni condiciones contractuales: los montos son campos configurables, sin valor en este repositorio.

## 2. Alcance funcional previsto

### 2.1 Usuario activo

- Un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece.

#### Acceso al sistema

- En el modelo actual, «tener acceso» se corresponde con tener una cuenta vinculada al tenant por una membresía (`membresias`).

#### Validación del registro por la institución

Decisión del responsable (2026-12-08): la validación del registro de un usuario la hace un administrador o un secretario/encargado de la institución, que es un rol. Solo los usuarios validados así cuentan como activos.

Roles que validan:

- **Secretario/encargado → `secretaria`.** El rol ya existe en el CHECK de `membresias`. Se usa ese código; no se crea un rol `encargado` aparte.
- **Administrador de la institución → `administrador_institucion`.** El rol ya existe en la fundación como rol de tenant, distinto de `administrador_plataforma`.
- Ningún otro rol valida registros.

Registro de la validación (**ya implementado en la fundación**): el historial append-only vive en `<schema>.validaciones_registro_usuario` y el estado vigente mínimo vive en `public.usuario_institucion`. La implementación actual registra:

- qué usuario y qué tenant (`tenant_id`, `user_id`);
- resultado `validado` o `rechazado` y motivo acotado;
- quién lo hizo (`validado_por`) y con qué rol (`validado_por_rol`: `administrador_institucion` o `secretaria`);
- cuándo (`creado_en`).

El circuito vigente usa `POST /v1/usuarios/{userId}/validar` con permiso `usuario.validar`; no es una pieza nueva de esta etapa. La etapa 6 solo consume ese estado para el conteo. Si más adelante hace falta una revocación diferente de un rechazo, se decide como cambio de la fundación, no como una tabla paralela de comisión. Cada validación se audita en la misma transacción, sin datos personales en `detalle`.

#### Separación de la habilitación (etapa 1)

La validación del registro y la habilitación del legajo (`profesionales.estado_habilitacion`: `habilitado`, `no_habilitado`, `pendiente`) quedan separadas:

| Aspecto        | Habilitación del legajo (etapa 1)                                    | Validación del registro (fundación, consumida por etapa 6) |
| -------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Qué habilita   | El ejercicio profesional y la presencia en el padrón público y el QR | El uso del sistema por una cuenta de usuario               |
| Sobre qué      | El legajo del profesional (`profesionales`)                          | La cuenta del usuario en el tenant (`membresias.user_id`)  |
| Quién          | Presidencia (HU-1.3 de la etapa 1)                                   | `administrador_institucion` o `secretaria`                 |
| A quién aplica | Solo profesionales matriculados                                      | Cualquier usuario con cuenta en la institución             |

No encajan limpiamente porque no son lo mismo: un matriculado puede estar habilitado y no tener cuenta, y una cuenta de personal administrativo no tiene legajo. Unirlas obligaría a cambiar la etapa 1 y dejaría fuera a usuarios sin legajo. Por eso la fundación ya tiene su propio registro de validación y la etapa 1 no cambia.

#### Quién cuenta

- **Decidido el 2026-12-08:** la institución valida la cuenta, y solo cuentan como activos los asociados que tienen una solicitud de alta aprobada (sección 2.7) y una validación vigente, además de acceso al sistema.
- La unidad de conteo es el usuario.
- **Personal administrativo (resuelto el 2026-12-08):** las cuentas de personal no cuentan como socios activos y no se facturan, salvo que la persona también sea socia (sección 2.8).

#### Usuario activo y socio activo

- **Socio activo (definido el 2026-12-08):** socio de la institución con acceso al sistema, validación vigente de su institución y solicitud de alta aprobada. Es la unidad que se cuenta y se factura.
- **Usuario activo** se usa con el mismo sentido cuando se habla de socios: usuario con acceso validado por su institución e incorporado como socio. Una cuenta de personal con acceso y validación, pero sin alta de socio aprobada, no es un socio activo.

### 2.2 Contrato de plataforma

- El responsable firma con cada institución un contrato semestral o anual.
- El contrato deja muy claro y de manera detallada el monto mensual por cada asociado de la institución. En el sistema, ese monto es un campo configurable del contrato, con un valor que se carga fuera de este repositorio. El detalle contractual (texto, cláusulas) no se versiona acá.
- Vigencia: fecha de inicio y fecha de fin, coherentes con el tipo (semestral o anual).
- **Cláusula de altas fuera de fecha (2026-12-08):** el contrato tiene que dejar escrita la regla de corte de las altas. En el sistema es un campo configurable, `dia_corte_altas`, con valor por defecto 15 (sección 2.7).
- Solo `administrador_plataforma` crea y edita contratos.

### 2.3 Facturación mensual

- Bajo el contrato vigente, cada mes se emite una factura de plataforma por institución.
- Cada factura tiene una línea por cada asociado activo del mes. Las líneas son una foto (snapshot) de qué asociados estaban activos ese mes: si después cambia el acceso o la validación de un asociado, la factura ya emitida no cambia.
- El total de la factura es la cantidad de líneas por el monto mensual por asociado del contrato. Es una operación aritmética; los valores viven fuera del repositorio.
- **Momento de la foto (decidido el 2026-12-08):** los asociados activos se cuentan siempre dentro de la primera semana de cada mes.
  - **Corrida de conteo:** una vez por tenant y por mes, entre el día 1 y el día 7 inclusive, en la zona horaria del tenant. La ejecuta un proceso del sistema (el worker propio, contexto `sistema`) o, si hace falta, el administrador de la plataforma dentro de esa ventana.
  - **Regla de la foto:** cuenta el estado en el momento exacto de la corrida. Es asociado activo del mes quien, en ese momento, es socio y tiene acceso al sistema, una validación vigente de su institución y una solicitud de alta aprobada (sección 2.7). Las cuentas de personal sin alta de socio aprobada no se cuentan (sección 2.8).
  - **Líneas extra:** además de las líneas de la foto, la factura puede tener líneas `alta_extraordinaria` por altas aprobadas hasta el día de corte del contrato (sección 2.7).
  - **Altas dentro del mes:** un usuario que obtiene acceso o es validado después de la corrida no entra en la factura de ese mes. Entra en la del mes siguiente si en esa corrida sigue activo.
  - **Bajas dentro del mes:** un usuario que pierde el acceso o cuya validación se revoca después de la corrida sigue en la factura de ese mes, porque estaba activo al contar. No entra en la del mes siguiente.
  - **Repetición:** la corrida se puede repetir dentro de los días 1 a 7 mientras la factura de ese mes no esté emitida; la última corrida reemplaza a la anterior. Emitida la factura, la foto no cambia.
  - **Si no hubo corrida en los días 1 a 7:** no se cuenta fuera de la ventana. El administrador de la plataforma decide cómo emitir esa factura y queda registrado en auditoría.
  - Cada corrida guarda cuándo se hizo (`contado_en`) y queda auditada.
- Solo `administrador_plataforma` crea y edita facturas.

### 2.4 Concepto de arancel configurable

- El monto mensual por asociado es un dato de configuración de cada contrato, no un valor escrito en el código ni en la documentación.
- Este repositorio no guarda ni muestra ningún valor de ese arancel.

### 2.5 Diferencia con las cuotas del Colegio (etapa 5)

| Tema             | Cuotas del Colegio (etapa 5)                               | Comisión por uso (etapa 6, planificada)                                                                                                         |
| ---------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Quién paga       | El asociado, al Colegio                                    | El tenant (por ejemplo, el Colegio), al desarrollador de la plataforma                                                                          |
| Por qué concepto | La cuota social o profesional del Colegio                  | El derecho a usar el sistema, por asociado activo                                                                                               |
| Instrumento      | Registro de cuota por matriculado y período                | Contrato semestral o anual y facturas mensuales de plataforma                                                                                   |
| Quién registra   | Tesorería del tenant                                       | Solo el administrador de la plataforma                                                                                                          |
| Quién ve         | Tesorería del tenant                                       | El administrador de la plataforma; presidencia, secretaría, tesorería y administrador de la institución del tenant, solo lo suyo (solo lectura) |
| Dónde vive       | Tabla `cuotas` y pantallas de tesorería, dentro del tenant | Tablas de plataforma planificadas, fuera de la etapa 5                                                                                          |

Las dos cosas usan la palabra «cuota» en el lenguaje cotidiano. Para evitar confusión, en esta spec la etapa 6 se llama «comisión por uso» y la cuota del Colegio sigue siendo la de la etapa 5. Ninguna de las dos depende de la otra, y registrar una no crea ni modifica la otra. La etapa 5 no cambia por esta etapa.

### 2.6 Encaje en el modelo multi-tenant

- Cada institución es un tenant y firma su propio contrato con el responsable. La comisión se aplica igual al Colegio de Podólogos y a cualquier otra institución que use la plataforma.
- El aislamiento por RLS de los tenants no cambia. Cada tenant solo puede leer sus propios contratos y facturas.
- El reporte entre instituciones (todos los tenants) es solo del administrador de la plataforma.
- El Colegio de Podólogos es el primer tenant, no un caso especial: la regla es la misma para todos.

### 2.7 Solicitudes de alta de socios

Decisión del responsable (2026-12-08): `administrador_institucion` envía solicitudes para agregar nuevos socios al sistema o al contrato, y `administrador_plataforma` las aprueba o rechaza, siempre respetando las fechas acordadas.

- **Fechas acordadas:** las condiciones del contrato vigente con la institución (tipo semestral o anual, inicio y fin), la ventana de conteo mensual de los días 1 a 7 (sección 2.3) y la regla de corte de las altas fuera de fecha (más abajo).
- **Quién pide:** solo `administrador_institucion`, para un socio de su institución. La solicitud se puede enviar en cualquier momento.
- **Acceso:** el socio obtiene acceso al sistema apenas `administrador_plataforma` aprueba la solicitud.
- **Quién resuelve:** solo `administrador_plataforma`, que aprueba o rechaza. Al rechazar, registra un motivo.
- **Anulación:** `administrador_institucion` puede anular una solicitud propia mientras esté `pendiente`.
- **Estados:** `pendiente` → `aprobada`, `rechazada` o `anulada`. Una solicitud resuelta no vuelve a `pendiente`.

**Altas fuera de fecha: regla de corte (decidido el 2026-12-08):**

Esta regla reemplaza la propuesta anterior de «fecha efectiva» por solicitud.

- **Día de corte:** campo configurable del contrato, `dia_corte_altas`, con valor por defecto 15. Es un día del mes, no un importe. La regla tiene que estar escrita en el contrato con la institución.
- **Aprobación hasta el día de corte inclusive:** se cobra un mes completo por ese socio como línea extra de tipo `alta_extraordinaria` en la factura siguiente.
- **Aprobación después del día de corte:** no hay línea extra; el socio se factura recién desde el conteo mensual siguiente (días 1 a 7 del mes siguiente).
- El socio entra además en las corridas de conteo siguientes como cualquier otro asociado activo, si sigue con acceso y validación vigente.
- **Caso particular, a confirmar al aprobar la etapa:** si la aprobación ocurre entre el día 1 y el día 7, antes de la corrida de conteo de ese mes, la corrida ya incluye al socio en la factura de ese mes. En ese caso no se agrega `alta_extraordinaria`, para no cobrar dos veces el mismo mes. Si la corrida de ese mes ya pasó, la línea extra va en la factura del mes siguiente.
- Día del mes según la zona horaria del tenant.

**Relación con la validación del registro (decidido el 2026-12-08):**

| Paso                       | Quién                                                                 | Qué significa                                                          |
| -------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Solicitud de alta de socio | Pide `administrador_institucion`; resuelve `administrador_plataforma` | La plataforma acepta al socio en el sistema o el contrato              |
| Validación del registro    | `administrador_institucion` o `secretaria`                            | La institución confirma que esa cuenta de usuario es de quien dice ser |

- Son dos controles distintos: la solicitud decide si el socio se incorpora a la plataforma; la validación decide si su cuenta está habilitada para usarla.
- Un socio cuenta como activo solo si tiene las dos cosas vigentes, además de acceso. Aprobar una solicitud no valida la cuenta, y validar la cuenta no reemplaza la solicitud aprobada.

**Auditoría:**

- Crear o anular una solicitud (acción del tenant): en la `auditoria` del tenant.
- Aprobar o rechazar (acción de plataforma): en `auditoria_plataforma`, con el `tenant_id` de la institución.

### 2.8 Personal administrativo

Decisión del responsable (2026-12-08): el personal administrativo no necesariamente es un socio activo, pero existe la posibilidad de que lo sea; el administrador de la institución lo designa directamente.

- **Designación:** `administrador_institucion` asigna o quita directamente los roles de personal de su institución, por ejemplo `secretaria` o `tesoreria`, en `membresias`. No requiere solicitud de alta ni aprobación de `administrador_plataforma`.
- **No se facturan:** las cuentas de personal no cuentan como socios activos y no aparecen en las líneas de las facturas de plataforma.
- **Personal que también es socio:** si una persona del personal también es socia, pasa por la solicitud de alta normal (sección 2.7) y se factura como cualquier socio, una sola vez, como un usuario.
- **Distinción en el modelo:** un rol de personal en `membresias` no convierte a nadie en socio. Lo que hace socio facturable es la solicitud de alta aprobada, junto con acceso y validación vigente.
- **Cómo se designa hoy:** la designación directa ya está implementada en la fundación con `POST /v1/personal` y permiso `personal.designar`. La etapa 6 no crea otro circuito: consume esa membresía para excluir al personal del conteo salvo que también tenga alta de socio aprobada.
- **Auditoría:** cada designación o retiro de un rol de personal queda en la `auditoria` del tenant, con quién, a quién (identificador, sin datos personales), qué rol y cuándo.

## 3. Acceso

### 3.1 Rol de plataforma (PA-6.6 resuelta)

Decisión del responsable (2026-12-08): para identificar al administrador de la plataforma se usan roles en la base de datos.

**Decisión de modelado:**

- **Tabla de roles de plataforma `public.roles_plataforma` (ya existente como preparación de la fundación).** Guarda asignaciones de rol a nivel plataforma: `user_id`, `rol` (por ahora solo `administrador_plataforma`) y `created_at`; la revocación usa el borrado lógico común (`eliminado_en`, `eliminado_por`). No tiene `tenant_id`, porque no pertenece a ninguna institución. La asignación o revocación operativa todavía no tiene endpoints de esta etapa y queda bloqueada por PA-6.9.
- **No va en `membresias`.** `membresias` exige `tenant_id NOT NULL` y su CHECK solo admite roles de tenant (`presidencia`, `administrador_institucion`, `secretaria`, `tesoreria`, `profesional`, `paciente`). Agregar ahí un rol de plataforma obligaría a atarlo a un tenant. Tampoco se usa una marca en un catálogo de roles: lo que hace falta es la asignación a una persona, no la lista de roles posibles.
- **No es un rol de Postgres por persona ni un claim del token.** Es una fila de la base. Si en el futuro se copiara a un claim, iría en `app_metadata`, nunca en `user_metadata`, y la base seguiría siendo la fuente.
- **Cómo se consulta:** ya existe `app.es_administrador_plataforma(p_user_id)`, SECURITY DEFINER en el schema `app`, con `search_path = ''`, que mira `public.roles_plataforma` y descarta filas eliminadas lógicamente. La tabla no tiene grant directo para `app_user`; la función sí tiene `GRANT EXECUTE TO app_user`. Así `app_user` no necesita leer la tabla.
- **Cómo queda fuera de la RLS por tenant:**
  - Las tablas de plataforma existentes (`public.roles_plataforma`, `public.auditoria_plataforma`) y las conceptuales de esta etapa (`contratos/facturas/líneas/pagos/solicitudes`) tienen o tendrán RLS habilitada y forzada.
  - Sus políticas permiten al administrador de plataforma cuando `app.es_administrador_plataforma()` es verdadero.
  - Las de tenant permiten a los roles del tenant solo las filas de su propio tenant, para lectura (sección 3.2).
  - No se usa `BYPASSRLS`: el rol de Postgres sigue siendo `app_user`.
- **Contexto:** la API no fija un tenant para las operaciones de plataforma que abarcan varias instituciones. Las que son sobre una institución fijan su `tenant_id` en la fila y en la auditoría.
- **Asignación:** quién asigna o revoca `administrador_plataforma` y por qué vía queda abierto como PA-6.9. Mientras tanto no se implementa ningún endpoint ni acceso operativo nuevo; las filas ficticias de desarrollo no habilitan producción. Cada asignación o revocación futura se audita.
- `sistema` sigue siendo un contexto de ejecución interno, no un rol asignado a una persona.

### 3.2 Qué puede hacer cada uno

| Acción                                                                                        | `administrador_plataforma` | `administrador_institucion` (planificado) | `presidencia` | `secretaria` | `tesoreria` | `profesional`, `paciente` | Público |
| --------------------------------------------------------------------------------------------- | -------------------------- | ----------------------------------------- | ------------- | ------------ | ----------- | ------------------------- | ------- |
| Crear y editar contratos de plataforma                                                        | Sí                         | No                                        | No            | No           | No          | No                        | No      |
| Crear y editar facturas mensuales de plataforma                                               | Sí                         | No                                        | No            | No           | No          | No                        | No      |
| Consultar el reporte entre instituciones                                                      | Sí                         | No                                        | No            | No           | No          | No                        | No      |
| Ver contratos de su institución (solo lectura)                                                | Sí                         | Sí                                        | Sí            | Sí           | Sí          | No                        | No      |
| Ver facturas mensuales de su institución y sus líneas (solo lectura)                          | Sí                         | Sí                                        | Sí            | Sí           | Sí          | No                        | No      |
| Validar o revocar el registro de un usuario de su institución                                 | No                         | Sí                                        | No            | Sí           | No          | No                        | No      |
| Crear o anular una solicitud de alta de socio de su institución                               | No                         | Sí                                        | No            | No           | No          | No                        | No      |
| Aprobar o rechazar una solicitud de alta de socio                                             | Sí                         | No                                        | No            | No           | No          | No                        | No      |
| Ver las solicitudes de alta de socio de su institución                                        | Sí                         | Sí                                        | No            | No           | No          | No                        | No      |
| Designar o quitar roles de personal de su institución (por ejemplo `secretaria`, `tesoreria`) | No                         | Sí                                        | No            | No           | No          | No                        | No      |

- **Visibilidad del tenant (decidido el 2026-12-08):** `presidencia`, `secretaria` y `tesoreria` ven los contratos y las facturas mensuales de su institución, en solo lectura. Antes se proponía solo `tesoreria`.
- **Ampliado el 2026-12-08:** el responsable confirmó que `administrador_institucion` (planificado) también ve los contratos y las facturas de su institución, en solo lectura y auditado igual que los demás roles.
- Lectura del tenant siempre con la RLS por tenant: nadie de una institución ve contratos ni facturas de otra.
- Los roles del tenant no pueden crear, editar, anular ni marcar como pagadas las facturas de plataforma.
- `profesional`, `paciente` y el público reciben `403 SIN_PERMISO`. La respuesta no revela si el recurso existe.
- Toda consulta a contratos y facturas, por cualquier rol, queda auditada (sección 3.3).

### 3.3 Auditoría (PA-6.8 resuelta)

Decisión del responsable (2026-12-08): las acciones del administrador de la plataforma se auditan igual que las de todos los roles de la plataforma.

**Decisión de almacenamiento: tabla aparte `public.auditoria_plataforma` (ya existente).**

- Tiene la estructura implementada de auditoría de plataforma (`id`, `tenant_id` opcional, `actor_user_id`, `actor_roles`, `accion`, `recurso_tipo`, `recurso_id`, `request_id`, `detalle`, `origen`, `metodo`, `ruta`, `status`, `resultado`, `ip`, `user_agent`, `diff`, cadena de hash y `ocurrido_en`). `tenant_id` se completa cuando el evento es sobre una institución y queda nulo cuando el evento no es de ninguna o abarca varias. No hace falta una columna `alcance`: el alcance se deduce del recurso y del tenant asociado.
- **Por qué no volver `tenant_id` nullable en `auditoria`:** esa tabla es de la etapa 0, con RLS por tenant (`tenant_id = app.current_tenant_id()`) y SELECT solo para presidencia. Hacer `tenant_id` nullable obligaría a cambiar su restricción y sus políticas, y abriría la pregunta de quién lee las filas sin tenant. Una tabla aparte deja `auditoria` intacta y permite una lectura propia: solo `administrador_plataforma`.
- Mismas garantías que `auditoria`: se escribe en la misma transacción que la operación, es append-only (`app_user` sin INSERT/UPDATE/DELETE directos; la única escritura es `app.registrar_auditoria`), RLS habilitada y forzada, y cumple RN-0.21: `detalle`/`diff` solo con nombres de campos y datos de contexto, nunca valores de arancel, importes ni datos personales. Las acciones siguen el formato `^[a-z_]+\.[a-z_]+$`.

**Qué se audita:**

| Evento                                                                                                                                           | Dónde                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| Acciones del administrador de plataforma (contratos, facturas, conteo, roles de plataforma, reporte entre instituciones), permitidas o denegadas | `auditoria_plataforma` |
| Asignación o revocación de `administrador_plataforma`                                                                                            | `auditoria_plataforma` |
| Lecturas de contratos y facturas por `presidencia`, `secretaria`, `tesoreria` o `administrador_institucion`                                      | `auditoria` del tenant |
| Intentos rechazados de roles del tenant                                                                                                          | `auditoria` del tenant |
| Validación o revocación del registro de un usuario                                                                                               | `auditoria` del tenant |
| Designación o retiro de un rol de personal (`administrador_institucion`)                                                                         | `auditoria` del tenant |
| Alta o anulación de una solicitud de alta de socio (`administrador_institucion`)                                                                 | `auditoria` del tenant |
| Aprobación o rechazo de una solicitud de alta de socio (`administrador_plataforma`)                                                              | `auditoria_plataforma` |
| Eventos del webhook de Mercado Pago que cambian el estado de pago                                                                                | `auditoria_plataforma` |

- Las lecturas se auditan aunque sean de solo lectura: cada vista de la lista o del detalle de contratos y facturas deja un registro con quién, cuándo, qué recurso y el resultado.
- `administrador_plataforma` puede leer `auditoria_plataforma`. Si presidencia lee los eventos de su tenant que están en `auditoria_plataforma`, se define al aprobar la etapa; mientras tanto, presidencia lee la `auditoria` de su tenant como en la etapa 0 (PA-0.5).

## 4. Medio de cobro: Mercado Pago (planificado)

- El medio de cobro es Mercado Pago, con destino a la cuenta del responsable. La integración se configura más adelante.
- Plan previsto, sin implementación:
  - **Abstracción de proveedor.** Un puerto de cobro (por ejemplo `ProveedorDeCobro`) con una implementación para Mercado Pago, igual que los proveedores intercambiables de notificaciones ([ADR 0005](../adr/0005-proveedores-de-notificacion.md)).
  - **Webhook.** Una ruta de webhook que valida la firma del proveedor y es idempotente: un mismo evento repetido no cambia dos veces el estado de la factura. Cada evento recibido se registra para poder reprocesarlo.
  - **Estados de pago** de la factura de plataforma: `pendiente`, `en_proceso`, `pagada`, `rechazada`, `vencida`, `anulada`. Son propuestos y se ajustan a los estados que devuelva Mercado Pago al configurar la integración.
  - **Credenciales** (token de acceso, secreto del webhook) solo en variables de entorno del entorno de despliegue, por ejemplo `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`. Nunca en el repositorio, en `tenants.configuracion`, en logs ni en la auditoría. No van en este documento más que sus nombres.
- El pago de una factura de plataforma no genera movimientos ni cuotas en la etapa 5.

## 5. Modelo de datos propuesto (planificado, no crear)

Esbozo conceptual para orientar la implementación futura. Ninguna tabla comercial se crea ahora y ninguna migración se toca en esta rama. Reutiliza las tablas ya existentes `public.usuario_institucion`, `public.membresias`, `<schema>.validaciones_registro_usuario`, `public.roles_plataforma` y `public.auditoria_plataforma`; no las duplica. Reemplaza el esbozo anterior (`COMISION_USO_PERIODOS` y `COMISION_USO_CONFIGURACION`), que queda absorbido por contratos y facturas.

```mermaid
erDiagram
  TENANTS ||--o{ CONTRATO_PLATAFORMA : "firma (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ FACTURA_PLATAFORMA : "factura cada mes (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ FACTURA_PLATAFORMA_LINEAS : "detalla (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ PAGO_PLATAFORMA_EVENTOS : "registra pagos (planificado etapa 6)"
  PROFESIONALES |o--o{ FACTURA_PLATAFORMA_LINEAS : "asociado activo (planificado etapa 6)"
  TENANTS ||--o{ VALIDACIONES_REGISTRO_USUARIO : "valida usuarios (existente)"
  TENANTS |o--o{ AUDITORIA_PLATAFORMA : "eventos sobre un tenant (existente)"
  TENANTS ||--o{ SOLICITUDES_ALTA_SOCIO : "pide altas (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ SOLICITUDES_ALTA_SOCIO : "incorpora socios (planificado etapa 6)"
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
    text moneda "configurable, sin valor en el repo"
    text estado "borrador, vigente, finalizado (propuesto)"
    smallint dia_corte_altas "configurable, por defecto 15"
    timestamptz created_at
    timestamptz updated_at
  }
  FACTURA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    text periodo "mes facturado"
    integer asociados_activos "cantidad de líneas de conteo"
    numeric subtotal_conteo
    numeric subtotal_altas_extraordinarias
    numeric total
    text moneda
    timestamptz contado_en "corrida de conteo, días 1 a 7"
    text estado_emision "borrador o emitida"
    text estado_pago "pendiente, en_proceso, pagada, rechazada, vencida, anulada"
    timestamptz emitida_en
  }
  FACTURA_PLATAFORMA_LINEAS {
    uuid id PK
    uuid tenant_id FK
    uuid factura_plataforma_id FK
    uuid profesional_id "opcional, referencia lógica tenant, sin FK cross-schema"
    uuid user_id "cuenta del asociado activo"
    text nombre_visible "foto del mes, sin datos reales en el repo"
    text matricula "foto del mes, si corresponde"
    text tipo_linea "conteo_mensual o alta_extraordinaria"
    numeric monto "foto del monto aplicado"
    uuid solicitud_alta_socio_id FK "si es alta_extraordinaria"
  }
  PAGO_PLATAFORMA_EVENTOS {
    uuid id PK
    uuid tenant_id FK "opcional hasta resolver la factura"
    uuid factura_plataforma_id FK "opcional hasta conciliar"
    text proveedor "mercado_pago"
    text id_evento_proveedor "idempotencia"
    text estado_informado
    timestamptz recibido_en
  }
  SOLICITUDES_ALTA_SOCIO |o--o{ FACTURA_PLATAFORMA_LINEAS : "alta extraordinaria (planificado etapa 6)"
  SOLICITUDES_ALTA_SOCIO {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    uuid user_id "socio pedido"
    uuid profesional_id "opcional, referencia lógica tenant, sin FK cross-schema"
    uuid solicitada_por_user_id "administrador_institucion"
    timestamptz solicitada_en
    text estado "pendiente, aprobada, rechazada, anulada"
    uuid resuelta_por_user_id "administrador_plataforma"
    timestamptz resuelta_en
    text motivo "motivo del rechazo o la anulación, sin datos personales"
    text tipo_alta_calculado "alta_extraordinaria o desde_proximo_conteo"
  }
  VALIDACIONES_REGISTRO_USUARIO {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "usuario validado o rechazado"
    text resultado "validado o rechazado (implementado)"
    uuid validado_por "quién validó"
    text validado_por_rol "administrador_institucion o secretaria"
    text motivo "motivo acotado"
    timestamptz creado_en
  }
  ROLES_PLATAFORMA {
    uuid user_id PK "persona con rol de plataforma"
    text rol PK "administrador_plataforma"
    timestamptz created_at
    timestamptz eliminado_en "revocación por borrado lógico"
    uuid eliminado_por
  }
  AUDITORIA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK "opcional"
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "solo nombres de campos, RN-0.21"
    jsonb diff "solo campos permitidos o enmascarados"
    text hash_anterior
    text hash
    timestamptz ocurrido_en
  }
```

- `CONTRATO_PLATAFORMA`: contratos semestrales o anuales de cada institución, con a lo sumo uno `vigente` solapado por tenant. Lleva el monto mensual por asociado y la moneda como campos configurables. Los valores no se documentan. `dia_corte_altas` es el día de corte de las altas fuera de fecha, configurable, por defecto 15.
- `FACTURA_PLATAFORMA`: una factura por contrato y mes. `contado_en` guarda el momento de la corrida de conteo de los días 1 a 7, que define la foto. `estado_emision` distingue el borrador recalculable de la factura emitida e inmutable. Cada línea guarda una foto del monto aplicado, porque la factura emitida no puede depender de ediciones posteriores del contrato ni de reglas recalculadas.
- `FACTURA_PLATAFORMA_LINEAS`: una línea por asociado activo del mes, como foto, con `tipo_linea` `conteo_mensual`. También guarda las líneas `alta_extraordinaria`, que apuntan a la solicitud de alta que las originó. Muestra el nombre y, si corresponde, la matrícula; no lleva DNI, contacto ni datos clínicos. `profesional_id` se copia como referencia lógica para conciliación/lectura, sin FK física cross-schema: las tablas comerciales viven en control plane y `profesionales` vive en el schema de cada tenant.
- `PAGO_PLATAFORMA_EVENTOS`: eventos del webhook de Mercado Pago, idempotentes por `id_evento_proveedor`. No guarda credenciales ni datos de la tarjeta.
- `SOLICITUDES_ALTA_SOCIO`: solicitudes de alta de socios en control plane, porque las resuelve plataforma y las consulta la institución por `tenant_id` + RLS. Las crea `administrador_institucion` y las resuelve `administrador_plataforma`. Guarda quién pidió, cuándo, el estado, quién resolvió, cuándo y el motivo. `tipo_alta_calculado` guarda si la aprobación generó una línea `alta_extraordinaria` o si la facturación empieza con el conteo siguiente, según el día de corte del contrato (sección 2.7). `profesional_id` también es referencia lógica sin FK cross-schema.
- `VALIDACIONES_REGISTRO_USUARIO`: historial append-only ya implementado de validaciones/rechazos del registro de usuarios, con quién validó, con qué rol y cuándo. Separada de `profesionales.estado_habilitacion` (etapa 1). Si el negocio necesita una revocación posterior distinta del rechazo actual, se resuelve en la fundación antes del conteo.
- `ROLES_PLATAFORMA`: tabla existente de asignaciones de rol a nivel plataforma, sin `tenant_id`. Se consulta con `app.es_administrador_plataforma()` (sección 3.1). Su asignación operativa queda en PA-6.9.
- `AUDITORIA_PLATAFORMA`: tabla existente de eventos de plataforma, con `tenant_id` opcional, cadena de hash y diff/detalle minimizados (sección 3.3).
- Acceso previsto: `administrador_plataforma`, identificado por `roles_plataforma`, lee y escribe las tablas de plataforma y lee `auditoria_plataforma`. `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion` del tenant solo leen contratos, facturas y líneas de su propio tenant, por RLS, y cada lectura se audita en `auditoria`.

### Máquinas de estado conceptuales

```mermaid
stateDiagram-v2
    direction LR
    state Contrato {
        [*] --> borrador: crear
        borrador --> vigente: activar (sin solape)
        vigente --> finalizado: fin o finalización operativa
        finalizado --> [*]
    }
    state Factura {
        [*] --> borrador: conteo
        borrador --> borrador: repetir conteo dentro de ventana
        borrador --> emitida: emitir (congela líneas/montos)
        emitida --> [*]
    }
    state SolicitudAlta {
        [*] --> pendiente: crear
        pendiente --> aprobada: resolver plataforma
        pendiente --> rechazada: resolver plataforma con motivo
        pendiente --> anulada: anular institución
        aprobada --> [*]
        rechazada --> [*]
        anulada --> [*]
    }
```

`estado_pago` es una máquina separada de `estado_emision` y se ajusta a los estados reales de Mercado Pago cuando se configure la integración; no se mezcla con la inmutabilidad documental de la factura.

## 6. Preparación técnica existente y arquitectura prevista

| Pieza                                                         | Estado al 2026-12-24                                                | Uso previsto en esta etapa                                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `administrador_institucion`                                   | Rol implementado en la fundación                                    | Solicita altas de socios y lee contratos/facturas de su institución                                                                                     |
| `POST /v1/usuarios/{userId}/validar`                          | Implementado                                                        | Mantiene el estado de validación que el conteo consume; no se duplica                                                                                   |
| `POST /v1/personal`                                           | Implementado                                                        | Designa personal administrativo; no se duplica ni se factura por ese solo hecho                                                                         |
| `public.usuario_institucion` + `public.membresias`            | Implementado en control plane                                       | Prueban validación vigente y acceso sin leer tablas operativas del tenant                                                                               |
| `public.roles_plataforma` + `app.es_administrador_plataforma` | Implementado como base, sin circuito operativo de asignación        | Autoriza las operaciones de plataforma cuando PA-6.9 defina quién administra esas filas                                                                 |
| Permisos base de etapa 6 en la matriz                         | Ya existen como datos sincronizados, sin endpoints que los consuman | Se reutilizan `contrato_plataforma.*`, `factura_plataforma.*`, `solicitud_alta.*` y `reporte_uso.leer`; se corrige/completa lo indicado en la sección 9 |
| `public.auditoria_plataforma`                                 | Implementado, append-only y con RLS                                 | Recibe los eventos de contratos, facturas, conteo, resolución de solicitudes y webhooks                                                                 |
| `<schema>.validaciones_registro_usuario`                      | Implementado como historial tenant                                  | Trazabilidad institucional de validaciones; el conteo no lo reescribe                                                                                   |
| Contratos, facturas, líneas, solicitudes y eventos de pago    | No existen                                                          | Tablas conceptuales de control plane de esta etapa                                                                                                      |

**Arquitectura de conteo cross-tenant.** La corrida no abre una conexión con `service_role` ni lee datos clínicos/operativos. Determina acceso y validación desde control plane (`usuarios`, `usuario_institucion`, `membresias`) y desde las solicitudes de alta aprobadas. Solo para completar la foto visible de una línea puede ejecutar una lectura acotada por cada schema tenant activo, en contexto `sistema`, buscando `profesional_id` y `matricula` por `user_id`; copia únicamente esos identificadores y el nombre visible ya disponible en control plane. Nunca copia documento, contacto, datos clínicos, turnos, archivos ni configuración interna. Si la lectura de matricula falla, la línea conserva `profesionalId`/`matricula` nulos y la incidencia queda auditada; no se inventa el dato.

**Separación de contextos API.** Las rutas de lectura del tenant corren en el contexto tenant habitual. Las rutas `/v1/plataforma/...` no dependen de `X-Tenant-Slug` ni exigen membresía del actor en el tenant consultado: exigen autenticación y rol `administrador_plataforma` verificado en base. El webhook corre como ruta pública de proveedor con verificación de firma, sin sesión.

## 7. Historias de usuario conceptuales

Son criterios de diseño para la implementación futura. Ninguna ruta existe hoy.

### HU-6.1 — Crear y activar un contrato de plataforma

**Dado** un usuario autenticado con `administrador_plataforma` y una institución activa.  
**Cuando** envía `POST /v1/plataforma/contratos` con `Idempotency-Key`, tenant, tipo de vigencia, fechas, día de corte, monto mensual por asociado y moneda.  
**Entonces** recibe `201 ContratoPlataforma` en estado `borrador`, sin solaparse con otro contrato vigente de esa institución.  
**Y cuando** reintenta con la misma clave y el mismo cuerpo, **entonces** recibe el mismo contrato sin duplicarlo.  
**Y cuando** envía `POST /v1/plataforma/contratos/{contratoId}/activar`, **entonces** el contrato queda `vigente` si no existe otro vigente solapado y la activación queda auditada.  
**Y un rol de tenant** recibe `403` aunque pertenezca a esa institución.

### HU-6.2 — La institución consulta solo sus contratos

**Dado** un contrato vigente de la institución del actor y contratos de otras instituciones.  
**Cuando** presidencia, secretaría, tesorería o administración institucional envía `GET /v1/contratos-plataforma`.  
**Entonces** recibe `200 Pagina<ContratoPlataforma>` solo de su tenant, con `Cache-Control: no-store`, y la lectura queda auditada.  
**Y cuando** intenta leer el detalle de un contrato ajeno, **entonces** recibe 404 uniforme.  
**Y un profesional, paciente o usuario sin sesión** no puede leerlo.

### HU-6.3 — Conteo mensual de socios activos

**Dado** un contrato vigente y usuarios con combinaciones distintas de acceso, validación y solicitud aprobada.  
**Cuando** el worker o el administrador de plataforma ejecuta la corrida para un período dentro de los días 1 a 7 según la zona horaria del tenant.  
**Entonces** la foto contiene una sola vez a cada usuario que tiene acceso, validación vigente y solicitud de alta aprobada.  
**Y no contiene** cuentas pendientes/rechazadas, usuarios suspendidos o borrados, membresías borradas, personal administrativo sin alta de socio ni usuarios de otro tenant.  
**Y cada línea** conserva una foto mínima con usuario, nombre visible y, si corresponde, legajo/matrícula, sin documento ni contacto.

### HU-6.4 — Emitir una factura mensual inmutable

**Dado** una corrida de conteo del período y un contrato vigente.  
**Cuando** el sistema emite la factura mensual.  
**Entonces** crea una `FacturaPlataforma` con una línea `conteo_mensual` por socio activo y las líneas `alta_extraordinaria` que correspondan.  
**Y el total** se calcula con aritmética decimal exacta como suma de líneas, sin floats.  
**Y una vez emitida** las líneas, cantidades, montos y período no cambian; un evento de pago solo puede cambiar el estado de pago según la integración.

### HU-6.5 — Alta extraordinaria antes y después del día de corte

**Dado** una solicitud de alta de socio pendiente y un contrato con día de corte configurable.  
**Cuando** el administrador de plataforma la aprueba hasta el día de corte inclusive y el socio no quedó incluido en el conteo de ese mes.  
**Entonces** la factura siguiente incluye una línea `alta_extraordinaria` por un mes completo.  
**Y cuando** la aprueba después del día de corte, **entonces** no hay línea extra y el socio entra desde el conteo mensual siguiente.  
**Y en ningún caso** el mismo usuario se cobra dos veces por el mismo período; el caso límite de aprobación dentro de los días 1 a 7 queda bloqueado por PA-6.12.

### HU-6.6 — Solicitud, aprobación y anulación de alta de socio

**Dado** un administrador institucional autenticado.  
**Cuando** envía `POST /v1/solicitudes-alta-socios` con `Idempotency-Key` y el usuario socio.  
**Entonces** recibe `201 SolicitudAltaSocio` en estado `pendiente` y la creación queda auditada en el tenant.  
**Y cuando** el administrador de plataforma la aprueba o rechaza desde `/v1/plataforma/solicitudes-alta-socios/{solicitudId}`, **entonces** la resolución queda auditada en plataforma y la solicitud no vuelve a `pendiente`.  
**Y cuando** la institución anula una solicitud pendiente, **entonces** queda `anulada`; una ya resuelta devuelve `409 SOLICITUD_NO_PENDIENTE`.

### HU-6.7 — Personal administrativo no se factura por su solo rol

**Dado** una usuaria con acceso y validación vigente que solo tiene rol `secretaria` o `tesoreria` designado por `POST /v1/personal`.  
**Cuando** se ejecuta el conteo mensual.  
**Entonces** no aparece en las líneas de la factura porque no tiene solicitud de alta de socio aprobada.  
**Y dado** que además tiene una solicitud de socia aprobada, **cuando** se ejecuta el conteo, **entonces** aparece una sola línea como usuaria, sin duplicar por cantidad de roles.

### HU-6.8 — La institución consulta solo sus facturas y líneas

**Dado** facturas emitidas para varias instituciones.  
**Cuando** un rol autorizado del tenant envía `GET /v1/facturas-plataforma` o el detalle de una factura propia.  
**Entonces** recibe solo las de su tenant, con líneas por asociado y estado de pago en texto, y cada lectura queda auditada.  
**Y cuando** intenta acceder a una factura ajena, **entonces** recibe 404 uniforme.  
**Y ningún rol del tenant** puede crear, editar, anular o marcar pagada una factura.

### HU-6.9 — Webhook de Mercado Pago idempotente

**Dado** una factura pendiente y un evento firmado del proveedor.  
**Cuando** el proveedor envía `POST /v1/webhooks/mercado-pago/plataforma`.  
**Entonces** el backend valida la firma antes de procesar, registra el evento con su identificador y actualiza el estado de pago solo si la transición es válida.  
**Y cuando** llega el mismo evento repetido, **entonces** no cambia dos veces el estado ni duplica la fila.  
**Y cuando** la firma es inválida, **entonces** responde `401` o `403` según el proveedor, sin revelar material criptográfico ni persistir el payload completo.

### HU-6.10 — Reporte entre instituciones solo de plataforma

**Dado** contratos y facturas de varios tenants.  
**Cuando** el administrador de plataforma envía `GET /v1/plataforma/reporte?periodo=<aaaa-mm>`.  
**Entonces** recibe cantidades y totales por institución y el acceso queda auditado en `auditoria_plataforma`.  
**Y cuando** cualquier rol de tenant intenta consultarlo, **entonces** recibe `403` sin revelar existencia ni datos de otras instituciones.

## 8. Reglas de negocio conceptuales

- RN-6.1 La unidad de facturación es el **usuario**, no la membresía ni el legajo: un mismo usuario nunca genera dos líneas `conteo_mensual` para el mismo tenant y período aunque tenga varios roles.
- RN-6.2 Es socio activo del conteo solo quien cumple simultáneamente: cuenta activa no eliminada, relación usuario-institución validada y no eliminada, al menos una membresía vigente, y solicitud de alta de socio aprobada para ese tenant/contrato.
- RN-6.3 La validación de usuarios ya pertenece a la fundación. La etapa consume `public.usuario_institucion.estado_validacion = 'validado'`; no crea una segunda validación ni reinterpreta `profesionales.estado_habilitacion`.
- RN-6.4 El personal administrativo no se factura por tener `secretaria`, `tesoreria` u otro rol administrativo. Solo entra si además tiene alta de socio aprobada, y entra una sola vez.
- RN-6.5 Una institución no puede tener dos contratos `vigente` solapados. Un contrato `borrador` puede editarse; después de activarse, sus campos económicos y de vigencia son inmutables salvo decisión contractual futura. No se inventan rectificativas.
- RN-6.6 Los montos se representan en API como strings decimales canónicos y en base como `numeric`; nunca como float. Toda factura y contrato lleva `moneda` como código de configuración, sin valores en este repositorio.
- RN-6.7 El conteo se ejecuta una vez por tenant/período dentro de los días 1 a 7 en la zona horaria del tenant. La foto usa el estado exacto al instante `contado_en`.
- RN-6.8 La corrida puede repetirse dentro de la ventana solo mientras la factura siga en borrador/no emitida; la última corrida reemplaza la anterior en la misma transacción o en una transacción por tenant claramente reconciliada. Emitida la factura, la foto es inmutable.
- RN-6.9 Si no hubo corrida dentro de la ventana no se cuentan retroactivamente estados pasados como si fueran exactos. El tratamiento operativo queda bloqueado por PA-6.11.
- RN-6.10 `dia_corte_altas` es un día del mes configurable por contrato, por defecto 15. No es un importe ni una condición comercial versionada.
- RN-6.11 Una aprobación hasta el día de corte inclusive genera `alta_extraordinaria` en la factura siguiente solo si el socio no quedó incluido en el conteo del mes de aprobación. Una aprobación posterior al corte entra desde el conteo siguiente.
- RN-6.12 Ningún usuario se cobra dos veces por el mismo tenant/período: antes de insertar una `alta_extraordinaria` se verifica que no exista línea de ese usuario para ese período. El caso de aprobación entre el día 1 y el día 7 antes de la corrida queda documentado como PA-6.12.
- RN-6.13 Aprobar una solicitud no valida la cuenta ni crea membresía; validar o designar personal tampoco aprueba una solicitud. Son controles independientes ya explicitados por el responsable.
- RN-6.14 La institución tiene acceso de solo lectura a sus contratos/facturas. El detalle por línea muestra lo mínimo necesario para reconocer al asociado: nombre visible y, si corresponde, matrícula; nunca documento, teléfono, correo, dirección ni datos clínicos.
- RN-6.15 El administrador de plataforma no accede por esta etapa a historias clínicas, turnos, documentos, credenciales, contenidos ni configuración interna de los tenants. Solo lee los datos estrictamente necesarios para facturación.
- RN-6.16 La factura emitida es append-only en sus líneas y montos. Los eventos de pago no editan líneas; producen transiciones de `estado_pago` auditadas.
- RN-6.17 Todo webhook se valida por firma y se persiste de forma idempotente por `proveedor + id_evento_proveedor`. No se guardan credenciales, tokens, tarjetas ni payload completo si no es imprescindible.
- RN-6.18 Ningún seed, test, ejemplo ni documentación del repositorio contiene precios, porcentajes, tarifas, condiciones contractuales ni credenciales reales.
- RN-6.19 Toda lectura de contratos/facturas, toda escritura administrativa, toda corrida de conteo y toda resolución de solicitud queda auditada en la tabla correspondiente.
- RN-6.20 Las fechas de corte, períodos y ventanas se evalúan en la zona horaria del tenant; los timestamps se almacenan en UTC.

## 9. Roles y permisos conceptuales

**Corrección de cotejo 2026-12-24:** la matriz implementada ya contiene permisos preparatorios de etapa 6 y están sincronizados en `public.rol_permiso`, aunque no existe ningún endpoint que los consuma. No corresponde duplicarlos con nombres nuevos. La propuesta los reutiliza así:

| Permiso existente                | administrador_plataforma | administrador_institucion | presidencia        | secretaria         | tesoreria          | profesional/paciente/público | Uso conceptual                           |
| -------------------------------- | ------------------------ | ------------------------- | ------------------ | ------------------ | ------------------ | ---------------------------- | ---------------------------------------- |
| `contrato_plataforma.leer`       | sí, cross-tenant         | sí, solo su tenant        | sí, solo su tenant | sí, solo su tenant | sí, solo su tenant | no                           | lectura de contratos                     |
| `contrato_plataforma.crear`      | sí                       | no                        | no                 | no                 | no                 | no                           | alta de borradores                       |
| `contrato_plataforma.actualizar` | sí                       | no                        | no                 | no                 | no                 | no                           | edición, activación y finalización       |
| `factura_plataforma.leer`        | sí, cross-tenant         | sí, solo su tenant        | sí, solo su tenant | sí, solo su tenant | sí, solo su tenant | no                           | lectura de facturas/líneas               |
| `factura_plataforma.crear`       | sí                       | no                        | no                 | no                 | no                 | no                           | conteo, generación y emisión de facturas |
| `solicitud_alta.leer`            | sí, cross-tenant         | solo su tenant            | no                 | no                 | no                 | no                           | lectura de solicitudes                   |
| `solicitud_alta.crear`           | no                       | sí, solo su tenant        | no                 | no                 | no                 | no                           | alta de solicitudes                      |
| `solicitud_alta.resolver`        | sí                       | no                        | no                 | no                 | no                 | no                           | aprobación/rechazo por plataforma        |
| `reporte_uso.leer`               | sí                       | no                        | no                 | no                 | no                 | no                           | reporte cross-tenant                     |

Brechas detectadas que deberán corregirse en la migración de permisos de la implementación:

1. La celda actual de `solicitud_alta.leer` para `administrador_institucion` es `propio`. Para esta operación el alcance útil es leer las solicitudes **del tenant** que administra, no solo las creadas personalmente por ese usuario; la implementación debe cambiarla a `si` o documentar una semántica específica antes de usarla.
2. No existe permiso para anular una solicitud pendiente. Se propone agregar `solicitud_alta.anular` solo para `administrador_institucion` de su tenant; mientras tanto no se implementa esa operación.
3. No existe permiso/API de lectura de `auditoria_plataforma`. Esta spec no define endpoint para eso: PA-6.10 debe decidir primero qué lectura corresponde y con qué minimización.
4. `factura_plataforma.crear` cubre conteo y emisión porque ambas operaciones son exclusivas de plataforma. Si se necesitara separación operativa más fina, se evalúa antes de implementar; no se duplica ahora.
5. `permisos.etapa` admite hasta etapa 6 al 2026-12-24. Las etapas 7 a 10 necesitarán ampliar ese CHECK si agregan permisos numerados por etapa.

La validación de usuarios sigue usando `usuario.validar` y la designación de personal `personal.designar`; no se duplican permisos. `administrador_plataforma` no se mezcla con membresías de tenant.

## 10. Endpoints y cambios al contrato conceptuales

Todas las operaciones son objetivo de diseño y, cuando se decida implementarlas, entrarán primero en `docs/openapi/v1.yaml` con `x-implementado: false`. Esta rama documental no modifica el YAML. Todas las respuestas autenticadas usan `Cache-Control: no-store`; las escrituras usan `Idempotency-Key` salvo las transiciones naturalmente idempotentes que se indiquen.

### Rutas del tenant autenticado

| Método | Ruta conceptual                                    | Rol/permiso                                      | Propósito                                                                          |
| ------ | -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| GET    | `/v1/contratos-plataforma`                         | `contrato_plataforma.leer`                       | Lista contratos del tenant actual por cursor                                       |
| GET    | `/v1/contratos-plataforma/{contratoId}`            | `contrato_plataforma.leer`                       | Detalle de contrato propio; 404 uniforme si ajeno                                  |
| GET    | `/v1/facturas-plataforma`                          | `factura_plataforma.leer`                        | Lista facturas del tenant actual con filtros `periodo`, `estadoPago`, `contratoId` |
| GET    | `/v1/facturas-plataforma/{facturaId}`              | `factura_plataforma.leer`                        | Detalle con líneas propias; 404 uniforme si ajena                                  |
| GET    | `/v1/solicitudes-alta-socios`                      | `solicitud_alta.leer`                            | Lista solicitudes del tenant actual por estado/cursor                              |
| POST   | `/v1/solicitudes-alta-socios`                      | `solicitud_alta.crear`                           | Crea solicitud pendiente para un usuario del tenant                                |
| POST   | `/v1/solicitudes-alta-socios/{solicitudId}/anular` | `solicitud_alta.anular` (propuesto, hoy ausente) | Anula solo si está pendiente                                                       |

### Rutas de administración de plataforma

Estas rutas no usan `X-Tenant-Slug` como selector de tenant. El tenant del recurso se toma del cuerpo, de la propia fila o de un filtro validado.

| Método | Ruta conceptual                                                 | Rol/permiso                      | Propósito                                                  |
| ------ | --------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------- |
| GET    | `/v1/plataforma/contratos`                                      | `contrato_plataforma.leer`       | Lista cross-tenant                                         |
| POST   | `/v1/plataforma/contratos`                                      | `contrato_plataforma.crear`      | Crea borrador                                              |
| GET    | `/v1/plataforma/contratos/{contratoId}`                         | `contrato_plataforma.leer`       | Lee detalle                                                |
| PATCH  | `/v1/plataforma/contratos/{contratoId}`                         | `contrato_plataforma.actualizar` | Edita borrador/campos permitidos                           |
| POST   | `/v1/plataforma/contratos/{contratoId}/activar`                 | `contrato_plataforma.actualizar` | Activa sin solape                                          |
| POST   | `/v1/plataforma/contratos/{contratoId}/finalizar`               | `contrato_plataforma.actualizar` | Finaliza vigencia operativa                                |
| GET    | `/v1/plataforma/facturas`                                       | `factura_plataforma.leer`        | Lista cross-tenant con filtros                             |
| GET    | `/v1/plataforma/facturas/{facturaId}`                           | `factura_plataforma.leer`        | Detalle con líneas                                         |
| POST   | `/v1/plataforma/facturacion/conteo`                             | `factura_plataforma.crear`       | Ejecuta/repite conteo dentro de ventana y antes de emisión |
| POST   | `/v1/plataforma/facturas/{facturaId}/emitir`                    | `factura_plataforma.crear`       | Emite y congela la foto                                    |
| GET    | `/v1/plataforma/solicitudes-alta-socios`                        | `solicitud_alta.leer`            | Lista cross-tenant por tenant/estado                       |
| POST   | `/v1/plataforma/solicitudes-alta-socios/{solicitudId}/aprobar`  | `solicitud_alta.resolver`        | Aprueba y calcula efecto de facturación                    |
| POST   | `/v1/plataforma/solicitudes-alta-socios/{solicitudId}/rechazar` | `solicitud_alta.resolver`        | Rechaza con motivo                                         |
| GET    | `/v1/plataforma/reporte`                                        | `reporte_uso.leer`               | Reporte cross-tenant por período                           |

### Webhook del proveedor

| Método | Ruta conceptual                        | Acceso                                                    | Propósito                                                    |
| ------ | -------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| POST   | `/v1/webhooks/mercado-pago/plataforma` | público proveedor, firma obligatoria, throttler `webhook` | Registra eventos de pago idempotentemente y actualiza estado |

No se define endpoint de lectura de `auditoria_plataforma` hasta cerrar PA-6.10; la escritura append-only sí es obligatoria. Tampoco se define aún una acción de “pagar” desde el frontend ni un endpoint de checkout porque el circuito exacto de Mercado Pago y quién lo inicia queda en PA-6.15. La visibilidad de facturas decidida por el responsable no implica por sí sola una acción de pago en línea.

## 11. DTOs conceptuales

Los ejemplos nunca llevan montos reales. `<decimal>` representa un string decimal canónico con exactamente dos decimales y `<moneda>` un código de moneda configurable.

`ContratoPlataformaAlta`:

| Campo                      | Regla conceptual                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| `tenantId`                 | uuid requerido de tenant activo                                                                 |
| `tipoVigencia`             | `semestral` o `anual`                                                                           |
| `fechaInicio` / `fechaFin` | dates coherentes con la vigencia                                                                |
| `montoMensualPorAsociado`  | `<decimal>` requerido, mayor que cero, cargado fuera del repo                                   |
| `moneda`                   | `<moneda>` requerida, sin valor fijado en documentación                                         |
| `diaCorteAltas`            | propuesta acotada: entero 1 a 28, default 15; el tratamiento de 29 a 31 queda dentro de PA-6.14 |
| `observaciones`            | texto opcional acotado, sin cláusulas completas ni datos personales                             |

`ContratoPlataforma`: `id`, `tenant: {id,slug,nombre}`, `tipoVigencia`, `fechaInicio`, `fechaFin`, `estado`, `montoMensualPorAsociado`, `moneda`, `diaCorteAltas`, `creadoEn`, `actualizadoEn`.

`FacturaPlataforma`: `id`, `tenant`, `contratoId`, `periodo` `aaaa-mm`, `estadoEmision` (`borrador`/`emitida`), `estadoPago` (`pendiente`, `en_proceso`, `pagada`, `rechazada`, `vencida`, `anulada` según integración), `asociadosActivos`, `subtotalConteo`, `subtotalAltasExtraordinarias`, `total`, `moneda`, `contadoEn`, `emitidaEn`.

`FacturaPlataformaLinea`: `id`, `tipoLinea` (`conteo_mensual`/`alta_extraordinaria`), `usuarioId`, `profesionalId|null`, `nombreVisible`, `matricula|null`, `monto`, `solicitudAltaSocioId|null`.

`SolicitudAltaSocioAlta`: `usuarioId` uuid requerido y `observacion` opcional acotada. El `tenantId` sale del contexto en la ruta tenant; nunca se acepta como selector libre en esa ruta.

`SolicitudAltaSocio`: `id`, `tenant`, `contratoId`, `usuarioId`, `profesionalId|null`, `estado` (`pendiente`, `aprobada`, `rechazada`, `anulada`), `solicitadaEn`, `solicitadaPor`, `resueltaEn|null`, `resueltaPor|null`, `motivo|null`, `tipoAltaCalculado|null` (`alta_extraordinaria`/`desde_proximo_conteo`).

`ConteoPlataformaEjecutar`: `tenantId` opcional para una corrida puntual o ausente para fan-out controlado, `periodo` `aaaa-mm` requerido.

`ConteoPlataformaResultado`: `tenantId`, `periodo`, `contadoEn`, `asociadosActivos`, `facturaId`, `reemplazoDeCorridaAnterior` booleano.

`ReportePlataformaPeriodo`: `periodo`, `totales: {tenants, contratosVigentes, asociadosActivos, totalFacturado, moneda}` y `filas` por tenant con cantidades/totales agregados. No expone líneas individuales en el reporte cross-tenant salvo que el administrador abra una factura puntual.

`WebhookPagoEvento`: no se expone como entrada documentada estable hasta configurar el proveedor; internamente se preservan `proveedor`, `idEventoProveedor`, `facturaId` si se resolvió, `estadoInformado` y `recibidoEn`.

## 12. Validaciones y errores conceptuales

| Campo/entrada                 | Regla conceptual                                                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `periodo`                     | `aaaa-mm` válido; no futuro salvo operación administrativa explícita                                                                                                                         |
| `tipoVigencia`                | `semestral` o `anual`; coherencia exacta de fechas validada en implementación                                                                                                                |
| `diaCorteAltas`               | propuesta acotada: entero 1 a 28 para evitar meses sin ese día; default 15. Si el contrato necesita 29 a 31, el comportamiento en meses cortos debe cerrarse en PA-6.14 antes de implementar |
| `monto`                       | string decimal mayor que cero, hasta dos decimales; respuesta canónica con dos decimales                                                                                                     |
| `moneda`                      | código acotado de configuración; nunca hardcodeado en tests con valor comercial real                                                                                                         |
| `usuarioId` de solicitud      | usuario existente y vinculado al tenant de la solicitud; el circuito para una persona sin cuenta queda en PA-6.13                                                                            |
| `motivo` de rechazo/anulación | texto acotado requerido en rechazo y opcional/requerido según decisión final de anulación                                                                                                    |
| `Idempotency-Key`             | UUID requerida en altas de contratos/solicitudes y en operaciones repetibles de conteo/emisión cuando no sean naturalmente idempotentes                                                      |

| Código conceptual               | Status | Cuándo                                                                     |
| ------------------------------- | ------ | -------------------------------------------------------------------------- |
| `CONTRATO_SOLAPADO`             | 409    | Ya existe contrato vigente solapado para el tenant                         |
| `CONTRATO_NO_EDITABLE`          | 409    | Se intenta editar un campo congelado o un contrato finalizado              |
| `CONTRATO_NO_VIGENTE`           | 422    | Conteo/emisión/alta sobre contrato no vigente                              |
| `FACTURA_YA_EMITIDA`            | 409    | Repetir emisión o cambiar foto después de emitir                           |
| `CONTEO_FUERA_DE_VENTANA`       | 422    | Intento de conteo fuera de los días 1 a 7                                  |
| `CONTEO_YA_EMITIDO`             | 409    | Repetir conteo cuando la factura ya está emitida                           |
| `SOLICITUD_NO_PENDIENTE`        | 409    | Resolver/anular una solicitud ya cerrada                                   |
| `SOLICITUD_DUPLICADA`           | 409    | Ya existe solicitud pendiente/aprobada vigente para ese usuario y contrato |
| `REFERENCIA_INVALIDA`           | 422    | Tenant, usuario, contrato o factura inconsistente                          |
| `PROVEEDOR_PAGO_NO_CONFIGURADO` | 503    | La integración aún no tiene credenciales/configuración operativa           |
| `WEBHOOK_FIRMA_INVALIDA`        | 401    | Firma o secreto de webhook inválido                                        |
| `NO_ENCONTRADO`                 | 404    | Recurso inexistente, ajeno o no visible                                    |
| `SIN_PERMISO`                   | 403    | Rol sin acceso                                                             |
| `NO_AUTENTICADO`                | 401    | Sin sesión válida                                                          |

## 13. Seguridad, privacidad y auditoría

| Amenaza                                              | Mitigación conceptual                                                                                                   | Verificación futura                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Acceso cross-tenant indebido                         | RLS en control plane por `tenant_id` para lectura institucional y `app.es_administrador_plataforma` para administración | tests RLS por tenant y rol           |
| Escalamiento por membresía de tenant                 | `administrador_plataforma` nunca se guarda en `membresias` ni sale de claims editables                                  | test de matriz/permisos              |
| Lectura de datos operativos ajenos durante el conteo | lectura controlada por schema solo de identificadores de facturación; sin datos clínicos/contacto                       | test de minimización y auditoría     |
| Manipulación de montos                               | decimal exacto, constraints, inmutabilidad de factura emitida                                                           | tests unitarios de aritmética        |
| Doble facturación                                    | unicidad `(tenant, período, usuario, tipo_linea)` o invariante equivalente; idempotencia de conteo/emisión              | tests de concurrencia e idempotencia |
| Repudio de aprobaciones/cambios                      | auditoría append-only con hash en plataforma o tenant según actor                                                       | tests de cadena de hash              |
| Webhook falsificado/repetido                         | firma obligatoria, idempotencia por evento, sin payload secreto en logs                                                 | tests de webhook                     |
| Exposición de credenciales de Mercado Pago           | variables de entorno del despliegue; nunca en repo, auditoría ni configuración tenant visible                           | revisión de configuración            |
| Fuga de datos personales en reporte                  | solo nombre visible/matrícula en líneas y agregados en reporte; nada de documento/contacto                              | tests de contrato/mappers            |

Las lecturas del tenant se auditan en `<schema>.auditoria`; las operaciones de plataforma en `public.auditoria_plataforma`. La creación/anulación de solicitudes se audita en el tenant porque la ejecuta la institución; la aprobación/rechazo en plataforma porque la ejecuta el administrador de plataforma. La corrida de conteo registra actor `sistema` o administrador según quién la disparó, período, cantidad y resultado, nunca listados completos en `detalle`.

## 14. Requisitos no funcionales y estrategia de tests

| Requisito     | Objetivo conceptual                                                              |
| ------------- | -------------------------------------------------------------------------------- |
| Exactitud     | totales iguales a suma decimal de líneas, tolerancia cero                        |
| Idempotencia  | repetir conteo/emisión/webhook no duplica efectos                                |
| Aislamiento   | 0 filas visibles de otro tenant en rutas institucionales                         |
| Auditabilidad | 100% de lecturas de contratos/facturas y escrituras administrativas registradas  |
| Rendimiento   | listados paginados por cursor; conteo por tenant sin bloquear la API interactiva |
| Trazabilidad  | toda línea de factura puede explicarse por conteo o solicitud aprobada           |

Tests mínimos cuando se implemente:

- Unitarios de dominio: activo/inactivo, exclusiones de personal, corte de altas, ventana de conteo, aritmética decimal y transiciones de estado.
- Integración/PGlite y Postgres 16/18: unicidad, FK, RLS, borrado lógico, jobs idempotentes y lectura por schema sin fuga.
- E2E por HU: contratos, solicitudes, conteo, emisión, lectura tenant, reporte, auditoría y webhook.
- Matriz endpoint × rol: profesional/paciente/público denegados; roles autorizados solo en su tenant; administrador de plataforma solo por rol real en base.
- Contrato: todas las operaciones primero `x-implementado: false`; al implementar, mismo PR actualiza runtime y documentación.
- Seguridad: firma inválida, replay de webhook, doble POST concurrente, repetición de conteo y acceso con token sin membresía.

## 15. Dependencias

- Etapa 0 implementada: autenticación, control plane, schemas tenant, RLS, permisos, auditoría append-only, borrado lógico, validación de usuarios y designación de personal.
- Etapa 1 implementada: legajo profesional opcional para enriquecer la línea con `profesionalId`/`matricula`. La facturación sigue siendo por usuario, no por legajo.
- Infraestructura de workers ya existente para corridas programadas/idempotentes. El disparo exacto se decide en implementación, sin exponer una ruta interna pública.
- `public.tenants.zona_horaria` para evaluar la ventana de conteo y el día de corte.
- Mercado Pago configurado fuera del repositorio solo cuando se apruebe la integración; antes de eso el medio de cobro queda especificado pero no operativo.
- La etapa 5 no es una dependencia funcional: las cuotas institucionales y la comisión de plataforma son independientes.

## 16. Criterios de aceptación preliminares

La etapa podrá considerarse implementada cuando, en un entorno sin datos reales:

1. HU-6.1 a HU-6.10 pasen como tests e2e documentados.
2. Ninguna ruta institucional exponga contratos, facturas o líneas de otro tenant y toda lectura quede auditada.
3. El conteo deduplique por usuario, excluya personal sin alta de socio y use exactamente el estado al momento `contado_en`.
4. Las facturas emitidas sean inmutables en líneas/montos y los totales sean aritmética decimal exacta.
5. Las altas extraordinarias respeten el día de corte y nunca dupliquen a un usuario en el mismo período.
6. `administrador_plataforma` se verifique desde base sin `BYPASSRLS` ni claims editables, y sin acceso a datos clínicos/operativos ajenos a facturación.
7. El webhook valide firma, sea idempotente y no persista secretos ni payloads innecesarios.
8. El contrato OpenAPI esté sincronizado y las operaciones hayan dejado `x-implementado: false` solo al implementarse.
9. No existan precios, porcentajes, condiciones comerciales, credenciales ni datos personales reales en el repositorio.

## 17. Tareas preliminares

| Tarea  | Trabajo conceptual                                                                  | Terminado cuando                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| T-6.1  | Cerrar PA-6.9 a PA-6.16                                                             | Existen decisiones escritas antes de implementar                                                                                   |
| T-6.2  | Migración de contratos/facturas/líneas/solicitudes/eventos de pago en control plane | RLS y constraints verificados en Postgres 16/18                                                                                    |
| T-6.3  | Corrección/complemento de permisos existentes y sincronización                      | `solicitud_alta.leer` queda con alcance correcto, `solicitud_alta.anular` se agrega si se confirma, matriz endpoint × rol en verde |
| T-6.4  | Endpoints de contratos                                                              | HU-6.1 y HU-6.2 pasan                                                                                                              |
| T-6.5  | Endpoints de solicitudes                                                            | HU-6.6 pasa                                                                                                                        |
| T-6.6  | Worker/endpoint de conteo y emisión                                                 | HU-6.3 a HU-6.7 pasan con idempotencia                                                                                             |
| T-6.7  | Lectura institucional de facturas y contratos                                       | HU-6.8 pasa con auditoría                                                                                                          |
| T-6.8  | Integración Mercado Pago y webhook                                                  | HU-6.9 pasa; bloqueada por credenciales/configuración real y PA-6.15                                                               |
| T-6.9  | Reporte cross-tenant y lectura de auditoría                                         | HU-6.10 pasa                                                                                                                       |
| T-6.10 | OpenAPI objetivo y sincronización frontend/backend                                  | Contrato verificado y puntos espejo actualizados                                                                                   |

## 18. Fuera de alcance

- Las cuotas de los asociados: se registran en la etapa 5 y no cambian.
- Cualquier tabla, endpoint, pantalla o rol nuevo antes de la aprobación.
- Configurar la integración con Mercado Pago (credenciales, cuenta, pruebas).
- Porcentajes, importes, precios y condiciones contractuales.

## 19. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Cerrar las preguntas PA-6.9 a PA-6.16 que condicionan operación, conteo excepcional y cobro.
3. Revalidar esta spec contra la implementación vigente en ese momento, especialmente autenticación cross-tenant, workers, matriz de permisos y contrato OpenAPI.
4. Escribir migraciones/endpoints solo en una rama de implementación aprobada, nunca desde esta documentación.

## 20. Preguntas abiertas

- PA-6.1 a PA-6.8: resueltas (ver sección 1). Ver [preguntas abiertas](../preguntas-abiertas.md), sección «Comisión por uso (etapa 6, planificada)».
- PA-6.9: quién asigna o revoca `administrador_plataforma` y por qué vía operativa.
- PA-6.10: si presidencia puede leer los eventos de su tenant que queden en `auditoria_plataforma` o solo la auditoría tenant-local.
- PA-6.11: tratamiento operativo cuando no hubo corrida de conteo en los días 1 a 7.
- PA-6.12: confirmación del caso límite de aprobación entre el día 1 y el día 7 antes de la corrida; la invariante técnica es no cobrar dos veces el mismo usuario/período.
- PA-6.13: circuito para solicitar alta de una persona que todavía no tiene cuenta/usuario vinculado a la institución.
- PA-6.14: valor de moneda, redondeo, vencimientos, tratamiento de días de corte 29 a 31 y relación con facturación fiscal/legal fuera del sistema.
- PA-6.15: circuito exacto de cobro con Mercado Pago, quién inicia el pago y si existe acción de pago desde el frontend.
- PA-6.16: si una solicitud de alta aprobada se conserva al renovar el contrato semestral/anual o si cada contrato nuevo exige una incorporación explícita.
