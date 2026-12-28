# Etapa 3 — Portal público, cursos y eventos

**Estado al 2026-12-26:** implementada y desplegada en producción la base (contenidos, padrón, perfiles, matriculación, quejas). En la rama `feat/etapa-3-portal-publico-fase-2` (PR pendiente contra `dev`; sin mergear, desplegar ni migrar) quedaron implementados: convocatorias/inscripciones/disertantes del anexo, la localidad visible en padrón/perfil (RN-3.23/RN-3.24) y la declaración jurada versionada (RN-3.25 a RN-3.30). El backend desplegado y el frontend actuales todavía omiten todo eso; la redacción legal definitiva del texto de la declaración jurada sigue pendiente en PA-3.18 y la versión sembrada es provisional.

**Fecha de la especificación:** 2026-12-08. Estado actualizado: 2026-12-09; detalle en [../CEREBRO.md](../CEREBRO.md).

Referencias: [roadmap de la etapa](../roadmap/etapa-3-portal-publico.md), [backlog](../backlog/etapa-3.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [anexo de convocatorias e inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md), [anexo de quejas y sugerencias](etapa-3-anexo-quejas-y-sugerencias.md), [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md), [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md), [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md).

**2026-12-14 — Actualización por la reunión del 2026-12-13 con el Colegio.** Se agregan a esta spec: el llamado a la acción y la solicitud pública de matriculación para recién egresados con su circuito interno de resolución (RN-3.10 a RN-3.19, HU-3.8 a HU-3.13); el contenido editorial que aclara que el Colegio es el ente regulador provincial de la profesión y no una escuela (RN-3.20); el aviso de información pública con el número de ley del Colegio —Ley 5784/18, confirmada por el listado oficial y configurable— y los pasos para verificar una credencial antes de atenderse (RN-3.21); la omisión de especialidades en perfiles y legajo por [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md) (RN-3.22); y la regla histórica de omisión de localidad hasta resolver PA-3.14, luego reemplazada por la decisión del 2026-12-26 (RN-3.23). Las quejas y sugerencias se especifican en su [anexo](etapa-3-anexo-quejas-y-sugerencias.md) con la visibilidad de [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md). Donde una sección anterior difiera, manda esta actualización.

**2026-12-26 — Decisiones del responsable.** PA-3.14 queda cerrada: la localidad del matriculado debe mostrarse en el padrón público y en el perfil público. Además, cada profesional debe firmar una declaración jurada indicando consultorio/s donde atiende o si realiza tratamientos a domicilio, para resguardar legalmente al Colegio. Ambas salidas se especifican como objetivo funcional en RN-3.23 a RN-3.30; no están implementadas y esta actualización no modifica el OpenAPI implementado.

## 1. Objetivo y alcance

Servir el padrón público de matriculados habilitados, autoridades, legislación, cursos y eventos, y permitir que presidencia o secretaría administren contenidos sin cambios de código.

Criterios de la propuesta:

- CA-3.1 El público puede consultar habilitados, autoridades y legislación.
- CA-3.2 Secretaría o presidencia puede publicar y modificar capacitaciones y eventos sin ayuda técnica.
- CA-3.3 Un matriculado de otra provincia puede conocer las capacitaciones disponibles.
- CA-3.4 El listado público coincide con el estado de habilitación registrado en legajos.
- CA-3.5 Una persona recién egresada puede solicitar su matriculación desde el portal sin tener cuenta, y presidencia o secretaría pueden verla y resolverla (agregado el 2026-12-14).
- CA-3.6 El público encuentra en el portal que el Colegio es el ente regulador provincial de la profesión, el número de ley de su creación y los pasos para verificar la matrícula antes de atenderse (agregado el 2026-12-14; la Ley 5784/18 quedó confirmada por el listado oficial).

## 2. Dentro / fuera de alcance

| Dentro                                                               | Fuera                                                                  | Lo cubre                                                                                         |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Padrón público con búsqueda exacta por matrícula                     | Verificación por QR                                                    | Etapa 1                                                                                          |
| Contenidos públicos por tipo y vigencia                              | Páginas, diseño y SEO                                                  | Frontend                                                                                         |
| CRUD y publicación de contenidos                                     | Inscripción a cursos en esta spec base                                 | [Anexo de inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md), especificado post-demo |
| Filtro `abiertoOtrasProvincias`                                      | Agregación de capacitaciones de otros colegios                         | Fuera del proyecto                                                                               |
| RLS por rol de `contenidos`                                          | Decisión Google Sites vs portal propio                                 | Pregunta existente                                                                               |
| Solicitud pública de matriculación de recién egresados y su circuito | Subida pública de archivos de respaldo sin cuenta                      | PA-3.17; el almacén anónimo exige mitigaciones propias                                           |
| Contenido editorial institucional (ente regulador, aviso de ley)     | Textos finales, diseño y ubicación exacta en las páginas               | Frontend; la Ley 5784/18 ya está confirmada y debe ser configurable                              |
|                                                                      | Imágenes y adjuntos                                                    | PA-3.4 y almacén de archivos                                                                     |
|                                                                      | Orden estructurado de autoridades                                      | PA-3.1                                                                                           |
|                                                                      | Fuente de cada norma                                                   | PA-3.2                                                                                           |
| Localidad del matriculado en padrón/perfil                           | Lugar de atención exacto, domicilio o modalidad de atención publicados | PA-3.14 cerrada para la localidad; PA-1.10 sigue abierto para el dato exacto                     |
|                                                                      | Especialidades en perfiles o legajo                                    | [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md) y etapa 9                        |
|                                                                      | Quejas y sugerencias                                                   | [Anexo de quejas y sugerencias](etapa-3-anexo-quejas-y-sugerencias.md)                           |

## 3. Roles

| Rol         | Qué hace en esta etapa                                                               | Fuente                                                                        |
| ----------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| público     | Lee padrón y contenidos publicados; envía la solicitud de matriculación (sin cuenta) | Matriz: padrón y contenidos en Sí; `solicitud_matriculacion.registrar` Púb Sí |
| presidencia | Gestiona contenidos; ve y resuelve solicitudes de matriculación                      | Matriz: publicar en Sí; `solicitud_matriculacion.leer/resolver` P Sí          |
| secretaria  | Gestiona contenidos; ve y resuelve solicitudes de matriculación                      | Matriz: publicar en Sí; `solicitud_matriculacion.leer/resolver` S Sí          |
| tesoreria   | Sin gestión de contenidos ni de solicitudes                                          | A definir; deny by default                                                    |
| profesional | Lectura pública como cualquier persona; quejas y sugerencias en su anexo             | Matriz; `sugerencia.registrar` Prof Sí                                        |
| paciente    | Lectura pública como cualquier persona                                               | Matriz                                                                        |

`administrador_institucion` figura en la matriz de solicitudes como «A definir» (`solicitud_matriculacion.leer/resolver`): hasta que la comisión lo defina, la celda se carga denegada. Tesorería queda en **No** para las solicitudes según la matriz fijada el 2026-12-14. El alcance de quejas y sugerencias está en el [anexo](etapa-3-anexo-quejas-y-sugerencias.md) y en [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md).

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

> Nota de localidad (2026-12-26): las respuestas implementadas al cierre de esta actualización todavía no devuelven `localidad`. Las historias y reglas marcadas con la decisión del 2026-12-26 describen el contrato objetivo y dejan explícita esa deuda; no deben leerse como comportamiento ya desplegado.

### HU-3.1 — Padrón solo habilitados

Traza a CA-3.1 y CA-3.4.

**Dado** un profesional `habilitado` y otro `no_habilitado` en el tenant `dev`.  
**Cuando** el público envía `GET /v1/publico/dev/padron`.  
**Entonces** recibe `200 Pagina<PadronItem>` solo con el habilitado, con `nombreCompleto`, `matricula` y —en el contrato objetivo del 2026-12-26— `localidad` cuando exista un dato confiable, sin `id`, y el header `Cache-Control: public, max-age=60`. La implementación vigente todavía responde solo `nombreCompleto` y `matricula`.  
**Y cuando** el habilitado pasa a `no_habilitado` y se consulta de nuevo sin usar cache, **entonces** la respuesta `200` ya no lo incluye.

### HU-3.2 — Búsqueda exacta por matrícula

Traza a CA-3.1 y CA-3.4.

**Dado** un profesional habilitado con matrícula `MP-0000`.  
**Cuando** el público envía `GET /v1/publico/dev/padron?matricula=MP-0000`.  
**Entonces** recibe `200` con un resultado.  
**Y dado** una matrícula inexistente o de alguien no habilitado, **cuando** consulta, **entonces** recibe `200` con `datos: []` idéntico en ambos casos.

### HU-3.3 — Autoridades y legislación publicadas

Traza a CA-3.1.

**Dado** contenidos de tipo `autoridad` y `legislacion` publicados, y un borrador.  
**Cuando** el público envía `GET /v1/publico/dev/contenidos?tipo=autoridad`.  
**Entonces** recibe `200` con solo contenidos publicados.  
**Y cuando** envía `GET /v1/publico/dev/contenidos/{contenidoId}` para el borrador, **entonces** recibe `404 NO_ENCONTRADO`.

### HU-3.4 — Ciclo de publicación de un curso

Traza a CA-3.2.

**Dado** secretaría autenticada.  
**Cuando** envía `POST /v1/contenidos` con un curso `publicado: false`.  
**Entonces** recibe `201` y `GET /v1/publico/dev/contenidos/{contenidoId}` responde `404`.  
**Y cuando** envía `PATCH /v1/contenidos/{contenidoId}` con `{"publicado":true}`, **entonces** recibe `200` y la misma ruta pública responde `200`.  
**Y cuando** lo despublica con `{"publicado":false}`, **entonces** la ruta pública vuelve a responder `404`.

### HU-3.5 — Edición por rol autorizado

Traza a CA-3.2.

**Dado** un evento publicado.  
**Cuando** presidencia envía `PATCH /v1/contenidos/{contenidoId}` con un nuevo título.  
**Entonces** recibe `200 Contenido`.  
**Y dado** tesorería autenticada, **cuando** envía el mismo PATCH, **entonces** recibe `403 SIN_PERMISO`.

### HU-3.6 — Capacitaciones abiertas a otras provincias

Traza a CA-3.3.

**Dado** cursos vigentes con `abiertoOtrasProvincias=true` y otros con `false`.  
**Cuando** el público envía `GET /v1/publico/dev/contenidos?tipo=curso&abiertoOtrasProvincias=true&vigentes=true`.  
**Entonces** recibe `200` solo con los cursos vigentes abiertos a otras provincias.

### HU-3.7 — Contenido inexistente o no publicado

Traza a CA-3.1.

**Dado** un contenido no publicado y un id inexistente.  
**Cuando** el público consulta ambos en `GET /v1/publico/dev/contenidos/{contenidoId}`.  
**Entonces** ambos reciben el mismo `404 NO_ENCONTRADO`.

### HU-3.8 — Solicitud pública de matriculación de recién egresados

Agregada el 2026-12-14 (reunión del 13/12). Traza a CA-3.5.

**Dado** una persona recién egresada sin cuenta, en el formulario público al que llega desde el llamado a la acción del portal.  
**Cuando** envía `POST /v1/publico/dev/solicitudes-matriculacion` con `Idempotency-Key`, nombre completo, email, teléfono y la declaración de sus documentos de respaldo (por ejemplo `titulo` y `diploma`).  
**Entonces** recibe `201` con un cuerpo mínimo sin datos internos, la solicitud queda en estado `nueva` con sus documentos declarados y el envío queda auditado como `solicitud_matriculacion.registrar` sin valores personales en el detalle.  
**Y** la solicitud nunca aparece en ninguna ruta pública: no hay listado ni consulta de estado sin autenticación.

### HU-3.9 — Anti-abuso del formulario de solicitud

Agregada el 2026-12-14. Traza a CA-3.5.

**Dado** el throttler `formulario` con su límite por IP.  
**Cuando** una misma IP supera el límite de envíos.  
**Entonces** recibe `429 DEMASIADAS_SOLICITUDES` con `Retry-After` y no se crean más filas.  
**Y dado** un envío repetido con la misma `Idempotency-Key` y el mismo cuerpo, **cuando** se reintenta, **entonces** no duplica la solicitud.  
**Y dado** un cuerpo con email o teléfono inválidos, **cuando** se envía, **entonces** recibe `400 SOLICITUD_INVALIDA` sin crear la fila.  
**Y** la respuesta del envío es uniforme: no revela si ya existe una solicitud con el mismo email ni datos de solicitudes ajenas.

### HU-3.10 — Lectura interna de solicitudes

Agregada el 2026-12-14. Traza a CA-3.5.

**Dado** dos solicitudes en estados `nueva` y `observada`.  
**Cuando** presidencia envía `GET /v1/solicitudes-matriculacion?estado=nueva`.  
**Entonces** recibe `200 Pagina<SolicitudMatriculacion>` solo con la nueva y la lectura queda auditada como `solicitud_matriculacion.leer` sin valores personales en el detalle.  
**Y cuando** secretaría envía `GET /v1/solicitudes-matriculacion/{solicitudId}`, **entonces** recibe `200` con el detalle completo, incluidos contacto y documentos declarados.  
**Y dado** tesorería autenticada, **cuando** envía el mismo GET, **entonces** recibe `403 SIN_PERMISO`.

### HU-3.11 — Aprobar inicia el alta del legajo

Agregada el 2026-12-14. Traza a CA-3.5.

**Dado** una solicitud en estado `nueva` u `observada` para Ana Ejemplo.  
**Cuando** presidencia envía `POST /v1/solicitudes-matriculacion/{solicitudId}/resolver` con `{"resolucion":"aprobada","matricula":"MP-0000"}`.  
**Entonces** recibe `200` con la solicitud en estado `aprobada`, se crea en la misma transacción el legajo de la profesional con `estadoHabilitacion: "pendiente"`, matrícula `MP-0000`, nombre completo y contacto declarados, la solicitud queda vinculada con `profesionalId` y todo queda auditado.  
**Y cuando** se consulta `GET /v1/profesionales/{profesionalId}` con un rol autorizado, **entonces** el legajo existe y aún no aparece en el padrón público por estar `pendiente`.

### HU-3.12 — Observar, rechazar y finalidad de la resolución

Agregada el 2026-12-14. Traza a CA-3.5.

**Dado** una solicitud en estado `nueva`.  
**Cuando** secretaría envía la resolución con `{"resolucion":"observada","motivo":"Falta acreditar el diploma"}`.  
**Entonces** la solicitud queda `observada` con el motivo y sin crear legajo, y el contacto con el solicitante continúa por mail o teléfono fuera del sistema.  
**Y dado** una solicitud `observada`, **cuando** luego se resuelve `aprobada` con matrícula, **entonces** se crea el legajo como en HU-3.11.  
**Y dado** una solicitud ya `aprobada` o `rechazada`, **cuando** se intenta resolver de nuevo, **entonces** recibe `409 SOLICITUD_YA_RESUELTA` sin efectos.  
**Y cuando** se intenta `{"resolucion":"aprobada"}` sin `matricula` o con una matrícula ya existente en el tenant, **entonces** recibe `400` o `409 MATRICULA_DUPLICADA` según corresponda y no se crea nada.

### HU-3.13 — Perfil público sin especialidades y con localidad

Agregada el 2026-12-14 (reunión del 13/12, [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md)) y corregida por la decisión del 2026-12-26. Traza a CA-3.4.

**Dado** un profesional habilitado con el campo interno `especialidades` cargado en su fila y una localidad confiable asociada a su lugar de atención.  
**Cuando** el público envía `GET /v1/publico/dev/profesionales/{profesionalId}`.  
**Entonces** la respuesta objetivo `200` incluye `localidad`, pero no contiene la clave `especialidades` en ningún nivel ni el lugar de atención exacto, domicilio, dirección de consultorio ni modalidad de atención a domicilio.  
**Y cuando** un rol autorizado consulta el detalle del legajo o el propio profesional su `LegajoPropio`, **entonces** la respuesta tampoco contiene `especialidades`, porque la ficha no las muestra hasta la etapa 9.  
**Y** mientras la implementación de localidad esté pendiente, la respuesta implementada puede seguir omitiendo `localidad`; esa omisión es deuda conocida, no la decisión vigente.

### HU-3.14 — Declaración jurada al declarar consultorios o tratamientos a domicilio

Agregada el 2026-12-26. Traza al resguardo legal del Colegio y a RN-3.25 a RN-3.28.

**Dado** un profesional matriculado que incorpora o actualiza consultorio/s donde atiende o declara que realiza tratamientos a domicilio.  
**Cuando** completa el circuito de declaración implementado.  
**Entonces** el sistema registra una declaración jurada con identidad del declarante, fecha/hora, resultado, versión del texto aceptado y evidencia del medio de firma/aceptación, sin reescribir versiones anteriores.  
**Y cuando** cambia el texto legal o el dato declarado, **entonces** se exige una nueva versión de la declaración y se conserva la traza histórica.  
**Y** el momento operativo de la primera regularización de legajos ya cargados queda pendiente en PA-3.18; no se inventa una fecha retroactiva.

### HU-3.15 — La declaración jurada no se publica como dirección

Agregada el 2026-12-26. Traza a RN-3.29.

**Dado** una declaración jurada que contiene datos internos de consultorio/s o atención a domicilio.  
**Cuando** el público consulta el padrón o el perfil público.  
**Entonces** solo puede ver la localidad pública decidida en PA-3.14; nunca la declaración completa, la dirección exacta, el domicilio ni la modalidad de atención a domicilio.  
**Y cuando** un rol interno sin permiso específico intenta leer la declaración, **entonces** el acceso se deniega y queda auditado según el contrato que se implemente.

## 5. Reglas de negocio

- RN-3.1 Padrón = función pública del schema tenant creada en etapa 1, solo `habilitado`, orden por `nombreCompleto`. **Implementación vigente:** columnas `nombreCompleto` y `matricula`. **Objetivo decidido el 2026-12-26:** agregar `localidad` como campo público minimizado, sin exponer `id` ni otros datos internos. La función SQL y el contrato se actualizan en la PR de implementación, no en esta documentación.
- RN-3.2 Búsqueda `q` por prefijo de nombre o matrícula con mínimo 2 caracteres. Búsqueda `matricula` exacta y normalizada.
- RN-3.3 Contenido público = `publicado = true`.
- RN-3.4 Vigencia: por defecto se muestran cursos/eventos sin `fin` pasada. Con `vigentes=false` se incluyen terminados. Si hay ambas fechas, `inicio <= fin`.
- RN-3.5 `cuerpo` es Markdown sin HTML crudo. La API rechaza `<script`, `<iframe` y `javascript:`. Máximo 20.000 caracteres. El frontend renderiza Markdown con HTML deshabilitado y sanitiza.
- RN-3.6 `titulo` entre 2 y 200 caracteres.
- RN-3.7 Borrar está permitido para presidencia/secretaria y queda auditado, pero se prefiere despublicar.
- RN-3.8 Se auditan crear, editar, publicar, despublicar y borrar.
- RN-3.9 `abierto_otras_provincias` solo puede ser true en `curso` o `evento`.

### Solicitud de matriculación de recién egresados (2026-12-14, reunión del 13/12)

- RN-3.10 **Llamado a la acción.** La home del portal muestra un botón destacado para quienes se recibieron y quieren matricularse, que lleva al formulario público de solicitud. El botón y el formulario son páginas del frontend; el backend expone el endpoint de envío. El texto exacto es editorial del frontend.
- RN-3.11 **Envío público sin cuenta.** `POST /v1/publico/{tenantSlug}/solicitudes-matriculacion` registra la solicitud con nombre completo, email, teléfono y la declaración de documentos de respaldo (`documentos`: lista de uno a diez ítems, cada uno con `tipo` y un `detalle` opcional; los mencionados en la reunión son título y diploma, la lista exacta es PA-3.17). No exige cuenta ni documento de identidad: minimización. Exige `Idempotency-Key` como la reserva de turnos (`428 IDEMPOTENCIA_REQUERIDA` si falta). La ruta se llama directo desde el navegador, como las rutas interactivas de RN-0.37, para que el límite por IP vea a cada visitante; RN-0.37 y RN-0.22 se actualizan al implementar (ver §7 y §9).
- RN-3.12 **Anti-spam sin CAPTCHA.** El envío usa el throttler `formulario` (5 req/min y 10 req/día por IP, valores iniciales propuestos), idempotencia, validación estricta de formatos y auditoría de cada intento. Sin CAPTCHA, coherente con la decisión de la etapa 2 del 2026-12-11 (PA-2.3). Si el abuso real lo exige, la medida adicional se decide aparte y se especifica acá.
- RN-3.13 **Documentos declarados, no subidos.** En esta versión la solicitud registra qué documentos de respaldo declara presentar el solicitante; no hay carga pública de archivos sin cuenta. La entrega efectiva del respaldo se completa en el circuito de revisión por los canales que la comisión defina (PA-3.17). Si en el futuro se habilita el adjunto digital, se agrega con una migración y las mitigaciones de abuso del almacén anónimo, sin cambiar el resto del flujo.
- RN-3.14 **Sin exposición pública.** No existe listado, detalle ni consulta de estado de solicitudes sin autenticación. La respuesta del envío es uniforme y no revela solicitudes existentes. La comunicación con el solicitante es por el mail o teléfono declarados, fuera del sistema.
- RN-3.15 **Estados y transiciones.** Estados: `nueva` (inicial), `observada`, `aprobada` (final) y `rechazada` (final). Transiciones: `nueva` → cualquiera de las otras tres; `observada` → `aprobada` o `rechazada`. Resolver una solicitud en estado final produce `409 SOLICITUD_YA_RESUELTA`. Observar exige `motivo`; rechazar exige `motivo`; aprobar exige `matricula` y admite `motivo` opcional.
- RN-3.16 **Aprobar inicia el alta del legajo.** Al resolver `aprobada`, en la misma transacción se crea el legajo según el alta de la etapa 1: `estadoHabilitacion` `pendiente` (RN-1.2), matrícula de la resolución, nombre completo declarado, email y teléfono precargados en los datos personales del legajo, y la solicitud queda vinculada por `profesional_id`. La matrícula duplicada produce `409 MATRICULA_DUPLICADA` sin crear nada. Desde ahí sigue el circuito normal de la etapa 1: la habilitación y la credencial exigen la documentación obligatoria presentada y revisada, como en cualquier legajo. La numeración de matrícula y el circuito definitivo completo son PA-3.17.
- RN-3.17 **Resolución por presidencia o secretaría.** Ven y resuelven con `solicitud_matriculacion.leer` y `solicitud_matriculacion.resolver` (P Sí, S Sí, administrador_institucion «A definir» según la matriz fijada el 2026-12-14). Observar pide correcciones al solicitante por mail o teléfono fuera del sistema; rechazar cierra con motivo.
- RN-3.18 **Auditoría completa.** Se audita el envío (`solicitud_matriculacion.registrar`), cada lectura de listado o detalle (`solicitud_matriculacion.leer`, por contener datos personales de personas sin cuenta) y cada resolución (`solicitud_matriculacion.resolver` con la resolución tomada), todo sin valores personales en el detalle del evento. Las denegaciones se registran como en el resto de la API.
- RN-3.19 **Retención y borrado.** Las solicitudes son datos personales de personas que todavía no son matriculadas: la tabla cumple borrado lógico con motivo y el descarte de solicitudes `rechazada` o no resueltas se define con la operatoria del Colegio antes de cargar datos reales; lo registra PA-3.17.

### Contenido editorial institucional (2026-12-14, reunión del 13/12)

- RN-3.20 **Ente regulador, no escuela.** El portal aclara que el Colegio es el ente regulador provincial de la profesión y no una institución educativa: no dicta la carrera ni otorga el título de grado. Aparece como contenido editorial estático de la home y de la sección institucional del frontend. No requiere endpoint nuevo ni tipo de contenido nuevo; si el Colegio luego quiere administrarlo sin deploy, se evalúa como contenido y se especifica aparte.
- RN-3.21 **Aviso de información pública y verificación.** El portal incluye un aviso visible con el número de ley de creación del Colegio y la invitación a verificar la matrícula antes de atenderse, con estos pasos: 1) pedir al profesional su credencial del Colegio; 2) escanear el código QR de la credencial con el teléfono o abrir la dirección de verificación; 3) comprobar que la verificación confirme la habilitación y que el nombre y la matrícula coincidan con quien atiende; 4) ante cualquier duda, buscar la matrícula en el padrón público. El aviso aparece en la home y acompaña a la página de verificación y al padrón. El número de ley quedó confirmado como **Ley 5784/18** por el listado oficial citado en la orden de implementación; el contenido debe seguir siendo configurable por si cambia la fuente institucional o el texto editorial. La fecha de creación no es necesaria para este aviso salvo una decisión editorial posterior.

### Perfiles sin especialidades, con localidad pública y declaración jurada (actualizado 2026-12-26)

- RN-3.22 **Sin especialidades al inicio.** Por [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md): todos ejercen podología general y los perfiles públicos y la ficha del legajo no muestran especialidades. La clave `especialidades` no existe en `PerfilPublicoResumen`, `PerfilPublico`, `ProfesionalDetalle` ni `LegajoPropio`, y las funciones públicas de perfiles no la devuelven. El campo físico `profesionales.especialidades` se conserva sin uso operativo y la activación es obra de la [etapa 9](etapa-9-especialidades-en-perfiles.md). No confundir con `plantillas_hc.especialidad` de la etapa 4, que es la especialidad de la plantilla clínica y no cambia.
- RN-3.23 **Localidad visible y minimizada.** Decisión 2026-12-26 (PA-3.14 cerrada): el padrón público y el perfil público deben mostrar la localidad del matriculado. El contrato objetivo agrega `localidad: string | null` a `PadronItem`, `PerfilPublicoResumen` y `PerfilPublico`: `null` representa ausencia o dato todavía no confiable; no se inventan localidades ni se publica el fallback textual como si fuera un dato validado. La implementación actual de backend/frontend, las funciones SQL públicas, los DTOs y `docs/openapi/v1.yaml` todavía la omiten; esa diferencia queda registrada como implementación pendiente. Nunca se exponen DNI, contacto, `lugarAtencion` completo, domicilio, dirección exacta de consultorio ni modalidad de atención a domicilio por esta decisión.
- RN-3.24 **Fuente conceptual y fuente implementada actual.** Conceptualmente la localidad pública es la localidad asociada al lugar de atención declarado por el profesional. En el modelo implementado no existe una columna estructurada `localidad`: la única fuente operativa actual es `profesionales.lugar_atencion`, texto libre de hasta 300 caracteres. El tablero de estadísticas ya deriva una localidad solo para agregados: normaliza mayúsculas/tildes, busca la coincidencia más larga dentro de la lista de localidades de Jujuy, si no encuentra usa el último segmento separado por coma y si no hay dato usable cae en `Sin dato`. Esa heurística es evidencia de la fuente disponible, no una garantía automática de calidad pública. La implementación debe elegir y verificar una normalización/estructuración antes de exponerla —por ejemplo, campo estructurado o derivación controlada—; la heurística agregada del tablero no debe copiarse acríticamente como verdad individual pública. La ausencia o el dato no confiable se representa con `localidad: null` en el contrato objetivo, sin inventar localidades. La decisión de publicar localidad no habilita a publicar el texto libre completo.

#### Declaración jurada de lugar de atención y atención a domicilio

- RN-3.25 **Obligatoriedad funcional y declarante.** Cada profesional matriculado debe firmar una declaración jurada sobre el/los consultorio/s donde atiende o sobre si realiza tratamientos a domicilio, para resguardar legalmente al Colegio. El declarante es el propio profesional; la modalidad material de firma o aceptación —digital dentro del sistema, documento firmado cargado como respaldo u otro circuito— queda pendiente en PA-3.18.
- RN-3.26 **Momento.** Para altas o cambios futuros, la declaración acompaña la incorporación o actualización del lugar/modalidad de atención: no se da por actualizado ese dato sin una declaración vigente asociada. Para los legajos ya cargados, el momento operativo exacto de la primera regularización queda en PA-3.18 porque no fue definido; no se inventa una fecha retroactiva.
- RN-3.27 **Contenido declarativo, no texto legal.** La declaración debe permitir identificar si el profesional atiende en consultorio/s y cuáles declara, o si realiza tratamientos a domicilio, junto con los datos que el texto legal requiera. Esta spec no redacta el texto jurídico definitivo ni agrega publicación de esos datos.
- RN-3.28 **Constancia, versión y auditoría.** Cada firma/aceptación debe dejar constancia de profesional, identidad del declarante o usuario/evidencia según la modalidad, fecha/hora, versión del texto aceptado, resultado y auditoría. Las declaraciones son versiones append-only: no se editan una vez firmadas. Un cambio del texto legal o del dato declarado exige una nueva versión y conserva las anteriores.
- RN-3.29 **Privacidad y relación con el perfil público.** La declaración jurada es interna/legal. No se publica completa ni expone direcciones exactas, domicilio, consultorio/s ni modalidad de atención a domicilio. Lo único decidido como visible es la localidad de RN-3.23; publicar cualquier otro dato requiere una decisión expresa separada. PA-1.10 sigue abierto únicamente para el lugar de atención exacto.
- RN-3.30 **Implementación pendiente.** No existe modelo, endpoint, permiso ni pantalla implementados para esta declaración. La PR futura debe definir almacenamiento, permisos de lectura interna, relación con legajo/lugar de atención, auditoría y contrato sin usar esta decisión como vía para filtrar datos personales.

## 6. Cambios al modelo de datos

(2026-12-10: `contenidos` se implementó primero en la línea legacy y hoy vive en el pack portal del template tenant `db/migrations/tenant/`, dentro del schema `tenant_<slug_seguro>_<uuid12>` de cada institución. Las referencias a `public.contenidos` de esta sección quedaron reemplazadas en lo físico por [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md).)

Migración nueva sugerida en el diseño original: `supabase/migrations/<timestamp>_etapa3_portal.sql` (línea legacy, ya aplicada y hoy solo referencia).

Cambios:

```sql
ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_otras_provincias_tipo_chk
CHECK (abierto_otras_provincias = false OR tipo IN ('curso','evento'));

ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_fechas_chk
CHECK (inicio IS NULL OR fin IS NULL OR inicio <= fin);
```

Políticas RESTRICTIVE en `contenidos`:

- SELECT si `publicado` o rol presidencia/secretaria.
- INSERT/UPDATE/DELETE si presidencia/secretaria.

Índice opcional si la consulta lo requiere: `(tenant_id, tipo, inicio)` parcial para contenidos publicados.

No hay tabla nueva. Si apareciera una, debe cumplir tenant NOT NULL, FK compuestas, índice de FK, ENABLE/FORCE RLS, política por tenant, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

### Solicitudes de matriculación (2026-12-14)

Pack nuevo del template tenant `db/migrations/tenant/`, por ejemplo `YYYYMMDDHHMMSS_solicitudes_matriculacion.sql`. Tablas en el schema del tenant, referenciadas sin calificar en las consultas:

```sql
-- Solicitud pública de matriculación de recién egresados
solicitudes_matriculacion (
  id uuid pk default gen_random_uuid(),
  tenant_id uuid not null references public.tenants,
  nombre_completo text not null check (char_length(nombre_completo) between 2 and 200),
  email text not null check (char_length(email) <= 254),
  telefono text not null check (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  estado text not null default 'nueva'
    check (estado in ('nueva','observada','aprobada','rechazada')),
  motivo_resolucion text null check (char_length(motivo_resolucion) <= 1000),
  resuelta_por uuid null,              -- usuario que resolvió
  resuelta_en timestamptz null,
  profesional_id uuid null,            -- legajo creado al aprobar; null en el resto
  eliminado_en, eliminado_por, motivo_eliminacion,
  created_at, updated_at,
  check tenant fijo, FK compuesta (tenant_id, profesional_id) a profesionales
)

-- Documentos de respaldo declarados por el solicitante (sin archivos)
solicitud_matriculacion_documentos (
  id uuid pk default gen_random_uuid(),
  tenant_id uuid not null,
  solicitud_id uuid not null,
  tipo text not null check (char_length(tipo) between 2 and 60),   -- lista exacta en PA-3.17
  detalle text null check (char_length(detalle) <= 300),
  created_at,
  pk compuesta (tenant_id, id), unique (tenant_id, solicitud_id, id),
  FK compuesta (tenant_id, solicitud_id) a solicitudes_matriculacion,
  check tenant fijo
)
```

Insumos y políticas:

- Índices: `solicitudes_matriculacion (tenant_id, estado, created_at)` para el listado interno e índice de la FK `(tenant_id, solicitud_id)` en documentos. Índice único parcial `(tenant_id, profesional_id) WHERE profesional_id IS NOT NULL` para que una aprobación no vincule dos solicitudes al mismo legajo.
- `ENABLE` y `FORCE ROW LEVEL SECURITY` en ambas, política de aislamiento por tenant con `(SELECT app.current_tenant_id())` y `GRANT` explícito solo a `app_user` de las operaciones que el servidor usa; nada a `anon` ni `authenticated`.
- La escritura pública no es un `INSERT` directo de `app_user`: la registra la función `registrar_solicitud_matriculacion` `SECURITY DEFINER` del schema tenant (mismo patrón que la reserva pública de turnos), con `search_path` vacío, `REVOKE` de `PUBLIC`, `EXECUTE` solo para `app_user` y sus políticas `*_definidor`. Inserta la solicitud y sus documentos declarados en la misma transacción y no devuelve datos de la fila. Excepción explícita a la regla de lógica en services porque el contexto público no debe tener escritura directa sobre la tabla.
- Las políticas `RESTRICTIVE` de lectura y actualización admiten presidencia y secretaría dentro del tenant; el ajuste fino se hace con la matriz implementada, y los roles «A definir» quedan denegados hasta que la comisión los defina.
- Borrado lógico con las columnas de convención en `solicitudes_matriculacion` (ADR 0014); los documentos declarados se eliminan en cascada lógica con su solicitud. La restauración sigue la convención general.
- Al aprobar, el service crea el legajo con el mismo repository del alta de la etapa 1 dentro de la transacción del tenant: no hay SQL nuevo para `profesionales` en este pack.

## 7. Endpoints de la API

| Método | Ruta                                                | Rol                     | Cache                 |
| ------ | --------------------------------------------------- | ----------------------- | --------------------- |
| GET    | `/v1/publico/{tenantSlug}/padron`                   | público                 | `public, max-age=60`  |
| GET    | `/v1/publico/{tenantSlug}/contenidos`               | público                 | `public, max-age=300` |
| GET    | `/v1/publico/{tenantSlug}/contenidos/{contenidoId}` | público                 | `public, max-age=300` |
| GET    | `/v1/contenidos`                                    | presidencia, secretaria | no-store              |
| POST   | `/v1/contenidos`                                    | presidencia, secretaria | no-store              |
| GET    | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |
| PATCH  | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |
| DELETE | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |

Endpoints agregados el 2026-12-14 (reunión del 13/12):

| Método | Ruta                                                   | Rol                     | Cache    |
| ------ | ------------------------------------------------------ | ----------------------- | -------- |
| POST   | `/v1/publico/{tenantSlug}/solicitudes-matriculacion`   | público                 | no-store |
| GET    | `/v1/solicitudes-matriculacion`                        | presidencia, secretaria | no-store |
| GET    | `/v1/solicitudes-matriculacion/{solicitudId}`          | presidencia, secretaria | no-store |
| POST   | `/v1/solicitudes-matriculacion/{solicitudId}/resolver` | presidencia, secretaria | no-store |

Throttler `publico` en rutas públicas de lectura y `global` en autenticadas. El envío público de la solicitud usa el throttler `formulario` (RN-3.12), que se incorpora a la lista de RN-0.22 al implementar.

DTOs:

`PadronItem` implementado hoy: `nombreCompleto` string, `matricula` string; sin `id`. Objetivo decidido el 2026-12-26: agregar `localidad: string | null` como campo público minimizado cuando exista un dato confiable, sin exponer lugar de atención exacto. El mismo criterio aplica a `PerfilPublicoResumen` y `PerfilPublico` cuando se implemente.

`ContenidoPublico`:

| Campo                  | Tipo                                      | Regla                               |
| ---------------------- | ----------------------------------------- | ----------------------------------- |
| id                     | uuid                                      | identificador público del contenido |
| tipo                   | enum `autoridad/legislacion/curso/evento` | requerido                           |
| titulo                 | string                                    | 2 a 200                             |
| cuerpo                 | string Markdown                           | opcional, sin HTML crudo            |
| inicio                 | date-time o null                          | anterior o igual a fin              |
| fin                    | date-time o null                          | posterior o igual a inicio          |
| abiertoOtrasProvincias | boolean                                   | true solo en curso/evento           |

`Contenido`: campos públicos más `publicado`, `creadoEn`, `actualizadoEn`.

`ContenidoAlta`: `tipo` requerido, `titulo` requerido, `cuerpo`, `inicio`, `fin`, `abiertoOtrasProvincias` default false, `publicado` default false.

`ContenidoCambios`: todos opcionales, al menos uno; incluye `publicado`.

DTOs agregados el 2026-12-14:

`SolicitudMatriculacionAlta` (pública):

| Campo          | Tipo   | Regla                                                                        |
| -------------- | ------ | ---------------------------------------------------------------------------- |
| nombreCompleto | string | requerido, 2 a 200                                                           |
| email          | string | requerido, formato email, máximo 254                                         |
| telefono       | string | requerido, E.164                                                             |
| documentos     | array  | requerido, 1 a 10 ítems de `tipo` (2 a 60) y `detalle` opcional (máximo 300) |

Sin DNI ni otros datos de identidad: minimización (RN-3.11).

`SolicitudMatriculacion`: `id`, `nombreCompleto`, `email`, `telefono`, `estado`, `documentos: [{ tipo, detalle }]`, `motivoResolucion`, `profesionalId` (solo cuando está `aprobada`), `creadoEn`, `resueltaEn`. Solo la ven los roles con `solicitud_matriculacion.leer`; nunca sale en rutas públicas.

`SolicitudMatriculacionResolucion`:

| Campo      | Tipo   | Regla                                                                    |
| ---------- | ------ | ------------------------------------------------------------------------ |
| resolucion | enum   | `aprobada/observada/rechazada`, requerido                                |
| motivo     | string | requerido si `observada` o `rechazada`, 2 a 1000; opcional en `aprobada` |
| matricula  | string | requerido solo si `aprobada`, mismo formato de matrícula de la etapa 1   |

La respuesta del envío público es un cuerpo mínimo `{ "recibida": true }` sin el id de la fila ni datos internos: no hay consulta pública posterior (RN-3.14).

Fichas:

- `GET /v1/publico/{tenantSlug}/padron`: query `q`, `matricula`, `limite`, `cursor`; 200 `Pagina<PadronItem>`; operationId existente `getPadronPublico`. La implementación vigente no devuelve `localidad`; agregarla es un cambio pendiente del contrato objetivo. Se pide desde el servidor de Next, con caché de hasta 60 s (RN-0.37); no se llama desde el navegador.
- `GET /v1/publico/{tenantSlug}/contenidos`: operationId `listContenidosPublicos`; query `tipo`, `abiertoOtrasProvincias`, `vigentes`, `limite`, `cursor`; 200 `Pagina<ContenidoPublico>`. Se pide desde el servidor de Next, con caché de hasta 300 s (RN-0.37); no se llama desde el navegador.
- `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}`: 200 o 404 uniforme.
- `GET /v1/contenidos`: filtros `tipo`, `publicado`, paginación.
- `POST /v1/contenidos`: 201; errores 400, 401, 403.
- `PATCH /v1/contenidos/{contenidoId}`: publicar/despublicar es PATCH con `publicado`; no hay rutas extra.
- `DELETE /v1/contenidos/{contenidoId}`: 204; auditado.

Fichas agregadas el 2026-12-14:

- `POST /v1/publico/{tenantSlug}/solicitudes-matriculacion`: `@Publico`, throttler `formulario`, `Idempotency-Key` requerida. Se llama directo desde el navegador (se suma a la lista de RN-0.37 al implementar) con el mismo preflight CORS de `Content-Type` e `Idempotency-Key`. 201 con `{ "recibida": true }`; errores 400, 409 `IDEMPOTENCIA_CONFLICTO`, 428, 429. La escritura la ejecuta la función `registrar_solicitud_matriculacion` del schema tenant (§6).
- `GET /v1/solicitudes-matriculacion`: query `estado`, `limite`, `cursor`; orden `creadoEn` descendente; 200 `Pagina<SolicitudMatriculacion>`. Cada respuesta escribe `solicitud_matriculacion.leer` en auditoría (RN-3.18).
- `GET /v1/solicitudes-matriculacion/{solicitudId}`: 200 o 404 uniforme para inexistente, ajena o eliminada. Lectura auditada igual que el listado.
- `POST /v1/solicitudes-matriculacion/{solicitudId}/resolver`: cuerpo `SolicitudMatriculacionResolucion`. 200 `SolicitudMatriculacion`; errores 400 (combinación resolución/motivo/matrícula inválida), 403, 404 uniforme, 409 `SOLICITUD_YA_RESUELTA` y 409 `MATRICULA_DUPLICADA`. Al aprobar, el legajo se crea en la misma transacción (RN-3.16).

### Cambios al contrato `docs/openapi/v1.yaml`

Cambiar `PadronItem`: quitar `id` y envolver en `Pagina`. Agregar `getContenidoPublico`, `listContenidos`, `getContenido`, `updateContenido`, `deleteContenido`. Completar schemas de `createContenido`. Agregar `ContenidoPublico`, `Contenido`, `ContenidoAlta`, `ContenidoCambios`, `Pagina` y errores `Problema`.

Cambios del 2026-12-14 ya implementados y que deben permanecer sincronizados: quitar la clave `especialidades` de `PerfilPublicoResumen`, `PerfilPublico`, `ProfesionalDetalle` y `LegajoPropio` (RN-3.22, breaking change asumido antes del lanzamiento con datos reales); agregar `createSolicitudMatriculacion`, `listSolicitudesMatriculacion`, `getSolicitudMatriculacion` y `resolverSolicitudMatriculacion` con los schemas `SolicitudMatriculacionAlta`, `SolicitudMatriculacion` y `SolicitudMatriculacionResolucion`.

Cambio objetivo pendiente del 2026-12-26, **no aplicado en esta documentación**: agregar `localidad: string | null` a `PadronItem`, `PerfilPublicoResumen` y `PerfilPublico` en la PR que implemente RN-3.23/RN-3.24, junto con funciones SQL, DTOs, tests y frontend. `docs/openapi/v1.yaml` no se modifica en esta actualización documental.

## 8. Validaciones y errores

| Campo                  | Regla                                                 |
| ---------------------- | ----------------------------------------------------- |
| q                      | prefijo, 2 a 50 caracteres                            |
| matricula              | exacta, 1 a 30, caracteres de matrícula               |
| tipo                   | enum permitido                                        |
| vigentes               | boolean; default true                                 |
| abiertoOtrasProvincias | boolean; true solo curso/evento                       |
| titulo                 | 2 a 200                                               |
| cuerpo                 | Markdown máximo 20.000 caracteres, sin HTML peligroso |
| inicio/fin             | inicio no posterior a fin                             |

Validaciones agregadas el 2026-12-14 (solicitud de matriculación):

| Campo           | Regla                                                            |
| --------------- | ---------------------------------------------------------------- |
| nombreCompleto  | 2 a 200                                                          |
| email           | formato email, máximo 254, normalizado a minúsculas              |
| telefono        | E.164 (`^\+[1-9][0-9]{7,14}$`)                                   |
| documentos      | 1 a 10 ítems; `tipo` 2 a 60, `detalle` máximo 300                |
| estado (filtro) | enum de estados de la solicitud                                  |
| resolucion      | `aprobada/observada/rechazada`                                   |
| motivo          | requerido en `observada` y `rechazada`, 2 a 1000                 |
| matricula       | requerida solo en `aprobada`; formato de matrícula de la etapa 1 |

| Código                 | Status | Cuándo                                      |
| ---------------------- | ------ | ------------------------------------------- |
| SOLICITUD_INVALIDA     | 400    | filtro o cuerpo inválido                    |
| SIN_PERMISO            | 403    | rol sin gestión                             |
| NO_ENCONTRADO          | 404    | contenido inexistente, ajeno o no publicado |
| DEMASIADAS_SOLICITUDES | 429    | throttler superado                          |

Errores agregados el 2026-12-14:

| Código                 | Status | Cuándo                                                              |
| ---------------------- | ------ | ------------------------------------------------------------------- |
| SOLICITUD_YA_RESUELTA  | 409    | se intenta resolver una solicitud en estado final                   |
| MATRICULA_DUPLICADA    | 409    | la matrícula de la aprobación ya existe en el tenant (como etapa 1) |
| IDEMPOTENCIA_REQUERIDA | 428    | falta `Idempotency-Key` en el envío público                         |
| IDEMPOTENCIA_CONFLICTO | 409    | misma clave de idempotencia con cuerpo distinto                     |

## 9. Seguridad y privacidad

| Amenaza                       | Mitigación concreta                                                       | Test                                       |
| ----------------------------- | ------------------------------------------------------------------------- | ------------------------------------------ |
| Fuga de datos en padrón       | función DEFINER con dos columnas                                          | `test/contract/padron.contract.spec.ts`    |
| Scraping masivo               | throttler, límite máximo 100 y cache                                      | `test/e2e/padron.e2e-spec.ts`              |
| Enumeración de no habilitados | lista vacía idéntica para inexistente/no habilitado                       | `test/e2e/padron.e2e-spec.ts`              |
| XSS almacenado                | Markdown sin HTML crudo, validación, sanitización frontend                | `test/unit/contenido-markdown.spec.ts`     |
| Borradores filtrados          | RLS `publicado`                                                           | `test/rls/contenidos.rls-spec.ts`          |
| IDOR entre tenants por slug   | slug resuelto en servidor y 404                                           | `test/e2e/contenidos-publicos.e2e-spec.ts` |
| Cache cruzada entre tenants   | clave incluye ruta completa con slug; respuestas no dependen de identidad | test de integración HTTP                   |

Amenazas agregadas el 2026-12-14 (solicitud de matriculación):

| Amenaza                                                           | Mitigación concreta                                                                                                                                    | Test                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Spam masivo del formulario público                                | throttler `formulario` por IP con `req.ip` según `TRUST_PROXY`, idempotencia obligatoria; sin CAPTCHA (RN-3.12)                                        | `test/e2e/solicitudes-rate-limit.e2e-spec.ts`    |
| Solicitudes falsas en nombre de otra persona                      | sin confirmación de identidad no hay efectos automáticos: la aprobación es humana y revisa el respaldo; el contacto se hace por los canales declarados | revisión de flujo y e2e de resolución            |
| Enumeración o consulta de solicitudes ajenas                      | sin listado ni consulta pública; respuesta de envío uniforme sin id; detalle interno con 404 uniforme                                                  | `test/e2e/solicitudes-matriculacion.e2e-spec.ts` |
| Datos personales de no matriculados expuestos a roles sin permiso | RLS restrictiva por rol, guard por permiso, minimización del formulario y lecturas auditadas                                                           | `test/rls/solicitudes-matriculacion.rls-spec.ts` |
| Escritura directa del contexto público en la tabla                | inserción solo por función `SECURITY DEFINER` acotada, sin `INSERT` directo para el público                                                            | test de RLS y de políticas `*_definidor`         |
| Alta duplicada de legajo al aprobar                               | estado final, unicidad de matrícula del tenant e índice único parcial del vínculo `profesional_id`                                                     | `test/e2e/solicitudes-resolver.e2e-spec.ts`      |
| XSS por campos de texto libre del formulario                      | texto plano sin HTML renderizado; el frontend muestra como texto, nunca como HTML                                                                      | test de payload en validación                    |

Marco legal: Ley 25.326. El padrón publica datos mínimos con finalidad de protección del público; legitimación y aviso quedan en PA-1.4. Nombres de autoridades son datos de función institucional entregados por el Colegio. La solicitud de matriculación guarda datos personales de personas que aún no son matriculadas con la finalidad, declarada en el propio formulario, de gestionar su incorporación al Colegio; la base es del Colegio tenant y los derechos del titular siguen el circuito general de la etapa 0.

## 10. Requisitos no funcionales

| Requisito                | Objetivo propuesto           |
| ------------------------ | ---------------------------- |
| Padrón                   | p95 ≤ 200 ms con cache       |
| Contenidos               | p95 ≤ 200 ms con cache       |
| Disponibilidad pública   | 99,5 % mensual propuesta     |
| Coherencia padrón-legajo | máximo 60 segundos por cache |

## 11. Estrategia de tests

- Unit: vigencia como tabla y validación de Markdown con payloads.
- Integración/RLS: público solo publicado; tesorería no escribe.
- E2E: cada HU.
- Contrato: schemas y operationIds.
- Seguridad: payloads XSS rechazados, borrador invisible, padrón sin `id` y ausencia de lugar de atención exacto/domicilio/modalidad en salidas públicas.
- Propiedades si PA-0.7: para estados generados, el conjunto del padrón coincide con legajos `habilitado` del tenant.

Agregadas el 2026-12-14:

- Unit: validación del DTO de solicitud (email, teléfono E.164, documentos), máquina de transiciones de la resolución como tabla y combinaciones resolución/motivo/matrícula.
- Integración: `registrar_solicitud_matriculacion` inserta solicitud y documentos en una transacción; la aprobación crea el legajo y el vínculo en la misma transacción, con rollback completo si la matrícula está duplicada.
- RLS: lectura y resolución solo para presidencia/secretaría; tesorería, profesional y público sin acceso; aislamiento entre tenants A/B.
- E2E: HU-3.8 a HU-3.13, incluido el throttler `formulario` con su 429 y la idempotencia del envío.
- Contrato: ausencia de la clave `especialidades` en las respuestas de perfiles y legajo (RN-3.22), igual que se verifica la ausencia de DNI; schemas de los endpoints nuevos. Cuando se implemente la localidad, agregar presencia de `localidad` como campo minimizado y pruebas de que no se cuela `lugarAtencion` completo ni datos de la declaración jurada.

## 12. Dependencias

- Etapa 0 y etapa 1, incluida la función DEFINER del padrón.
- El alta de legajo de la etapa 1 (RN-3.16 la reutiliza al aprobar una solicitud); la habilitación y la credencial siguen el circuito de la etapa 1.
- Frontend `/padron`, `/verificar`, `/autoridades`, `/legislacion`, `/cursos`, `/eventos`, `/panel/cursos`.
- Frontend nuevo del 2026-12-14: botón destacado de recién egresados en la home y formulario público de solicitud; contenido editorial del ente regulador (RN-3.20) y del aviso de información pública con los pasos de verificación (RN-3.21) en home, sección institucional y página de verificación; gestión interna de solicitudes para presidencia/secretaría. La pestaña de quejas y sugerencias se especifica en el [anexo](etapa-3-anexo-quejas-y-sugerencias.md).
- Frontend pendiente del 2026-12-26: mostrar `localidad` en padrón/perfil cuando el contrato la implemente y crear la experiencia de declaración jurada solo cuando exista el contrato interno correspondiente.

Inconsistencias con el frontend:

- `/v1/padron` y tenant por header vs `/v1/publico/{tenantSlug}/padron`.
- `/v1/cursos` y `/v1/eventos` vs `/v1/contenidos?tipo=`.
- Campo “título” en padrón: PA-3.3.
- Fuente de legislación: PA-3.2.
- Verificación manual por matrícula se resuelve con `?matricula=` en padrón.

## 13. Riesgos y mitigaciones

| Riesgo                                            | Mitigación                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Contenido institucional sin estructura suficiente | texto Markdown inicial y PA-3.1/PA-3.2                                             |
| Publicación accidental                            | default `publicado=false` y auditoría                                              |
| Cache desactualizada                              | TTL corto y objetivo de coherencia explícito                                       |
| XSS por contenido enriquecido                     | Markdown restringido y tests de payload                                            |
| Adjuntos genéricos o múltiples imágenes           | fuera de la implementación actual; PA-3.4. Las portadas ya usan almacén autorizado |

Riesgos agregados el 2026-12-14:

| Riesgo                                                                | Mitigación                                                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Spam o solicitudes falsas por el formulario público                   | throttler `formulario`, idempotencia, validación estricta y resolución humana obligatoria (RN-3.12)       |
| Expectativa de respuesta automática al solicitante                    | respuesta uniforme sin promesas; el contacto lo hace el personal por los canales declarados               |
| Aviso de ley publicado con un número inventado                        | prohibido: usar únicamente la Ley 5784/18 confirmada o el valor configurado y validado institucionalmente |
| Confusión del público sobre el rol del Colegio (creer que es escuela) | contenido editorial de RN-3.20 en home y sección institucional                                            |
| Aprobación sin respaldo suficiente                                    | la aprobación solo inicia el legajo `pendiente`; la habilitación exige la documentación de etapa 1        |
| Filtrar especialidades antes de tiempo por el contrato heredado       | quitar la clave del contrato y test de ausencia (RN-3.22); deuda registrada en el backlog                 |
| Localidad derivada incorrectamente desde texto libre                  | normalización/estructuración verificada antes de publicar y contrato explícito para dato no confiable     |
| Exponer dirección o modalidad por confundirlas con la localidad       | lista blanca de campos públicos, tests de ausencia y declaración jurada interna no publicable             |

## 14. Preguntas abiertas

- [PA-3.1](../preguntas-abiertas.md#sitio-y-portal): orden y campos estructurados de autoridades.
- [PA-3.2](../preguntas-abiertas.md#sitio-y-portal): enlace a fuente de cada norma.
- [PA-3.3](../preguntas-abiertas.md#sitio-y-portal): campo “título” en padrón.
- [PA-3.4](../preguntas-abiertas.md#sitio-y-portal): imágenes/adjuntos y almacén.
- PA-3.5 a PA-3.12 del [anexo de inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md).
- PA-3.13 quedó resuelta para el dato bloqueante el 2026-12-24: la ley de creación es la Ley 5784/18, confirmada por el listado oficial citado en la orden de implementación. La fecha de creación no bloquea RN-3.21; si se publica, exige validación editorial institucional.
- PA-3.14 quedó resuelta el 2026-12-26: la localidad se muestra en padrón y perfil público según RN-3.23/RN-3.24. La implementación actual todavía la omite y esa deuda queda en T-3.20.
- PA-1.9 y PA-1.10, centralizadas en [legajos](../preguntas-abiertas.md#legajos) porque dependen del dato del legajo, también condicionan esta salida pública: si un perfil no habilitado/pendiente muestra algo o sigue indistinguible de inexistente, y si el lugar de atención exacto se publica. Los defaults implementados son omitir no habilitados/pendientes y no publicar lugar de atención exacto; no son decisiones institucionales finales. La localidad ya no depende de PA-1.10 porque PA-3.14 la decidió como dato minimizado.
- [PA-3.15](../preguntas-abiertas.md#sitio-y-portal): qué roles, además de presidencia, ven las quejas y sugerencias (lo define la comisión directiva). Ver [anexo](etapa-3-anexo-quejas-y-sugerencias.md).
- [PA-3.16](../preguntas-abiertas.md#sitio-y-portal): quién puede enviar quejas y sugerencias y si se admite el anonimato en la visualización. Ver [anexo](etapa-3-anexo-quejas-y-sugerencias.md).
- [PA-3.17](../preguntas-abiertas.md#sitio-y-portal): documentos exactos y circuito completo de la solicitud de matriculación de recién egresados: lista de respaldos, si el respaldo se sube por el portal o se entrega por otro canal, numeración de la matrícula al aprobar y retención/descarte de solicitudes.
- [PA-3.18](../preguntas-abiertas.md#sitio-y-portal): texto legal exacto, modalidad de firma/aceptación y momento operativo de la primera regularización de la declaración jurada de lugar de atención. El requisito funcional ya está decidido en RN-3.25 a RN-3.30.
- Existentes: [Google Sites](../preguntas-abiertas.md#sitio-y-portal). Inscripciones: resuelta el 2026-12-10, ver el anexo.

## 15. Desglose de tareas

| Tarea | Trabajo                                      | Terminado cuando                             |
| ----- | -------------------------------------------- | -------------------------------------------- |
| T-3.1 | Migración de constraints y RLS de contenidos | Políticas y checks pasan en CI               |
| T-3.2 | Endpoint de padrón                           | HU-3.1 y HU-3.2 pasan                        |
| T-3.3 | Endpoints públicos de contenidos             | HU-3.3, HU-3.6 y HU-3.7 pasan                |
| T-3.4 | Administración de contenidos                 | HU-3.4 y HU-3.5 pasan                        |
| T-3.5 | Validación Markdown                          | Payloads peligrosos rechazados en tests      |
| T-3.6 | Actualización YAML y contrato                | `openapi:diff` sin diferencias implementadas |
| T-3.7 | Campos estructurados de autoridades          | Bloqueada por PA-3.1                         |
| T-3.8 | Fuente de legislación                        | Bloqueada por PA-3.2                         |
| T-3.9 | Adjuntos                                     | Bloqueada por PA-3.4                         |

Tareas agregadas el 2026-12-14 (reunión del 13/12):

| Tarea  | Trabajo                                                                                                     | Terminado cuando                                                               |
| ------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| T-3.10 | Quitar `especialidades` de contrato, mappers y funciones de perfiles; ajuste del legajo (RN-3.22)           | Test de contrato verifica la ausencia de la clave en todas las respuestas      |
| T-3.11 | Migración tenant del pack `solicitudes_matriculacion` con RLS y función `registrar_solicitud_matriculacion` | RLS, checks, índices y políticas `*_definidor` pasan en CI                     |
| T-3.12 | Endpoint público de envío con throttler `formulario` e idempotencia                                         | HU-3.8 y HU-3.9 pasan                                                          |
| T-3.13 | Listado y detalle interno de solicitudes con lectura auditada                                               | HU-3.10 pasa                                                                   |
| T-3.14 | Resolución con aprobación transaccional del legajo                                                          | HU-3.11 y HU-3.12 pasan                                                        |
| T-3.15 | Permisos `solicitud_matriculacion.*` en la matriz y e2e endpoint × rol                                      | Matriz sincronizada y e2e en verde                                             |
| T-3.16 | Actualización del OpenAPI con los endpoints y la quita de `especialidades`                                  | Test de contrato en verde                                                      |
| T-3.17 | Contenido editorial del ente regulador y aviso de verificación (frontend, con la Ley 5784/18 configurable)  | Ya no está bloqueada por el número de ley; resta validación editorial/frontend |
| T-3.18 | Botón destacado y formulario de recién egresados (frontend)                                                 | El envío crea la solicitud y la gestión interna la ve                          |
| T-3.19 | Adjuntos digitales de respaldo en la solicitud                                                              | Bloqueada por PA-3.17 y por el análisis del almacén anónimo                    |
| T-3.20 | Localidad en padrón y perfil                                                                                | Pendiente de implementación: contrato, funciones, DTOs, tests y frontend       |
| T-3.21 | Declaración jurada de lugar de atención/atención a domicilio                                                | Pendiente de diseño implementable y PA-3.18; sin endpoints ni texto legal aún  |
