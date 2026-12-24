# Etapa 8 — Simulador 3D ampliado: impacto en el resto del cuerpo

> **Planificada — no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

Estado al 2026-12-24: planificada, sin implementar. Fecha de especificación inicial: 2026-12-14; cotejo documental 2026-12-24.

Referencias: [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md), [etapa 4 — historia clínica](etapa-4-historia-clinica.md), [anexo A — mapa corporal y afecciones](etapa-4-anexo-mapa-corporal-y-afecciones.md), [anexo C — código interno de afecciones](etapa-4-anexo-c-codigo-interno-afecciones.md), [ADR 0016](../adr/0016-codigo-interno-de-afecciones.md), [roles y permisos](../roles-y-permisos.md) y [plan de specs](plan-specs-etapas.md#tanda-2026-12-14-reunión-del-1312-con-el-colegio).

## 1. Qué es esta etapa

La reunión del 2026-12-13 dejó como función futura ampliar el simulador 3D del pie de la etapa 4 hacia un modelo de cuerpo completo. La finalidad es mostrar el posible impacto de afecciones del pie en el resto del cuerpo. El ejemplo mencionado fue la relación entre una mala pisada y la columna; es solo un ejemplo de la conversación, no una correlación clínica ya validada ni un catálogo definido.

La etapa 8 es una herramienta **educativa y de apoyo clínico**. No diagnostica, no hace inferencias automáticas ni triage y no reemplaza el criterio profesional. Las correlaciones que se muestren deben ser contenido curado por profesionales expertos y acompañado de fuentes. PA-8.1 queda para definir esas fuentes clínicas y el proceso de validación, incluida la reunión prevista con podólogos matriculados expertos. Esa revisión se relaciona con PA-4.12 de la tanda 2026-12-14, que reúne las descripciones de afecciones aportadas por expertos para la etapa 4; no confundir con PA-4A.12 del anexo A, que trata la posible zona propia de tobillo.

### Decisiones ya cerradas

- Etapa futura posterior a la etapa 6; no se implementa antes de aprobación explícita.
- Extiende el mapa 3D del pie de la etapa 4 hacia un modelo de cuerpo completo.
- Es apoyo educativo/clínico con correlaciones curadas, versionadas y con fuentes.
- No es diagnóstico automatizado, no calcula probabilidades y no escribe por sí solo en la historia clínica.
- La capa contextual se limita a historias propias del profesional y respeta la privacidad de la etapa 4.
- No agrega permisos nuevos en la interfaz común: usa `historia.leer` y `historia.escribir` de la etapa 4.
- El código interno de afecciones nunca se expone a pacientes ni público.
- Las correlaciones retiradas no se corrigen silenciosamente: conservan versión, estado y motivo editorial.

### Pendientes antes de cualquier implementación

- **PA-8.1:** fuentes clínicas, validadores, metodología, proceso editorial y versionado de correlaciones.
- Catálogo de zonas de cuerpo completo y anatomía exacta, sin inventar durante el desarrollo.
- Decisión editorial sobre contenido global de plataforma, por tenant o mixto.
- Modelo 3D concreto, licencias/herramientas si correspondieran y diseño de accesibilidad textual.
- Contrato, modelo físico y endpoints definitivos después de implementar la etapa 4 y el simulador del pie.

Este documento es solo un plan funcional. No hay código, endpoints implementados, migraciones, modelos 3D, catálogos de zonas corporales ni correlaciones cargadas.

## 2. Objetivo previsto

Cuando se apruebe, permitir que el profesional visualice en un modelo 3D de cuerpo completo correlaciones curadas entre afecciones o zonas del pie y posibles impactos en otras zonas corporales, partiendo del mapa 3D del pie ya previsto en la etapa 4.

La visualización debe ayudar a explicar y documentar la lectura profesional, sin escribir nada por sí sola en la historia clínica y sin mostrar al paciente el código interno de afecciones.

## 3. Alcance funcional previsto

| Dentro previsto                                                            | Fuera previsto                                                                  | Estado                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------- |
| Modelo 3D de cuerpo completo como extensión conceptual del mapa del pie    | Definir ahora la anatomía completa, zonas finales o mallas 3D                   | Se define al aprobar            |
| Correlaciones curadas entre afecciones/zonas del pie e impactos corporales | Inferencias automáticas, puntajes, probabilidades o diagnóstico automatizado    | Prohibido                       |
| Fuentes y explicación visible para el profesional                          | Afirmaciones sin fuente o contenido inventado                                   | Prohibido                       |
| Uso dentro de la historia propia del profesional                           | Exposición pública o acceso de roles sin historia                               | Fuera                           |
| Capa educativa genérica y capa contextual sobre afecciones registradas     | Escritura automática de afecciones, diagnósticos, procedimientos o derivaciones | Prohibido                       |
| Contenido versionado y trazable                                            | Corrección silenciosa de correlaciones ya usadas                                | Fuera                           |
| Integración visual con el mapa del pie de la etapa 4                       | Rehacer el núcleo de historia clínica ni el mapa del pie                        | Etapa 4                         |
| Validación clínica por expertos                                            | Reunión y validación definitiva de fuentes                                      | PA-8.1, relacionada con PA-4.12 |

## 4. Dependencias y orden

1. La etapa 4 tiene que estar implementada: historia clínica, afecciones CIE-10, fichas/marcas y mapa 3D del pie.
2. El simulador 3D del pie tiene que estar funcionando y usando `catalogo_zonas.codigo` como referencia estable.
3. Esta etapa queda después de la etapa 6 por decisión de la reunión, aunque su dependencia clínica directa es la etapa 4.
4. PA-8.1 tiene que cerrarse antes de cargar correlaciones reales.

## 5. Roles y permisos previstos

La interfaz común fija que la etapa 8 **no agrega permisos nuevos**. Usa los permisos objetivo de la etapa 4. Cotejo 2026-12-24: `ficha.escribir` no existe en la matriz ni en la interfaz vigente; la escritura clínica queda cubierta por `historia.escribir` tras la reconciliación de permisos de la etapa 4:

| Permiso existente   | Uso previsto en esta etapa                                                                                    | Matriz etapa 4 |
| ------------------- | ------------------------------------------------------------------------------------------------------------- | -------------- |
| `historia.leer`     | Leer la historia y las afecciones registradas para contextualizar el simulador                                | Prof Propio    |
| `historia.escribir` | Permitir que el profesional marque la ficha/mapa por el flujo clínico existente; el simulador no escribe solo | Prof Propio    |

| Rol                       | Acceso previsto                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------- |
| profesional               | Usa el simulador sobre historias propias; lee correlaciones y fuentes curadas      |
| presidencia               | Sin acceso clínico                                                                 |
| secretaria                | Sin acceso clínico                                                                 |
| tesoreria                 | Sin acceso clínico                                                                 |
| administrador_institucion | Sin acceso clínico por la matriz vigente de la etapa 4                             |
| paciente                  | Sin acceso previsto en esta etapa; además nunca ve el código interno de afecciones |
| público                   | Sin acceso                                                                         |

La curación de contenido es un proceso editorial y clínico controlado. Las correlaciones las definen, revisan y aprueban profesionales expertos; una eventual carga técnica por migración/seed no sustituye esa validación. Esta etapa no crea un permiso nuevo para que cualquier usuario cargue correlaciones desde la API. La carga inicial puede hacerse por migración/seed operativo revisado o por una herramienta administrativa que se diseñe al aprobar la etapa sin alterar la interfaz de permisos clínicos. Si en el futuro se pide autogestión de correlaciones por expertos dentro del sistema, habrá que revisar explícitamente la matriz antes de implementarla.

## 6. Diseño funcional previsto

### 6.1 Dos capas de visualización

1. **Capa educativa genérica.** Muestra correlaciones curadas sin necesidad de escribir en la historia. El profesional puede explorar una afección o zona del pie y ver impactos corporales documentados.
2. **Capa contextual del paciente.** Si el profesional está dentro de una historia propia, el simulador puede resaltar correlaciones relacionadas con afecciones ya registradas. Esta vista usa datos clínicos y queda protegida como la historia. Sigue sin ser diagnóstico: es una representación de contenido curado seleccionado por contexto.

La capa contextual no crea conclusiones nuevas. Debe mostrar textos cuidados, por ejemplo «correlación documentada» o «posible impacto informado por la fuente», nunca «diagnóstico» ni certeza clínica automática.

### 6.2 Correlaciones curadas

Cada correlación debe tener como mínimo conceptual:

- origen podológico: afección, grupo de afecciones o zona del pie;
- destino corporal: zona o región del modelo de cuerpo completo;
- explicación breve para el profesional;
- fuente clínica o referencia;
- validación editorial y fecha/versión;
- estado vigente o retirado;
- restricciones y alcance de la afirmación.

No se cargan correlaciones sin fuente. La lista inicial y el criterio de evidencia son PA-8.1. La reunión con matriculados expertos prevista para revisar descripciones de afecciones de la etapa 4 debe coordinarse con esta validación, porque puede aportar el contenido base y detectar afirmaciones incorrectas.

### 6.3 Zonas corporales

El anexo A de la etapa 4 ya define zonas estables del pie y deja fuera otras zonas corporales. Para esta etapa será necesario extender el modelo de zonas hacia cuerpo completo. No se define ahora esa anatomía ni se inventan códigos.

Al aprobar la etapa habrá que decidir y documentar:

- si se extiende `catalogo_zonas` con nuevas regiones o se crea un catálogo complementario;
- granularidad suficiente sin complejidad innecesaria;
- códigos estables y versionado;
- correspondencia con las mallas del modelo 3D;
- relación con lateralidad y con las zonas de pie ya existentes.

Hasta entonces los únicos códigos estables reconocidos son los del anexo A. El ejemplo «columna» de la reunión no constituye todavía una zona catalogada.

### 6.4 Relación con la historia clínica

- El simulador lee afecciones o marcas existentes solo cuando el profesional tiene acceso a la historia.
- No escribe por sí solo. Si el profesional decide registrar una observación, derivación, afección o evolución, lo hace por los flujos de la etapa 4 con su criterio y autoría.
- Las correlaciones no se copian automáticamente a la historia. Si en el futuro se pide «insertar referencia» en una evolución, será una acción manual explícita y una extensión nueva de esta spec.
- Las reglas append-only de la etapa 4 no cambian.

## 7. Historias de usuario preliminares

### HU-8.1 — Abrir el simulador ampliado desde una historia propia

**Dado** un profesional autenticado con una historia propia de `Ana Ejemplo` y afecciones registradas.  
**Cuando** abre el simulador 3D ampliado desde esa historia.  
**Entonces** puede ver el modelo de cuerpo completo y las correlaciones curadas relacionadas con el contexto.  
**Y** la respuesta no revela contenido clínico por canales no autorizados.

### HU-8.2 — Exploración educativa sin escribir

**Dado** un profesional autenticado.  
**Cuando** selecciona una afección o zona del pie en la capa educativa.  
**Entonces** ve impactos corporales curados, con explicación y fuente.  
**Y** no se crea ni modifica ninguna entrada, afección, diagnóstico o derivación.

### HU-8.3 — Fuente visible

**Dado** una correlación vigente.  
**Cuando** el profesional abre su detalle.  
**Entonces** ve la fuente clínica, la versión del contenido y el alcance de la afirmación.  
**Y** la interfaz no la presenta como diagnóstico del paciente.

### HU-8.4 — Sin diagnóstico automático

**Dado** un paciente con una afección registrada en el pie.  
**Cuando** el simulador contextualiza esa afección.  
**Entonces** muestra solo correlaciones curadas aplicables como material de apoyo.  
**Y** no calcula enfermedades, probabilidades, severidad nueva ni conducta clínica.

### HU-8.5 — Acceso restringido

**Dado** una historia del profesional A.  
**Cuando** el profesional B intenta abrir el simulador contextual de esa historia.  
**Entonces** recibe `404 NO_ENCONTRADO` como en la etapa 4.  
**Y cuando** secretaría, presidencia o tesorería intentan acceder, **entonces** reciben `403 SIN_PERMISO`.

### HU-8.6 — Código interno nunca visible para pacientes

**Dado** una vista futura del paciente o cualquier exportación que incluya información derivada del simulador.  
**Cuando** se muestran afecciones o marcadores.  
**Entonces** nunca aparece el código interno de afecciones del Colegio ni su simbología interna.  
**Y** esta regla se mantiene aunque PA-4.7 habilite algún acceso del paciente a su historia.

### HU-8.7 — Auditoría sin contenido clínico

**Dado** un profesional que usa el simulador contextual.  
**Cuando** se audita la operación.  
**Entonces** queda actor, tenant, historia/recurso por id y resultado.  
**Y** no se registran afecciones, zonas clínicas del paciente, textos de correlación aplicados al caso ni capturas.

## 8. Criterios de aceptación preliminares

- CA-8.1 El profesional puede visualizar correlaciones curadas en un modelo de cuerpo completo desde el contexto de una historia propia.
- CA-8.2 Toda correlación visible tiene fuente y versión.
- CA-8.3 El simulador no emite diagnósticos, probabilidades ni recomendaciones automáticas.
- CA-8.4 El uso del simulador no escribe en la historia clínica.
- CA-8.5 No se agregan permisos nuevos: el acceso contextual queda cubierto por `historia.leer` y la escritura en ficha, si corresponde, por `historia.escribir`.
- CA-8.6 Un profesional no puede contextualizar el simulador con historias de otro profesional.
- CA-8.7 El código interno de afecciones nunca es visible para pacientes ni público.
- CA-8.8 Las zonas de cuerpo completo se definen antes de implementar el catálogo; no se inventan durante el desarrollo.

## 9. Reglas previstas

- RN-8.1 El simulador es apoyo educativo/clínico, no un sistema de diagnóstico automatizado.
- RN-8.2 Toda correlación es contenido curado, versionado y con fuente.
- RN-8.3 Una correlación retirada no se borra si fue referenciada: queda retirada con versión y motivo editorial.
- RN-8.4 Ninguna correlación escribe sola en la historia ni modifica afecciones existentes.
- RN-8.5 El acceso contextual sigue las reglas de la etapa 4: solo profesional tratante, alcance Propio, 404 uniforme para historias ajenas.
- RN-8.6 La capa contextual usa `Cache-Control: no-store`.
- RN-8.7 Los catálogos de correlaciones no contienen datos personales, pero no se exponen públicamente porque forman parte de una herramienta profesional.
- RN-8.8 El código interno de afecciones del anexo C sigue siendo exclusivo de profesionales y nunca se expone al paciente.
- RN-8.9 No se inventan zonas corporales ni equivalencias clínicas durante la implementación.
- RN-8.10 Las descripciones aportadas por expertos se coordinan con PA-4.12 para no mantener dos versiones contradictorias.

## 10. Seguridad, privacidad y auditoría

### Datos clínicos

La capa contextual usa afecciones del paciente y, por lo tanto, datos sensibles de salud. Se aplican las mismas reglas de la etapa 4:

- RLS por tenant y profesional tratante;
- 404 uniforme para historias ajenas;
- `Cache-Control: no-store` en respuestas contextualizadas;
- sin contenido clínico en logs, métricas ni auditoría;
- acceso denegado para roles institucionales que no tienen `historia.leer`.

### Contenido curado

Las correlaciones y fuentes no son datos personales, pero deben protegerse editorialmente:

- carga controlada y revisada;
- cambios versionados;
- auditoría operativa de publicación/retiro cuando se implemente;
- sin edición anónima ni escritura pública.

### Auditoría prevista

| Evento                                      | Detalle permitido                         | Detalle prohibido                       |
| ------------------------------------------- | ----------------------------------------- | --------------------------------------- |
| apertura del simulador contextual           | actor, tenant, historia por id, resultado | afecciones, zonas, diagnósticos, textos |
| consulta de catálogo de correlaciones       | actor o proceso, versión/catálogo         | datos del paciente                      |
| publicación/retiro editorial de correlación | actor editorial o proceso, id y versión   | datos de pacientes                      |
| denegaciones                                | actor, ruta plantilla, status             | existencia o metadata de historia ajena |

No hace falta auditar cada movimiento de cámara o interacción visual del modelo 3D. Se audita el acceso al contexto clínico y las operaciones de contenido, no gestos de interfaz.

## 11. Modelo conceptual previsto (no crear)

Solo orienta la spec final. No hay tablas ni migraciones ahora.

```mermaid
erDiagram
  CATALOGO_ZONAS ||--o{ CORRELACIONES_CORPORALES : "origen pie (conceptual)"
  AFECCIONES ||--o{ CORRELACIONES_CORPORALES : "contexto opcional (conceptual)"
  CORRELACIONES_CORPORALES }o--o{ ZONAS_CUERPO_COMPLETO : "impacto (conceptual)"
  CORRELACIONES_CORPORALES ||--o{ CORRELACION_FUENTES : "respaldada por (conceptual)"

  CORRELACIONES_CORPORALES {
    uuid id
    text origen_tipo
    text origen_codigo
    text destino_zona_codigo
    text explicacion
    text estado
    int version
    timestamptz validada_en
    timestamptz retirada_en
  }

  CORRELACION_FUENTES {
    uuid correlacion_id
    text fuente
    text cita
    text tipo_fuente
  }
```

Notas:

- Los nombres son provisorios.
- `ZONAS_CUERPO_COMPLETO` no existe como decisión; representa la extensión futura del catálogo de zonas.
- La relación puede ser por afección CIE-10, grupo de afecciones, zona podológica o combinación curada; se define al cerrar PA-8.1.
- Las marcas del código interno no generan correlaciones automáticas. Si alguna vez se las usa como entrada visual, sigue siendo contenido solo para profesionales y requiere validación explícita.
- El contenido curado puede ser global de plataforma, por tenant o mixto; la decisión se toma al aprobar la etapa junto con el proceso editorial.

## 12. Endpoints y cambios al contrato conceptuales

No se cambia `docs/openapi/v1.yaml` desde esta etapa planificada. Si la etapa se aprueba, primero hay que incorporar las operaciones elegidas con `x-implementado: false` y después sincronizarlas con la implementación real. Las rutas siguientes son **orientación conceptual** y dependen del modelo final de la etapa 4 y del catálogo de zonas de cuerpo completo.

| Método | Ruta conceptual                                                  | Acceso conceptual      | operationId conceptual              |
| ------ | ---------------------------------------------------------------- | ---------------------- | ----------------------------------- |
| GET    | `/v1/historias-clinicas/{historiaId}/simulador-3d/correlaciones` | `historia.leer` propio | `getCorrelacionesSimuladorHistoria` |
| GET    | `/v1/catalogos/correlaciones-corporales`                         | `historia.leer` propio | `listCorrelacionesCorporales`       |
| GET    | `/v1/catalogos/zonas-cuerpo`                                     | `historia.leer` propio | `listZonasCuerpo`                   |

Criterios de contrato:

- La ruta contextual usa `Cache-Control: no-store`, responde 404 uniforme para historia ajena/inexistente y nunca expone datos de otro profesional.
- La respuesta contextual puede combinar zonas ya registradas con correlaciones curadas aplicables, pero no debe incluir diagnóstico, probabilidad, recomendación ni texto automático del caso.
- Los catálogos devuelven contenido editorial vigente, versión y fuentes; no contienen datos personales. No son públicos porque forman parte de una herramienta profesional, aunque no sean clínicos por sí mismos. Usar `historia.leer` como puerta de acceso es una propuesta de minimización que evita crear permisos nuevos; la decisión final se revisa al aprobar la etapa.
- No se garantiza modificar `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas` de la etapa 4: la compatibilidad se evalúa en la spec final para no romper ese contrato.
- Si la curación se gestiona por API en vez de migración/seed operativo, la spec final tendrá que proponer endpoints editoriales y revisar explícitamente la matriz; no se fijan acá porque el proceso editorial depende de PA-8.1.

DTOs conceptuales mínimos:

- `CorrelacionCorporal`: `id`, `origenTipo`, `origenCodigo`, `destinoZonaCodigo`, `explicacion`, `fuentes`, `version`, `estado`; sin datos del paciente.
- `ZonaCuerpo`: `codigo`, `nombre`, `lateralidadAplicable`, `activo`; la anatomía exacta queda pendiente.
- `SimuladorCorporalContextual`: referencias a zonas/afecciones ya registradas por id y correlaciones aplicables; sin diagnóstico ni contenido clínico nuevo.

Errores conceptuales: `NO_ENCONTRADO` uniforme para historia ajena/inexistente, `CATALOGO_ZONAS_INCOMPLETO` si la configuración aprobada no está cargada, `CORRELACION_NO_VIGENTE` solo en circuitos editoriales internos si existieran, y los 401/403 habituales. Nunca se informa la existencia de una historia ajena.

## 13. Requisitos no funcionales preliminares

| Requisito      | Objetivo preliminar                                                         |
| -------------- | --------------------------------------------------------------------------- |
| Rendimiento    | La carga del catálogo curado no debe bloquear la apertura de la historia    |
| Privacidad     | Respuestas contextuales `no-store` y sin datos clínicos en telemetría       |
| Trazabilidad   | Toda correlación visible puede reconstruirse por versión                    |
| Disponibilidad | La historia sigue usable si falla la capa 3D o el catálogo de correlaciones |
| Accesibilidad  | El modelo 3D debe tener alternativa textual de correlaciones y fuentes      |
| Compatibilidad | No rompe el contrato del mapa del pie de la etapa 4                         |

## 14. Fuera de alcance

- Implementación del modelo 3D, catálogos, endpoints o frontend.
- Diagnóstico automatizado, machine learning, puntajes de riesgo o recomendaciones clínicas.
- Definición final de anatomía completa y zonas corporales.
- Validación clínica definitiva de correlaciones.
- Acceso de pacientes o público.
- Escritura automática en historia clínica.
- Compra o licenciamiento de modelos 3D o fuentes externas; cualquier necesidad se evalúa al aprobar.

## 15. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Etapa 4 implementada, con mapa 3D del pie funcionando.
3. PA-8.1 cerrada: fuentes clínicas, metodología de validación, expertos intervinientes y proceso editorial.
4. Catálogo de zonas de cuerpo completo definido y aprobado.
5. Diseño de interfaz que deje explícito que no hay diagnóstico automático.
6. Spec final con contrato, modelo, errores, contenido inicial y criterios verificables.

## 16. Preguntas abiertas

- **PA-8.1 — fuentes clínicas del impacto corporal.** Qué fuentes se aceptan, quiénes validan las correlaciones, cómo se documenta evidencia, cómo se versionan cambios y cómo se coordina la reunión con podólogos matriculados expertos prevista también para PA-4.12 de la tanda 2026-12-14. PA-4.12 no es PA-4A.12: esta última pertenece al anexo A y trata la zona de tobillo.

## 17. Tareas preliminares

| Tarea  | Trabajo                                      | Terminado cuando                                               |
| ------ | -------------------------------------------- | -------------------------------------------------------------- |
| T-8.1  | Cerrar PA-8.1                                | Fuentes, validadores y proceso editorial quedan aprobados      |
| T-8.2  | Coordinar expertos con PA-4.12               | Hay una sola base de descripciones y criterios validados       |
| T-8.3  | Definir zonas de cuerpo completo             | Catálogo/códigos aprobados sin inventar anatomía en desarrollo |
| T-8.4  | Diseñar modelo editorial de correlaciones    | Versionado, retiro, fuentes y aprobación quedan especificados  |
| T-8.5  | Diseñar UX del simulador ampliado            | La interfaz muestra apoyo educativo sin lenguaje diagnóstico   |
| T-8.6  | Spec y contrato finales                      | Endpoints/DTOs/errores y OpenAPI propuestos están completos    |
| T-8.7  | Implementar catálogo y correlaciones         | CA-8.2 y CA-8.8 pasan con datos ficticios                      |
| T-8.8  | Implementar visualización contextual         | CA-8.1, CA-8.5 y CA-8.6 pasan                                  |
| T-8.9  | Implementar salvaguardas de privacidad       | CA-8.7, no-store, RLS y auditoría pasan                        |
| T-8.10 | Validación profesional del contenido inicial | Expertos aprueban correlaciones y textos visibles              |

No se inician T-8.6 a T-8.10 antes de la aprobación de la etapa.
