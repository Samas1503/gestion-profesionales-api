# Etapa 4 — Historia clínica digital: núcleo relacional genérico

Estado al 2026-12-24: especificada, sin implementar.\
Fecha de especificación inicial: 2026-12-09 (reescritura como núcleo genérico; conserva conceptualmente la especificación original de pacientes, historias y entradas append-only).

Anexos: [A — mapa corporal y afecciones codificadas con CIE-10](etapa-4-anexo-mapa-corporal-y-afecciones.md), [B — plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md) y [C — código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md), complementario del CIE-10.  
Referencias: [roadmap de la etapa](../roadmap/etapa-4-historia-clinica.md), [backlog](../backlog/etapa-4.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [anexo de auditoría](etapa-0-anexo-auditoria.md), [anexo de borrado lógico](etapa-0-anexo-borrado-logico.md), [anexo de usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md), [etapa 1](etapa-1-legajos-y-credencial.md), [etapa 2](etapa-2-agenda-de-turnos.md), [roles y permisos](../roles-y-permisos.md), [análisis de la historia clínica genérica](../referencias/historia-clinica-generica-analisis.md) y [transcripción de la plantilla podológica](../referencias/historia-clinica-podologica.md) (autora: profesional de referencia del Colegio, nombre minimizado).

> Esta spec describe el **núcleo relacional fijo y genérico** de la historia clínica, válido para **cualquier institución y especialidad** del sistema multi-tenant. El Colegio de Podólogos de Jujuy es la **primera instancia configurada**, pero su formulario concreto (secciones, campos, casillas, layout) se define como **datos de configuración** en el [anexo B](etapa-4-anexo-b-plantillas-configurables.md), no en el código ni en este núcleo. Los nombres de tablas, endpoints, tipos y permisos siguen la «interfaz común» fijada en [plan-specs-etapas.md](plan-specs-etapas.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 ya está implementado: cuando esta etapa se implemente, sus tablas clínicas y de pacientes pertenecen al schema tenant de cada institución y los catálogos globales al control plane. El SQL operativo de esta spec usa `{{schema}}.<tabla>` como template tenant; cualquier resto de `public.<tabla>` en anexos o material histórico es referencia conceptual y no debe aplicarse tal cual en `public`.

## Actualización 2026-12-14 — reunión del 13/12 con el Colegio

Fuente: puntos 9 y 10 de [reunión 2026-12-13](../referencias/reunion-2026-12-13.md). Es especificación, no implementación. Donde una sección anterior difiere, manda esta actualización.

1. **Diabetes con clasificación estructurada.** Decisión de modelado: el estado de diabetes se guarda de forma canónica en el núcleo relacional (`hc_antecedentes`), no solo en `hc_respuestas`, porque es un dato longitudinal que condiciona la atención, debe poder consultarse con SQL/RLS y no tiene que depender de la versión de plantilla para existir. Tampoco es un diagnóstico ni una columna única sobrescribible del paciente: la clasificación puede cambiar y cada relevamiento debe quedar append-only con el encuentro que lo registró. La plantilla configurable es el mecanismo normal de captura (`opcion_unica` con `nucleo_destino` a `hc_antecedentes`); el núcleo define el dominio cerrado `sin_diabetes`, `diabetes_insulinodependiente`, `diabetes_no_insulinodependiente` y `diabetes_no_informado`. Si debe ser obligatoria o editable por un control fijo además de la plantilla queda abierto como **PA-4.11**. El dato se destaca en la interfaz de atención por su importancia clínica para el pie diabético, sin definir protocolos clínicos automáticos.
2. **Diagnóstico CIE-10 requerido.** Todo encuentro debe tener al menos un diagnóstico con código CIE-10 asignable antes de cerrarse. El cierre sin diagnóstico codificado responde `422 DIAGNOSTICO_CIE10_FALTANTE` y deja el encuentro en `borrador` (RN-4.21). Si falta un campo de diagnóstico que la plantilla marca obligatorio, la validación de esquema responde primero `RESPUESTAS_INCOMPLETAS`; el error de dominio cubre el documento válido que igualmente no materializa ningún diagnóstico. El código interno del Colegio del [anexo C](etapa-4-anexo-c-codigo-interno-afecciones.md) es complementario: nunca reemplaza al CIE-10 ni se expone al paciente (decisión ya tomada el 2026-12-09, aquí solo referenciada).
3. **Historia generada desde la agenda.** La historia no se crea al reservar: se crea o reutiliza cuando el profesional inicia la atención del turno con `POST /v1/turnos/{turnoId}/atencion`, usando los datos del paciente ya cargados por la reserva. El vínculo se guarda como `encuentros.turno_id` (FK del encuentro hacia el turno), nullable y única cuando existe. Un turno puede quedar sin encuentro (cancelado o no atendido; la etapa 2 no modela hoy un estado de ausencia) y un encuentro manual o de urgencia puede existir sin turno. La primera visita como tipo de turno más largo y la marca declarativa `turnos.es_primera_visita` pertenecen a la etapa 2 (ver la [sección 16 de la spec de etapa 2](etapa-2-agenda-de-turnos.md#16-actualización-2026-12-14--reunión-del-1312-con-el-colegio) y [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md)); acá solo se consumen como referencia, sin copiar duraciones ni nombres de tipos al contenido clínico.
4. **Simulador 3D del pie.** Los diagnósticos y afecciones con zona y lateralidad se visualizan sobre el modelo 3D con su código CIE-10 (por ejemplo `L60.0` para uña encarnada); la capa del código interno se superpone solo para profesionales habilitados y nunca para pacientes. La capa CIE-10 la entrega `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas` según el [anexo A](etapa-4-anexo-mapa-corporal-y-afecciones.md); la capa interna se obtiene por `GET /v1/historias-clinicas/{historiaId}/afecciones-internas` según el [anexo C](etapa-4-anexo-c-codigo-interno-afecciones.md), sin mezclar contratos ni inferir equivalencias. La ampliación del impacto al resto del cuerpo pertenece a la [etapa 8 — simulador 3D ampliado](etapa-8-simulador-3d-ampliado.md) (solo referencia; no forma parte de esta etapa).
5. **Reunión con expertos.** Las descripciones de afecciones que aporten podólogos matriculados expertos quedan bloqueadas por **PA-4.12** hasta esa validación. Numeración: **PA-4.12** (sin letra) es la validación clínica transversal del núcleo; **PA-4A.12** del anexo A es solo la pregunta sobre una zona propia de tobillo. Esta spec no inventa descripciones clínicas.

Esta actualización **no agrega permisos nuevos**: se usan `historia.leer`, `historia.escribir`, `historia.exportar` y los ya definidos para afecciones internas y plantillas.

## 1. Objetivo y alcance

Permitir al profesional crear y consultar historias clínicas de sus pacientes, registrar **encuentros** (evaluación inicial, control, urgencia) con respuestas guiadas por la plantilla vigente, evoluciones append-only, consentimientos firmados, firmas y adjuntos; garantizar la inalterabilidad del registro, el acceso exclusivo del profesional tratante y la trazabilidad completa, cumpliendo la Ley 26.529 y la Ley 25.326.

Criterios de la propuesta:

- CA-4.1 El profesional puede crear y consultar la historia clínica de sus pacientes.
- CA-4.2 La ficha gráfica permite indicar la zona afectada y queda guardada en la historia clínica.
- CA-4.3 Solo el profesional autorizado accede a la historia clínica de sus pacientes.
- CA-4.4 (2026-12-14) Al iniciar la atención del primer turno, el sistema crea o reutiliza la historia con los datos del paciente ya registrados por la reserva; cada turno atendido siguiente puede quedar vinculado a un encuentro de esa historia.
- CA-4.5 (2026-12-14) Todo encuentro cerrado tiene al menos un diagnóstico codificado con CIE-10 asignable.
- CA-4.6 (2026-12-14) La clasificación de diabetes (`sin_diabetes`, insulinodependiente, no insulinodependiente o no informada) queda registrada de forma estructurada y visible para el profesional durante la atención.
- CA-4.7 (2026-12-14) El profesional puede visualizar en el modelo 3D del pie las marcas y diagnósticos ubicados con su código, sin exponer el código interno a pacientes.

El diseño es **híbrido** (análisis c.2): el núcleo relacional de esta spec guarda lo que se filtra, reporta o protege con reglas propias (diagnósticos, alergias, medicación, antecedentes, procedimientos, derivaciones, consentimientos, firmas, adjuntos, evoluciones), y `hc_respuestas` del anexo B guarda el documento completo del encuentro en JSONB validado contra el JSON Schema de la versión de plantilla.

## 2. Dentro / fuera de alcance

| Dentro                                                        | Fuera                                                            | Lo cubre                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Búsqueda exacta de paciente por documento                     | Listado completo del directorio de pacientes                     | No pedido; minimización                                                            |
| Alta y edición básica de paciente, contactos y responsables   | Foto del paciente                                                | PA-4.4 y almacén de archivos                                                       |
| Historias, encuentros, evoluciones, núcleo clínico relacional | Definición de plantillas, secciones, campos, catálogos y layouts | Anexo B: [plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md)   |
| Integración de atención con turnos (`encuentros.turno_id`)    | Tipos de turno, estados de agenda y validación de pacientes      | Etapa 2 y [ADR 0026](../adr/0026-tipos-de-turno-configurables-por-profesional.md)  |
| Clasificación estructurada de diabetes en `hc_antecedentes`   | Protocolos clínicos o alertas automáticas por pie diabético      | PA-4.11 / validación clínica; la interfaz solo destaca el dato                     |
| Diagnóstico CIE-10 obligatorio al cerrar el encuentro         | Selección clínica del código correcto para cada caso             | Criterio profesional y PA-4.12; el sistema valida existencia/asignabilidad         |
| Proyección de `nucleo_destino` al cerrar el encuentro         | `hc_respuestas`, JSON Schema, `PUT …/respuestas`                 | Anexo B (esta spec solo consume el resultado)                                      |
| Consentimientos firmados, firmas y revocación                 | Textos legales y plantillas de consentimiento                    | Anexo B (`consentimiento_plantillas`)                                              |
| Adjuntos clínicos con consentimiento de fotos                 | Cifrado fino, retención y circuito clínico de adjuntos           | PA-4.6; Cloudflare R2 ya es el almacén transversal                                 |
| Catálogo de zonas y afecciones codificadas CIE-10             | —                                                                | Anexo A: [mapa corporal y afecciones](etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| Corrección por nueva entrada referenciada                     | Edición o borrado de asientos clínicos                           | Prohibido por RN-4.3                                                               |
| Auditoría de lecturas y escrituras                            | Acceso de auditoría de terceros                                  | Pregunta existente de roles                                                        |
| Endurecimiento append-only                                    | Acceso del paciente a su propia historia                         | PA-4.7 (A definir por titularidad, Ley 26.529)                                     |
|                                                               | Código interno de afecciones del Colegio                         | Anexo C (solo profesionales; **nunca** visible para el paciente)                   |
|                                                               | Historia compartida entre profesionales                          | Pregunta existente y PA-4.5                                                        |
|                                                               | Migración desde Geblix                                           | Pregunta existente                                                                 |
|                                                               | Videoconsultas                                                   | Fuera del proyecto                                                                 |
|                                                               | Turnos                                                           | Etapa 2                                                                            |

## 3. Roles

Roles finales según la decisión 2026-12-09: `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente` (por tenant), `administrador_plataforma` (sin tenant) y **público**. **No existe el rol `comision`.**

| Rol                       | Qué hace en esta etapa                                                                                                                                                       | Fuente                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| profesional               | Propio: busca/crea pacientes, inicia atención desde sus turnos, abre historias, registra encuentros, evoluciones, consentimientos, firmas, adjuntos y lee marcas del mapa 3D | Matriz objetivo: `historia.leer`/`escribir`/`exportar` en Propio, `consentimiento.registrar`/`revocar` en Propio |
| administrador_institucion | Configura plantillas, catálogos y obligatoriedad **sin ver datos clínicos**                                                                                                  | Matriz objetivo: `plantilla_hc.*`, `catalogo_hc.ajustar`                                                         |
| administrador_plataforma  | Plantillas base de plataforma; sin acceso a historias                                                                                                                        | Matriz objetivo: `plantilla_hc.base`                                                                             |
| presidencia               | Sin acceso a datos clínicos                                                                                                                                                  | Matriz: No                                                                                                       |
| secretaria                | Sin acceso a datos clínicos                                                                                                                                                  | Matriz: No                                                                                                       |
| tesoreria                 | Sin acceso a datos clínicos                                                                                                                                                  | Matriz: No                                                                                                       |
| paciente                  | Acceso a su **propia** historia **A definir** (titularidad, Ley 26.529): PA-4.7. **Nunca** al código interno de afecciones del anexo C                                       | Matriz: A definir                                                                                                |
| público                   | Sin acceso                                                                                                                                                                   | Matriz: No                                                                                                       |

Un usuario con rol `profesional` sin legajo vinculado por `profesionales.user_id` recibe `403 PROFESIONAL_NO_VINCULADO`.

### Cotejo de permisos con la matriz preparatoria (2026-12-24)

La interfaz común de esta etapa usa `historia.leer`, `historia.escribir` y `historia.exportar` para el agregado clínico, más `consentimiento.registrar`, `consentimiento.revocar`, permisos de plantillas/catálogos del anexo B, `paciente.leer/crear/actualizar` ya existentes por agenda, `afeccion.*`/`catalogo.leer` del anexo A y `afeccion_interna.*` del anexo C. `historia.escribir` cubre apertura de historia, inicio de atención, encuentros, cierres y evoluciones porque todas esas operaciones pertenecen al mismo agregado y hoy solo las ejecuta el profesional tratante; separarlas no agrega seguridad real mientras no exista otro actor clínico.

La matriz TypeScript actual ya contiene filas preparatorias de etapa 4, pero no coinciden completamente con ese diseño: incluye `historia.crear/actualizar` y `entrada_historia.*`, y no incluye `historia.escribir`, `historia.exportar`, `consentimiento.*`, `plantilla_hc.*`, `catalogo_hc.ajustar` ni `afeccion_interna.*`. Como no hay endpoints clínicos, esas filas no habilitan funcionalidad. Antes de implementar la etapa debe hacerse una migración de permisos que reconcilie el modelo objetivo de esta spec con la matriz, sin dejar permisos redundantes ni acciones de edición/eliminación que contradigan el append-only clínico. No se corrige la matriz en esta rama documental.

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-4.1 — Buscar paciente por documento

Traza a CA-4.1.

**Dado** un profesional autenticado y un paciente con DNI `00000000` en el tenant.  
**Cuando** envía `GET /v1/pacientes?documentoTipo=DNI&documentoNumero=00000000`.  
**Entonces** recibe `200 Pagina<PacienteResumen>` con cero o un resultado y existe una fila de auditoría de búsqueda sin documento, nombre ni teléfono en `detalle`.

### HU-4.2 — Alta de paciente

Traza a CA-4.1.

**Dado** un profesional autenticado y un documento no existente.  
**Cuando** envía `POST /v1/pacientes` con `{"documentoNumero":"00000000","nombreCompleto":"Ana Ejemplo","telefono":"+540000000000"}`.  
**Entonces** recibe `201 PacienteResumen`.  
**Y cuando** repite el alta para el mismo documento, **entonces** recibe `409 PACIENTE_EXISTENTE` con extensión `pacienteId`.

### HU-4.3 — Abrir historia

Traza a CA-4.1.

**Dado** un paciente sin historia con ese profesional.  
**Cuando** envía `POST /v1/historias-clinicas` con `{"pacienteId":"<uuid>"}`.  
**Entonces** recibe `201 HistoriaResumen` con el **número visible de historia** (`numeroHistoria`) generado por el servidor.  
**Y cuando** repite la operación, **entonces** recibe `409 HISTORIA_EXISTENTE` con extensión `historiaId`.

### HU-4.4 — Listar historias propias

Traza a CA-4.1.

**Dado** el profesional con historias propias y otro profesional con historias.  
**Cuando** envía `GET /v1/historias-clinicas?limite=50`.  
**Entonces** recibe `200 Pagina<HistoriaResumen>` solo con historias donde él es el profesional.

### HU-4.5 — Entrada de evolución con fichas

Traza a CA-4.1 y CA-4.2.

**Dado** una historia propia.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/entradas` con `{"nota":"Consulta de prueba","fichas":[{"zona":"PIE-TALON","detalle":"Detalle de prueba"}]}`.  
**Entonces** recibe `201 Entrada` con la ficha creada en la misma transacción. Si el mock hace fallar una ficha, la operación no devuelve `201` y los conteos de entradas y fichas quedan iguales a los iniciales.

### HU-4.6 — Ver historia completa

Traza a CA-4.1 y CA-4.2.

**Dado** una historia propia con entradas y fichas.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}?limite=50`.  
**Entonces** recibe `200 HistoriaDetalle` con entradas en orden cronológico y fichas asociadas.  
**Y** queda auditoría `historia.consultar` sin contenido clínico.

### HU-4.7 — Acceso restringido

Traza a CA-4.3.

**Dado** una historia del profesional A.  
**Cuando** el profesional B envía `GET /v1/historias-clinicas/{historiaId}`.  
**Entonces** recibe `404 NO_ENCONTRADO`, no `403`, para no confirmar existencia.  
**Y cuando** secretaría envía la ruta, **entonces** recibe `403 SIN_PERMISO`.  
**Y cuando** no hay token, **entonces** recibe `401 NO_AUTENTICADO`.

### HU-4.8 — Corrección sin alterar el asiento original

Traza a CA-4.1.

**Dado** una entrada propia existente.  
**Cuando** el profesional envía `POST /v1/historias-clinicas/{historiaId}/entradas` con `corrigeEntradaId` de esa entrada y una nueva nota.  
**Entonces** recibe `201`, la fila original conserva los mismos `id`, `nota` y `creadaEn`, sigue existiendo, y la respuesta la marca con `corregidaPor`.  
**Y cuando** `corrigeEntradaId` pertenece a otra historia, **entonces** recibe `422 REFERENCIA_INVALIDA`.

### HU-4.9 — Lectura auditada

Traza a CA-4.3.

**Dado** un profesional autorizado.  
**Cuando** consulta una historia o agrega una entrada.  
**Entonces** existe una fila de auditoría con actor profesional, acción, historia y tenant, sin nota, zona ni detalle clínico.

### HU-4.10 — Abrir un encuentro con la plantilla vigente

Traza a CA-4.1.

**Dado** una historia propia y una versión de plantilla publicada para la especialidad del profesional.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/encuentros` con `{"tipo":"evaluacion_inicial","motivo":"Dolor de prueba","tiempoEvolucion":"2 semanas de prueba","plantillaVersionId":"<uuid>"}`.  
**Entonces** recibe `201 Encuentro` con `estado: "borrador"` y `cerradoEn: null`.  
**Y cuando** la versión está retirada o en borrador, **entonces** recibe `422 PLANTILLA_NO_VIGENTE`.

### HU-4.11 — Cerrar un encuentro lo vuelve inmutable y proyecta el núcleo

Traza a CA-4.1 y CA-4.3.

**Dado** un encuentro propio en `borrador` con `hc_respuestas` completas, firma profesional registrada y campos de plantilla con `nucleo_destino` a `hc_diagnosticos` y `hc_procedimientos`.  
**Cuando** envía `POST /v1/encuentros/{encuentroId}/cerrar`.  
**Entonces** recibe `200 Encuentro` con `estado: "cerrado"` y `cerradoEn` del servidor, y en la **misma transacción** existen las filas proyectadas en `hc_diagnosticos` y `hc_procedimientos` con el `encuentro_id`.  
**Y cuando** intenta `PUT /v1/encuentros/{encuentroId}/respuestas` después del cierre, **entonces** recibe `409 ENCUENTRO_CERRADO`.  
**Y cuando** falta un campo obligatorio, **entonces** recibe `422 RESPUESTAS_INCOMPLETAS` con `errores[]` de punteros JSON (anexo B) y el encuentro sigue en `borrador`.  
**Y cuando** falta la firma del profesional, **entonces** recibe `422 FIRMA_FALTANTE`.

### HU-4.12 — Evolución dentro de un encuentro

Traza a CA-4.1.

**Dado** un encuentro propio cerrado.  
**Cuando** envía `POST /v1/encuentros/{encuentroId}/evoluciones` con `{"nota":"Evolución de prueba"}`.  
**Entonces** recibe `201 Entrada` con `encuentroId` informado, append-only como toda entrada de evolución.

### HU-4.13 — Registrar consentimiento firmado

Traza a CA-4.1.

**Dado** un paciente propio y una versión de plantilla de consentimiento publicada con cláusula de fotografías.  
**Cuando** envía `POST /v1/pacientes/{pacienteId}/consentimientos` con `{"plantillaVersionId":"<uuid>","procedimientos":["onicotomia de prueba"],"autorizaFotos":true,"observaciones":"Observación de prueba"}` y la firma del paciente.  
**Entonces** recibe `201 Consentimiento` con `estado: "vigente"` y la firma asociada en `firmas`.

### HU-4.14 — Consentimiento con responsable (menor o tutor)

Traza a CA-4.1 y Ley 26.529 art. 5 y concordantes.

**Dado** un paciente con un responsable registrado en `pacientes_responsables`.  
**Cuando** registra el consentimiento con `responsableId` y la firma del responsable además o en lugar de la del paciente, según el caso.  
**Entonces** el consentimiento queda `vigente` con `firmante` `responsable` en la firma correspondiente.

### HU-4.15 — Revocar consentimiento

Traza a CA-4.3.

**Dado** un consentimiento `vigente` con `autorizaFotos: true`.  
**Cuando** envía `POST /v1/consentimientos/{consentimientoId}/revocar` con `{"motivo":"Revocación de prueba"}`.  
**Entonces** recibe `200` con `estado: "revocado"` y `revocadoEn` del servidor, el consentimiento original **no se borra ni se edita**, y a partir de ese momento no se admiten adjuntos nuevos amparados en esa autorización.  
**Y cuando** falta el motivo, **entonces** recibe `400` de validación.

### HU-4.16 — Adjunto clínico solo con autorización de fotos

Traza a CA-4.2 y CA-4.3.

**Dado** una historia propia con consentimiento vigente que autoriza fotografías.  
**Cuando** registra un adjunto clínico vinculado a un encuentro.  
**Entonces** recibe `201 AdjuntoClinico`.  
**Y cuando** no existe consentimiento vigente con `autorizaFotos`, **entonces** recibe `422 CONSENTIMIENTO_FOTOS_FALTANTE`.

### HU-4.17 — Administrador sin datos clínicos

Traza a CA-4.3.

**Dado** un usuario con rol `administrador_institucion`.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}` o `GET /v1/encuentros/{encuentroId}`.  
**Entonces** recibe `403 SIN_PERMISO` y ninguna respuesta le revela contenido clínico, aunque puede administrar plantillas según el anexo B.

### HU-4.18 — Iniciar la atención del primer turno crea la historia

Traza a CA-4.4 (2026-12-14).

**Dado** un turno propio de tipo marcado como primera visita para la paciente ficticia `Ana Ejemplo`, DNI `00000000`, cuyos datos mínimos ya existen en `pacientes` por la reserva, y no existe historia de esa paciente con el profesional.  
**Cuando** el profesional envía `POST /v1/turnos/{turnoId}/atencion` con `Idempotency-Key` y `{"motivo":"Consulta de prueba","tiempoEvolucion":"2 semanas de prueba"}`.  
**Entonces** recibe `201 AtencionTurno` con `pacienteId`, `historiaId`, `encuentroId`, `historiaCreada: true` y `encuentroCreado: true`; la historia tiene `numeroHistoria` generado por el servidor y el encuentro queda en `borrador`, con `tipo: "evaluacion_inicial"` y `turnoId` del turno.  
**Y cuando** reintenta con la misma `Idempotency-Key`, **entonces** recibe la respuesta almacenada del primer intento sin ejecutar de nuevo la transacción.  
**Y cuando** inicia de nuevo el mismo turno con otra `Idempotency-Key`, **entonces** recibe `200` con los mismos ids, `historiaCreada: false`, `encuentroCreado: false` y no se duplican paciente, historia ni encuentro.  
**Y cuando** el turno está cancelado antes de iniciar la atención, **entonces** recibe `422 TURNO_NO_ATENDIBLE` y no se crea ninguna fila clínica. La etapa 2 no define hoy un estado de ausencia; si lo agrega, también será no atendible salvo decisión contraria.  
**Y cuando** el turno se cancela después de creado el encuentro y el profesional repite el inicio, **entonces** recibe `200` con la atención ya existente: la cancelación de agenda no borra ni esconde el registro clínico ya creado.  
**Y cuando** no envía `plantillaVersionId` y no hay exactamente una plantilla compatible para autoresolver, **entonces** recibe `422 PLANTILLA_NO_VIGENTE` y no se crean historia ni encuentro.

### HU-4.19 — Cada turno atendido suma un encuentro a la historia existente

Traza a CA-4.4 (2026-12-14).

**Dado** una historia propia ya creada para `Ana Ejemplo`, con al menos un encuentro previo, y un segundo turno propio de la misma paciente.  
**Cuando** el profesional inicia la atención con `POST /v1/turnos/{turnoId}/atencion` y un motivo de prueba.  
**Entonces** recibe `201` con `historiaCreada: false`, `encuentroCreado: true`, el mismo `historiaId` y un encuentro nuevo en `borrador`, por defecto de `tipo: "control"`, vinculado al segundo turno.  
**Y** un turno que nunca se atiende o está cancelado no tiene encuentro; la ausencia de encuentro no altera el turno.  
**Y cuando** el profesional registra una urgencia sin turno por `POST /v1/historias-clinicas/{historiaId}/encuentros`, **entonces** el encuentro se crea con `turnoId: null`.

### HU-4.20 — Clasificación estructurada de diabetes

Traza a CA-4.6 (2026-12-14) y queda condicionada por PA-4.11 en cuanto al circuito de captura definitivo.

**Dado** un encuentro propio en `borrador` cuya plantilla incluye la pregunta `clasificacion_diabetes` con `nucleo_destino: hc_antecedentes`.  
**Cuando** el profesional guarda `{"clasificacion_diabetes":"diabetes_insulinodependiente"}` y cierra válidamente el encuentro.  
**Entonces** en la misma transacción existe una fila de `hc_antecedentes` con `item_codigo: "diabetes_insulinodependiente"`, `ambito: "personal"` y el `encuentro_id` que la registró.  
**Y cuando** consulta `GET /v1/historias-clinicas/{historiaId}`, **entonces** la respuesta incluye `clasificacionDiabetes` con ese valor, la fecha y el encuentro de origen para que la interfaz lo destaque.  
**Y cuando** en un encuentro posterior se registra otra clasificación del mismo conjunto, **entonces** ambas filas se conservan y la vigente para visualización es la más reciente no anulada.

### HU-4.21 — El cierre exige diagnóstico codificado CIE-10

Traza a CA-4.5 (2026-12-14).

**Dado** un encuentro propio en `borrador` con firma profesional, cuya plantilla de prueba tiene un campo `cie10` disponible pero no obligatorio, con el resto de los obligatorios completos y sin ningún diagnóstico CIE-10.  
**Cuando** el profesional envía `POST /v1/encuentros/{encuentroId}/cerrar`.  
**Entonces** recibe `422 DIAGNOSTICO_CIE10_FALTANTE`, el encuentro sigue en `borrador` y no se materializa ninguna fila del núcleo.  
**Y dado** que luego guarda `impresion_podologica_cie10` con `[{"codigo":"L60.0","versionCatalogo":"<edición activa>"}]` y la zona/lateralidad cuando corresponde, **cuando** repite el cierre, **entonces** recibe `200` y existe una fila en `hc_diagnosticos` con ese código asignable y el `encuentro_id`.  
**Y cuando** el código no existe o no es asignable, **entonces** recibe el error del anexo A (`CODIGO_NO_CATALOGADO` o `CODIGO_NO_ASIGNABLE`) y el encuentro no se cierra.  
**Y** en la instancia podológica, donde el campo `impresion_podologica_cie10` es obligatorio, su ausencia se informa primero como `422 RESPUESTAS_INCOMPLETAS`; `DIAGNOSTICO_CIE10_FALTANTE` queda para el documento que supera la validación de esquema pero no materializa ningún diagnóstico asignable.

### HU-4.22 — Marcas codificadas para el modelo 3D del pie

Traza a CA-4.7 (2026-12-14).

**Dado** un encuentro cerrado de una historia propia con un diagnóstico `L60.0` ubicado en `PIE-UNA-1` y una afección vigente registrada por el anexo A.  
**Cuando** el profesional envía `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas`.  
**Entonces** recibe `200 Pagina<MarcaMapa3d>` con marcas CIE-10 que incluyen `codigo`, título del catálogo, `zonaCodigo`, `lateralidad`, `origen` y `encuentroId` cuando corresponde, sin notas clínicas innecesarias para el render.  
**Y** las marcas del código interno se obtienen por la capa separada del anexo C, solo si el profesional tiene acceso; un paciente o rol sin permiso nunca las recibe.  
**Y cuando** un diagnóstico no tiene zona, **entonces** aparece en la respuesta como `zonaCodigo: null` para que la interfaz lo muestre en una lista de «sin ubicación en el mapa», sin inventar una ubicación.

## 5. Reglas de negocio

- RN-4.1 Una historia por `(tenant, paciente, profesional)`. Unicidad de establecimiento sujeta a PA-4.5.
- RN-4.2 Solo el profesional del contexto (`app.current_profesional_id()`) accede. El alcance Propio se implementa en RLS comparando `profesional_id` de la historia con el profesional del contexto.
- RN-4.3 Inalterabilidad: entradas de evolución, fichas, encuentros cerrados, filas del núcleo clínico, consentimientos y firmas **no se editan ni borran**. Corrección de evolución = nueva entrada con `corrige_entrada_id` del mismo profesional y misma historia. Corrección de cualquier otra fila clínica = **anulación** (fila nueva que referencia y deja constancia; nunca UPDATE del contenido).
- RN-4.4 Autoría: cada entrada, encuentro, consentimiento y firma lleva el `profesional_id`/actor y la fecha del servidor. El cliente no envía fecha de asiento ni de cierre.
- RN-4.5 `nota` de 1 a 10.000 caracteres; 0 a 20 fichas por entrada; `zona` es un `catalogo_zonas.codigo` del anexo A; `detalle` máximo 2.000.
- RN-4.6 El profesional puede buscar paciente por documento exacto, crearlo por función DEFINER y editar nombre/teléfono si ya está vinculado. No puede listar todo el directorio. Búsqueda y alta van por funciones DEFINER auditadas.
- RN-4.7 Todas las respuestas de historia, encuentro y paciente llevan `Cache-Control: no-store`.
- RN-4.8 Conservación mínima de 10 años según Ley 26.529 art. 18: sin DELETE para `app_user` y respaldo de largo plazo en PA-0.4.
- RN-4.9 Todas las lecturas y escrituras de historia, encuentro, evolución, consentimiento, firma, adjunto y paciente se auditan, sin contenido clínico en el detalle.
- RN-4.10 Si un profesional pasa a `no_habilitado`, el acceso actualmente sigue permitido porque restringirlo es decisión de negocio no tomada. La restricción queda bloqueada por PA-4.3.
- RN-4.11 **Encuentro borrador → cerrado.** El encuentro nace en `borrador`: admite guardado parcial de `hc_respuestas` (anexo B), fichas y evoluciones. Al cerrarse queda **inmutable** para siempre: no se reabre ni se edita. Los errores de un encuentro cerrado se corrigen en un encuentro o evolución posterior.
- RN-4.12 **Cierre transaccional.** `POST /v1/encuentros/{encuentroId}/cerrar` valida en una sola transacción: (a) esquema completo con `required` de la versión y obligatoriedad endurecida del tenant (anexo B), (b) firma del profesional presente, y (c) materializa en las tablas del núcleo los campos con `nucleo_destino` (`hc_diagnosticos`, `hc_procedimientos`, `hc_derivaciones`, `hc_alergias`, `hc_medicaciones`, `hc_antecedentes`). Si cualquier paso falla, rollback completo y el encuentro sigue en `borrador`.
- RN-4.13 **Número visible de historia.** `historias_clinicas.numero_historia` es un correlativo por tenant generado por el servidor (secuencia por tenant, sin reutilizar números), visible e impreso en la plantilla; es un dato administrativo de correlación, no un identificador de la API.
- RN-4.14 **Consentimiento.** Un consentimiento firmado es inalterable: la revocación es una transición de estado con motivo obligatorio y fecha de servidor, no un borrado. `autorizaFotos` habilita adjuntos clínicos con imágenes solo mientras el consentimiento esté `vigente`. Cuando el paciente es menor o tiene tutor, la firma la realiza el responsable registrado en `pacientes_responsables`, según la configuración de la plantilla de consentimiento (anexo B); la decisión clínica exacta es PA-4.8.
- RN-4.15 **Firma.** Toda firma registra firmante (`paciente`/`responsable`/`profesional`), trazo o imagen, y fecha de servidor. El cierre del encuentro exige firma del profesional que atiende; el consentimiento exige la firma del paciente o responsable.
- RN-4.16 Las tablas clínicas del núcleo llevan las columnas de borrado lógico (`eliminado_en`, `eliminado_por`, `motivo_eliminacion`) **por consistencia de plataforma** (anexo de borrado lógico), pero un trigger anti-borrado impide UPDATE/DELETE en ellas: la corrección es por anulación referenciada, no por eliminación. Las excepciones son `marcas_afeccion_interna` del anexo C, cuya anulación usa borrado lógico con motivo según su propia spec.
- RN-4.17 `pacientes` se amplía con fecha de nacimiento, ocupación y `user_id` opcional (vínculo con el rol `paciente`, para el acceso del titular de PA-4.7). El `user_id` no habilita acceso alguno mientras PA-4.7 esté abierta.
- RN-4.18 El código interno de afecciones del anexo C (`marcas_afeccion_interna`) se enlaza a la historia y opcionalmente al encuentro de este núcleo, pero es un complemento reservado a profesionales: nunca aparece en exportaciones ni accesos del paciente.
- RN-4.19 **Clasificación de diabetes en el núcleo (2026-12-14).** La clasificación se guarda de forma canónica en `hc_antecedentes`, no solo en JSONB, porque condiciona la atención y debe poder consultarse con SQL/RLS aunque cambie la plantilla. Se descartan dos variantes: guardarla solo como respuesta configurable (no sería consultable ni tendría una vigencia uniforme fuera del documento) y guardarla como columna única del paciente o de la historia (sobrescribiría el estado anterior y rompería la trazabilidad append-only). Cada relevamiento es entonces una fila nueva del núcleo. El conjunto controlado es exactamente: `sin_diabetes`, `diabetes_insulinodependiente`, `diabetes_no_insulinodependiente` y `diabetes_no_informado`. Esos cuatro códigos forman un **dominio reservado del núcleo**: el catálogo cerrado del anexo B publica sus etiquetas y opciones, pero la pertenencia al dominio la valida el servidor al materializar y un tenant no puede reutilizar esos códigos para otro concepto. La fila lleva `ambito: "personal"` y el `encuentro_id` que la registró. Estos códigos representan **estado de relevamiento**, no diagnósticos: no infieren ni reemplazan códigos CIE-10 (`E10`–`E14` u otros) ni crean filas en `hc_diagnosticos`. La clasificación vigente para mostrar es la más reciente no anulada del conjunto **dentro de esa historia**; el historial completo se conserva append-only y no se copia automáticamente a historias de otros profesionales. En la instancia podológica, esta pregunta reemplaza a la casilla personal genérica `diabetes`; el ítem genérico se conserva para antecedentes familiares y para otras instituciones. La clasificación tampoco crea, anula ni infiere la marca interna 13 «paciente diabético» del anexo C: esa simbología sigue siendo manual y nunca es la fuente canónica del estado de diabetes; mantenerla manual, derivarla visualmente o retirarla se decide con validación experta.
- RN-4.20 **Captura y destacado de diabetes (2026-12-14).** La mecánica técnica propuesta es una pregunta `opcion_unica` de plantilla con `nucleo_destino: hc_antecedentes` que materializa una sola fila del conjunto de RN-4.19 al cerrar el encuentro. Si la decisión clínica exige un control fijo fuera de la plantilla, ese control escribirá exactamente el mismo núcleo y no duplicará la pregunta. Si el campo no se responde o no aplica en un encuentro, no se materializa ninguna fila y la clasificación anterior sigue vigente: la ausencia nunca se interpreta como borrado ni como `diabetes_no_informado`. La obligatoriedad, el momento de actualización y si conviven ambos caminos quedan en **PA-4.11**. Cuando la clasificación vigente es insulinodependiente o no insulinodependiente, la interfaz de atención la destaca de forma visible junto a la historia/encuentro; cuando es `diabetes_no_informado`, lo muestra como dato no relevado. No se definen protocolos, alertas clínicas automáticas ni conductas: eso requiere validación profesional.
- RN-4.21 **CIE-10 obligatorio para cerrar (2026-12-14).** `POST /v1/encuentros/{encuentroId}/cerrar` solo puede commitear si, después de materializar `nucleo_destino` y antes de marcar `cerrado`, existe al menos una fila no anulada de `hc_diagnosticos` para ese encuentro con `codigo` CIE-10 existente y `asignable = true` en la versión de catálogo registrada. Si no existe, responde `422 DIAGNOSTICO_CIE10_FALTANTE` y toda la transacción hace rollback. El orden de evaluación es determinístico: primero se validan el esquema y los `required` de la versión (una ausencia de campo obligatorio produce `RESPUESTAS_INCOMPLETAS`) y después esta invariante de dominio; por eso `DIAGNOSTICO_CIE10_FALTANTE` corresponde cuando el documento ya es válido para la plantilla pero igualmente no materializa ningún diagnóstico asignable. Puede haber varios diagnósticos; el sistema no decide cuál es clínicamente correcto ni inventa un código para «sin diagnóstico». El código interno del anexo C nunca cumple este requisito.
- RN-4.22 **Atención desde un turno (2026-12-14).** `POST /v1/turnos/{turnoId}/atencion` exige `Idempotency-Key` conforme a RN-0.26 y ejecuta una sola transacción:
  1. Valida que el turno exista y sea propio. Si ya tiene encuentro, no crea ni modifica nada y pasa al paso 6.
  2. Si todavía no tiene encuentro, verifica que el turno sea atendible según la regla de estado de abajo y toma el `paciente_id` ya creado por la reserva: nunca crea otro paciente para ese turno.
  3. Obtiene o crea en forma atómica la historia `(tenant, paciente, profesional)` con su `numero_historia` —el alta usa la unicidad de esa clave como resolución de conflicto y relee la fila ganadora— y bloquea esa fila antes de decidir el tipo del encuentro, así dos inicios concurrentes sobre la misma historia no leen ambos «sin encuentros previos».
  4. Resuelve la plantilla. Si el cuerpo no trae `plantillaVersionId`, autoresuelve solo cuando las especialidades del profesional producen exactamente una candidata según RN-4B.27. Si sí la trae, basta validar que sea una versión publicada del mismo tenant, sin exigir coincidencia de texto libre con la especialidad.
  5. Inserta el encuentro en `borrador` con el `motivo` informado por el profesional. El sistema **no** crea historia al reservar ni completa el motivo con el nombre del tipo de turno: no inventa contenido clínico.
  6. La repetición sobre el mismo turno devuelve la atención ya creada sin duplicar filas. La unicidad de `encuentros.turno_id` es la defensa de concurrencia aunque la clave de idempotencia sea distinta; el alta usa resolución de conflicto o un reintento serializable para devolver la fila ganadora en lugar de exponer un error de carrera. En esa repetición el servidor no cambia motivo ni plantilla del encuentro y no vuelve a exigir que la plantilla original siga vigente. La repetición con otra clave devuelve el estado actual del encuentro; la repetición con la misma clave devuelve la respuesta almacenada original según RN-0.26.

  La comprobación de un encuentro existente se hace **antes** de evaluar el estado actual del turno: si agenda lo cancela o reprograma después de creado el encuentro, una repetición recupera la atención con 200 en vez de castigar el registro clínico ya existente; solo un turno sin encuentro debe estar atendible para crear uno. En la operación implementada al 2026-12-26, «atendible» significa un estado de agenda distinto de `cancelado` (`nuevo` o `confirmado`; el enum físico también contempla `reservado` solo por compatibilidad). Iniciar la atención **no modifica** el estado del turno porque la etapa 2 implementada no define `en_atencion` ni `atendido`, y esta especificación no inventa esa transición. Tampoco agrega una ventana horaria propia: la interfaz de agenda decide cuándo mostrar la acción, pero el backend no inventa una tolerancia en minutos que la etapa 2 no definió.

  **Cotejo 2026-12-26 con el ciclo canónico de agenda:** la decisión de la etapa 2/ADR 0030 elimina `nuevo` del modelo objetivo y agrega `realizado`, `vencido` y `modificado`, pero todavía no está implementada. Cuando se implementen historia clínica o la migración de estados —lo que ocurra primero— hay que redefinir explícitamente esta regla de «atendible» contra el enum vigente y decidir la relación entre cierre clínico y cierre del turno como `realizado`. Esta spec no adelanta esa integración ni autoriza a historia clínica a modificar el estado del turno.

- RN-4.23 **Dirección de la FK turno–encuentro (2026-12-14).** La referencia vive en `encuentros.turno_id` y apunta a `turnos (tenant_id, id)` del mismo tenant. Es nullable y única cuando existe: un turno tiene a lo sumo un encuentro y un encuentro puede no tener turno. La escritura valida además que el paciente y el profesional del turno coincidan con los de la historia/encuentro (validación de servicio reforzada por trigger o constraint en la migración definitiva). No se agrega `encuentro_id` a `turnos`: la agenda no debe exponer la existencia de registro clínico a roles con lectura de agenda.
- RN-4.24 **Tipo de encuentro y ciclo de vida del turno (2026-12-14).** Si la historia no tiene ningún encuentro previo, el creado desde agenda nace como `evaluacion_inicial`; si ya tiene al menos uno —haya venido de agenda o de alta manual—, nace como `control`, y `urgencia` no se infiere automáticamente (una urgencia sin turno se registra por el alta manual de encuentro). La marca `turnos.es_primera_visita` de la etapa 2 —copia del tipo al reservar— orienta la duración y la experiencia de agenda, pero no reemplaza la comprobación clínica de si ya hubo atención en la historia. Cancelar un turno antes de iniciar la atención impide crear el encuentro. Reprogramarlo no rompe el vínculo: es el mismo turno con otro `inicio/fin` y sigue atendible si no está cancelado. Una vez creado, el encuentro sigue su propio ciclo clínico y ninguna acción posterior de agenda lo edita, lo cierra ni lo desvincula automáticamente. Con el ciclo objetivo de agenda del 2026-12-26, `modificado`/`realizado`/`vencido` requieren una reinterpretación explícita de esta integración cuando se implemente; no se asume aquí que reprogramar conserve o cambie un estado concreto ni que cerrar el encuentro cierre el turno.
- RN-4.25 **Agenda sin datos clínicos (2026-12-14).** Las respuestas de turnos y agendas no incluyen `encuentroId`, diagnósticos, clasificación de diabetes ni indicadores clínicos. La existencia del vínculo solo se expone en endpoints clínicos protegidos por `historia.leer`/`historia.escribir` con alcance Propio.
- RN-4.26 **Ubicación opcional del diagnóstico (2026-12-14).** `hc_diagnosticos.zona_codigo` y `hc_diagnosticos.lateralidad` son opcionales, se capturan solo si el profesional los informa en el campo `cie10` de la plantilla y se guardan juntos o no se guardan. El sistema nunca infiere zona, dedo ni lateralidad desde el código CIE-10. La proyección de estas columnas para el modelo 3D se define en el anexo A.
- RN-4.27 **Datos del paciente en la primera atención desde agenda (2026-12-14).** El inicio de atención referencia el mismo `paciente_id` creado o reutilizado por la reserva de la etapa 2: no copia datos filiatorios dentro del encuentro, no crea un paciente paralelo ni completa campos por inferencia. Si la reserva solo tenía el mínimo indispensable, los datos faltantes (por ejemplo fecha de nacimiento, ocupación o teléfono de contacto) quedan faltantes hasta que el profesional los complete por `PATCH /v1/pacientes/{pacienteId}` antes o durante la atención. Esas correcciones administrativas del paciente no reabren ni modifican encuentros cerrados y tampoco alteran la regla append-only del registro clínico.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `db/migrations/tenant/<timestamp>_etapa4_historia_nucleo.sql` como pack tenant del template (las tablas clínicas son operativas de cada institución desde ADR 0020; los catálogos globales irían en `db/migrations/global/`). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica. SQL de referencia, no definitivo. Todas las tablas cumplen: `tenant_id uuid NOT NULL` (salvo catálogos de plataforma), FK compuestas `(tenant_id, id)` entre tablas del tenant, índice de cada FK, `ENABLE` y `FORCE ROW LEVEL SECURITY`, políticas por tenant con `(SELECT app.current_tenant_id())` y alcance Propio del profesional tratante, `GRANT` explícito a `app_user` y nada a `anon` ni `authenticated`.

**Traducción obligatoria del SQL de referencia.** El ejemplo operativo de esta sección está escrito como template tenant con `{{schema}}.<tabla>` para pacientes ampliados, historias, encuentros, entradas, fichas, consentimientos, firmas, adjuntos y tablas `hc_*`. `public.tenants` y los catálogos globales del anexo A sí permanecen en control plane. Las funciones de acceso a pacientes no pueden vivir en `app.*` si leen tablas tenant: la implementación debe resolverlas como funciones tenant-local `{{schema}}.*` con políticas `*_definidor` o como repositorio transaccional, siguiendo el patrón ya implementado por agenda. Esta traducción no es opcional ni editorial: es la corrección exigida por ADR 0020 antes de escribir cualquier migración.

**Cobertura incompleta del DDL histórico (cotejo 2026-12-24).** `pacientes` y `turnos` sí existen hoy por la etapa 2, pero `historias_clinicas`, `entradas_historia` y `fichas_graficas` no existen en las migraciones vigentes y su `CREATE TABLE` completo no quedó reproducido en este documento: las sentencias `ALTER`/`REVOKE` de abajo presuponían la spec original. Por tanto, la primera migración de esta etapa debe crear esas tablas desde cero —con las columnas, FK compuestas, índices, RLS y grants exigidos por esta spec— y no puede limitarse a aplicar los `ALTER` de referencia. Completar ese DDL definitivo es una tarea técnica previa de implementación, no una pregunta clínica abierta.

### 6.1 Endurecimiento append-only (conservado)

```sql
REVOKE UPDATE ON {{schema}}.entradas_historia, {{schema}}.fichas_graficas, {{schema}}.historias_clinicas FROM app_user;
```

Entradas de evolución (conservado de la spec original, se agrega `encuentro_id`):

1. `entradas_historia.corrige_entrada_id uuid` con FK compuesta `(tenant_id, historia_id, corrige_entrada_id)` → `(tenant_id, historia_id, id)`, `CHECK (corrige_entrada_id <> id)` e índice.
2. `entradas_historia.encuentro_id uuid` opcional con FK compuesta a `encuentros` (la evolución pertenece a un encuentro o a la historia suelta, como en la spec original).
3. `nota SET NOT NULL` y CHECK de largo.

### 6.2 Ampliación de `pacientes`

```sql
ALTER TABLE {{schema}}.pacientes
  ADD COLUMN fecha_nacimiento date,
  ADD COLUMN ocupacion text,
  ADD COLUMN user_id uuid; -- vínculo opcional con el rol paciente (RN-4.17), sin efecto de acceso mientras PA-4.7
```

Contactos de emergencia y responsables:

```sql
CREATE TABLE {{schema}}.pacientes_contactos_emergencia (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  telefono text,
  vinculo text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES {{schema}}.pacientes(tenant_id, id)
);

CREATE TABLE {{schema}}.pacientes_responsables (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  vinculo text NOT NULL, -- tutor, padre/madre, familiar, representante legal (catálogo PA-4.8)
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES {{schema}}.pacientes(tenant_id, id)
);
```

Estas dos tablas administrativas del paciente sí usan borrado lógico (no son registro clínico); el resto del núcleo clínico tiene trigger anti-borrado (RN-4.16).

### 6.3 Historias y encuentros

```sql
ALTER TABLE {{schema}}.historias_clinicas
  ADD COLUMN numero_historia bigint; -- correlativo visible por tenant (RN-4.13)
CREATE UNIQUE INDEX historias_numero ON {{schema}}.historias_clinicas (tenant_id, numero_historia);

CREATE TABLE {{schema}}.encuentros (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  turno_id uuid,                  -- origen en agenda (2026-12-14); nulo en atención manual/urgencia
  tipo text NOT NULL CHECK (tipo IN ('evaluacion_inicial','control','urgencia')),
  motivo text NOT NULL,
  tiempo_evolucion text,          -- «tiempo de evolución» del motivo de consulta (interfaz común)
  plantilla_version_id uuid NOT NULL, -- versión publicada vigente al crear (anexo B)
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','cerrado')),
  cerrado_en timestamptz,         -- solo del servidor, al cerrar
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text, -- inertes por trigger anti-borrado
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES {{schema}}.profesionales(tenant_id, id),
  FOREIGN KEY (tenant_id, turno_id) REFERENCES {{schema}}.turnos(tenant_id, id),
  CHECK ((estado = 'cerrado') = (cerrado_en IS NOT NULL))
);

-- Un turno origina a lo sumo un encuentro (RN-4.23).
CREATE UNIQUE INDEX encuentros_turno_unico
  ON {{schema}}.encuentros (tenant_id, turno_id)
  WHERE turno_id IS NOT NULL;
```

La FK simple no alcanza para garantizar que el turno corresponde al mismo paciente y profesional de la historia: la migración definitiva agrega esa validación en el servicio de inicio de atención y la refuerza con un trigger `BEFORE INSERT` sobre `encuentros` (RN-4.23). No se crea ninguna FK inversa en `turnos`.

### 6.4 Tablas del núcleo clínico

```sql
CREATE TABLE {{schema}}.hc_antecedentes (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL,
  encuentro_id uuid,               -- encuentro que lo registró, si aplica
  item_codigo text NOT NULL,       -- ítem del catálogo de condiciones (anexo B)
  ambito text NOT NULL CHECK (ambito IN ('personal','familiar')),
  familiar text,                   -- vínculo del familiar, cuando ambito = familiar
  observacion text,
  anulado_por uuid,                -- metadato solo si se adopta UPDATE; decisión pendiente en 6.6
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id)
);

-- Clasificación de diabetes (RN-4.19, 2026-12-14): no hay tabla ni columna nueva.
-- item_codigo ∈ {'sin_diabetes','diabetes_insulinodependiente',
--   'diabetes_no_insulinodependiente','diabetes_no_informado'}, ambito = 'personal'
-- y encuentro_id del encuentro que la registró. La clasificación vigente es una
-- lectura derivada de la fila más reciente no anulada de ese conjunto.
-- Esos cuatro códigos son un dominio reservado del núcleo: el catálogo cerrado del
-- anexo B publica etiquetas/opciones y la aplicación valida pertenencia y reuso
-- prohibido al materializar nucleo_destino.

CREATE TABLE {{schema}}.hc_alergias (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  sustancia text NOT NULL, reaccion text,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id)
);

CREATE TABLE {{schema}}.hc_medicaciones (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  medicamento text NOT NULL, dosis text, frecuencia text,
  vigente boolean NOT NULL DEFAULT true,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id)
);

CREATE TABLE {{schema}}.hc_diagnosticos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  codigo text NOT NULL,            -- CIE-10 de catalogo_codigos (anexo A)
  version_catalogo text NOT NULL,  -- edición del catálogo usada
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  zona_codigo text REFERENCES public.catalogo_zonas(codigo), -- anexo A; opcional, sin inferencia
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES {{schema}}.encuentros(tenant_id, id),
  CHECK ((zona_codigo IS NULL) = (lateralidad IS NULL)) -- ubicación opcional, pero completa (2026-12-14)
);

CREATE TABLE {{schema}}.hc_procedimientos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  procedimiento_codigo text NOT NULL, -- catálogo de procedimientos (anexo B)
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  detalle text,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES {{schema}}.encuentros(tenant_id, id)
);

CREATE TABLE {{schema}}.hc_derivaciones (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  destino text NOT NULL,           -- ítem del catálogo de derivaciones (anexo B)
  motivo text,
  proximo_control date,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES {{schema}}.encuentros(tenant_id, id)
);
```

### 6.5 Consentimientos, firmas y adjuntos

```sql
CREATE TABLE {{schema}}.consentimientos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  historia_id uuid,
  profesional_id uuid NOT NULL,
  plantilla_version_id uuid NOT NULL, -- consentimiento_plantilla_versiones (anexo B)
  procedimientos jsonb NOT NULL DEFAULT '[]',  -- procedimientos autorizados
  autoriza_fotos boolean NOT NULL,
  responsable_id uuid,             -- pacientes_responsables, cuando firma un tutor/responsable
  observaciones text,              -- «observaciones adicionales» del consentimiento (interfaz común)
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','revocado')),
  revocado_en timestamptz, motivo_revocacion text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES {{schema}}.pacientes(tenant_id, id),
  FOREIGN KEY (tenant_id, responsable_id) REFERENCES {{schema}}.pacientes_responsables(tenant_id, id),
  CHECK ((estado = 'revocado') = (revocado_en IS NOT NULL))
);

CREATE TABLE {{schema}}.firmas (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  encuentro_id uuid,
  consentimiento_id uuid,
  firmante text NOT NULL CHECK (firmante IN ('paciente','responsable','profesional')),
  trazo jsonb,                     -- trazo vectorial capturado en pantalla
  imagen_ref text,                 -- referencia al almacén de archivos (Cloudflare R2; reglas clínicas en PA-4.6), alternativa al trazo
  firmado_en timestamptz NOT NULL DEFAULT now(), -- servidor
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES {{schema}}.encuentros(tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id) REFERENCES {{schema}}.consentimientos(tenant_id, id),
  CHECK ((encuentro_id IS NOT NULL) <> (consentimiento_id IS NOT NULL)), -- exactamente un destino
  CHECK ((trazo IS NOT NULL) OR (imagen_ref IS NOT NULL))
);

CREATE TABLE {{schema}}.adjuntos_clinicos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  consentimiento_id uuid NOT NULL, -- consentimiento vigente que autoriza fotos (RN-4.14)
  tipo text NOT NULL,              -- fotografia_clinica, documento (catálogo mínimo, ampliable)
  archivo_ref text NOT NULL,       -- referencia al almacén de archivos (Cloudflare R2; reglas clínicas en PA-4.6)
  descripcion text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id) REFERENCES {{schema}}.consentimientos(tenant_id, id)
);
```

### 6.6 Trigger anti-borrado y anulación

```sql
CREATE OR REPLACE FUNCTION {{schema}}.registro_clinico_inmutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
END $$;

-- Se aplica BEFORE UPDATE OR DELETE en: entradas_historia, fichas_graficas, encuentros,
-- hc_antecedentes, hc_alergias, hc_medicaciones, hc_diagnosticos, hc_procedimientos,
-- hc_derivaciones, consentimientos, firmas, adjuntos_clinicos.
```

Excepciones controladas al trigger (implementadas con una segunda función o columnas de control de servicio): la transición `borrador` → `cerrado` del encuentro, la revocación del consentimiento (única actualización permitida, solo de `estado`, `revocado_en` y `motivo_revocacion`, ejecutada por la función de revocación) y las marcas de anulación (`anulado_por`) si se materializan como UPDATE de metadatos. Decisión de implementación pendiente: preferir que la anulación sea una **fila nueva** que referencia la anulada para no abrir UPDATE; si se adopta esa variante, la migración definitiva debe agregar la referencia inversa explícita (por ejemplo `anula_a`), porque la columna `anulado_por` del SQL de referencia solo alcanza para la variante de UPDATE de metadatos. En esta spec «no anulada» es una condición lógica, no una forma de consulta definitiva.

### 6.7 RLS y grants

Para cada tabla clínica:

```sql
ALTER TABLE {{schema}}.encuentros ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.encuentros FORCE ROW LEVEL SECURITY;

CREATE POLICY encuentros_profesional ON {{schema}}.encuentros
  USING (tenant_id = (SELECT app.current_tenant_id())
     AND EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h
                 WHERE h.tenant_id = encuentros.tenant_id
                   AND h.id = encuentros.historia_id
                   AND h.profesional_id = (SELECT app.current_profesional_id())))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id())
     AND profesional_id = (SELECT app.current_profesional_id())
     AND EXISTS (SELECT 1 FROM {{schema}}.historias_clinicas h
                 WHERE h.tenant_id = encuentros.tenant_id
                   AND h.id = encuentros.historia_id
                   AND h.profesional_id = encuentros.profesional_id));

GRANT SELECT, INSERT ON {{schema}}.encuentros TO app_user;
-- Sin UPDATE ni DELETE para app_user en tablas clínicas (RN-4.3, RN-4.16).
-- Nada a anon ni a authenticated.
```

La política es RESTRICTIVE en el sentido del anexo de borrado lógico: no existe camino de lectura para otro profesional, roles institucionales ni el rol `paciente` mientras PA-4.7 esté abierta. `consentimientos` admite UPDATE acotado solo mediante una función de revocación SECURITY DEFINER tenant-local `{{schema}}.*` (con `search_path` vacío, `REVOKE` de `PUBLIC` y políticas `*_definidor`, como manda AGENT.md para funciones que operan tablas tenant), que verifica actor, tenant, vínculo y motivo antes de la única transición permitida.

### 6.8 Pacientes: funciones DEFINER o repositorio (diseño corregido por ADR 0020)

- Políticas RESTRICTIVE de `pacientes` para el profesional solo en SELECT y UPDATE, ambas con la condición `EXISTS` de turno o historia con ese profesional. Sin INSERT directo.
- La búsqueda exacta proyectada devuelve solo `(id, documento_tipo, documento_numero, nombre_completo, telefono)` y se audita. Su implementación puede ser una función tenant-local `{{schema}}.buscar_paciente_por_documento` SECURITY DEFINER con política definidor o una consulta acotada del repositorio dentro de `runEnTenant`; no se crea en `app.*` ni en `public`.
- El alta proyectada puede reutilizar la función tenant-local ya implementada por agenda que crea/reutiliza paciente en la reserva, o bien una función tenant-local específica. Si se materializa como `{{schema}}.registrar_paciente(...) RETURNS uuid`, debe ser SECURITY DEFINER, auditada, con `search_path` vacío y políticas definidor; documento repetido produce unique violation y la API responde `409 PACIENTE_EXISTENTE` con `pacienteId`.
- La elección entre función y repositorio es técnica y se decide en la migración de implementación. Lo que no es admisible es una función global `app.*`/`public.*` leyendo tablas clínicas tenant, porque rompería la separación del control plane.

## 7. Endpoints de la API

**Conflicto contractual registrado — PA-4.13.** `GET /v1/pacientes` ya está implementado por la etapa 2 como listado de pacientes que comparten agenda con el profesional (`q`, paginación por cursor y minimización del teléfono). Las menciones de esta spec a una búsqueda exacta por `documentoTipo` + `documentoNumero` son el diseño clínico proyectado, no una descripción del endpoint actual. Antes de implementar la etapa hay que decidir si ambos usos conviven en esa ruta mediante filtros o si alguna operación cambia de ruta. Lo mismo aplica a los ejemplos de `POST /v1/pacientes`: el alta clínica directa todavía no existe y la reserva/alta manual de agenda crea o reutiliza pacientes por el circuito de la etapa 2.

Todos requieren rol `profesional` (salvo indicación), throttler `global` y `Cache-Control: no-store`. Los de configuración de plantillas (`GET/POST /v1/plantillas-hc`, `…/versiones`, `…/publicar`, `…/retirar`, `PUT /v1/plantillas-hc/{plantillaId}/obligatoriedad`, catálogos y `PUT /v1/encuentros/{encuentroId}/respuestas`, `GET …/exportacion`) son del **anexo B** y no se repiten acá.

| Método | Ruta                                                 | Novedad                                              |
| ------ | ---------------------------------------------------- | ---------------------------------------------------- |
| GET    | `/v1/pacientes`                                      | búsqueda exacta por documento                        |
| POST   | `/v1/pacientes`                                      | alta por función DEFINER                             |
| PATCH  | `/v1/pacientes/{pacienteId}`                         | datos básicos y contactos                            |
| GET    | `/v1/historias-clinicas`                             | listado propio por cursor                            |
| POST   | `/v1/historias-clinicas`                             | alta, genera `numeroHistoria`                        |
| GET    | `/v1/historias-clinicas/{historiaId}`                | detalle, lectura auditada                            |
| POST   | `/v1/historias-clinicas/{historiaId}/entradas`       | evolución suelta con fichas                          |
| POST   | `/v1/historias-clinicas/{historiaId}/encuentros`     | abre encuentro en `borrador`                         |
| POST   | `/v1/turnos/{turnoId}/atencion`                      | inicia atención desde la agenda (2026-12-14)         |
| GET    | `/v1/historias-clinicas/{historiaId}/mapa-3d/marcas` | marcas CIE-10 para el render 3D (detalle en anexo A) |
| GET    | `/v1/encuentros/{encuentroId}`                       | detalle del encuentro                                |
| POST   | `/v1/encuentros/{encuentroId}/cerrar`                | cierre inmutable + proyección                        |
| POST   | `/v1/encuentros/{encuentroId}/evoluciones`           | evolución vinculada al encuentro                     |
| POST   | `/v1/pacientes/{pacienteId}/consentimientos`         | registra consentimiento firmado                      |
| POST   | `/v1/consentimientos/{consentimientoId}/revocar`     | revoca con motivo                                    |

DTOs:

`PacienteResumen` (conservado, ampliado): `id`, `documentoTipo` (default DNI), `documentoNumero` (DNI 7 u 8 dígitos), `nombreCompleto` (2 a 200), `telefono` (E.164 opcional), `fechaNacimiento` opcional, `ocupacion` opcional.

`PacienteAlta`: `documentoTipo` opcional, `documentoNumero` requerido, `nombreCompleto` requerido, `telefono`, `fechaNacimiento`, `ocupacion` opcionales.

`PacienteCambios`: `nombreCompleto`, `telefono`, `fechaNacimiento`, `ocupacion` opcionales, con al menos uno presente.

`HistoriaAlta`: `pacienteId` uuid requerido.

`HistoriaResumen`: `id`, `numeroHistoria`, `paciente: {id,nombreCompleto,documentoNumero}`, `creadaEn`, `ultimaEntradaEn`.

`EncuentroAlta`: `tipo` requerido (`evaluacion_inicial`/`control`/`urgencia`), `motivo` requerido (1 a 2.000), `tiempoEvolucion` opcional (máx. 200), `plantillaVersionId` uuid requerido. No acepta `turnoId`: el vínculo con agenda se crea solo por `POST /v1/turnos/{turnoId}/atencion` (RN-4.22).

`AtencionTurnoAlta` (2026-12-14): `motivo` requerido (1 a 2.000), `tiempoEvolucion` opcional (máx. 200), `plantillaVersionId` uuid opcional; si falta, el servidor resuelve la versión vigente según RN-4B.27 solo cuando hay exactamente una candidata compatible con las especialidades del profesional, y si no puede resolverla responde `422 PLANTILLA_NO_VIGENTE` para que el cliente la elija explícitamente. Si viene informada, se acepta una versión publicada del mismo tenant aunque el texto libre de especialidad no coincida. No acepta fecha, tipo de encuentro ni datos clínicos de respuestas.

`AtencionTurno` (2026-12-14): `turnoId`, `pacienteId`, `historiaId`, `numeroHistoria`, `encuentroId`, `historiaCreada` booleano, `encuentroCreado` booleano y `encuentro` resumido con `tipo`, `estado` y `plantillaVersionId`.

`Encuentro`: `id`, `historiaId`, `turnoId|null`, `tipo`, `motivo`, `tiempoEvolucion`, `plantillaVersionId`, `estado`, `cerradoEn|null`, `creadoEn`, y en detalle las colecciones del núcleo proyectadas (`diagnosticos`, `procedimientos`, `derivaciones`, `evoluciones`) más la referencia a `hc_respuestas` del anexo B.

`EntradaAlta` (evolución): `nota` requerida (1 a 10.000), `fichas` array opcional de `{zona, detalle?}` (0 a 20; `zona` = código de `catalogo_zonas`), `corrigeEntradaId` uuid opcional. En evolución de encuentro puede incluir `dolor` 0–10 y campos bilaterales según la plantilla de evolución (anexo B): el núcleo los guarda en la nota estructurada de la plantilla, no en columnas fijas, salvo `nota`.

`Entrada`: `id`, `nota`, `creadaEn`, `encuentroId|null`, `corrigeEntradaId|null`, `corregidaPor`, `fichas: [{id,zona,detalle}]`.

`HistoriaDetalle`: `id`, `numeroHistoria`, `paciente`, `clasificacionDiabetes|null` (2026-12-14: `valor`, `registradoEn`, `encuentroId`, derivada de RN-4.19), `entradas: Pagina<Entrada>`, `encuentros: Pagina<EncuentroResumen>`. `clasificacionDiabetes.valor` es uno de `sin_diabetes`, `diabetes_insulinodependiente`, `diabetes_no_insulinodependiente`, `diabetes_no_informado`; `null` significa que aún no se registró y la interfaz lo trata como no relevado sin inventar una respuesta.

`ConsentimientoAlta`: `plantillaVersionId` requerido, `procedimientos` array de texto (0 a 30), `autorizaFotos` booleano requerido, `responsableId` uuid opcional (debe ser responsable del paciente), `observaciones` opcional (máx. 2.000), `firma` requerida: `{firmante, trazo|imagenRef}`.

`Consentimiento`: `id`, `pacienteId`, `estado`, `autorizaFotos`, `procedimientos`, `responsableId|null`, `observaciones`, `firmas`, `creadoEn`, `revocadoEn|null`, `motivoRevocacion|null`.

`RevocacionAlta`: `motivo` requerido (1 a 500).

Fichas de endpoints:

- `GET /v1/pacientes`: query `documentoTipo` y `documentoNumero` ambos requeridos; 200 con 0 o 1 resultado.
- `POST /v1/pacientes`: 201 mediante la función tenant-local o el repositorio transaccional de alta definido en la sección 6.8; `409 PACIENTE_EXISTENTE` con `pacienteId`; 400 por validación.
- `PATCH /v1/pacientes/{pacienteId}`: 200; 404 si no está vinculado al profesional.
- `POST /v1/historias-clinicas`: body `{pacienteId}`; 201 con `numeroHistoria`; `409 HISTORIA_EXISTENTE` con `historiaId`; `422 REFERENCIA_INVALIDA`.
- `POST /v1/historias-clinicas/{historiaId}/encuentros`: 201 `Encuentro` en `borrador`; 404 historia ajena; `422 PLANTILLA_NO_VIGENTE` si la versión no está publicada. Crea encuentros manuales con `turnoId: null`; el alta vinculada a agenda se hace por la ruta siguiente.
- `POST /v1/turnos/{turnoId}/atencion` (2026-12-14): permiso `historia.escribir` en alcance Propio y turno del mismo profesional; exige `Idempotency-Key` (`428` si falta); 201 `AtencionTurno` al crear la atención o 200 con los mismos ids y `historiaCreada`/`encuentroCreado` en `false` si el turno ya tenía encuentro (este reintento se resuelve antes de evaluar el estado actual del turno); 404 uniforme para turno ajeno/inexistente; `422 TURNO_NO_ATENDIBLE` si no tiene encuentro y está cancelado o en otro estado no atendible; `422 PLANTILLA_NO_VIGENTE` si no hay versión utilizable o la elegida no está publicada; `422 REFERENCIA_INVALIDA` si la versión elegida es de otro tenant o si el paciente/profesional del turno no concuerda con la historia precargada. La operación es transaccional según RN-4.22.
- `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas` (2026-12-14): 200 con la capa CIE-10 para el render; 404 uniforme si la historia es ajena o inexistente. Contrato completo en el anexo A.
- `GET /v1/encuentros/{encuentroId}`: 200; 404 uniforme si ajeno o inexistente; lectura auditada.
- `POST /v1/encuentros/{encuentroId}/cerrar`: 200 con `estado cerrado`; `409 ENCUENTRO_CERRADO` si ya estaba cerrado; `422 RESPUESTAS_INCOMPLETAS` con `errores[]` de punteros JSON (formato del anexo B); `422 FIRMA_FALTANTE`; `422 DIAGNOSTICO_CIE10_FALTANTE` si no quedó materializado al menos un diagnóstico CIE-10 asignable (RN-4.21); materialización de `nucleo_destino` en la misma transacción (RN-4.12).
- `POST /v1/encuentros/{encuentroId}/evoluciones`: 201 `Entrada` con `encuentroId`; `409 ENCUENTRO_CERRADO` no aplica: la evolución posterior a consultas sí puede agregarse según plantilla de evolución del anexo B; la decisión de si el encuentro cerrado admite evoluciones nuevas o estas exigen un encuentro nuevo es PA-4.9.
- `POST /v1/pacientes/{pacienteId}/consentimientos`: 201; `422 REFERENCIA_INVALIDA` si el responsable no corresponde al paciente o la versión no está publicada; exige firma.
- `POST /v1/consentimientos/{consentimientoId}/revocar`: 200; 404 uniforme si ajeno; `409 CONSENTIMIENTO_YA_REVOCADO`.

### Cambios al contrato `docs/openapi/v1.yaml`

Los cambios efectivos al contrato se aplican en la rama de implementación de cada etapa (esta rama no toca el YAML). Se prevén: `listPacientes`, `createPaciente`, `updatePaciente`, `getHistoria`, `createEntrada`, `createEncuentro`, `createAtencionTurno` (2026-12-14), `listMarcasMapa3d` (2026-12-14), `getEncuentro`, `cerrarEncuentro`, `createEvolucion`, `createConsentimiento`, `revocarConsentimiento`; completar schemas de `listHistorias` y `createHistoria`; quitar `POST /v1/historias-clinicas/{historiaId}/fichas` (`createFicha`) porque la ficha pertenece a una entrada; agregar los schemas de esta sección y `Pagina`/`Problema` si faltaran.

## 8. Validaciones y errores

| Campo                  | Regla                                                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| documentoTipo          | mayúsculas, default DNI                                                                                                                                         |
| documentoNumero        | DNI exactamente 7 u 8 dígitos normalizados                                                                                                                      |
| nombreCompleto         | 2 a 200                                                                                                                                                         |
| telefono               | E.164 opcional                                                                                                                                                  |
| fechaNacimiento        | fecha pasada, edad resultante 0 a 120 años                                                                                                                      |
| peso                   | si la plantilla lo pide: número 0,5 a 500 kg (validación del esquema)                                                                                           |
| estatura               | si la plantilla lo pide: número 30 a 250 cm (validación del esquema)                                                                                            |
| dolor                  | escala entera 0–10 (tipo `escala` del anexo B)                                                                                                                  |
| tipo de encuentro      | enum `evaluacion_inicial`/`control`/`urgencia`                                                                                                                  |
| plantillaVersionId     | versión publicada del mismo tenant; la compatibilidad por especialidad solo condiciona la autoresolución, no la elección explícita del profesional (2026-12-14) |
| motivo                 | 1 a 2.000                                                                                                                                                       |
| tiempoEvolucion        | máx. 200                                                                                                                                                        |
| fechas clínicas        | ISO 8601; `proximoControl` no puede ser pasada al momento del alta                                                                                              |
| nota                   | 1 a 10.000 caracteres                                                                                                                                           |
| fichas                 | 0 a 20 por entrada; `zona` = `catalogo_zonas.codigo` existente                                                                                                  |
| detalle                | máximo 2.000                                                                                                                                                    |
| corrigeEntradaId       | entrada del mismo profesional y misma historia                                                                                                                  |
| lateralidad            | enum `izquierdo`/`derecho` donde aplique                                                                                                                        |
| clasificacion_diabetes | uno de `sin_diabetes`, `diabetes_insulinodependiente`, `diabetes_no_insulinodependiente`, `diabetes_no_informado` (2026-12-14)                                  |
| turnoId de atención    | para crear: turno existente, propio, atendible y sin otro encuentro; si ya tiene encuentro, la operación devuelve ese vínculo (2026-12-14)                      |
| autorizaFotos          | booleano requerido, nunca por defecto                                                                                                                           |
| motivo revocación      | 1 a 500                                                                                                                                                         |

Errores `application/problem+json` (formato de etapa 0):

| Código                        | Status | Cuándo                                                                                                                   |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| PROFESIONAL_NO_VINCULADO      | 403    | rol profesional sin legajo vinculado; definido en etapa 1                                                                |
| PACIENTE_EXISTENTE            | 409    | documento ya registrado en tenant                                                                                        |
| HISTORIA_EXISTENTE            | 409    | ya existe historia para paciente/profesional                                                                             |
| REFERENCIA_INVALIDA           | 422    | paciente, entrada de corrección, responsable o versión inválida                                                          |
| PLANTILLA_NO_VIGENTE          | 422    | versión de plantilla no publicada (borrador o retirada) o sin candidata unívoca al autoresolver                          |
| ENCUENTRO_CERRADO             | 409    | escritura o cierre sobre encuentro cerrado                                                                               |
| RESPUESTAS_INCOMPLETAS        | 422    | faltan obligatorios al cerrar; `errores[]` con punteros JSON como `/pulso_pedio/derecho`; el encuentro sigue en borrador |
| RESPUESTAS_INVALIDAS          | 400    | `PUT …/respuestas` con un valor fuera del esquema; `errores[]` con punteros JSON (anexo B)                               |
| FIRMA_FALTANTE                | 422    | cierre sin firma del profesional, o consentimiento sin firma                                                             |
| DIAGNOSTICO_CIE10_FALTANTE    | 422    | cierre sin al menos un diagnóstico CIE-10 asignable; el encuentro sigue en borrador (2026-12-14)                         |
| TURNO_NO_ATENDIBLE            | 422    | inicio de atención sobre turno cancelado o no disponible para atención (2026-12-14)                                      |
| CONSENTIMIENTO_FOTOS_FALTANTE | 422    | adjunto con imagen sin consentimiento vigente que autorice fotos                                                         |
| CONSENTIMIENTO_YA_REVOCADO    | 409    | revocación repetida                                                                                                      |
| NO_ENCONTRADO                 | 404    | historia/paciente/encuentro inexistente o ajeno                                                                          |
| SIN_PERMISO                   | 403    | rol sin acceso                                                                                                           |
| NO_AUTENTICADO                | 401    | sin token válido                                                                                                         |

## 9. Seguridad y privacidad

### Marco legal

**Ley 26.529** (derechos del paciente, art. 2 y 12 a 19): confidencialidad (RLS por profesional tratante, 404 uniforme, administrador sin datos clínicos), integridad e inalterabilidad (append-only, trigger anti-borrado, cierre inmutable, corrección por anulación), autenticidad (autoría de servidor, firmas con fecha), titularidad (el paciente es titular de su historia: acceso propio pendiente de PA-4.7; copia al paciente PA-4.1), conservación (10 años mínimo, RN-4.8) y recuperabilidad (backups, PA-0.4).

**Ley 25.326** (protección de datos personales, arts. 2, 7, 8 y 9): los datos de salud son **datos sensibles**; se aplican minimización (búsqueda exacta, sin listado del directorio), finalidad (el dato clínico solo se usa para la atención), consentimiento informado registrado y revocable (`consentimientos`), y prohibición de cesión (ningún endpoint expone datos clínicos fuera del profesional tratante).

**Cifrado en reposo (notas):** la base se apoya en el cifrado de disco del proveedor gestionado y los adjuntos en el almacén transversal Cloudflare R2. El cifrado a nivel de columna para notas clínicas y el cifrado/control fino del almacén de adjuntos son decisiones pendientes (PA-4.2, PA-4.6): no se implementan sin diseño de custodia de claves. Ninguna clave ni secreto se versiona.

### Amenazas y mitigaciones

| Amenaza                                                      | Mitigación concreta                                                                      | Test                                             |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Acceso a datos de salud de otro profesional                  | RLS por profesional, roles y 404 uniforme                                                | `test/rls/historias.rls-spec.ts`                 |
| Acceso de roles institucionales                              | matriz No y RLS; administrador solo configuración                                        | `test/rls/historias.rls-spec.ts`                 |
| Escalamiento por rol combinado                               | `profesional_id` sale de legajo vinculado, no del rol                                    | `test/e2e/historia-authz.e2e-spec.ts`            |
| IDOR por ids de historia/encuentro/entrada                   | FK compuestas y RLS                                                                      | `test/e2e/historias.e2e-spec.ts`                 |
| Enumeración de pacientes por DNI                             | búsqueda exacta, solo profesional, función auditada                                      | `test/e2e/pacientes.e2e-spec.ts`                 |
| Alteración de asientos                                       | REVOKE UPDATE/DELETE, trigger anti-borrado, cierre inmutable                             | `test/rls/historia-append-only.spec.ts`          |
| Edición de un encuentro cerrado                              | 409 + trigger                                                                            | `test/e2e/encuentros.e2e-spec.ts`                |
| Adjuntos sin consentimiento                                  | FK a consentimiento + validación de vigencia y `autorizaFotos`                           | `test/e2e/adjuntos.e2e-spec.ts`                  |
| Datos clínicos en cache                                      | `no-store`                                                                               | test e2e de headers                              |
| Contenido clínico en logs/auditoría                          | logging prohibido y auditoría sin valores                                                | `test/unit/auditoria.spec.ts`                    |
| Exposición en branches/backups                               | previews sin datos reales, dumps cifrados                                                | revisión operativa                               |
| Acceso del paciente al código interno de afecciones          | anexo C nunca expone marcas al rol paciente                                              | `test/rls/afecciones-internas.rls-spec.ts`       |
| Lectura de agenda revela existencia de atención clínica      | la FK vive en `encuentros.turno_id`; `turnos` no expone `encuentroId` (RN-4.23/RN-4.25)  | `test/e2e/agenda-sin-datos-clinicos.e2e-spec.ts` |
| Duplicación de historia/encuentro por doble clic o reintento | unicidad por historia y por `turno_id`; reintento devuelve la atención existente         | `test/e2e/atencion-turnos.e2e-spec.ts`           |
| Clasificación de diabetes en auditoría o logs                | la lectura/escritura audita ids y nombres de campos, nunca el valor ni el estado clínico | `test/unit/auditoria.spec.ts`                    |

### Auditoría sin datos clínicos

Siguiendo el anexo de auditoría: toda lectura (`historia.consultar`, `encuentro.consultar`) y escritura (`historia.crear`, `encuentro.crear`, `turno.iniciar_atencion` — 2026-12-14, `encuentro.cerrar`, `evolucion.crear`, `consentimiento.registrar`, `consentimiento.revocar`, `adjunto.registrar`, búsqueda y alta de paciente) genera fila con actor, tenant, ip, user_agent, método, ruta plantilla, resultado y status. El `detalle` solo lleva ids y nombres de campos: **nunca** nota, motivo, zona, diagnóstico, clasificación de diabetes, observaciones ni documento del paciente. Las denegaciones 401/403 también se registran.

## 10. Requisitos no funcionales

| Requisito           | Objetivo propuesto                          |
| ------------------- | ------------------------------------------- |
| Abrir historia      | p95 ≤ 300 ms con 50 entradas                |
| Abrir encuentro     | p95 ≤ 400 ms con respuestas                 |
| Escritura           | p95 ≤ 500 ms                                |
| Cierre de encuentro | p95 ≤ 1.500 ms (transacción con proyección) |
| Disponibilidad      | 99,5 % mensual propuesta                    |
| Auditoría           | 100 % de accesos y escrituras               |
| RPO                 | según ventana de Neon, PA-0.4               |
| RTO                 | ≤ 4 horas propuesto                         |

## 11. Estrategia de tests

- Unit: validación de zona/nota/enums/rangos (dolor 0–10, peso, estatura, fechas), regla de corrección en misma historia, transición borrador→cerrado sin re-apertura.
- Integración/RLS: profesional B no ve datos de A; UPDATE/DELETE rechazados en tablas clínicas; corrección cruzada rechazada por FK; `administrador_institucion` sin lectura clínica; revocación solo por la función autorizada; adjunto sin consentimiento de fotos rechazado.
- E2E: cada HU-4.x.
- Contrato: operations y schemas.
- Seguridad: 404 uniforme para ajena/inexistente, secretaría 403, `no-store`, auditoría en lecturas sin contenido clínico.
- Cierre transaccional: mock que falla en la materialización de `nucleo_destino` deja el encuentro en `borrador` y sin filas del núcleo.
- Cierre sin diagnóstico (2026-12-14): un encuentro válido para la plantilla pero sin `hc_diagnosticos` recibe `422 DIAGNOSTICO_CIE10_FALTANTE`, queda en `borrador` y no persiste proyecciones; con `L60.0` asignable cierra y materializa la fila. Si el campo CIE-10 era obligatorio y falta en el documento, el error de esquema es `RESPUESTAS_INCOMPLETAS` y la invariante de dominio no se alcanza.
- Atención desde agenda (2026-12-14): primer turno reutiliza el paciente ya creado por la reserva, crea la historia solo si corresponde y crea el encuentro en una transacción; el mismo `Idempotency-Key` devuelve la respuesta almacenada y otra clave sobre el mismo turno devuelve 200 sin duplicar; dos inicios concurrentes sobre la misma historia no producen dos `evaluacion_inicial`; un turno cancelado después de creado el encuentro permite recuperar esa atención, pero cancelado antes da `422 TURNO_NO_ATENDIBLE`; turno ajeno da 404; una `plantillaVersionId` explícita, publicada y del mismo tenant se acepta aunque el texto libre de especialidad no coincida; la respuesta de agenda no contiene `encuentroId` ni datos clínicos.
- Diabetes (2026-12-14): la materialización de `clasificacion_diabetes` crea exactamente una fila de `hc_antecedentes` del conjunto controlado con `ambito personal`; un valor fuera del conjunto se rechaza; los cuatro códigos reservados no pueden reutilizarse por catálogos de tenant ni por otro campo con destino a `hc_antecedentes`; la clasificación vigente cambia solo por una fila posterior no anulada; cerrar un encuentro sin esa respuesta no borra ni cambia la vigente; la auditoría no contiene el valor.
- Mapa 3D (2026-12-14): la lectura de marcas devuelve diagnósticos/afecciones con zona y código, omite notas, representa `zonaCodigo: null` sin inventar ubicación y nunca mezcla marcas internas en la capa CIE-10.
- Propiedades si PA-0.7: para secuencias generadas de altas, cierres y correcciones, la cantidad de entradas solo crece y ninguna entrada existente cambia.

## 12. Dependencias

- Etapa 0 (plataforma, auditoría, borrado lógico, usuarios y permisos), etapa 1 para legajo vinculado al usuario y etapa 2 por la tabla `pacientes`, la tabla `turnos` y la marca de primera visita copiada en `turnos.es_primera_visita` según la [sección 16 de la spec de etapa 2](etapa-2-agenda-de-turnos.md#16-actualización-2026-12-14--reunión-del-1312-con-el-colegio) y ADR 0026 (integración 2026-12-14). En etapa 2 `turnos.paciente_id` es obligatorio y `app.reservar_turno` crea o reutiliza el paciente mínimo por documento; por eso la atención clínica nunca crea otro paciente para ese turno.
- Anexo A (catálogos de zonas y CIE-10, marcas para el modelo 3D), anexo B (plantillas, `hc_respuestas`, validación de esquema, exportación), anexo C (marcas enlazadas a historia/encuentro).
- Frontend `/profesional/mis-pacientes` y `/panel/historia-clinica`, que no debe abrir historias ajenas.

## 13. Riesgos y mitigaciones

| Riesgo                                                                    | Mitigación                                                                                                                                          |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contenido clínico indeleble por error                                     | corrección por nueva entrada/anulación y capacitación                                                                                               |
| Necesidad legal de exportar historia                                      | PA-4.1 antes de operación real                                                                                                                      |
| Clave de cifrado mal custodiada si se agrega                              | PA-4.2; no implementar sin diseño                                                                                                                   |
| Historia compartida cambia modelo                                         | PA-4.5 y pregunta existente                                                                                                                         |
| Acceso tras baja de habilitación ambiguo                                  | estado actual documentado y tarea bloqueada por PA-4.3                                                                                              |
| Cierre parcial con proyección inconsistente                               | transacción única con rollback completo (RN-4.12)                                                                                                   |
| Revocación de fotos con adjuntos ya cargados                              | no se admiten adjuntos nuevos; el destino de los existentes es PA-4.10                                                                              |
| Reglas clínicas de adjuntos sin cerrar                                    | PA-4.6 bloquea fotos reales hasta definir consentimiento, cifrado fino y retención; Cloudflare R2 ya es la infraestructura transversal              |
| Atención iniciada sobre el turno equivocado                               | validación de paciente/profesional y unicidad por turno; la corrección clínica sigue append-only (2026-12-14)                                       |
| Paciente no se presenta después de iniciar un borrador                    | la interfaz debe pedir confirmación antes de iniciar; la agenda no modela ausencia y esta spec no inventa baja automática del borrador (2026-12-14) |
| Contenido clínico inventado por automatización                            | la historia/encuentro se crean vacíos de respuestas y el motivo lo informa el profesional; nunca se copia el nombre del tipo de turno (2026-12-14)  |
| Plantilla publicada sin campo CIE-10 deja encuentros imposibles de cerrar | validación de definición al publicar en el anexo B y error explícito `DIAGNOSTICO_CIE10_FALTANTE` (2026-12-14)                                      |
| Falsa sensación de alerta clínica automática por diabetes                 | la interfaz solo destaca el estado relevado; protocolos y conductas quedan para validación profesional (PA-4.11/PA-4.12)                            |
| Diagnóstico obligatorio sin zona exacta no representable en el pie        | el contrato del mapa admite `zonaCodigo: null` y lo muestra como no ubicado, sin inferencias (2026-12-14)                                           |
| Confusión entre CIE-10 y código interno en el mapa                        | capas separadas, sin equivalencia automática; el interno nunca reemplaza al CIE-10 ni se expone al paciente                                         |
| Doble representación de diabetes estructurada y marca interna 13          | no hay sincronización automática; la clasificación es la fuente canónica y la convivencia visual se valida con expertos (PA-4.12)                   |

## 14. Preguntas abiertas

Dentro de esta spec (no se inventan decisiones clínicas):

- PA-4.1: copia/exportación de historia al paciente dentro de 48 h ([preguntas abiertas](../preguntas-abiertas.md#legal-y-datos-personales)).
- PA-4.2: cifrado a nivel de columna y custodia de clave.
- PA-4.3: acceso si el profesional queda `no_habilitado`.
- PA-4.4: foto del paciente y momento de carga.
- PA-4.5: unicidad de historia y establecimiento.
- PA-4.6: reglas clínicas de adjuntos y firmas en imagen (cifrado fino, retención, ciclo de borrado/anonimización y relación con la revocación de fotografías). Cloudflare R2 ya está elegido como almacén transversal; no se reabre el proveedor.
- PA-4.7: acceso del paciente a su propia historia (titularidad, Ley 26.529): alcance, canal y qué partes se muestran. **Nunca** incluye el código interno de afecciones del anexo C. Hoy: denegado.
- PA-4.8: menores y pacientes con tutor: qué firma exige cada caso y catálogo de vínculos de `pacientes_responsables` (consultar a la profesional de referencia y al Colegio).
- PA-4.9: si un encuentro cerrado admite evoluciones posteriores o cada evolución exige un encuentro nuevo de tipo `control`.
- PA-4.10: destino de los adjuntos existentes cuando se revoca la autorización de fotografías.
- PA-4.11 (2026-12-14): cómo se registra la clasificación de diabetes en la práctica clínica: si la pregunta de plantilla propuesta es obligatoria en la evaluación inicial, si se actualiza en controles, si debe existir además un control fijo fuera de la plantilla y quién puede corregirla. La mecánica técnica ya propuesta es RN-4.19/RN-4.20: almacenamiento canónico en `hc_antecedentes` y materialización por `nucleo_destino`.
- PA-4.13 (2026-12-23): reconciliar el `GET /v1/pacientes` de agenda ya implementado con la búsqueda exacta proyectada para historia clínica, sin romper el contrato productivo ni resolverlo silenciosamente en código.
- PA-4.12 (2026-12-14): reunión planificada con podólogos matriculados expertos para validar descripciones de afecciones, su correspondencia de zonas, la forma de mostrarlas en el simulador 3D y la convivencia o reemplazo visual de la marca interna 13 frente a la clasificación estructurada de diabetes. No se redactan descripciones clínicas hasta esa validación. **No confundir con PA-4A.12**: esa pregunta del anexo A trata únicamente si el tobillo necesita una zona propia (`PIE-TOBILLO`) o sigue dentro de `PIE-RETROPIE-DORSAL`.
- Existentes: [catálogo de zonas, historia compartida y Geblix](../preguntas-abiertas.md#historia-clínica).

## 15. Desglose de tareas

| Tarea  | Trabajo                                                                                                | Terminado cuando                                                              |
| ------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| T-4.1  | Migración append-only y corrección                                                                     | UPDATE/DELETE fallan por privilegio y FK de corrección aplica                 |
| T-4.2  | Pacientes: búsqueda, alta y edición (+ ampliación de campos)                                           | HU-4.1 y HU-4.2 pasan                                                         |
| T-4.3  | Historias: alta y listado con `numeroHistoria`                                                         | HU-4.3 y HU-4.4 pasan                                                         |
| T-4.4  | Entradas de evolución con fichas atómicas                                                              | HU-4.5 pasa                                                                   |
| T-4.5  | Detalle de historia y auditoría de lectura                                                             | HU-4.6 y HU-4.9 pasan                                                         |
| T-4.6  | Correcciones                                                                                           | HU-4.8 pasa                                                                   |
| T-4.7  | Contrato YAML                                                                                          | `openapi:diff` sin diferencias implementadas                                  |
| T-4.8  | Restricción por no habilitado                                                                          | Bloqueada por PA-4.3                                                          |
| T-4.9  | Exportación/copia al paciente                                                                          | Bloqueada por PA-4.1                                                          |
| T-4.10 | Cifrado de columna                                                                                     | Bloqueada por PA-4.2                                                          |
| T-4.11 | Foto del paciente                                                                                      | Bloqueada por PA-4.4                                                          |
| T-4.12 | Migración del núcleo: encuentros, hc\_\*, consentimientos, firmas, adjuntos, trigger anti-borrado, RLS | Migración aplica en Postgres 16/18 local y políticas verificadas en tests RLS |
| T-4.13 | Contactos de emergencia y responsables                                                                 | CRUD básico dentro de `PATCH /v1/pacientes` con tests                         |
| T-4.14 | Encuentros: abrir, consultar y cerrar con proyección `nucleo_destino`                                  | HU-4.10, HU-4.11 pasan (coordinado con anexo B)                               |
| T-4.15 | Evoluciones vinculadas a encuentro                                                                     | HU-4.12 pasa                                                                  |
| T-4.16 | Consentimientos: registro con firma y revocación                                                       | HU-4.13, HU-4.14 y HU-4.15 pasan                                              |
| T-4.17 | Adjuntos clínicos con validación de autorización de fotos                                              | HU-4.16 pasa; bloqueada por PA-4.6 para reglas clínicas de retención/cifrado  |
| T-4.18 | Acceso del paciente a su historia                                                                      | Bloqueada por PA-4.7                                                          |
| T-4.19 | Integración turno–encuentro: `turno_id`, unicidad, validaciones y `POST /v1/turnos/{turnoId}/atencion` | HU-4.18 y HU-4.19 pasan; agenda sin `encuentroId` verificado                  |
| T-4.20 | Clasificación de diabetes: dominio reservado, conjunto controlado, materialización y lectura derivada  | HU-4.20 pasa; bloqueada la obligatoriedad por PA-4.11                         |
| T-4.21 | Cierre con diagnóstico CIE-10 obligatorio y precedencia de errores de esquema/dominio                  | HU-4.21 pasa; rollback completo verificado                                    |
| T-4.22 | Lectura de marcas CIE-10 para el modelo 3D                                                             | HU-4.22 pasa, coordinado con anexo A                                          |
| T-4.23 | Incorporación de descripciones validadas por expertos                                                  | Bloqueada por PA-4.12                                                         |

## Notas de interoperabilidad FHIR

Notas orientativas, sin implementar: no hay exportación FHIR en esta etapa; el mapeo guía el diseño y el `fhir_path` opcional de los campos de plantilla (anexo B).

| Núcleo                               | Recurso FHIR orientativo                    | Comentario                                                                                                      |
| ------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `pacientes`                          | `Patient`                                   | identificador = documento                                                                                       |
| `encuentros`                         | `Encounter`                                 | `tipo` de visita, `cerrado` = `finished`                                                                        |
| `hc_diagnosticos`, `hc_antecedentes` | `Condition` (CIE-10), `FamilyMemberHistory` | antecedente familiar = historia familiar; la clasificación de diabetes no se mapea como `Condition` por sí sola |
| examen y respuestas de plantilla     | `Observation`                               | con componente de lateralidad y zona                                                                            |
| `hc_alergias`                        | `AllergyIntolerance`                        | sustancia y reacción                                                                                            |
| `hc_medicaciones`                    | `MedicationStatement`                       | medicación habitual                                                                                             |
| `hc_procedimientos`                  | `Procedure`                                 | procedimientos del catálogo                                                                                     |
| `consentimientos`                    | `Consent`                                   | incluye autorización de fotos y revocación                                                                      |
| `adjuntos_clinicos`                  | `DocumentReference` / `Media`               | referencia al almacén transversal; reglas clínicas en PA-4.6                                                    |
| `firmas`, profesional                | `Practitioner`                              | datos del perfil del profesional, nunca impresos fijos                                                          |

## Diagramas

### ER del núcleo relacional

```mermaid
erDiagram
    tenants ||--o{ pacientes : tiene
    pacientes ||--o{ pacientes_contactos_emergencia : "contactos"
    pacientes ||--o{ pacientes_responsables : "responsables"
    pacientes ||--o{ historias_clinicas : "historias"
    profesionales ||--o{ historias_clinicas : "atiende"
    historias_clinicas ||--o{ encuentros : "encuentros"
    turnos |o--o| encuentros : "origina (opcional, 2026-12-14)"
    encuentros ||--o{ entradas_historia : "evoluciones"
    historias_clinicas ||--o{ entradas_historia : "evoluciones sueltas"
    entradas_historia ||--o{ entradas_historia : "corrige"
    entradas_historia ||--o{ fichas_graficas : "fichas"
    historias_clinicas ||--o{ hc_antecedentes : "antecedentes"
    historias_clinicas ||--o{ hc_alergias : "alergias"
    historias_clinicas ||--o{ hc_medicaciones : "medicacion"
    encuentros ||--o{ hc_diagnosticos : "diagnosticos cie10"
    encuentros ||--o{ hc_procedimientos : "procedimientos"
    encuentros ||--o{ hc_derivaciones : "derivaciones"
    pacientes ||--o{ consentimientos : "consentimientos"
    pacientes_responsables ||--o{ consentimientos : "firma responsable"
    consentimientos ||--o{ firmas : "firmas"
    encuentros ||--o{ firmas : "firma profesional"
    consentimientos ||--o{ adjuntos_clinicos : "ampara fotos"
    historias_clinicas ||--o{ adjuntos_clinicos : "adjuntos"
    historias_clinicas ||--o{ marcas_afeccion_interna : "marcas (anexo C)"
```

(`hc_respuestas`, `plantillas_hc` y demás tablas de configuración: ver ER del anexo B. `marcas_afeccion_interna`: anexo C. Catálogos `catalogo_zonas`/`catalogo_codigos`: anexo A.)

### Estados del encuentro y del consentimiento

```mermaid
stateDiagram-v2
    direction LR
    state Encuentro {
        [*] --> borrador: POST encuentros
        borrador --> cerrado: POST cerrar (valida esquema + firma,\nmaterializa nucleo_destino, transacción única)
        cerrado --> [*]: inmutable para siempre
    }
    state Consentimiento {
        [*] --> vigente: POST consentimientos (con firma)
        vigente --> revocado: POST revocar (motivo obligatorio)
        revocado --> [*]: se conserva, no se edita ni borra
    }
```

### Secuencia del flujo de atención

```mermaid
sequenceDiagram
    actor P as Profesional
    participant API
    participant DB as Base (RLS, app_user)
    participant AUD as Auditoría

    alt Atención originada en agenda (2026-12-14)
        P->>API: POST /v1/turnos/{turnoId}/atencion (Idempotency-Key) {motivo}
        API->>DB: valida turno propio#59; si no hay encuentro, verifica atendible
        API->>DB: obtiene/crea historia y resuelve plantilla única o explícita
        API->>DB: insert encuentro borrador con turno_id (o reutiliza existente)
        API->>AUD: turno.iniciar_atencion (sin datos clínicos)
        API-->>P: 201/200 AtencionTurno
    else Atención manual sin turno
        P->>API: GET /v1/pacientes?documento...
        API->>DB: app.buscar_paciente_por_documento()
        DB-->>API: 0 o 1 paciente
        API->>AUD: búsqueda auditada (sin datos)
        API-->>P: 200 Pagina
        P->>API: POST /v1/historias-clinicas {pacienteId}
        API->>DB: insert historia + numero_historia
        API-->>P: 201 HistoriaResumen
        P->>API: POST .../encuentros {tipo, motivo, plantillaVersionId}
        API->>DB: insert encuentro (borrador, turno_id NULL)
        API-->>P: 201 Encuentro
    end

    loop Guardado parcial (anexo B)
        P->>API: PUT /v1/encuentros/{id}/respuestas
        API->>DB: upsert hc_respuestas validado por esquema
    end

    P->>API: firma profesional + POST /v1/encuentros/{id}/cerrar
    API->>DB: transacción: valida esquema required + firma,
    API->>DB: materializa nucleo_destino en hc_diagnosticos/hc_procedimientos/...
    API->>DB: exige al menos un diagnóstico CIE-10 asignable (2026-12-14)
    API->>DB: update estado=cerrado, cerrado_en=now()
    API->>AUD: encuentro.cerrar (sin datos clínicos)
    API-->>P: 200 Encuentro cerrado e inmutable

    P->>API: POST /v1/pacientes/{id}/consentimientos (con firma)
    API->>DB: insert consentimiento vigente + firma
    API-->>P: 201 Consentimiento
```
