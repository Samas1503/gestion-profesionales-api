# Etapa 9 — Especialidades en los perfiles

> **Planificada — no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

Estado al 2026-12-24: planificada, sin implementar. Fecha de especificación inicial: 2026-12-14; cotejo documental 2026-12-24.

Referencias: [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md), [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md), [etapa 1 — legajos y credencial](etapa-1-legajos-y-credencial.md), [etapa 3 — portal público](etapa-3-portal-publico.md), [plan de fase 1](../plan-fase-1.md), [anexo B de la etapa 4 — plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md), [roles y permisos](../roles-y-permisos.md) y [plan de specs](plan-specs-etapas.md#tanda-2026-12-14-reunión-del-1312-con-el-colegio).

## 1. Qué es esta etapa

La reunión del 2026-12-13 decidió diferir las especialidades al inicio: todos los matriculados ejercen podología general, pero ninguna respuesta ni vista expone especialidades hasta la activación futura. Esa decisión queda registrada en [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md). La etapa 9 es la activación posterior de esa función.

Ejemplos mencionados en la reunión: pie diabético, heridas, ortopodología, biomecánica y otras. Son ejemplos, no la lista definitiva. **PA-9.1:** la lista completa de especialidades la envía la presidencia.

### Decisiones ya cerradas

- Etapa futura posterior a la etapa 6; no se implementa antes de aprobación explícita.
- Al inicio no se exponen especialidades: ADR 0022 deja la función diferida y la preparación técnica inerte.
- La activación usa un catálogo controlado; no se permiten especialidades libres escritas por cada perfil.
- La asignación la valida presidencia o secretaría con `especialidad.gestionar`; el profesional no se autoasigna.
- Solo se publican especialidades validadas; no se publican documentos, respaldos, motivos ni historial interno.
- No hay ranking, recomendación comercial, reseñas ni comparación de profesionales.
- Las especializaciones/respaldos pesan más que cursos sueltos para validar una especialidad; la regla exacta se define con PA-9.1.
- La interfaz común fija `especialidad.gestionar` con presidencia Sí, secretaría Sí y `administrador_institucion` A definir.

### Pendientes antes de cualquier implementación

- **PA-9.1:** lista completa de especialidades, etiquetas públicas, orden y respaldo esperado.
- Decisión final entre catálogo base de plataforma con ajustes por tenant o catálogo por tenant.
- Reconciliación del campo técnico inerte `profesionales.especialidades text[]`.
- Regla exacta de validación contra formación/respaldos.
- Contrato, migración/conciliación y criterios verificables finales.

Este documento es solo un plan funcional. No hay código, endpoints implementados, migraciones, catálogos, seeds ni cambios de contrato. Tampoco se inventan especialidades fuera de los ejemplos ya mencionados.

## 2. Objetivo previsto

Cuando se apruebe, permitir que el Colegio mantenga un catálogo controlado de especialidades, las asigne a los legajos con validación institucional y las muestre en los perfiles públicos y en el padrón, con búsqueda o filtro por especialidad.

La función busca que el público pueda identificar matriculados por área de práctica sin convertir cursos sueltos en especialidades ni permitir autodeclaraciones no verificadas.

## 3. Alcance funcional previsto

| Dentro previsto                                                   | Fuera previsto                                              | Estado                           |
| ----------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------- |
| Catálogo controlado de especialidades                             | Lista definitiva de especialidades                          | PA-9.1, la envía presidencia     |
| Asignación de especialidades al legajo por presidencia/secretaría | Autoasignación directa del profesional sin validación       | Prohibido                        |
| Validación coherente con formación y respaldo                     | Convertir cualquier curso en especialidad por sí solo       | Regla propuesta                  |
| Visibilidad pública de especialidades validadas                   | Exposición de documentación, expediente o evidencia interna | Fuera                            |
| Filtro/búsqueda por especialidad en el portal                     | Ranking, recomendación comercial o comparación de calidad   | Fuera                            |
| Historial/auditoría de asignación y revocación                    | Edición silenciosa sin trazabilidad                         | Prohibido                        |
| Migración o mapeo del campo técnico existente                     | Implementación o migración ahora                            | Bloqueado hasta aprobación       |
| Ajustes por tenant del catálogo                                   | Especialidades libres escritas a mano por cada perfil       | Descartado como diseño propuesto |

## 4. Dependencias y orden

1. [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md) deja la función diferida: esta etapa no se implementa hasta su aprobación.
2. La etapa 3 tiene que mantener funcionando padrón y perfiles públicos.
3. La etapa 1 y su adenda de formación tienen que proveer el legajo y la validación de formación sobre la que se apoya la verificación institucional.
4. PA-9.1 tiene que estar cerrada antes de cargar el catálogo inicial.

## 5. Preparación técnica existente

El [plan de fase 1](../plan-fase-1.md) ya diseñó `profesionales.especialidades text[]` con un máximo acotado y la migración tenant conserva esa columna. ADR 0022 decidió conservar ese campo físico como preparación inerte, pero quitar la clave `especialidades` de las respuestas y vistas hasta esta etapa. Eso es **preparación técnica**, no activación funcional:

- no implica que la función esté aprobada;
- no define semántica, validación ni catálogo;
- no autoriza exposición mientras rija la decisión de ADR 0022 de no exponer especialidades;
- no obliga a conservar ese formato interno si el diseño final por catálogo requiere otra representación.

Propuesta de compatibilidad: cuando se apruebe la etapa, la spec final puede reintroducir un arreglo `especialidades` en el contrato público con etiquetas o códigos estables del catálogo, aunque internamente las asignaciones se normalicen por catálogo. La decisión final se toma al actualizar el contrato en la implementación aprobada.

## 6. Roles y permisos previstos

Permiso fijado por la interfaz común de la tanda 2026-12-14:

| Permiso                  | Acción                                                             | P   | S   | T   | AI        | Prof | Pac | AP  | Púb |
| ------------------------ | ------------------------------------------------------------------ | --- | --- | --- | --------- | ---- | --- | --- | --- |
| `especialidad.gestionar` | Administrar catálogo del tenant y asignar especialidades al legajo | Sí  | Sí  | No  | A definir | No   | No  | No  | No  |

- Presidencia y secretaría pueden gestionar el catálogo del tenant y asignar o revocar especialidades validadas.
- `administrador_institucion` queda **A definir** según la interfaz común; no se le concede por adelantado.
- El profesional puede ver su legajo como en la etapa 1, pero no se autoasigna especialidades. Si alguna vez se agrega una solicitud del profesional, sigue requiriendo validación de presidencia/secretaría y sería una extensión posterior.
- El público solo lee especialidades visibles en padrón/perfiles. No ve documentos, validaciones internas, motivos ni historial.

## 7. Diseño de catálogo propuesto

### 7.1 Coherencia con los catálogos del anexo B de etapa 4

El anexo B de la etapa 4 propone catálogos compartidos de plataforma con ajustes por tenant: códigos base estables, ítems propios del tenant y ajustes para ocultar, desactivar, renombrar o reordenar sin borrar lo usado. Ese patrón evita duplicar catálogos comunes y preserva trazabilidad.

Para especialidades se analizaron tres opciones:

| Opción                                             | Ventajas                                                                          | Problemas                                                                                 | Evaluación                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------- |
| Texto libre en `profesionales.especialidades`      | Simple; ya existe preparación técnica                                             | Duplicados, errores de tipeo, sin validación controlada ni filtro confiable               | Descartada como diseño final |
| Catálogo separado por tenant                       | Autonomía completa del tenant                                                     | Duplica especialidades comunes, dificulta consistencia multi-tenant y búsquedas uniformes | Alternativa posible          |
| Catálogo base de plataforma con ajustes por tenant | Coherente con anexo B; códigos estables; permite habilitaciones y ajustes locales | Exige definir gobierno del catálogo base y diferenciarlo de catálogos clínicos            | **Propuesta recomendada**    |

**Decisión de diseño propuesta:** usar el mismo patrón conceptual del anexo B —base de plataforma más ajustes/ítems por tenant— pero **no reutilizar físicamente** `catalogos_hc` ni `catalogo_hc_items`, porque esos catálogos son clínicos y tienen permisos de administración de historia clínica. Las especialidades son datos de perfil/legajo, con permiso `especialidad.gestionar` y visibilidad pública. Compartir tablas mezclaría dominios y autorizaciones.

Tampoco se confunde con `plantillas_hc.especialidad` del anexo B: ese campo indica a qué especialidad aplica una plantilla clínica; no es la especialidad validada que se publica en el perfil del profesional.

Propuesta conceptual:

- catálogo base de plataforma con códigos estables para especialidades comunes;
- habilitación por tenant, con posibilidad de agregar ítems propios si el tenant lo necesita;
- ajustes por tenant para activar/desactivar, ordenar y eventualmente renombrar etiquetas visibles;
- nunca borrar una especialidad que ya tenga asignaciones históricas: se desactiva o queda oculta;
- la etiqueta pública final viene del catálogo resuelto del tenant, no de texto libre del legajo.

Esta propuesta queda sujeta a aprobación. Si el Colegio decide que cada tenant controla todo su catálogo, puede adoptarse la alternativa por tenant sin cambiar el permiso ni la regla de validación.

### 7.2 Especialidades iniciales

Ejemplos de la reunión: pie diabético, heridas, ortopodología y biomecánica. No se codifican como catálogo hasta PA-9.1. La lista completa la envía presidencia; al cerrarla también debe confirmarse qué respaldo exige cada una.

### 7.3 Asignación validada al legajo

Propuesta funcional:

1. Presidencia o secretaría selecciona una especialidad del catálogo resuelto del tenant.
2. Verifica formación o respaldo suficiente en el legajo antes de asignarla.
3. Registra la asignación con estado validado/visible, o la rechaza/observa si falta respaldo.
4. La asignación queda auditada con actor, legajo, especialidad, fecha y acción, sin exponer documentación.
5. Una revocación o retiro también queda registrada; no se borra el historial.

La regla de evidencia sigue la orientación de la reunión sobre formación: las especializaciones pesan más que los cursos. Propuesta a validar al aprobar la etapa:

- una especialidad solo se asigna si existe una especialización validada o un respaldo equivalente validado por presidencia/secretaría;
- un curso aislado no alcanza por sí solo para habilitar la publicación de una especialidad;
- si el Colegio admite experiencia u otro respaldo, la validación debe quedar explícita en el legajo o en la asignación;
- la matrícula/habilitación profesional general no se reemplaza por esta validación: la especialidad es información de perfil, no una licencia separada.

`formacion.validar` y `especialidad.gestionar` son permisos distintos. Validar un ítem de formación no asigna automáticamente una especialidad, y asignar una especialidad no valida retroactivamente formación faltante.

Nota técnica al 2026-12-23: la migración tenant vigente ya aplica los tipos `especializacion`, `diploma`, `curso` y `otro`; la clasificación anterior (`curso`, `titulo`, `certificacion`) quedó solo como historia de diseño. Antes de implementar la etapa 9 hay que verificar igualmente el estado aplicado en el entorno destino; no se inventa una equivalencia automática entre clasificaciones viejas y nuevas.

## 8. Visibilidad pública prevista

Cuando se apruebe:

- el perfil público del profesional muestra las especialidades validadas y visibles;
- el padrón las muestra como dato resumido público;
- las rutas de perfiles públicos admiten filtro o búsqueda por especialidad;
- el filtro usa códigos estables del catálogo, no texto libre;
- solo se muestran especialidades activas/visibles y asignaciones vigentes;
- no se muestran motivos, documentos, formación interna no pública ni historial de validación.

La activación no cambia la regla central del padrón: solo profesionales `habilitado` aparecen. Una especialidad no convierte en habilitado a nadie ni sustituye la verificación de credencial.

## 9. Historias de usuario preliminares

### HU-9.1 — Administrar el catálogo del tenant

**Dado** un usuario con rol presidencia y la lista aprobada por PA-9.1.  
**Cuando** crea o ajusta especialidades del catálogo del tenant.  
**Entonces** recibe `200`/`201` y el catálogo resuelto del tenant queda actualizado.  
**Y** queda auditoría de la operación sin datos personales.

### HU-9.2 — Asignar una especialidad validada

**Dado** el legajo de una profesional ficticia con formación/respaldos suficientes.  
**Cuando** secretaría asigna la especialidad «pie diabético» —ejemplo pendiente de PA-9.1— desde el catálogo.  
**Entonces** la asignación queda vigente/visible y auditada.  
**Y** el profesional no necesita autoasignarla.

### HU-9.3 — Rechazar una asignación sin respaldo suficiente

**Dado** un legajo sin especialización o respaldo válido para una especialidad.  
**Cuando** presidencia intenta asignarla con la regla de evidencia activa.  
**Entonces** el sistema impide la asignación o exige confirmar la validación según el diseño final.  
**Y** queda registrado el intento/motivo administrativo sin exponer documentos al público.

### HU-9.4 — El profesional no se autoasigna

**Dado** un profesional autenticado.  
**Cuando** intenta agregar una especialidad directamente a su legajo.  
**Entonces** recibe `403 SIN_PERMISO`.  
**Y** la especialidad no aparece en su perfil público.

### HU-9.5 — Perfil público muestra especialidades validadas

**Dado** una profesional habilitada con dos especialidades vigentes y una revocada.  
**Cuando** el público abre su perfil.  
**Entonces** ve solo las dos vigentes, con las etiquetas públicas del catálogo.  
**Y** no ve documentos, motivos, historial ni datos internos.

### HU-9.6 — Filtro del portal por especialidad

**Dado** varios perfiles habilitados con especialidades distintas.  
**Cuando** el público filtra por una especialidad existente.  
**Entonces** recibe solo perfiles habilitados que la tienen vigente y visible.  
**Y** una especialidad inexistente o desactivada devuelve una lista vacía o error de validación según contrato, sin revelar asignaciones internas.

### HU-9.7 — Revocación deja de mostrar

**Dado** una especialidad vigente visible en el perfil de una profesional.  
**Cuando** presidencia la revoca con motivo administrativo.  
**Entonces** el perfil público deja de mostrarla dentro del plazo de caché previsto.  
**Y** el historial interno conserva quién la asignó y quién la revocó.

### HU-9.8 — Administrador de institución según matriz

**Dado** un usuario `administrador_institucion`.  
**Cuando** intenta gestionar especialidades.  
**Entonces** recibe `403 SIN_PERMISO` mientras la interfaz común lo mantenga como **A definir**, porque «A definir» deniega por defecto.  
**Y** si la matriz se cierra como permitida antes de implementar, la spec final y los tests deben seguir exactamente esa matriz actualizada.

## 10. Criterios de aceptación preliminares

- CA-9.1 Existe un catálogo controlado de especialidades, cargado a partir de la lista aprobada por presidencia.
- CA-9.2 Solo presidencia y secretaría —y `administrador_institucion` solo si la matriz final lo concede— pueden gestionar el catálogo y las asignaciones.
- CA-9.3 El profesional no puede autoasignarse especialidades.
- CA-9.4 Las especialidades visibles requieren validación institucional coherente con la formación/respaldos.
- CA-9.5 Los perfiles públicos muestran solo especialidades vigentes y validadas.
- CA-9.6 El portal permite buscar o filtrar por especialidad sin exponer datos internos.
- CA-9.7 Las asignaciones y revocaciones quedan auditadas y trazables.
- CA-9.8 La activación no altera la habilitación profesional ni la verificación de credencial.

## 11. Reglas previstas

- RN-9.1 La lista inicial la define presidencia en PA-9.1; no se inventan especialidades.
- RN-9.2 Las especialidades no son texto libre del profesional en el diseño final propuesto.
- RN-9.3 Toda asignación visible requiere validación institucional.
- RN-9.4 Las especializaciones tienen más peso que los cursos; un curso aislado no alcanza como regla propuesta.
- RN-9.5 Una especialidad usada nunca se borra físicamente: se desactiva/oculta o queda histórica.
- RN-9.6 Solo se publican asignaciones vigentes de profesionales habilitados.
- RN-9.7 La especialidad visible no certifica habilitación adicional por sí misma; es información de perfil validada por el Colegio.
- RN-9.8 La respuesta pública minimiza datos: no expone documentos, validaciones, motivos ni identificadores internos de respaldo.
- RN-9.9 Cambios de catálogo y asignación se auditan; el público no recibe historial.
- RN-9.10 Si existiera texto libre previo o importado en `profesionales.especialidades`, se migra o concilia manualmente contra el catálogo antes de activar el filtro; no se infiere una equivalencia automática sin revisión.

## 12. Seguridad, privacidad y auditoría

### Datos personales

La especialidad publicada es un dato profesional visible, no un dato clínico. Aun así forma parte del perfil de una persona y requiere legitimación y exactitud. Por eso:

- se publica solo después de validación institucional;
- se limita a etiquetas del catálogo;
- no se publican respaldos, documentos ni comentarios;
- el filtro evita respuestas que revelen estados internos o asignaciones revocadas.

### RLS y multi-tenant

- Las asignaciones son datos operativos del schema tenant.
- El catálogo base puede vivir en control plane si se adopta la propuesta plataforma+tenant; los ajustes y asignaciones viven en tenant.
- Nadie de un tenant puede modificar catálogo ni asignaciones de otro.
- Las funciones públicas deben seguir la minimización ya usada por padrón/perfiles y resolver el tenant por slug en servidor.

### Auditoría prevista

| Evento                               | Detalle permitido                                               | Detalle prohibido                                    |
| ------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------- |
| crear/editar/desactivar especialidad | actor, tenant, catálogo, código/id de especialidad, acción      | datos personales innecesarios                        |
| asignar especialidad                 | actor, tenant, profesional por id, especialidad por id/código   | documento, DNI, texto de respaldo                    |
| revocar especialidad                 | actor, tenant, profesional por id, especialidad, motivo acotado | documentos ni comentarios extensos                   |
| lecturas administrativas             | actor, recurso, resultado si la política de auditoría lo exige  | datos personales innecesarios                        |
| consultas públicas                   | métricas agregadas sin identificar a quien consulta             | IP con perfilado, historial individual de navegación |

La auditoría de asignaciones no necesita guardar nombres completos si ya tiene ids internos; la interfaz de auditoría puede resolverlos bajo permiso. Los motivos deben ser acotados para evitar convertir auditoría en un repositorio de datos personales.

## 13. Modelo conceptual previsto (no crear)

Solo orienta la spec final. Ninguna tabla se crea ahora.

```mermaid
erDiagram
  ESPECIALIDADES_CATALOGO ||--o{ ESPECIALIDAD_ITEMS : "contiene (conceptual)"
  ESPECIALIDAD_ITEMS ||--o{ PROFESIONAL_ESPECIALIDADES : "se asigna como (conceptual)"
  PROFESIONALES ||--o{ PROFESIONAL_ESPECIALIDADES : "recibe (conceptual)"
  FORMACIONES |o--o{ PROFESIONAL_ESPECIALIDADES : "respalda si corresponde (conceptual)"

  ESPECIALIDAD_ITEMS {
    uuid id
    uuid tenant_id "nulo si es base de plataforma"
    text codigo
    text etiqueta
    boolean activo
    int orden
  }

  PROFESIONAL_ESPECIALIDADES {
    uuid tenant_id
    uuid profesional_id
    uuid especialidad_item_id
    text estado
    uuid validada_por_user_id
    timestamptz validada_en
    uuid revocada_por_user_id
    timestamptz revocada_en
    text motivo_revocacion
  }
```

Notas:

- Los nombres son provisorios.
- `ESPECIALIDAD_ITEMS` representa el patrón plataforma+tenant propuesto, no necesariamente una tabla final única.
- La relación con formación puede ser una referencia explícita, una validación administrativa externa o ambas; se define con PA-9.1 y la etapa 1 implementada.
- `profesionales.especialidades text[]` puede mantenerse como campo derivado de compatibilidad, deprecarse o migrarse. No se decide ahora.
- Si se adopta catálogo por tenant en lugar de plataforma+tenant, cambia la ubicación del catálogo pero no las reglas de validación ni visibilidad.

## 14. Endpoints y contrato conceptuales

No se cambia `docs/openapi/v1.yaml` en esta etapa planificada. Si la etapa se aprueba, primero hay que incorporar las operaciones elegidas con `x-implementado: false` y después sincronizarlas con la implementación real. Las rutas siguientes son **orientación conceptual** y dependen de la decisión final de catálogo, pero no alteran la regla de validación ni la minimización pública.

### Administración conceptual del catálogo y asignaciones

| Método | Ruta conceptual                                                                 | Acceso conceptual              | operationId conceptual                    |
| ------ | ------------------------------------------------------------------------------ | ------------------------------ | ----------------------------------------- |
| GET    | `/v1/especialidades`                                                           | `especialidad.gestionar`       | `listEspecialidades`                      |
| POST   | `/v1/especialidades`                                                           | `especialidad.gestionar`       | `createEspecialidad`                      |
| PATCH  | `/v1/especialidades/{especialidadId}`                                          | `especialidad.gestionar`       | `updateEspecialidad`                      |
| GET    | `/v1/profesionales/{profesionalId}/especialidades`                             | `especialidad.gestionar`       | `listEspecialidadesProfesional`           |
| POST   | `/v1/profesionales/{profesionalId}/especialidades`                             | `especialidad.gestionar`       | `asignarEspecialidadProfesional`          |
| POST   | `/v1/profesionales/{profesionalId}/especialidades/{asignacionId}/revocar`      | `especialidad.gestionar`       | `revocarEspecialidadProfesional`          |

Criterios:

- Las rutas `/v1/especialidades` representan la administración del catálogo visible/ajustable del tenant o de ítems propios del tenant. Si se adopta catálogo base de plataforma, el alta editorial global no la ejecuta `especialidad.gestionar` de un tenant: se carga por proceso de plataforma o por una autorización separada que la spec final debe definir.
- `POST /v1/especialidades` y asignaciones manuales exigen `Idempotency-Key` cuando la implementación no sea naturalmente idempotente.
- No hay borrado físico de especialidades con asignaciones históricas: se desactivan u ocultan según el modelo final.
- La asignación validada registra respaldo suficiente según la regla final, pero las respuestas no exponen documentos ni texto de respaldo.
- La revocación conserva historial y motivo acotado; no reescribe el pasado.
- Las lecturas/escrituras administrativas usan `Cache-Control: no-store` y quedan auditadas.

### Visibilidad pública conceptual

| Cambio conceptual                                                                           | Efecto                                                                                  |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /v1/publico/{tenantSlug}/especialidades`                                               | Catálogo público reducido de especialidades visibles/activas para filtros y etiquetas   |
| `GET /v1/publico/{tenantSlug}/profesionales?especialidad=<codigo>`                          | Filtro/búsqueda por código estable de especialidad validada                              |
| `GET /v1/publico/{tenantSlug}/profesionales`                                                | Cada ítem puede sumar `especialidades` visibles si el contrato final confirma esa forma |
| `GET /v1/publico/{tenantSlug}/profesionales/{profesionalId}`                                | Perfil con especialidades validadas, sin respaldo ni estado interno                      |
| Padrón público                                                                              | Puede mostrar especialidades validadas con el nivel de detalle público que se apruebe   |

Todo endpoint público se llama desde el servidor de Next, con caché acotada según la etapa 3. Antes de activar cualquiera hay que verificar que ADR 0022 siga cumpliéndose en la línea vigente: la clave `especialidades` no se reintroduce hasta el contrato aprobado de esta etapa.

### DTOs conceptuales mínimos

- `EspecialidadCatalogoItem`: `id`, `codigo`, `etiqueta`, `activo`, `orden`, `origen` (`plataforma`/`tenant` si se adopta el modelo mixto).
- `AsignacionEspecialidad`: `id`, `profesionalId`, `especialidad`, `estado`, `validadaEn`, `revocadaEn`; sin documentos ni texto de respaldo.
- `EspecialidadPublica`: `codigo`, `etiqueta`, `orden`; nada de validación interna.

Errores conceptuales: `ESPECIALIDAD_NO_CATALOGADA`, `ESPECIALIDAD_DUPLICADA`, `RESPALDO_ESPECIALIDAD_INSUFICIENTE`, `ASIGNACION_ESPECIALIDAD_NO_VIGENTE`, además de 400/401/403/404/409 habituales. Los 404 de legajo ajeno o inexistente deben ser uniformes.

## 15. Requisitos no funcionales preliminares

| Requisito      | Objetivo preliminar                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| Consistencia   | El filtro usa códigos estables; no depende de coincidencias de texto libre       |
| Minimización   | Las respuestas públicas no exponen validación ni respaldos                       |
| Exactitud      | Una revocación deja de mostrarse dentro del TTL de caché del portal              |
| Auditoría      | Todas las altas, cambios, asignaciones y revocaciones quedan auditados           |
| Compatibilidad | La activación no rompe padrón, verificación de credencial ni perfiles existentes |

## 16. Fuera de alcance

- Implementación de catálogo, endpoints, migraciones, frontend o seed ahora.
- Lista definitiva de especialidades.
- Acreditación legal adicional, certificación profesional o cambio de habilitación.
- Autoasignación del profesional.
- Ranking, recomendaciones, reseñas o comparación de profesionales.
- Publicación de documentos de respaldo.
- Montos, aranceles o costos.

## 17. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. PA-9.1 cerrada: lista completa enviada por presidencia y criterios de respaldo por especialidad.
3. ADR 0022 integrada: antes de activar la etapa, contrato, mappers, funciones y vistas no exponen la clave `especialidades`.
4. Etapa 1/formación suficientemente implementada para sostener la validación.
5. Decisión final sobre catálogo plataforma+tenant versus catálogo por tenant.
6. Spec final con contrato, modelo final, migración/conciliación del campo existente y criterios verificables.

## 18. Preguntas abiertas

- **PA-9.1 — lista de especialidades.** La lista completa la envía presidencia. Al cerrarla también debe confirmarse la etiqueta pública, el orden y el respaldo esperado de cada especialidad, incluidos los ejemplos pie diabético, heridas, ortopodología y biomecánica.

## 19. Tareas preliminares

| Tarea  | Trabajo                                   | Terminado cuando                                                        |
| ------ | ----------------------------------------- | ----------------------------------------------------------------------- |
| T-9.1  | Cerrar PA-9.1                             | Lista completa, etiquetas y respaldos esperados quedan aprobados        |
| T-9.2  | Decidir catálogo final                    | Se aprueba plataforma+tenant o catálogo por tenant                      |
| T-9.3  | Reconciliar preparación técnica existente | Se decide destino de `profesionales.especialidades text[]` y contrato   |
| T-9.4  | Diseñar validación contra formación       | La regla de especializaciones/respaldos queda escrita y aprobada        |
| T-9.5  | Spec y contrato finales                   | Endpoints, DTOs, errores y OpenAPI propuestos están completos           |
| T-9.6  | Implementar catálogo                      | CA-9.1 pasa con datos ficticios                                         |
| T-9.7  | Implementar asignación validada           | CA-9.2, CA-9.3, CA-9.4 y CA-9.7 pasan                                   |
| T-9.8  | Implementar visibilidad y filtro público  | CA-9.5 y CA-9.6 pasan                                                   |
| T-9.9  | Migración/conciliación                    | No quedan especialidades libres sin revisar ni equivalencias inventadas |
| T-9.10 | Pruebas de privacidad y compatibilidad    | Padrón/credencial/perfiles existentes no se degradan                    |

No se inician T-9.5 a T-9.10 antes de la aprobación de la etapa.
