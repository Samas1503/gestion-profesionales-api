# Etapa 6 — Comisión por uso del sistema

> **Planificada — no implementar hasta su aprobación (~1 año).**

Estado: planificada, sin implementar. Fecha: 2026-12-08.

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

Este documento es solo un plan funcional. No hay código, tablas, endpoints, migraciones, seeds ni tareas de implementación. No se documentan porcentajes, importes, precios ni condiciones contractuales: los montos son campos configurables, sin valor en este repositorio.

## 2. Alcance funcional previsto

### 2.1 Usuario activo

- Un usuario activo es cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece.

#### Acceso al sistema

- En el modelo actual, «tener acceso» se corresponde con tener una cuenta vinculada al tenant por una membresía (`membresias`).

#### Validación del registro por la institución

Decisión del responsable (2026-12-08): la validación del registro de un usuario la hace un administrador o un secretario/encargado de la institución, que es un rol. Solo los usuarios validados así cuentan como activos.

Roles que validan:

- **Secretario/encargado → `secretaria`.** El rol ya existe en el CHECK de `membresias`. Se usa ese código; no se crea un rol `encargado` aparte.
- **Administrador de la institución → `administrador_institucion` (planificado).** Hoy no existe un rol de administrador dentro del tenant: «admin del colegio», en la conversación, agrupa a presidencia, secretaría y tesorería, y no tiene código propio. Se agrega como rol planificado de `membresias`, distinto de `administrador_plataforma`.
- Ningún otro rol valida registros.

Registro de la validación (planificado): tabla `validaciones_registro_usuario`, con historial. Cada fila es un evento:

- qué usuario y qué tenant (`tenant_id`, `user_id`);
- qué pasó (`accion`: `validado` o `revocado`) y el estado resultante (`pendiente`, `validado`, `revocado`);
- quién lo hizo (`validado_por_user_id`) y con qué rol (`validado_por_rol`: `administrador_institucion` o `secretaria`);
- cuándo (`ocurrido_en`).

El estado vigente de un usuario es el último evento. Un usuario está validado si ese evento es `validado`. La revocación no borra el historial. Cada validación o revocación se audita en la misma transacción, sin datos personales en `detalle`.

#### Separación de la habilitación (etapa 1)

La validación del registro y la habilitación del legajo (`profesionales.estado_habilitacion`: `habilitado`, `no_habilitado`, `pendiente`) quedan separadas:

| Aspecto        | Habilitación del legajo (etapa 1)                                    | Validación del registro (etapa 6)                         |
| -------------- | -------------------------------------------------------------------- | --------------------------------------------------------- |
| Qué habilita   | El ejercicio profesional y la presencia en el padrón público y el QR | El uso del sistema por una cuenta de usuario              |
| Sobre qué      | El legajo del profesional (`profesionales`)                          | La cuenta del usuario en el tenant (`membresias.user_id`) |
| Quién          | Presidencia (HU-1.3 de la etapa 1)                                   | `administrador_institucion` o `secretaria`                |
| A quién aplica | Solo profesionales matriculados                                      | Cualquier usuario con cuenta en la institución            |

No encajan limpiamente porque no son lo mismo: un matriculado puede estar habilitado y no tener cuenta, y una cuenta de personal administrativo no tiene legajo. Unirlas obligaría a cambiar la etapa 1 y dejaría fuera a usuarios sin legajo. Por eso la etapa 6 tiene su propio registro y la etapa 1 no cambia.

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
- **Cómo se designa hoy:** el alta de cuentas y membresías es manual con el rol dueño (PA-1.5). Que `administrador_institucion` pueda designar personal desde el sistema es planificado para la etapa 6; no cambia las etapas anteriores.
- **Auditoría:** cada designación o retiro de un rol de personal queda en la `auditoria` del tenant, con quién, a quién (identificador, sin datos personales), qué rol y cuándo.

## 3. Acceso

### 3.1 Rol de plataforma (PA-6.6 resuelta)

Decisión del responsable (2026-12-08): para identificar al administrador de la plataforma se usan roles en la base de datos.

**Decisión de modelado:**

- **Tabla de roles de plataforma `roles_plataforma` (planificada).** Guarda asignaciones de rol a nivel plataforma: `user_id`, `rol` (por ahora solo `administrador_plataforma`), quién la asignó (`asignado_por`), cuándo (`asignado_en`) y, si se revoca, `revocado_en`. No tiene `tenant_id`, porque no pertenece a ninguna institución.
- **No va en `membresias`.** `membresias` exige `tenant_id NOT NULL` y su CHECK solo admite roles de tenant (`presidencia`, `secretaria`, `tesoreria`, `profesional`, `paciente`). Agregar ahí un rol de plataforma obligaría a atarlo a un tenant. Tampoco se usa una marca en un catálogo de roles: lo que hace falta es la asignación a una persona, no la lista de roles posibles.
- **No es un rol de Postgres por persona ni un claim del token.** Es una fila de la base. Si en el futuro se copiara a un claim, iría en `app_metadata`, nunca en `user_metadata`, y la base seguiría siendo la fuente.
- **Cómo se consulta:** una función `app.es_administrador_plataforma()` (planificada), SECURITY DEFINER en el schema `app`, `search_path = ''`, que mira `roles_plataforma` para `app.current_user_id()` y descarta asignaciones revocadas. `REVOKE ALL FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE TO app_user`. Así `app_user` no necesita leer la tabla.
- **Cómo queda fuera de la RLS por tenant:**
  - Las tablas de plataforma (`contrato_plataforma`, `factura_plataforma`, `factura_plataforma_lineas`, `pago_plataforma_eventos`, `roles_plataforma`, `auditoria_plataforma`) tienen RLS habilitada y forzada.
  - Sus políticas permiten al administrador de plataforma cuando `app.es_administrador_plataforma()` es verdadero.
  - Las de tenant permiten a los roles del tenant solo las filas de su propio tenant, para lectura (sección 3.2).
  - No se usa `BYPASSRLS`: el rol de Postgres sigue siendo `app_user`.
- **Contexto:** la API no fija un tenant para las operaciones de plataforma que abarcan varias instituciones. Las que son sobre una institución fijan su `tenant_id` en la fila y en la auditoría.
- **Asignación:** quién asigna o revoca `administrador_plataforma` y por qué vía (por ejemplo, el rol dueño de la base, como hoy el alta de membresías en PA-1.5) se define al aprobar la etapa. Cada asignación o revocación se audita.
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

**Decisión de almacenamiento: tabla aparte `auditoria_plataforma` (planificada).**

- Tiene la misma estructura que `auditoria` (`id`, `actor_user_id`, `actor_roles`, `accion`, `recurso_tipo`, `recurso_id`, `request_id`, `detalle`, `ocurrido_en`), con estas diferencias:
  - `tenant_id` es **opcional**: se completa cuando el evento es sobre una institución (por ejemplo, un contrato o una factura de ese tenant) y queda nulo cuando el evento no es de ninguna o abarca varias (por ejemplo, el reporte entre instituciones o una asignación de rol de plataforma).
  - `alcance` (`plataforma` o `tenant`) indica si el evento es de plataforma o de una institución.
- **Por qué no volver `tenant_id` nullable en `auditoria`:** esa tabla es de la etapa 0, con RLS por tenant (`tenant_id = app.current_tenant_id()`) y SELECT solo para presidencia. Hacer `tenant_id` nullable obligaría a cambiar su restricción y sus políticas, y abriría la pregunta de quién lee las filas sin tenant. Una tabla aparte deja `auditoria` intacta y permite una lectura propia: solo `administrador_plataforma`.
- Mismas garantías que `auditoria`: se escribe en la misma transacción que la operación, es append-only (`app_user` sin UPDATE ni DELETE), RLS habilitada y forzada, y cumple RN-0.21: `detalle` solo con nombres de campos y datos de contexto, nunca valores de arancel, importes ni datos personales. Las acciones siguen el formato `^[a-z_]+\.[a-z_]+$`.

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

Esbozo solo para orientar una etapa futura. Ninguna tabla se crea ahora y ninguna migración se toca. Reemplaza el esbozo anterior (`COMISION_USO_PERIODOS` y `COMISION_USO_CONFIGURACION`), que queda absorbido por contratos y facturas.

```mermaid
erDiagram
  TENANTS ||--o{ CONTRATO_PLATAFORMA : "firma (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ FACTURA_PLATAFORMA : "factura cada mes (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ FACTURA_PLATAFORMA_LINEAS : "detalla (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ PAGO_PLATAFORMA_EVENTOS : "registra pagos (planificado etapa 6)"
  PROFESIONALES |o--o{ FACTURA_PLATAFORMA_LINEAS : "asociado activo (planificado etapa 6)"
  TENANTS ||--o{ VALIDACIONES_REGISTRO_USUARIO : "valida usuarios (planificado etapa 6)"
  TENANTS |o--o{ AUDITORIA_PLATAFORMA : "eventos sobre un tenant (planificado etapa 6)"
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
    integer asociados_activos "cantidad de líneas"
    timestamptz contado_en "corrida de conteo, días 1 a 7"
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
    text tipo_linea "conteo_mensual o alta_extraordinaria"
    uuid solicitud_alta_socio_id FK "si es alta_extraordinaria"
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
  SOLICITUDES_ALTA_SOCIO |o--o{ FACTURA_PLATAFORMA_LINEAS : "alta extraordinaria (planificado etapa 6)"
  SOLICITUDES_ALTA_SOCIO {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    uuid user_id "socio pedido"
    uuid profesional_id FK "opcional"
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
    uuid user_id "usuario validado"
    text accion "validado o revocado"
    text estado_resultante "pendiente, validado, revocado"
    uuid validado_por_user_id "quién validó"
    text validado_por_rol "administrador_institucion o secretaria"
    timestamptz ocurrido_en
  }
  ROLES_PLATAFORMA {
    uuid id PK
    uuid user_id "persona con rol de plataforma"
    text rol "administrador_plataforma"
    uuid asignado_por
    timestamptz asignado_en
    timestamptz revocado_en "nulo si sigue vigente"
  }
  AUDITORIA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK "opcional"
    text alcance "plataforma o tenant"
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "solo nombres de campos, RN-0.21"
    timestamptz ocurrido_en
  }
```

- `CONTRATO_PLATAFORMA`: un contrato por institución, semestral o anual, con vigencia y el monto mensual por asociado como campo configurable. El valor no se documenta. `dia_corte_altas` es el día de corte de las altas fuera de fecha, configurable, por defecto 15.
- `FACTURA_PLATAFORMA`: una factura por contrato y mes. `contado_en` guarda el momento de la corrida de conteo de los días 1 a 7, que define la foto. No guarda el monto unitario repetido si se puede leer del contrato; si se guarda una foto del monto para que la factura no cambie al editar el contrato, se decide al aprobar la etapa.
- `FACTURA_PLATAFORMA_LINEAS`: una línea por asociado activo del mes, como foto, con `tipo_linea` `conteo_mensual`. También guarda las líneas `alta_extraordinaria`, que apuntan a la solicitud de alta que las originó. Muestra el nombre y, si corresponde, la matrícula; no lleva DNI, contacto ni datos clínicos.
- `PAGO_PLATAFORMA_EVENTOS`: eventos del webhook de Mercado Pago, idempotentes por `id_evento_proveedor`. No guarda credenciales ni datos de la tarjeta.
- `SOLICITUDES_ALTA_SOCIO`: solicitudes de alta de socios. Las crea `administrador_institucion` y las resuelve `administrador_plataforma`. Guarda quién pidió, cuándo, el estado, quién resolvió, cuándo y el motivo. `tipo_alta_calculado` guarda si la aprobación generó una línea `alta_extraordinaria` o si la facturación empieza con el conteo siguiente, según el día de corte del contrato (sección 2.7).
- `VALIDACIONES_REGISTRO_USUARIO`: historial de validaciones y revocaciones del registro de usuarios, con quién validó, con qué rol y cuándo. Separada de `profesionales.estado_habilitacion` (etapa 1).
- `ROLES_PLATAFORMA`: asignaciones de rol a nivel plataforma, sin `tenant_id`. Se consulta con `app.es_administrador_plataforma()` (sección 3.1).
- `AUDITORIA_PLATAFORMA`: misma estructura que `auditoria`, con `tenant_id` opcional y `alcance` (sección 3.3).
- Acceso previsto: `administrador_plataforma`, identificado por `roles_plataforma`, lee y escribe las tablas de plataforma y lee `auditoria_plataforma`. `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion` del tenant solo leen contratos, facturas y líneas de su propio tenant, por RLS, y cada lectura se audita en `auditoria`.

## 6. Fuera de alcance

- Las cuotas de los asociados: se registran en la etapa 5 y no cambian.
- Cualquier tabla, endpoint, pantalla o rol nuevo antes de la aprobación.
- Configurar la integración con Mercado Pago (credenciales, cuenta, pruebas).
- Porcentajes, importes, precios y condiciones contractuales.

## 7. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Definir los detalles menores que quedan para la aprobación: quién asigna el rol `administrador_plataforma`, si presidencia lee los eventos de su tenant en `auditoria_plataforma`, si una aprobación entre el día 1 y el día 7, antes de la corrida, genera línea `alta_extraordinaria`.
3. Una spec completa con historias, criterios, modelo y contrato, escrita en ese momento.

## 8. Preguntas abiertas

- PA-6.1 a PA-6.8: resueltas (ver sección 1). Ver [preguntas abiertas](../preguntas-abiertas.md), sección «Comisión por uso (etapa 6, planificada)».
- Detalles menores para la aprobación, sin número de pregunta: quién asigna `administrador_plataforma`; lectura por presidencia de `auditoria_plataforma`; qué hacer si no hubo corrida de conteo en los días 1 a 7; si una aprobación entre el día 1 y el día 7, antes de la corrida, genera línea `alta_extraordinaria`.
