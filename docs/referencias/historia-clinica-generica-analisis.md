# Análisis de la plantilla «Historia clínica podológica» y propuesta de historia clínica genérica y configurable

Estado: análisis, sin implementar. Fecha: 2026-12-09.
Referencia: `docs/referencias/historia-clinica-podologica.pdf` y su transcripción `docs/referencias/historia-clinica-podologica.md` (plantilla en blanco de 7 páginas, autora: la profesional de referencia del Colegio; nombre minimizado por privacidad).
Alcance: etapa 4 (historia clínica), con el anexo A del mapa 3D y afecciones CIE-10.

## Resumen

La plantilla de referencia es una buena base clínica, pero está pensada como formulario en papel de un solo profesional y una sola institución. Se propone convertirla en una **historia clínica genérica**: un **núcleo fijo** común a todas las instituciones (identidad del paciente, visita, motivo, antecedentes, alergias y medicación, examen, diagnóstico codificado CIE-10, plan, evolución, consentimiento, adjuntos, firma y auditoría) más **módulos configurables por institución** mediante **plantillas versionadas** (secciones, campos, tipos, opciones y obligatoriedad definidos como metadatos). El Colegio de Podólogos de Jujuy pasa a ser la **primera instancia configurada** de ese diseño, no un formulario fijo en el código. El PDF original se conserva como referencia.

---

## (a) Estructura actual de la plantilla

| Pág. | Sección                                                                               | Contenido                                                                                                                                                                                                                                                                                                                                                                                          | Tipo de campo                                                                     |
| ---- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1    | Evaluación inicial                                                                    | Fecha, N.º de historia, apellido y nombre, DNI, fecha de nacimiento, edad, domicilio, teléfono, peso, estatura, ocupación                                                                                                                                                                                                                                                                          | Texto, fecha, número                                                              |
| 1    | Emergencia                                                                            | Nombre, teléfono, vínculo                                                                                                                                                                                                                                                                                                                                                                          | Texto                                                                             |
| 1    | Motivo de consulta                                                                    | Motivo, tiempo de evolución, síntomas principales                                                                                                                                                                                                                                                                                                                                                  | Texto libre                                                                       |
| 1    | Antecedentes heredofamiliares                                                         | 12 casillas (diabetes mellitus, HTA, cardiopatías, alteraciones circulatorias, enfermedad renal, tiroidea, cáncer, dermatológicas, hallux valgus, úlceras o amputaciones, otros, niega) + familiar y observaciones                                                                                                                                                                                 | Catálogo de casillas + texto                                                      |
| 1    | Antecedentes personales patológicos                                                   | 18 casillas (diabetes, HTA, cardiopatía, circulatoria, renal, tiroidea, cáncer, dermatológica, respiratoria, hepatitis, VIH, tuberculosis, anticoagulante, quimioterapia, alergias, cirugías previas, prótesis, otros)                                                                                                                                                                             | Catálogo de casillas                                                              |
| 1    | Medicación habitual, alergias conocidas, antecedentes de heridas/úlceras/amputaciones | Texto libre                                                                                                                                                                                                                                                                                                                                                                                        | Texto libre                                                                       |
| 1    | Características generales de los pies                                                 | Tipo según longitud digital (egipcio/romano/griego), arco plantar (normal/plano/cavo), retropié (neutro/valgo/varo), alteraciones digitales                                                                                                                                                                                                                                                        | Opción única por pie + texto; **columnas duplicadas pie izquierdo / pie derecho** |
| 2    | Registro escrito de lesiones y alteraciones                                           | Zonas: cara plantar, cara dorsal, talón y bordes, dedos y espacios interdigitales, uñas, otras observaciones                                                                                                                                                                                                                                                                                       | Texto libre por zona y por pie                                                    |
| 2    | Exploración cutánea vascular y neurológica                                            | Coloración, temperatura, pulso pedio, pulso tibial posterior, llenado capilar, edema, sensibilidad superficial, monofilamento, dolor (localización e intensidad /10), piel                                                                                                                                                                                                                         | Opción única, texto y escala, **por pie**                                         |
| 2    | Evaluación ungueal                                                                    | Matriz pie (izq./der.) × dedo (1 Hallux a 5)                                                                                                                                                                                                                                                                                                                                                       | Texto por celda                                                                   |
| 2    | Localización detallada de lesiones                                                    | Lesión o alteración, pie, cara o región, localización exacta, características (5 filas)                                                                                                                                                                                                                                                                                                            | Tabla repetible de texto                                                          |
| 3    | Tratamiento inicial                                                                   | 18 procedimientos con casilla por pie (antisepsia inicial, onicotomía, limpieza de surcos, fresado ungueal, deslaminación de hiperqueratosis, enucleación de heloma, tratamiento conservador de onicocriptosis, ortonixia, curación; descarga o protección, órtesis, hidratación, antisepsia final, educación y recomendaciones, derivación, fotografía clínica autorizada, otro, próximo control) | Casillas por pie                                                                  |
| 3    | Descripción, impresión podológica y conducta, indicaciones domiciliarias              | Texto libre                                                                                                                                                                                                                                                                                                                                                                                        | Texto libre                                                                       |
| 3    | Derivación                                                                            | No requiere / Dermatología / Diabetología / Cirugía vascular / Traumatología / Clínica médica / Otra + motivo + próximo control                                                                                                                                                                                                                                                                    | Casillas + texto + fecha                                                          |
| 3    | Constancia de atención                                                                | Declaración + firma y aclaración del paciente + firma y sello profesional + fecha                                                                                                                                                                                                                                                                                                                  | Firma en papel                                                                    |
| 4–5  | Seguimiento                                                                           | 14 bloques idénticos «Consulta Fecha», evolución, dolor (localización, /10), hallazgos PI, hallazgos PD, tratamiento, indicaciones, derivación, próximo control, observaciones                                                                                                                                                                                                                     | Fecha + texto, por pie                                                            |
| 6    | En blanco                                                                             | Solo pie de página                                                                                                                                                                                                                                                                                                                                                                                 | —                                                                                 |
| 7    | Consentimiento informado                                                              | Profesional y matrícula (impresos), paciente y DNI, fecha, tutor/responsable y vínculo, procedimiento autorizado (9 opciones), información recibida (texto legal), autorización de fotografías (autorizo/no autorizo), aceptación, firmas y aclaraciones, observaciones adicionales                                                                                                                | Casillas + texto legal + firmas en papel                                          |

**Patrones observados**

1. **Patrón bilateral repetido:** casi todas las tablas clínicas tienen dos columnas fijas «Pie izquierdo» y «Pie derecho».
2. **Catálogos de casillas:** antecedentes, procedimientos, derivación, tipos de pie.
3. **Texto libre abundante** donde podría haber opciones codificadas (lesiones, coloración, piel, hallazgos).
4. **Núcleo común de historia clínica** (identidad, motivo, antecedentes, medicación, alergias, examen, tratamiento, evolución) mezclado con **elementos propios de podología** (tipo de pie, arco, retropié, uñas por dedo) y con **elementos administrativos** (consentimiento, constancia).

---

## (b) Problemas detectados

1. **Mezcla de responsabilidades.** En la misma hoja conviven datos de identidad del paciente, datos clínicos, procedimientos y consentimiento legal. Dificulta permisos distintos, auditoría y reutilización.
2. **Antecedentes duplicados.** Las listas heredofamiliar y personal repiten casi los mismos ítems (diabetes, HTA, cardiopatías, circulatorias, renal, tiroidea, cáncer, dermatológicas). Conviene un **catálogo único de condiciones** con un atributo «ámbito» (familiar / personal).
3. **Texto libre que debería estar codificado.** Lesiones, hallazgos, coloración y piel son texto libre: no permiten búsqueda, estadísticas ni relación con los códigos CIE-10 del anexo A. El diagnóstico no aparece como campo propio.
4. **Sin versionado.** La plantilla no tiene número de versión. Si cambia, no se sabe qué versión se usó en cada historia.
5. **Sin separación por visita entre evaluación inicial y evoluciones.** La evaluación inicial y los bloques de seguimiento están en páginas distintas pero no hay un concepto explícito de «visita/encuentro»; los bloques de seguimiento son una grilla fija de 14 consultas en papel.
6. **Firmas y consentimiento en papel.** No hay forma de registrar firma electrónica, fecha y hora, versión del texto aceptado ni revocación del consentimiento.
7. **Columnas duplicadas por pie.** Obligan a repetir definiciones de campo y complican agregar otra lateralidad o región (mano).
8. **Zonas de exploración no vinculadas al mapa.** Las zonas de la página 2 (cara plantar, cara dorsal, talón y bordes, dedos y espacios interdigitales, uñas) no están relacionadas con los códigos de zona del mapa 3D (`PIE-…`).
9. **Datos del profesional impresos** (nombre y matrícula en el consentimiento y la constancia): son de una sola persona; deben salir del perfil del profesional que atiende.
10. **Obligatoriedad no indicada.** No se sabe qué campos son obligatorios.
11. **Sin trazabilidad de cambios.** No hay registro de quién modificó qué ni de correcciones posteriores (la etapa 4 pide inalterabilidad/append-only).
12. **Página 6 en blanco** sin uso declarado.

---

## (c) Diseño mejorado: historia clínica genérica y configurable

### c.1 Núcleo fijo (lo conserva toda institución)

| Bloque del núcleo     | Qué contiene                                                                                   | Notas                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Paciente (identidad)  | Documento, nombre, fecha de nacimiento, contacto, contacto de emergencia, ocupación            | Ya existe `pacientes` (etapa 4). Datos personales protegidos.    |
| Encuentro / visita    | Fecha y hora, profesional, tipo (evaluación inicial / control / urgencia), motivo              | Unidad de registro; separa evaluación inicial de evoluciones.    |
| Motivo de consulta    | Motivo, tiempo de evolución, síntomas                                                          |                                                                  |
| Antecedentes          | Condiciones de un catálogo, con ámbito familiar/personal, familiar, observaciones              | Catálogo único.                                                  |
| Alergias y medicación | Alergias (sustancia, reacción), medicación habitual                                            | Estructurado, con texto libre opcional.                          |
| Examen físico         | Hallazgos por región y zona, lateralidad                                                       | Incluye exploración podológica, vascular y neurológica, ungueal. |
| Diagnóstico           | Códigos **CIE-10** (catálogo versionado del anexo A)                                           | Codificado.                                                      |
| Plan / tratamiento    | Procedimientos realizados, indicaciones, derivación, próximo control                           | Procedimientos de un catálogo.                                   |
| Evolución             | Nota de evolución por visita, dolor, hallazgos por lado                                        | Append-only.                                                     |
| Consentimiento        | Plantilla de consentimiento, versión, procedimiento, autorización de fotos, firmas, revocación |                                                                  |
| Adjuntos / fotos      | Fotografías clínicas y documentos, sujetos a autorización                                      | Almacén de archivos pendiente en las specs.                      |
| Firma profesional     | Firma y sello del profesional que atiende                                                      | Sale del perfil del profesional.                                 |
| Auditoría             | Quién accedió o modificó, cuándo                                                               | Sin datos clínicos en el detalle.                                |

### c.2 Módulos configurables por institución: plantillas versionadas

- **Plantilla de historia clínica** (`plantillas_hc`): pertenece a una institución (`tenant_id`) o es una plantilla base de plataforma (sin tenant) que cada institución puede copiar y adaptar. Tiene código, nombre, especialidad (p. ej. podología) y estado (borrador/publicada/retirada).
- **Versión de plantilla** (`plantilla_hc_versiones`): número de versión inmutable una vez publicada, fecha de publicación, autor. Un cambio genera una versión nueva; las historias ya registradas conservan la versión con la que se crearon.
- **Secciones** (`plantilla_hc_secciones`): orden, título, bloque del núcleo al que pertenecen, visibilidad condicional.
- **Campos** (`plantilla_hc_campos`): código estable, etiqueta, **tipo**, opciones, obligatoriedad, validaciones, lateralidad, zona anatómica, mapeo de interoperabilidad.
- **Tipos de campo**: texto corto, texto largo, número (con unidad), fecha, fecha y hora, booleano, opción única, opción múltiple (casillas), escala (p. ej. dolor 0–10), **bilateral** (izq./der.), **zona corporal** (código del mapa 3D), tabla repetible, firma, adjunto, código CIE-10.
- **Respuestas** (`hc_respuestas`): una fila por encuentro y versión de plantilla, con las respuestas en **JSONB** validadas contra el esquema de esa versión (JSON Schema generado desde la definición de campos). Los datos del núcleo que se consultan o reportan (diagnósticos CIE-10, alergias, consentimientos) se guardan además en **tablas propias del núcleo** para poder filtrarlos con SQL y RLS.
- **Alternativa** solo-JSONB vs. híbrida: se recomienda **híbrida** (núcleo relacional + respuestas JSONB por plantilla).

### c.3 Catálogos compartidos con ajustes por institución

- Catálogos de plataforma: condiciones de antecedentes, alteraciones, procedimientos, opciones de evaluación (tipo de pie, arco, retropié, pulsos, edema…), derivaciones, zonas anatómicas (anexo A), CIE-10.
- Cada institución puede **ocultar, renombrar, reordenar o agregar** ítems mediante una tabla de ajustes por tenant (`catalogo_ajustes_tenant`), sin modificar el catálogo base.
- Un ítem usado en una historia registrada no se borra: se desactiva (la versión de plantilla conserva la etiqueta usada).

### c.4 Lateralidad como tipo de campo reutilizable

- Tipo **`bilateral`**: un solo campo con dos valores `{ izquierdo, derecho }` (y opcionalmente `no_aplica`), en lugar de dos columnas. La interfaz lo muestra lado a lado.
- Extensible a otras regiones (mano) o a «sin lateralidad».

### c.5 Campos de zona corporal vinculados al mapa 3D

- Tipo **`zona_corporal`**: referencia a `catalogo_zonas.codigo` del anexo A (p. ej. `PIE-TALON`, `PIE-UNA-1`, `PIE-ESPACIO-1`), con lateralidad.
- Las zonas de la plantilla (cara plantar, cara dorsal, talón y bordes, dedos y espacios interdigitales, uñas) se mapean a uno o varios códigos del catálogo. La correspondencia exacta se confirma con la podóloga.

### c.6 Consentimientos por institución y por procedimiento

- **Plantillas de consentimiento** (`consentimiento_plantillas`) por institución y por procedimiento, versionadas, con texto legal, opciones de procedimiento y cláusula de fotografías.
- **Consentimientos firmados** (`consentimientos`): paciente, profesional, versión de plantilla, procedimientos autorizados, autorización de fotos (autoriza/no autoriza), tutor/responsable y vínculo, firmas (imagen o trazo), fecha y hora, estado (vigente/revocado), motivo de revocación.

### c.7 Versionado de plantillas

- Cada registro clínico guarda `plantilla_version_id`.
- Versiones publicadas son inmutables. Cambios compatibles (agregar campo opcional) pueden permitirse; cambios incompatibles (quitar o cambiar tipo) generan versión nueva.
- La exportación a PDF usa la versión de la plantilla con la que se registró.

### c.8 Política de obligatoriedad por tenant

- Cada campo tiene obligatoriedad base (de la plantilla) y la institución puede **endurecerla** (hacer obligatorio un campo opcional) pero no relajar un campo obligatorio del núcleo legal (p. ej. identidad mínima), salvo decisión expresa.

### c.9 Exportación e impresión por plantilla

- **Diseño de impresión** (`plantilla_hc_layouts`) por versión de plantilla: orden de secciones, disposición lado a lado por pie, encabezado institucional, pies de página. El de Jujuy reproduce la plantilla de referencia (7 páginas; la página 6 queda como pregunta abierta).

### c.10 Interoperabilidad (notas, sin implementar)

| Núcleo                     | Recurso FHIR orientativo                    | Comentario                           |
| -------------------------- | ------------------------------------------- | ------------------------------------ |
| Paciente                   | `Patient`                                   | identificador = documento            |
| Encuentro                  | `Encounter`                                 | tipo de visita                       |
| Antecedentes / diagnóstico | `Condition` (CIE-10), `FamilyMemberHistory` |                                      |
| Examen, observaciones      | `Observation`                               | con componente de lateralidad y zona |
| Alergias                   | `AllergyIntolerance`                        |                                      |
| Medicación                 | `MedicationStatement`                       |                                      |
| Procedimientos             | `Procedure`                                 |                                      |
| Consentimiento             | `Consent`                                   | incluye autorización de fotos        |
| Adjuntos                   | `DocumentReference` / `Media`               |                                      |
| Firma / profesional        | `Practitioner`                              |                                      |

Se guarda en cada campo un `fhir_path` opcional para exportar más adelante.

### c.11 Seguridad y normativa

- Datos de salud = datos sensibles: acceso solo del profesional tratante y roles autorizados; RLS por tenant y por rol; auditoría de lectura y escritura; cifrado en reposo (base y adjuntos); **Ley 26.529** (derechos del paciente, historia clínica) y **Ley 25.326** (datos personales).
- Entradas append-only: las correcciones se registran como nuevas entradas que referencian la anterior.

### c.12 Administración

- Pantallas para el administrador de la institución: listar plantillas, crear versión, editar secciones y campos, configurar catálogos y obligatoriedad, vista previa del formulario y del PDF, publicar versión.
- Renderizador dinámico de formularios en el frontend, guiado por la definición de la versión de plantilla.

---

## (d) Mapeo de la plantilla de referencia al diseño genérico

| Pág. | Campo de la plantilla                                                                                                                 | Bloque del núcleo                 | Tipo de campo genérico                                                            | Bilateral | Configurable / catálogo                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------- | --------- | -------------------------------------- |
| 1    | Fecha                                                                                                                                 | Encuentro                         | fecha                                                                             | —         | núcleo                                 |
| 1    | N.º de historia                                                                                                                       | Historia clínica                  | texto (generado)                                                                  | —         | núcleo                                 |
| 1    | Apellido y nombre                                                                                                                     | Paciente                          | texto                                                                             | —         | núcleo                                 |
| 1    | DNI                                                                                                                                   | Paciente                          | texto (tipo + número)                                                             | —         | núcleo                                 |
| 1    | Fecha de nacimiento / Edad                                                                                                            | Paciente                          | fecha / calculado                                                                 | —         | núcleo                                 |
| 1    | Domicilio, Teléfono                                                                                                                   | Paciente                          | texto                                                                             | —         | núcleo                                 |
| 1    | Peso, Estatura                                                                                                                        | Examen físico (antropometría)     | número con unidad                                                                 | —         | opcional por institución               |
| 1    | Ocupación                                                                                                                             | Paciente                          | texto                                                                             | —         | opcional                               |
| 1    | Emergencia: nombre, teléfono, vínculo                                                                                                 | Paciente (contacto de emergencia) | texto                                                                             | —         | núcleo                                 |
| 1    | Motivo de consulta                                                                                                                    | Motivo                            | texto largo                                                                       | —         | núcleo                                 |
| 1    | Tiempo de evolución, Síntomas principales                                                                                             | Motivo                            | texto                                                                             | —         | núcleo                                 |
| 1    | Antecedentes heredofamiliares (12 casillas)                                                                                           | Antecedentes                      | opción múltiple + familiar/observaciones                                          | —         | catálogo compartido, ámbito = familiar |
| 1    | Antecedentes personales patológicos (18 casillas)                                                                                     | Antecedentes                      | opción múltiple                                                                   | —         | mismo catálogo, ámbito = personal      |
| 1    | Medicación habitual                                                                                                                   | Alergias y medicación             | texto largo / lista                                                               | —         | núcleo                                 |
| 1    | Alergias conocidas                                                                                                                    | Alergias y medicación             | lista estructurada                                                                | —         | núcleo                                 |
| 1    | Antecedentes de heridas, úlceras o amputaciones                                                                                       | Antecedentes                      | texto / opción múltiple                                                           | —         | catálogo                               |
| 1    | Tipo según longitud digital                                                                                                           | Examen físico                     | opción única                                                                      | Sí        | catálogo de opciones                   |
| 1    | Arco plantar                                                                                                                          | Examen físico                     | opción única                                                                      | Sí        | catálogo                               |
| 1    | Retropié                                                                                                                              | Examen físico                     | opción única                                                                      | Sí        | catálogo                               |
| 1    | Alteraciones digitales                                                                                                                | Examen físico                     | texto                                                                             | Sí        | catálogo futuro                        |
| 2    | Zonas de exploración (plantar, dorsal, talón y bordes, dedos y espacios, uñas, otras)                                                 | Examen físico                     | zona corporal + texto                                                             | Sí        | códigos del mapa 3D                    |
| 2    | Coloración, Temperatura, Piel                                                                                                         | Exploración vascular/neuro        | texto / opción                                                                    | Sí        | catálogo futuro                        |
| 2    | Pulso pedio, Pulso tibial posterior                                                                                                   | Exploración vascular              | opción única (presente/disminuido/ausente)                                        | Sí        | catálogo                               |
| 2    | Llenado capilar                                                                                                                       | Exploración vascular              | opción única                                                                      | Sí        | catálogo                               |
| 2    | Edema                                                                                                                                 | Exploración vascular              | opción única (4 niveles)                                                          | Sí        | catálogo                               |
| 2    | Sensibilidad superficial                                                                                                              | Exploración neurológica           | opción única                                                                      | Sí        | catálogo                               |
| 2    | Monofilamento                                                                                                                         | Exploración neurológica           | opción única                                                                      | Sí        | catálogo                               |
| 2    | Dolor: localización e intensidad /10                                                                                                  | Examen físico                     | texto + escala 0–10                                                               | Sí        | núcleo                                 |
| 2    | Evaluación ungueal (pie × dedo 1–5)                                                                                                   | Examen físico                     | zona corporal por uña (`PIE-UNA-1`…`PIE-UNA-5`) + opción múltiple de alteraciones | Sí        | catálogo de referencias sugeridas      |
| 2    | Localización detallada de lesiones                                                                                                    | Examen físico / diagnóstico       | tabla repetible: lesión, pie, zona, localización, características                 | Sí        | CIE-10 opcional                        |
| 3    | Procedimientos realizados (18, por pie)                                                                                               | Plan / tratamiento                | opción múltiple                                                                   | Sí        | catálogo de procedimientos             |
| 3    | Descripción del procedimiento                                                                                                         | Plan / tratamiento                | texto largo                                                                       | —         |                                        |
| 3    | Impresión podológica y conducta                                                                                                       | Diagnóstico / plan                | texto largo + CIE-10                                                              | —         | núcleo                                 |
| 3    | Indicaciones domiciliarias                                                                                                            | Plan                              | texto largo                                                                       | —         |                                        |
| 3    | Derivación (7 opciones) + motivo                                                                                                      | Plan                              | opción múltiple + texto                                                           | —         | catálogo                               |
| 3    | Próximo control                                                                                                                       | Plan                              | fecha                                                                             | —         |                                        |
| 3    | Constancia de atención (firmas)                                                                                                       | Consentimiento / firma            | firma paciente + firma profesional                                                | —         | texto configurable                     |
| 4–5  | Seguimiento: consulta fecha, evolución, dolor, hallazgos PI/PD, tratamiento, indicaciones, derivación, próximo control, observaciones | Evolución (por encuentro)         | fecha, texto, escala, bilateral                                                   | Sí        | plantilla de evolución                 |
| 6    | Página en blanco                                                                                                                      | —                                 | —                                                                                 | —         | pregunta abierta                       |
| 7    | Profesional y matrícula                                                                                                               | Firma profesional                 | datos del perfil del profesional                                                  | —         | no impreso fijo                        |
| 7    | Paciente, DNI, fecha                                                                                                                  | Consentimiento                    | referencia a paciente + fecha                                                     | —         |                                        |
| 7    | Tutor o responsable, DNI, vínculo                                                                                                     | Consentimiento                    | texto                                                                             | —         |                                        |
| 7    | Procedimiento autorizado (9 opciones)                                                                                                 | Consentimiento                    | opción múltiple                                                                   | —         | catálogo de procedimientos             |
| 7    | Información recibida                                                                                                                  | Consentimiento                    | texto legal versionado                                                            | —         | por institución                        |
| 7    | Autorización de fotografías                                                                                                           | Consentimiento                    | opción única (autorizo/no autorizo)                                               | —         |                                        |
| 7    | Aceptación, firmas y aclaraciones                                                                                                     | Consentimiento                    | firma + texto                                                                     | —         |                                        |
| 7    | Observaciones adicionales                                                                                                             | Consentimiento                    | texto largo                                                                       | —         |                                        |

---

## (e) Preguntas abiertas

1. ¿Qué campos son obligatorios en la evaluación inicial y en cada evolución? (PA para la profesional de referencia)
2. ¿Plazo de conservación de la historia clínica y de los consentimientos?
3. ¿La autorización de fotografías clínicas es por historia, por visita o por foto? ¿Cuánto tiempo se guardan las fotos?
4. ¿El consentimiento se firma por procedimiento o por tratamiento completo? ¿En pantalla, en papel o ambos? ¿Qué validez se requiere para la firma electrónica?
5. ¿Quién puede ver la historia clínica además del profesional tratante (roles del Colegio)?
6. ¿La página 6 en blanco tiene un uso previsto (p. ej. diagrama de pies o fotos)?
7. ¿Cómo se tratan menores de edad o pacientes con tutor?
8. ¿Qué correspondencia exacta hay entre las zonas de la plantilla (cara plantar, dorsal, talón y bordes, dedos y espacios, uñas) y los códigos de zona del mapa 3D?
9. ¿Qué instituciones además del Colegio usarían la historia clínica genérica y qué especialidades (solo podología o también otras)?
10. ¿Los catálogos compartidos de antecedentes y procedimientos los administra la plataforma o cada institución?
11. ¿Se necesita interoperabilidad FHIR real o solo dejar el mapeo documentado?
12. ¿El diagnóstico CIE-10 es obligatorio en la impresión podológica?
13. ¿La historia clínica es por profesional o compartida entre profesionales de la misma institución? (comentario existente en `historias_clinicas`)
