# Etapa 10 — Correos institucionales

> **Propuesta registrada — no implementar hasta su aprobación expresa y la decisión del proveedor (PA-10.1).**

Estado al 2026-12-24: especificada como propuesta, sin implementar. Fecha de consolidación: 2026-12-24, a partir de las decisiones del responsable del 2026-12-14.

Referencias: [roadmap de la etapa](../roadmap/etapa-10-correos-institucionales.md), [backlog de la etapa](../backlog/etapa-10.md), [etapa 0 — fundación](etapa-0-fundacion-arquitectura.md), [etapa 1 — legajos y credencial](etapa-1-legajos-y-credencial.md), [etapa 3 — portal público](etapa-3-portal-publico.md), [anexo de usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md), [roles y permisos](../roles-y-permisos.md), [preguntas abiertas](../preguntas-abiertas.md) y [ADR 0020](../adr/0020-schemas-por-institucion.md).

**Alcance de este documento.** Es una especificación conceptual completa para evaluar y aprobar la etapa. No hay código, endpoints, migraciones, seeds ni cambios de contrato en la línea implementada. Todo endpoint, permiso, tabla, DTO y operationId de esta spec es propuesta futura y debe incorporarse marcado `x-implementado: false` solo cuando se apruebe la etapa. No se documentan precios ni condiciones comerciales. No se usan datos reales de personas.

## 1. Qué es esta etapa

Decisión del responsable del 2026-12-14: cada profesional colegiado tiene una **casilla institucional real y separada** de su correo personal, por ejemplo `nombre.apellido@<dominio-de-la-institucion>`. La institución la administra desde el panel del sistema a través de un proveedor externo de correo con API.

La casilla final **no es un simple reenvío**: es un buzón propio con credenciales independientes. El sistema provisiona y administra casillas, pero **no autentica** a las personas dentro de su correo ni lee su contenido. El profesional entra al webmail o a su cliente de correo con las credenciales del proveedor.

También existe un **esquema transitorio ya conversado**: mientras la etapa no esté aprobada o no haya proveedor final, las direcciones institucionales pueden reenviar al correo personal de cada profesional mediante Cloudflare Email Routing. Ese esquema no cumple por sí solo el diseño final, pero preserva las direcciones publicadas y permite una migración sin cambiarlas.

## 2. Objetivo previsto

Cuando se apruebe, permitir que cada institución:

1. configure y verifique su dominio de correo;
2. provisione automáticamente una casilla institucional para cada profesional habilitado;
3. administre casillas de rol institucionales, como `secretaria@`, `presidencia@` y `tesoreria@`;
4. suspenda, reactive, resetee credenciales, administre aliases y elimine casillas según reglas auditadas;
5. use la dirección institucional como contacto oficial público en padrón y credencial;
6. mantenga el backend multi-institución, sin atarlo al dominio de ningún tenant.

La etapa busca presentar un contacto institucional estable y profesional sin exponer el correo personal ni el username privado de acceso al sistema.

## 3. Decisiones cerradas y preguntas abiertas

### 3.1 Decisiones cerradas

| ID      | Decisión                                                                                                                                                                                                                                                                                                                                                              | Fecha      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| PA-10.2 | La dirección es `nombre.apellido` normalizado; el username del sistema permanece privado. Ante homónimos se aplican sufijos determinísticos. Las casillas de rol son excepción institucional y reasignable.                                                                                                                                                             | 2026-12-14 |
| PA-10.3 | Todo profesional recibe casilla al habilitarse el legajo; además existen casillas de rol para autoridades y personal.                                                                                                                                                                                                                                                   | 2026-12-14 |
| PA-10.4 | Al darse de baja el legajo, la casilla se suspende el mismo día; el contenido se preserva 90 días y después se elimina definitivamente. Solo la institución puede reactivarla dentro del plazo.                                                                                                                                                                          | 2026-12-14 |
| PA-10.5 | Contraseñas en modo mixto: autogestión del profesional con el proveedor por defecto y respaldo institucional desde el panel. La contraseña inicial es generada por el sistema y exige cambio en el primer ingreso.                                                                                                                                                       | 2026-12-14 |
| PA-10.6 | La puesta en marcha incluye DNS asistido: MX/SPF/DKIM. El sistema valida el dominio antes de provisionar y rechaza provisionar sobre un dominio no verificado.                                                                                                                                                                                                          | 2026-12-14 |
| PA-10.7 | Los correos transaccionales del propio sistema usan un proveedor transaccional separado de las casillas institucionales. No se mezcla reputación ni operación.                                                                                                                                                                                                          | 2026-12-14 |
| PA-10.8 | La casilla institucional es el contacto oficial público: reemplaza al correo personal en padrón y credencial. Los correos personales quedan solo como dato interno del legajo.                                                                                                                                                                                           | 2026-12-14 |
| —       | Casillas reales como diseño final; Cloudflare Email Routing queda descartado como solución final porque solo reenvía.                                                                                                                                                                                                                                                    | 2026-12-14 |
| —       | El esquema transitorio de reenvío preserva direcciones publicadas; al pasar a casillas reales cambian los MX/configuración del dominio, no las direcciones. No hay contenido institucional que migrar porque el buzón institucional todavía no existe.                                                                                                                     | 2026-12-14 |
| —       | El driver de proveedor contempla dos modos: casillas reales y reglas de reenvío. El segundo modo permite que la transición también pueda gestionarse desde el panel si se decide implementarlo.                                                                                                                                                                          | 2026-12-14 |
| —       | Gestión desde el panel del sistema, no desde la consola del proveedor, para alta, suspensión, reseteo y aliases.                                                                                                                                                                                                                                                         | 2026-12-14 |
| —       | Backend neutro de dominio: una instalación sirve a varias instituciones y no queda atada al dominio de ninguna.                                                                                                                                                                                                                                                          | 2026-12-14 |
| —       | Driver de proveedor intercambiable, con el mismo patrón conceptual que `AUTH_DRIVER`/`DB_DRIVER`: el dominio no conoce al proveedor.                                                                                                                                                                                                                                     | 2026-12-14 |
| —       | La cuenta del proveedor la abre y la paga la institución. El sistema solo consume credenciales de API configuradas por entorno/tenant; no hay acuerdos comerciales ni costos en el repositorio.                                                                                                                                                                            | 2026-12-14 |
| —       | Multi-institución por configuración de tenant: el dominio de correo de cada institución vive en `<schema>.configuracion(datos)`.                                                                                                                                                                                                                                         | 2026-12-14 |

### 3.2 Pregunta abierta

- **PA-10.1 — Proveedor definitivo.** Candidatos ya conversados: Migadu, Zoho Mail y Google Workspace. La comparación detallada de capacidades y costos queda fuera del repositorio. El análisis puede avanzar en diseño de driver y validaciones sin proveedor, pero no se implementa ni se provisiona nada hasta cerrar esta decisión y aprobar la etapa.

La aprobación de la etapa en sí misma también es una puerta explícita: esta spec no autoriza implementación.

## 4. Dentro / fuera de alcance

| Dentro previsto                                                                 | Fuera previsto                                                                      | Estado                                  |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------- |
| Configuración y verificación del dominio de correo del tenant                    | Registro o compra del dominio                                                       | Operación externa de cada institución   |
| Provisionamiento automático de casilla al habilitar un legajo                    | Alta manual de profesionales en el proveedor fuera del panel                        | Descartado como operación normal        |
| Casillas reales de profesionales                                                | Reenvío como solución final                                                          | Descartado                              |
| Casillas de rol institucionales reasignables                                     | Casillas personales del desarrollador o de la plataforma                            | Fuera                                   |
| Suspensión, reactivación dentro de 90 días y eliminación diferida                | Recuperación de contenido después de la eliminación definitiva                      | No garantizado; depende del proveedor   |
| Reset institucional de contraseña como respaldo                                  | Autenticación del correo dentro de la API del sistema                               | Fuera                                   |
| Aliases administrados                                                           | Listas de distribución generales, grupos o mailing lists                            | No pedido                               |
| Modo driver de reglas de reenvío para la transición                              | Obligación de migrar contenido recibido en casillas personales                      | Fuera; no hay buzón institucional previo |
| Auditoría de lecturas y operaciones                                             | Lectura, copia, indexación o respaldo del contenido de correos por esta API         | Prohibido                               |
| Uso público de la dirección institucional en padrón y credencial                 | Exposición del correo personal o del username del sistema                           | Prohibido                               |
| Integración posterior con frontend del tenant                                    | Implementar frontend en esta spec                                                    | Diseño separado                         |
| Proveedor transaccional para correos salientes del sistema                       | Usar las casillas de personas para envíos transaccionales                           | Pieza separada, no mezclar              |

## 5. Conceptos

**Casilla institucional.** Buzón real del dominio de la institución, con credenciales propias en el proveedor. Puede ser `profesional` o `rol`.

**Casilla de profesional.** Casilla vinculada a un legajo. Se provisiona al habilitarse el legajo, se suspende al darse de baja y sigue el ciclo de retención de 90 días.

**Casilla de rol.** Casilla institucional no vinculada a una persona, por ejemplo `secretaria@`, `presidencia@` o `tesoreria@`. Pertenece a la institución, sobrevive al cambio de autoridades y se reasigna reseteando credenciales y actualizando aliases/destinatarios operativos.

**Dominio de correo verificado.** Dominio configurado para el tenant cuyo estado DNS y/o verificación del proveedor permite provisionar. La validación mínima incluye MX; SPF y DKIM se verifican antes de considerar la configuración apta para envío desde el dominio. El detalle exacto depende del proveedor, pero la regla de producto es no provisionar sobre dominio no verificado.

**Driver de correo institucional.** Adaptador intercambiable entre el dominio y el proveedor. Implementa operaciones como verificar dominio, crear casilla, suspender, reactivar, resetear contraseña, administrar aliases, eliminar y, en modo transitorio, administrar reglas de reenvío.

**Modo `casillas`.** Modo final: buzones reales con credenciales independientes.

**Modo `reenvio`.** Modo transitorio: reglas de forwarding hacia correos personales. No equivale a casilla real ni satisface el diseño final.

**Correo transaccional del sistema.** Envíos automáticos de la plataforma —por ejemplo verificación o notificaciones— con proveedor separado. No forma parte del buzón de una persona ni consume su identidad.

## 6. Roles y permisos previstos

Los permisos siguientes son propuesta conceptual. No existen en la matriz implementada y no deben agregarse hasta la aprobación.

| Permiso                            | Acción                                                                 | P         | S   | T   | AI  | Prof | Pac | AP  | Púb |
| ---------------------------------- | ---------------------------------------------------------------------- | --------- | --- | --- | --- | ---- | --- | --- | --- |
| `correo_institucional.leer`        | Listar y consultar dominio, casillas, aliases y estado operativo       | A definir | Sí  | No  | Sí  | No   | No  | No  | No  |
| `correo_institucional.gestionar`   | Crear, suspender, reactivar, resetear contraseña y administrar aliases | A definir | Sí  | No  | Sí  | No   | No  | No  | No  |
| `correo_institucional.configurar`  | Configurar dominio/modo y ejecutar validación inicial o revalidación   | No        | No  | No  | Sí  | No   | No  | No  | No  |

Convenciones:

- `administrador_institucion` y `secretaria` son los operadores previstos porque la decisión del responsable los mencionó como operadores del panel.
- Presidencia queda «A definir» para lectura/gestión y por lo tanto denegada hasta la decisión final. No se hereda acceso por ser autoridad.
- Tesorería no necesita administrar correos para su función económica.
- El profesional no administra su casilla desde la API del sistema: usa el proveedor para autogestión de contraseña y correo. El panel institucional es respaldo operativo.
- Ningún rol de la API puede leer contenido de correos. No existe permiso para eso porque la función no existe.
- `administrador_plataforma` no administra casillas de un tenant por defecto. Cualquier soporte excepcional requeriría delegación explícita y auditoría, fuera del alcance previsto.

## 7. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-10.1 — Dominio no verificado bloquea provisionamiento

**Dado** un tenant con configuración `modo: casillas` pero dominio en estado `pendiente` o `fallido`.  
**Cuando** secretaría intenta crear una casilla o la habilitación de un legajo dispara el provisionamiento automático.  
**Entonces** no se crea la casilla en el proveedor, la operación queda registrada como rechazada/pendiente según corresponda y la respuesta operativa informa `DOMINIO_CORREO_NO_VERIFICADO` sin exponer secretos.

### HU-10.2 — Alta automática al habilitar un legajo

**Dado** un tenant con dominio verificado y un legajo con `nombre` y `apellido` estructurados válidos.  
**Cuando** el legajo pasa a `habilitado`.  
**Entonces** se crea una operación idempotente de provisionamiento y, ante éxito del proveedor, la casilla queda `activa` con dirección normalizada.  
**Y** la operación queda auditada sin contraseña ni secretos.  
**Y cuando** el proveedor falla transitoriamente, **entonces** la habilitación del legajo no se revierte, la casilla queda `pendiente`/`error` visible para reintento y el evento no se pierde.

### HU-10.3 — Normalización y homónimos determinísticos

**Dado** dos legajes ficticios cuyos datos normalizados producirían la misma dirección base.  
**Cuando** se provisionan en orden.  
**Entonces** el primero recibe la dirección base y el segundo recibe el primer sufijo determinístico disponible, inicialmente la inicial del segundo nombre si existe y después un número incremental.  
**Y** ambas direcciones quedan persistidas sin cambiar retroactivamente.

### HU-10.4 — Baja suspende el mismo día y preserva 90 días

**Dado** una casilla activa vinculada a un legajo.  
**Cuando** el legajo queda de baja.  
**Entonces** la casilla se suspende en la misma operación de dominio o en una operación pendiente del mismo día, deja de operar según la capacidad del proveedor y su eliminación queda programada a 90 días.  
**Y cuando** el reloj llega a ese vencimiento sin reactivación, **entonces** se ejecuta la eliminación definitiva y el estado interno queda `eliminada`.

### HU-10.5 — Reactivación solo institucional y dentro de plazo

**Dado** una casilla `suspendida` dentro de los 90 días de preservación.  
**Cuando** un operador con `correo_institucional.gestionar` envía reactivar.  
**Entonces** el proveedor reactiva la casilla, el estado queda `activa` y la reactivación queda auditada.  
**Y dado** la misma casilla después de `eliminada`, **cuando** se intenta reactivar, **entonces** responde `409 TRANSICION_CORREO_INVALIDA` y no se reasigna automáticamente la dirección.

### HU-10.6 — Casilla de rol sobrevive al cambio de persona

**Dado** una casilla de rol `secretaria@<dominio-del-tenant>` activa.  
**Cuando** cambia la persona que ejerce la función y un operador autorizado resetea sus credenciales.  
**Entonces** la dirección y el contenido institucional se conservan, las credenciales anteriores dejan de servir según el proveedor y el reseteo queda auditado sin secretos.  
**Y** no se crea una segunda casilla para el mismo rol.

### HU-10.7 — Alias no puede colisionar

**Dado** una casilla activa con dirección primaria y otra casilla de rol existente.  
**Cuando** se reemplazan aliases con una lista que repite un alias o usa la dirección de otra casilla.  
**Entonces** responde `409 ALIAS_DUPLICADO` y no se aplica un reemplazo parcial.  
**Y cuando** la lista es válida, **entonces** el conjunto final queda exactamente como el enviado, con altas y bajas auditadas.

### HU-10.8 — Reset de contraseña sin persistencia de secretos

**Dado** una casilla activa y un proveedor simulado que solo soporta contraseña temporal.  
**Cuando** secretaría ejecuta `resetear-contrasena`.  
**Entonces** la respuesta la muestra una única vez con `Cache-Control: no-store`, el proveedor exige cambio en el primer ingreso y ni la auditoría ni la base guardan el valor.  
**Y cuando** se consulta el detalle después, **entonces** no hay forma de recuperar esa contraseña temporal.

### HU-10.9 — Reenvío transitorio solo operativo con destino verificado

**Dado** un tenant en modo `reenvio` y una regla cuyo destino personal está `pendiente`.  
**Cuando** se intenta activarla.  
**Entonces** responde `DESTINO_REENVIO_NO_VERIFICADO` y la regla no se considera operativa.  
**Y cuando** el proveedor confirma el destino, **entonces** puede activarse sin exponer el correo personal completo en listados ni auditoría.

### HU-10.10 — Aislamiento y permisos

**Dado** dos tenants con casillas y usuarios ficticios equivalentes.  
**Cuando** un operador del tenant A intenta leer o modificar una casilla del tenant B.  
**Entonces** recibe 404/403 uniforme según el circuito y la denegación queda auditada.  
**Y dado** un profesional autenticado, **cuando** intenta administrar su propia casilla desde la API, **entonces** recibe `403 SIN_PERMISO`, porque la autogestión ocurre en el proveedor.

## 8. Reglas de negocio

### 8.1 Dominio y configuración

- RN-10.1 Cada tenant tiene a lo sumo una configuración activa de correo institucional en `<schema>.configuracion(datos)`.
- RN-10.2 La configuración registra dominio, modo (`casillas` o `reenvio`), driver/proveedor configurado, estado de verificación, resultado resumido de MX/SPF/DKIM y marcas temporales. Nunca registra secretos de API ni contraseñas.
- RN-10.3 El sistema rechaza provisionar casillas o reglas si el dominio no está verificado o si la configuración mínima está incompleta.
- RN-10.4 La verificación DNS puede revalidarse manualmente y también debe revalidarse antes de operaciones masivas. La validez exacta de SPF/DKIM depende del proveedor, pero una configuración ausente o inválida queda visible como no apta.
- RN-10.5 El backend no queda ligado al dominio del tenant. El dominio de correo es un dato de configuración del tenant, no del despliegue.
- RN-10.6 La carga inicial de MX/SPF/DKIM es asistida operativamente; el sistema muestra el estado esperado y el observado sin publicar secretos.

### 8.2 Dirección institucional

- RN-10.7 La dirección base de una casilla de profesional se forma como `<nombre>.<apellido>@<dominio-del-tenant>`.
- RN-10.8 La parte local se normaliza así: minúsculas, Unicode NFD y eliminación de marcas diacríticas (`ñ` → `n`), solo caracteres `a-z0-9` dentro de cada componente y eliminación de espacios/puntuación interna. Para el nombre se usa el primer token de `nombre`; para el apellido se usa `apellido` completo ya compactado. Ejemplo ficticio: `María José` + `Pérez de Prueba` produce `maria.perezdeprueba`. La parte local completa debe respetar el límite técnico del proveedor y de correo; si lo supera, queda en revisión operativa y no se trunca automáticamente.
- RN-10.9 La generación usa los campos estructurados `nombre` y `apellido` del legajo cuando existen. Si esos datos no permiten generar una parte local inequívoca y válida, la operación queda en revisión operativa; el sistema no debe adivinar una identidad distinta ni inferir apellidos ambiguos desde texto libre.
- RN-10.10 Ante homónimos o colisiones, el sistema prueba en orden: base; base con la inicial del segundo token de `nombre` agregada al primer nombre cuando exista; base con sufijo numérico incremental `2`, `3`, etc. La decisión queda persistida; una dirección ya publicada no cambia automáticamente por una edición posterior del nombre salvo revisión institucional.
- RN-10.11 Las casillas de rol tienen parte local fija y funcional (`secretaria`, `presidencia`, `tesoreria` u otra autorizada en la configuración final), no dependen del nombre de la persona que las usa.
- RN-10.12 La dirección institucional completa puede aparecer en padrón y credencial cuando se active PA-10.8. El correo personal y el username del sistema nunca se exponen por esta etapa.
- RN-10.13 Un alias no reemplaza la dirección primaria. Los aliases se administran como un conjunto controlado y nunca permiten suplantar una casilla de otro profesional o una casilla de rol ya existente.

### 8.3 Ciclo de vida de casilla de profesional

Estados conceptuales: `pendiente`, `activa`, `suspendida`, `eliminacion_programada`, `eliminada` y `error`. Los nombres internos exactos pueden ajustarse en implementación, pero las transiciones no.

- RN-10.14 La habilitación del legajo crea una operación de provisionamiento. La integración exacta con la etapa 1 se implementa por evento de dominio/outbox o llamada transaccional seguida de reintento; no puede depender de una acción manual rutinaria.
- RN-10.15 Un fallo del proveedor no revierte ni bloquea retroactivamente la habilitación del legajo: la habilitación se completa y la casilla queda `pendiente`/`error` con reintento y visibilidad operativa. El evento nunca se pierde; la casilla es una consecuencia obligatoria pero puede ser diferida por indisponibilidad externa.
- RN-10.16 Al darse de baja el legajo, la casilla se suspende el mismo día: no recibe ni envía según las capacidades del proveedor, o queda funcionalmente deshabilitada con la mejor aproximación documentada del driver.
- RN-10.17 La suspensión preserva el contenido durante 90 días corridos desde la baja/suspensión, salvo reactivación institucional anterior.
- RN-10.18 Cumplido el plazo, la casilla se elimina definitivamente en el proveedor y la fila interna queda en estado terminal `eliminada`. La eliminación de contenido depende del proveedor y no se promete recuperación posterior.
- RN-10.19 Solo la institución puede reactivar una casilla dentro del período de preservación. La reactivación queda auditada y exige una acción explícita; no ocurre por reactivar datos sueltos del legajo sin revisión.
- RN-10.20 Una vez eliminada, la dirección no se reasigna automáticamente a otra persona. Cualquier reutilización excepcional debe ser decisión institucional documentada fuera del flujo automático.
- RN-10.21 Las aliases se suspenden o eliminan junto con la casilla según las capacidades del proveedor. No quedan aliases activos apuntando a una casilla eliminada.

### 8.4 Ciclo de vida de casilla de rol

- RN-10.22 Las casillas de rol pertenecen a la institución y no se eliminan por cambios de personas.
- RN-10.23 Al cambiar la persona titular de una función, la operación normal es reseteo de credenciales y actualización de acceso/aliases, no eliminación del buzón.
- RN-10.24 El contenido histórico de una casilla de rol es institucional. Su custodia, acceso y retención se operan según la política de la institución y del proveedor; esta API no copia ni expone contenido.
- RN-10.25 La creación de casillas de rol es manual desde el panel, no automática por asignación de rol del sistema, salvo que la implementación posterior decida un asistente. La dirección no depende del usuario interno.

### 8.5 Contraseñas y acceso

- RN-10.26 La contraseña inicial es generada por el sistema/proveedor con entropía suficiente y exige cambio en el primer ingreso del webmail o cliente.
- RN-10.27 La API nunca persiste contraseñas en claro ni las registra en auditoría/logs. Si el proveedor soporta invitación o enlace de reseteo, esa es la vía preferida. Si solo soporta contraseña temporal, la respuesta de administración puede mostrarla una única vez con `Cache-Control: no-store`, sin persistirla después.
- RN-10.28 La autogestión del profesional ocurre en el proveedor. La institución usa el reseteo solo como respaldo.
- RN-10.29 El sistema no crea sesiones de correo, no actúa como webmail y no federada la contraseña del panel con la contraseña del buzón.

### 8.6 Esquema transitorio de reenvío

- RN-10.30 Mientras no haya casillas reales, las direcciones institucionales pueden existir como reglas de reenvío administradas fuera del sistema o, si se implementa ese modo, desde el panel.
- RN-10.31 El destino del reenvío es el correo personal registrado en el legajo o un destino institucional autorizado. Es un dato interno y nunca se expone públicamente.
- RN-10.32 La verificación del destino exigida por el proveedor de forwarding es parte del estado de la regla. Una regla no verificada no puede considerarse operativa.
- RN-10.33 Al migrar a casillas reales se preserva la dirección pública. No se copia contenido desde las casillas personales: el correo recibido durante la transición ya quedó entregado en ellas y no constituye un buzón institucional migrable por este sistema.
- RN-10.34 El modo `reenvio` no debe mezclarse con el modo `casillas` para una misma dirección primaria. La transición se ejecuta de forma controlada por dominio o por lote documentado.

### 8.7 Integración con padrón y credencial

- RN-10.35 Cuando la etapa esté implementada y activada para el tenant, la dirección institucional activa puede ser el contacto oficial público en el padrón y en la credencial.
- RN-10.36 Si la casilla no está activa o el tenant no activó la función, la respuesta pública no inventa una dirección ni expone el correo personal como reemplazo.
- RN-10.37 La activación del contacto público se implementa junto con los cambios de etapa 1/3 correspondientes; esta spec no modifica el contrato público vigente.

## 9. Arquitectura y driver de proveedor

### 9.1 Separación de responsabilidades

- **Dominio:** identidad, normalización, unicidad, ciclo de vida, permisos, auditoría, reintentos y estados.
- **Driver:** traducción de operaciones del dominio a la API del proveedor: verificación de dominio, provisionamiento, suspensión, reactivación, reseteo, aliases, eliminación y forwarding.
- **Configuración:** dominio y estado por tenant en `<schema>.configuracion(datos)`; secretos en gestor de secretos/KMS/cifrado aprobado, nunca en texto plano.
- **Frontend:** panel de administración del tenant, sin secretos ni credenciales del proveedor.
- **Proveedor:** custodia del buzón, autenticación de correo, webmail/clientes, almacenamiento del contenido y cumplimiento operativo del correo.

### 9.2 Interfaz conceptual del driver

La interfaz exacta se define al implementar, pero el contrato mínimo del driver debe cubrir:

| Operación conceptual                    | Modo `casillas` | Modo `reenvio` |
| --------------------------------------- | --------------- | -------------- |
| Verificar dominio y estado DNS/proveedor | Sí              | Sí             |
| Crear dirección primaria                 | Sí              | Sí, como regla |
| Suspender dirección                      | Sí              | Sí, desactivar |
| Reactivar dirección                      | Sí              | Sí             |
| Resetear credenciales                    | Sí              | No aplica      |
| Reemplazar aliases                       | Sí              | Opcional/no aplica según proveedor |
| Eliminar dirección                       | Sí              | Sí             |
| Consultar estado operativo               | Sí              | Sí             |

El driver debe ser idempotente por clave interna de operación o por identificador de proveedor cuando el proveedor lo permita. Las operaciones remotas se registran con identificadores opacos de proveedor, nunca con secretos.

### 9.3 Credenciales del proveedor

La cuenta del proveedor pertenece a la institución. La API consume credenciales configuradas por entorno o por tenant según la arquitectura final. Requisitos mínimos:

- ninguna clave en repositorio, logs, auditoría, respuestas ni seeds;
- custodia cifrada o gestor de secretos antes de usar credenciales reales;
- rotación documentada;
- principio de menor privilegio del token del proveedor;
- ningún endpoint del panel acepta ni devuelve la API key.

La custodia concreta depende de las decisiones de infraestructura ya abiertas para secretos/KMS y debe resolverse antes del provisionamiento real.

### 9.4 Manejo de fallos

Las llamadas externas pueden fallar. El diseño prevé operaciones pendientes con reintentos acotados, estado visible, último error técnico sanitizado y reintento manual. No se reintenta indefinidamente una operación rechazada por validación de dominio o por conflicto de dirección.

## 10. Modelo de datos conceptual

No existe migración. Este modelo es conceptual y debe revisarse contra ADR 0020 antes de implementarse. Toda tabla operativa iría en el schema tenant, con `tenant_id` fijo, FK compuestas, RLS forzada, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

### 10.1 Configuración en `<schema>.configuracion(datos)`

Clave conceptual `correoInstitucional`:

```json
{
  "dominio": "example.invalid",
  "modo": "casillas",
  "driver": "proveedor_a_definir",
  "estadoVerificacion": "pendiente",
  "dns": {
    "mx": { "estado": "pendiente", "observado": null },
    "spf": { "estado": "pendiente", "observado": null },
    "dkim": { "estado": "pendiente", "observado": null }
  },
  "verificadoEn": null,
  "ultimaValidacionEn": null
}
```

El ejemplo usa `example.invalid` y no representa un tenant real. No incluye API keys, secretos ni datos comerciales.

### 10.2 Tabla conceptual `correos_casillas`

| Columna                     | Regla conceptual                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `id`                        | uuid PK                                                                                                   |
| `tenant_id`                 | uuid NOT NULL, CHECK fijo del tenant                                                                      |
| `tipo`                      | `profesional` o `rol`                                                                                     |
| `profesional_id`            | nullable; FK compuesta al legajo cuando `tipo = profesional`                                               |
| `rol_institucional`         | nullable; valor funcional controlado cuando `tipo = rol`                                                   |
| `direccion_local`           | parte local normalizada; única por tenant junto con el dominio configurado                                |
| `direccion`                 | dirección completa derivada/persistida para estabilidad                                                   |
| `proveedor`                 | identificador corto del driver/proveedor                                                                  |
| `proveedor_casilla_id`      | identificador opaco del proveedor, nullable hasta provisionar                                             |
| `estado`                    | `pendiente`, `activa`, `suspendida`, `eliminacion_programada`, `eliminada`, `error`                        |
| `suspendida_en`             | timestamptz nullable                                                                                      |
| `eliminacion_programada`    | timestamptz nullable, normalmente suspensión + 90 días                                                     |
| `eliminada_en`              | timestamptz nullable                                                                                      |
| `ultimo_error_codigo`       | código técnico sanitizado, nullable                                                                       |
| `created_at` / `updated_at` | timestamps habituales                                                                                     |

Restricciones conceptuales:

- una sola casilla primaria activa/pendiente por profesional y dirección;
- una sola casilla por rol institucional dentro del tenant;
- unicidad case-insensitive de `direccion` por tenant;
- `profesional_id` obligatorio si `tipo = profesional` y prohibido si `tipo = rol`;
- `rol_institucional` obligatorio si `tipo = rol` y prohibido si `tipo = profesional`;
- borrado físico no es la operación normal: la fila queda en estado terminal para trazabilidad mínima, sin contenido ni secretos.

### 10.3 Tabla conceptual `correos_aliases`

| Columna               | Regla conceptual                                             |
| --------------------- | ------------------------------------------------------------ |
| `id`                  | uuid PK                                                      |
| `tenant_id`           | uuid NOT NULL, CHECK fijo                                    |
| `casilla_id`          | FK compuesta a `correos_casillas`                            |
| `alias_local`         | parte local normalizada                                      |
| `alias`               | dirección completa derivada                                  |
| `proveedor_alias_id`  | identificador opaco del proveedor                            |
| `estado`              | `activo`, `pendiente`, `eliminado`                           |
| `created_at`          | timestamp habitual                                           |

Unicidad global de alias dentro del tenant: un alias no puede colisionar con otra casilla primaria, casilla de rol o alias vivo.

### 10.4 Tabla conceptual `correos_operaciones`

| Columna               | Regla conceptual                                                                 |
| --------------------- | -------------------------------------------------------------------------------- |
| `id`                  | uuid PK                                                                          |
| `tenant_id`           | uuid NOT NULL, CHECK fijo                                                        |
| `casilla_id`          | nullable; FK compuesta cuando corresponde                                        |
| `tipo`                | provisionar, suspender, reactivar, resetear, aliases, eliminar, verificar_dominio |
| `estado`              | `pendiente`, `procesando`, `completada`, `error`, `cancelada`                     |
| `intentos`            | contador acotado                                                                 |
| `proximo_intento_en`  | timestamptz nullable                                                             |
| `ultimo_error_codigo` | código sanitizado                                                                |
| `created_at`          | timestamp habitual                                                               |

Sirve para reintentos e idempotencia de operaciones externas. No guarda contraseñas temporales ni respuestas completas del proveedor.

### 10.5 Tabla conceptual `correos_reenvios` (modo transitorio)

| Columna                    | Regla conceptual                                                                 |
| -------------------------- | -------------------------------------------------------------------------------- |
| `id`                       | uuid PK                                                                          |
| `tenant_id`                | uuid NOT NULL, CHECK fijo                                                        |
| `profesional_id`           | nullable; FK compuesta si la regla corresponde a un profesional                   |
| `direccion`                | dirección institucional completa                                                 |
| `destino_email`            | destino personal/interno protegido por RLS y minimización                         |
| `proveedor_regla_id`       | identificador opaco del proveedor                                                |
| `estado_verificacion`      | `pendiente`, `verificado`, `fallido`                                             |
| `activo`                   | boolean                                                                          |
| `created_at` / `updated_at` | timestamps habituales                                                            |

Esta tabla solo aplica si se implementa la administración del modo transitorio. Si el reenvío sigue operándose manualmente fuera del sistema, no se crea.

## 11. Endpoints y contrato conceptuales

Todas las rutas siguientes son **propuestas conceptuales**. No existen en `docs/openapi/v1.yaml` ni en runtime. Cuando se apruebe la etapa deben documentarse con `x-implementado: false` antes o durante la implementación, siguiendo el patrón ya usado para etapas futuras. Todas requieren tenant autenticado, salvo indicación contraria; todas usan `Cache-Control: no-store`; errores en `application/problem+json`.

### 11.1 Dominio y configuración

| Método | Ruta                                             | Permiso conceptual                     | operationId conceptual                |
| ------ | ------------------------------------------------ | -------------------------------------- | ------------------------------------- |
| GET    | `/v1/correos-institucionales/dominio`            | `correo_institucional.leer`            | `getDominioCorreoInstitucional`       |
| PUT    | `/v1/correos-institucionales/dominio`            | `correo_institucional.configurar`      | `upsertDominioCorreoInstitucional`    |
| POST   | `/v1/correos-institucionales/dominio/verificar`  | `correo_institucional.configurar`      | `verificarDominioCorreoInstitucional` |

Fichas conceptuales:

- `GET /v1/correos-institucionales/dominio`: `200 DominioCorreoInstitucional` o `404` si nunca se configuró. Incluye estado DNS resumido y modo; nunca secretos.
- `PUT /v1/correos-institucionales/dominio`: body `DominioCorreoInstitucionalUpsert`; crea o actualiza dominio/modo/driver seleccionado. Cambiar de `reenvio` a `casillas` no migra nada por sí solo: solo habilita el flujo de transición controlada. `200` con la configuración resultante.
- `POST /v1/correos-institucionales/dominio/verificar`: ejecuta consulta DNS/proveedor; `200` con resultado actualizado. Si el dominio no es apto, la respuesta lo indica sin valores sensibles. Puede responder `202` si la implementación final lo procesa como operación asíncrona.

### 11.2 Casillas

| Método | Ruta                                                                       | Permiso conceptual                   | operationId conceptual                         |
| ------ | -------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------- |
| GET    | `/v1/correos-institucionales/casillas`                                     | `correo_institucional.leer`          | `listCasillasCorreoInstitucional`              |
| POST   | `/v1/correos-institucionales/casillas`                                     | `correo_institucional.gestionar`     | `createCasillaCorreoInstitucional`             |
| GET    | `/v1/correos-institucionales/casillas/{casillaId}`                         | `correo_institucional.leer`          | `getCasillaCorreoInstitucional`                |
| POST   | `/v1/correos-institucionales/casillas/{casillaId}/suspender`               | `correo_institucional.gestionar`     | `suspenderCasillaCorreoInstitucional`          |
| POST   | `/v1/correos-institucionales/casillas/{casillaId}/reactivar`               | `correo_institucional.gestionar`     | `reactivarCasillaCorreoInstitucional`          |
| POST   | `/v1/correos-institucionales/casillas/{casillaId}/resetear-contrasena`     | `correo_institucional.gestionar`     | `resetearContrasenaCasillaCorreoInstitucional` |
| PUT    | `/v1/correos-institucionales/casillas/{casillaId}/aliases`                 | `correo_institucional.gestionar`     | `replaceAliasesCasillaCorreoInstitucional`     |
| POST   | `/v1/correos-institucionales/casillas/{casillaId}/eliminar`                | `correo_institucional.gestionar`     | `eliminarCasillaCorreoInstitucional`           |

Fichas conceptuales:

- `GET …/casillas`: query `estado`, `tipo`, `profesionalId`, `q`, `limite`, `cursor`; orden estable por dirección e id; `200 Pagina<CasillaCorreoInstitucional>`. Lectura auditada. No devuelve contraseñas, secretos ni destinos personales.
- `POST …/casillas`: creación manual, principalmente para casillas de rol o reintento controlado. `Idempotency-Key` UUID requerida. `201 CasillaCorreoInstitucional`. Para `tipo: profesional`, el legajo debe existir y estar habilitado; la generación automática sigue siendo la vía normal.
- `GET …/casillas/{casillaId}`: `200` o `404` uniforme para inexistente/ajena/eliminada lógicamente del alcance de consulta.
- `POST …/suspender`: body opcional `motivo`; deja la casilla sin uso operativo y programa eliminación según RN-10.17 cuando corresponde. `200` con estado resultante.
- `POST …/reactivar`: solo dentro del plazo de preservación o desde `error` recuperable. `200` o `409 TRANSICION_CORREO_INVALIDA`.
- `POST …/resetear-contrasena`: inicia reseteo en el proveedor. Respuesta `200 ResetContrasenaCorreoInstitucional` según capacidad del driver: preferentemente referencia a enlace/flujo del proveedor; si el proveedor solo soporta contraseña temporal, se devuelve una única vez y nunca se persiste ni audita.
- `PUT …/aliases`: reemplazo total e idempotente del conjunto de aliases. `200` con la casilla y aliases resueltos. `409 ALIAS_DUPLICADO` ante colisión.
- `POST …/eliminar`: eliminación definitiva manual excepcional. Body `{ "confirmar": true }` requerido. No equivale a la suspensión automática por baja. `200` con estado terminal/en proceso, o `409` si la transición no corresponde.

### 11.3 Reglas de reenvío transitorias (opcionales según modo)

Estas rutas existen conceptualmente solo si se decide administrar la transición desde el panel. No forman parte del diseño final de casillas reales.

| Método | Ruta                                                               | Permiso conceptual               | operationId conceptual                  |
| ------ | ------------------------------------------------------------------ | -------------------------------- | --------------------------------------- |
| GET    | `/v1/correos-institucionales/reenvios`                             | `correo_institucional.leer`      | `listReenviosCorreoInstitucional`       |
| POST   | `/v1/correos-institucionales/reenvios`                             | `correo_institucional.gestionar` | `createReenvioCorreoInstitucional`      |
| PATCH  | `/v1/correos-institucionales/reenvios/{reenvioId}`                 | `correo_institucional.gestionar` | `updateReenvioCorreoInstitucional`      |
| DELETE | `/v1/correos-institucionales/reenvios/{reenvioId}`                 | `correo_institucional.gestionar` | `deleteReenvioCorreoInstitucional`      |

El listado puede mostrar el destino solo minimizado/enmascarado para operación interna. La verificación del destino por el proveedor es requisito para considerar la regla operativa. `POST` exige `Idempotency-Key`.

## 12. DTOs conceptuales

Los nombres son propuestas de contrato y pueden ajustarse en implementación, pero no el contenido mínimo ni la minimización.

### `DominioCorreoInstitucional`

| Campo                    | Tipo            | Regla                                                                 |
| ------------------------ | --------------- | --------------------------------------------------------------------- |
| `dominio`                | string          | dominio verificable, sin usuario ni contraseña                        |
| `modo`                   | enum            | `casillas` / `reenvio`                                                |
| `driver`                 | string          | identificador corto del driver configurado                            |
| `estadoVerificacion`     | enum            | `no_configurado`, `pendiente`, `verificado`, `fallido`                |
| `mx`                     | objeto resumen  | `estado`, `observado` sanitizado                                      |
| `spf`                    | objeto resumen  | `estado`, `observado` sanitizado                                      |
| `dkim`                   | objeto resumen  | `estado`, `observado` sanitizado                                      |
| `verificadoEn`           | date-time/null  | última verificación apta                                              |
| `ultimaValidacionEn`     | date-time/null  | último intento de validación                                          |

### `DominioCorreoInstitucionalUpsert`

| Campo     | Tipo   | Regla                                             |
| --------- | ------ | ------------------------------------------------- |
| `dominio` | string | requerido, hostname válido del tenant             |
| `modo`    | enum   | requerido, `casillas` / `reenvio`                 |
| `driver`  | string | opcional hasta PA-10.1; no puede ser arbitrario   |

No acepta `apiKey`, `secret`, `password` ni campos equivalentes.

### `CasillaCorreoInstitucional`

| Campo                       | Tipo            | Regla                                                                 |
| --------------------------- | --------------- | --------------------------------------------------------------------- |
| `id`                        | uuid            | interno                                                               |
| `tipo`                      | enum            | `profesional` / `rol`                                                 |
| `profesionalId`             | uuid/null       | presente solo en casilla de profesional                               |
| `rolInstitucional`          | string/null     | presente solo en casilla de rol                                       |
| `direccion`                 | string          | dirección institucional completa                                      |
| `estado`                    | enum            | ciclo de vida definido                                                |
| `aliases`                   | array           | direcciones alias activas o pendientes                                |
| `creadoEn`                  | date-time       | alta interna                                                          |
| `suspendidaEn`              | date-time/null  | si corresponde                                                        |
| `eliminacionProgramadaPara` | date-time/null  | si corresponde                                                        |
| `ultimoErrorCodigo`         | string/null     | código sanitizado, sin respuesta cruda del proveedor                  |

Nunca incluye contraseña, hash de contraseña, API key, contenido de correo ni correo personal.

### `CrearCasillaCorreoInstitucional`

| Campo               | Tipo      | Regla                                                                 |
| ------------------- | --------- | --------------------------------------------------------------------- |
| `tipo`              | enum      | requerido, `profesional` / `rol`                                      |
| `profesionalId`     | uuid      | requerido si `tipo = profesional`, prohibido si `tipo = rol`           |
| `rolInstitucional`  | enum      | requerido si `tipo = rol`, prohibido si `tipo = profesional`           |

La parte local se deriva por reglas del dominio; el operador no escribe una dirección personal arbitraria para un profesional.

### `ResetContrasenaCorreoInstitucional`

| Campo                 | Tipo        | Regla                                                                                     |
| --------------------- | ----------- | ----------------------------------------------------------------------------------------- |
| `entrega`             | enum        | `enlace_proveedor` / `mostrar_una_vez`                                                    |
| `expiraEn`            | date-time   | vencimiento de la credencial o enlace temporal                                            |
| `contrasenaTemporal`  | string/null | solo si `entrega = mostrar_una_vez`; no persistida ni repetida en consultas posteriores   |

### `AliasesCasillaCorreoInstitucional`

| Campo     | Tipo  | Regla                                                                 |
| --------- | ----- | --------------------------------------------------------------------- |
| `aliases` | array | partes locales o direcciones normalizadas; reemplazo total del conjunto |

### `ReenvioCorreoInstitucional`

| Campo                 | Tipo        | Regla                                                       |
| --------------------- | ----------- | ----------------------------------------------------------- |
| `id`                  | uuid        | interno                                                     |
| `profesionalId`       | uuid/null   | si corresponde                                              |
| `direccion`           | string      | dirección institucional                                     |
| `destinoEnmascarado`  | string      | destino minimizado, nunca completo en listados              |
| `estadoVerificacion`  | enum        | `pendiente` / `verificado` / `fallido`                      |
| `activo`              | boolean     | estado de la regla                                          |

## 13. Validaciones y errores conceptuales

| Campo/regla             | Validación conceptual                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `dominio`               | hostname válido, sin esquema, path ni credenciales; pertenencia/verificación pendiente |
| parte local             | normalización determinística, longitud válida para correo, sin espacios ni caracteres no admitidos |
| `profesionalId`         | legajo del tenant; habilitado para provisionamiento automático/manual de profesional   |
| `rolInstitucional`      | conjunto controlado por configuración final                                            |
| `aliases`               | sin duplicados internos ni colisión con casillas/aliases vivos                         |
| `Idempotency-Key`       | UUID requerida en creaciones manuales y operaciones que no sean naturalmente idempotentes |
| `confirmar`             | debe ser literal `true` en eliminación manual definitiva                               |

| Código conceptual                  | Status | Cuándo                                                                                  |
| ---------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| `DOMINIO_CORREO_NO_CONFIGURADO`    | 404/422 | no existe configuración del tenant para la operación                                     |
| `DOMINIO_CORREO_NO_VERIFICADO`     | 422    | se intenta provisionar o activar sobre dominio no verificado                             |
| `CONFIGURACION_CORREO_INVALIDA`    | 422    | modo/driver/dominio inválido o cambio incompatible                                       |
| `CASILLA_DUPLICADA`                | 409    | ya existe casilla viva para ese profesional/rol/dirección                                |
| `ALIAS_DUPLICADO`                  | 409    | alias colisiona con casilla, rol u otro alias vivo                                       |
| `PROFESIONAL_NO_HABILITADO`        | 422    | se intenta crear casilla personal para legajo no habilitado                              |
| `TRANSICION_CORREO_INVALIDA`       | 409    | reactivar fuera de plazo, eliminar una activa sin suspensión cuando corresponda, etc.    |
| `DESTINO_REENVIO_NO_VERIFICADO`    | 422    | se intenta activar una regla de reenvío con destino pendiente o fallido                  |
| `PROVEEDOR_CORREO_NO_DISPONIBLE`   | 503    | falla técnica transitoria del proveedor o del driver                                     |
| `PROVEEDOR_CORREO_RECHAZADO`       | 502/422 | el proveedor rechaza la operación por validación externa, con detalle sanitizado         |
| `IDEMPOTENCIA_REQUERIDA`           | 428    | falta clave en operación que la exige                                                    |
| `IDEMPOTENCIA_CONFLICTO`           | 409    | misma clave con cuerpo distinto                                                          |
| `NO_AUTENTICADO`                   | 401    | sin sesión                                                                               |
| `SIN_PERMISO`                      | 403    | rol sin permiso o alcance denegado                                                       |
| `NO_ENCONTRADO`                    | 404    | casilla/reenvío/configuración inexistente o fuera de alcance                             |

Los detalles de error nunca incluyen secretos, contraseñas temporales, respuestas completas del proveedor ni correos personales completos.

## 14. Seguridad y privacidad

| Amenaza                                                            | Mitigación conceptual                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Filtración de API key del proveedor                                | custodia cifrada/gestor de secretos, menor privilegio, nunca por API ni logs, rotación documentada      |
| Filtración de contraseñas iniciales/temporales                     | preferencia por enlace del proveedor; fallback de una sola visualización, `no-store`, sin persistencia  |
| Administrador usa el panel para leer correos                       | la función no existe: el sistema no accede a contenido; cualquier acceso al buzón ocurre fuera de la API |
| Reseteos abusivos de contraseña                                    | permiso específico, auditoría completa, rate limit y visibilidad operativa de operaciones               |
| Enumeración de casillas por público                                | no hay endpoints públicos de gestión; la exposición futura en padrón es una decisión separada y mínima  |
| Homónimos o direcciones ambiguas                                   | normalización determinística, unicidad por tenant, sufijos estables y persistencia de la dirección      |
| Suplantación por alias                                             | unicidad global de direcciones/aliases dentro del tenant y prohibición de aliases arbitrarios ajenos    |
| Provisionamiento en dominio mal configurado                        | validación DNS/proveedor obligatoria antes de provisionar                                               |
| Pérdida de operaciones por caída del proveedor                     | operaciones pendientes, reintentos acotados, estado visible y reintento manual auditado                 |
| Eliminación accidental                                             | suspensión previa, retención de 90 días, confirmación explícita para eliminación manual                 |
| Fuga de correos personales en modo reenvío                         | destino solo interno, minimizado/enmascarado en respuestas y nunca público                              |
| Cruce de datos entre tenants                                       | schema por institución, `tenant_id` fijo, RLS forzada y tests A/B                                       |
| Contenido sensible en auditoría                                    | lista blanca de campos; nunca texto de correos, contraseñas, tokens ni respuestas crudas del proveedor  |
| Confusión entre correo transaccional y casillas personales         | proveedores y flujos separados; las casillas institucionales no se usan como buzón del sistema          |

Marco legal orientativo: las direcciones institucionales y los datos de contacto son datos personales o relacionados con personas. La minimización, trazabilidad y custodia deben evaluarse antes de producción conforme a la Ley 25.326 y a la política de la institución. Esta spec no redacta textos legales ni reemplaza esa evaluación.

## 15. Auditoría y observabilidad

Acciones mínimas auditadas en el schema tenant:

- lectura de configuración de dominio y listados/detalles de casillas;
- configuración/cambio de dominio y verificaciones;
- creación automática y manual de casillas;
- suspensiones, reactivaciones, reseteos, reemplazo de aliases y eliminaciones;
- creación/cambio/borrado de reglas de reenvío si se implementa el modo transitorio;
- denegaciones de permiso y operaciones rechazadas por dominio no verificado;
- reintentos manuales y errores definitivos del proveedor.

Reglas:

- el diff usa lista blanca: ids, tipo, estado anterior/resultante, código de error sanitizado, rol institucional y existencia/no existencia de alias, sin direcciones personales ni secretos;
- la dirección institucional puede registrarse cuando sea necesaria para trazabilidad porque es el objeto administrado y, en el diseño final, público; el correo personal de reenvío no se registra completo;
- las lecturas también se auditan porque el panel muestra estado operativo de comunicaciones institucionales;
- los errores del proveedor se guardan como código y resumen sanitizado, no como respuesta completa;
- la observabilidad métrica debe distinguir proveedor, tipo de operación, estado y tenant de forma agregada, sin contenido ni secretos.

## 16. Requisitos no funcionales

- **Disponibilidad:** la agenda, legajo y portal no deben caer por indisponibilidad del proveedor de correo. Las operaciones externas son diferibles cuando corresponda.
- **Idempotencia:** creación manual y operaciones mutativas usan claves o identificadores de operación idempotentes.
- **Consistencia:** la dirección publicada es estable; los cambios de nombre no reescriben automáticamente direcciones ya publicadas.
- **Rendimiento:** listados paginados por cursor y con filtros; las verificaciones DNS no se ejecutan en cada lectura de listado.
- **Portabilidad:** el driver permite cambiar de proveedor sin cambiar el ciclo de vida del dominio.
- **Operación multi-tenant:** cada tenant tiene su propio dominio/configuración; no hay estado compartido de casillas entre instituciones.

## 17. Estrategia de tests

Cuando se implemente, la cobertura mínima debe incluir:

1. **Normalización y unicidad:** acentos, `ñ`, mayúsculas, espacios, homónimos, sufijos determinísticos, casos límite de longitud y datos incompletos sin adivinación indebida.
2. **Ciclo de vida automático:** habilitación genera provisionamiento; baja suspende; reactivación solo dentro de 90 días; eliminación diferida; no reasignación automática.
3. **Casillas de rol:** creación manual, unicidad por rol, reasignación por reseteo y persistencia de la dirección.
4. **Dominio:** dominio no configurado/no verificado rechaza provisionamiento; MX/SPF/DKIM reportan estado; revalidación no filtra secretos.
5. **Driver fake/contratos:** cada operación conceptual contra un proveedor simulado, incluidos errores transitorios, rechazo de validación e idempotencia.
6. **Modo reenvío:** creación, verificación pendiente, activación solo con destino verificado, minimización del destino y transición controlada a casillas.
7. **Permisos y matriz:** endpoint × rol completo; `a_definir` deniega; profesional/paciente/público sin acceso administrativo.
8. **RLS/A-B:** ningún tenant lee ni opera casillas, aliases, reglas ni configuración de otro.
9. **Auditoría:** operaciones y lecturas auditadas; diff sin contraseñas, secretos, destinos personales completos ni respuestas crudas.
10. **Contrato:** OpenAPI marcado `x-implementado: false` antes de implementar y luego sincronizado; operationIds únicos; tests de documentación.
11. **Seguridad:** respuestas con `no-store`, sin API keys ni contraseñas persistidas; reseteo de una sola visualización si aplica.
12. **Concurrencia/idempotencia:** dos altas concurrentes no duplican dirección; repetición de la misma operación no crea efectos dobles.

## 18. Dependencias

- Etapa 0: configuración por tenant, auditoría, permisos, RLS, drivers y manejo de secretos.
- Etapa 1: estado de habilitación del legajo, datos `nombre`/`apellido` y publicación de credencial.
- Etapa 3: padrón y perfiles públicos si se activa el contacto institucional.
- Decisión PA-10.1: proveedor definitivo.
- Custodia de secretos/KMS/producto de seguridad de infraestructura antes de usar credenciales reales.
- Frontend del tenant para el panel de administración en una etapa posterior o trabajo coordinado.
- Proveedor transaccional separado si el sistema envía correos propios; no es requisito para provisionar casillas, pero no debe confundirse con ellas.

## 19. Riesgos y mitigaciones

| Riesgo                                                                 | Mitigación                                                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Elegir un proveedor cuya API no cubra el ciclo completo                | PA-10.1 exige verificación de capacidades antes de aprobar implementación                       |
| Confundir reenvío transitorio con buzón real                           | separación explícita de modos y documentación de que el reenvío no cumple el objetivo final     |
| Exponer correos personales durante la transición                       | minimización, enmascaramiento y ninguna publicación del destino                                 |
| Perder trazabilidad ante fallos externos                               | operaciones persistentes, reintentos acotados y auditoría                                       |
| Reasignar una dirección histórica a otra persona                       | no reasignación automática y eliminación terminal trazable                                      |
| Crear una dependencia del dominio de un solo tenant                    | configuración por tenant y backend neutro de dominio                                            |
| Mezclar reputación/cuotas del sistema con correos de personas          | proveedor transaccional separado                                                                |
| Delegar demasiado poder operativo sin control                          | permisos específicos, `a_definir` denegado, auditoría y revisión antes de producción            |

## 20. Desglose de tareas conceptual

| Tarea   | Trabajo previsto                                                                 | Terminado cuando                                                                 |
| ------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| T-10.1  | Cerrar PA-10.1 y aprobar la etapa                                                | Hay proveedor, capacidades verificadas y orden explícita de implementación        |
| T-10.2  | Diseñar custodia de credenciales del proveedor                                   | Secretos fuera del repo/DB en claro, rotación documentada y tests de no exposición |
| T-10.3  | Migración tenant de configuración/casillas/aliases/operaciones                   | RLS, checks, índices e invariantes pasan en CI                                    |
| T-10.4  | Driver fake y contratos internos del driver                                      | Dominio testeable sin proveedor real                                              |
| T-10.5  | Driver del proveedor elegido                                                     | Operaciones reales en entorno de prueba del proveedor                             |
| T-10.6  | Configuración y verificación de dominio                                          | HU de dominio pasan; provisionamiento bloqueado sin verificación                  |
| T-10.7  | Ciclo de vida de casilla de profesional                                          | Alta por habilitación, suspensión, retención y eliminación verificadas            |
| T-10.8  | Casillas de rol y aliases                                                        | Unicidad, reasignación y reemplazo idempotente verificados                        |
| T-10.9  | Reset de contraseña seguro                                                       | Ninguna contraseña persiste ni aparece en auditoría/logs                          |
| T-10.10 | Modo reenvío transitorio, si se decide gestionarlo desde el panel                | Destino verificado, minimización y transición controlada verificadas              |
| T-10.11 | Endpoints, permisos, matriz y OpenAPI                                            | Endpoint × rol verde y contrato sincronizado                                      |
| T-10.12 | Integración con padrón/credencial                                                | Contacto institucional visible solo cuando está activo y aprobado                 |
| T-10.13 | UI del frontend                                                                  | Panel operativo sin secretos y con estados claros                                 |
| T-10.14 | Runbook operativo                                                                | DNS, proveedor, reintentos, incidentes y baja definitiva documentados             |

## 21. Criterios de aceptación de la etapa futura

La etapa implementada solo podrá considerarse completa cuando:

1. un tenant pueda configurar y verificar su dominio sin secretos en el repositorio;
2. la habilitación de un legajo provisione una dirección estable `nombre.apellido` sin exponer username ni correo personal;
3. la baja suspenda el mismo día y la eliminación respete la retención de 90 días;
4. la institución pueda administrar casillas de rol, aliases y reseteos desde el panel con auditoría completa;
5. ningún endpoint ni flujo permita leer contenido de correos;
6. el modo transitorio —si se implementa— esté claramente separado y no se confunda con casillas reales;
7. el contrato, la matriz, las migraciones y los tests de seguridad/RLS/auditoría estén en verde;
8. la integración pública en padrón/credencial no exponga correos personales ni direcciones inactivas.

