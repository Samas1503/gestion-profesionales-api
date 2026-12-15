# ADR 0022 — Especialidades diferidas en los perfiles profesionales

Estado: aceptada

Fecha: 2026-12-14

## Contexto

En la reunión del 2026-12-13 el Colegio decidió que, al inicio, los perfiles **no muestran especialidades**: todos los matriculados ejercen podología general. La activación queda para la etapa 9, planificada y no aprobada para implementación, con catálogo de especialidades gestionado por el Colegio (`especialidad.gestionar`; la lista la envía presidencia, PA-9.1). Ver [resumen de la reunión](../referencias/reunion-2026-12-13.md) y [spec de la etapa 9](../specs/etapa-9-especialidades-en-perfiles.md).

El modelo físico ya tiene el campo: la adenda del legajo ([plan de fase 1, §7 bis](../plan-fase-1.md)) agregó `profesionales.especialidades text[]` con default vacío, el importador lo mapea desde las planillas y el contrato vigente lo expone como clave requerida en `PerfilPublicoResumen` y lo incluye en `ProfesionalDetalle` y `LegajoPropio`. Es decir, la implementación heredada de la adenda publica un dato que la operación real todavía no usa: en la práctica el arreglo estaría vacío o uniforme para todo el padrón.

Mostrar una lista vacía o el mismo valor «podología general» repetido en cada perfil no informa nada al público, ensucia el contrato y crea una expectativa de filtrado por especialidad que el Colegio no puede sostener. Borrar la columna, en cambio, sería una migración destructiva innecesaria: la etapa 9 la va a necesitar y las planillas del Colegio ya la alimentan.

## Decisión

1. **Ninguna respuesta de la API expone especialidades al inicio.** La clave `especialidades` se quita de los contratos `PerfilPublicoResumen`, `PerfilPublico`, `ProfesionalDetalle` y `LegajoPropio`, y las funciones `SECURITY DEFINER` de perfiles públicos dejan de devolverla. No se reemplaza por un valor fijo ni por un arreglo vacío permanente: la clave directamente no existe en la respuesta hasta la etapa 9.
2. **La ficha del legajo tampoco muestra especialidades** ni las edita: no hay carga ni visualización en ninguna vista, interna o pública, hasta la etapa 9.
3. **El campo físico se conserva** en `profesionales.especialidades` sin uso operativo: no se elimina la columna y el importador puede seguir guardando lo que traiga la planilla, pero ese dato queda inerte, sin exposición, hasta que la etapa 9 defina el catálogo y la migración de valores.
4. La activación es obra de la [etapa 9](../specs/etapa-9-especialidades-en-perfiles.md): catálogo de especialidades, asignación al legajo con `especialidad.gestionar` y exposición en los perfiles. Esa etapa decide si los valores históricos importados se migran al catálogo o se descartan.
5. Esta decisión **no** afecta a `plantillas_hc.especialidad` del [anexo B de la etapa 4](../specs/etapa-4-anexo-b-plantillas-configurables.md): ese campo es la especialidad a la que aplica una plantilla de historia clínica (`podologia` en la primera instancia), un concepto de configuración clínica distinto de la especialidad declarada en el perfil del profesional.

## Consecuencias

- El contrato cambia con breaking change sobre la adenda: `PerfilPublicoResumen` deja de requerir `especialidades`. Es aceptable porque el lanzamiento con datos reales todavía no ocurrió y el frontend consume el mismo contrato versionado.
- El filtrado final vuelve a ser trabajo del mapper: la lista blanca de campos públicos simplemente no incluye la clave, y un test de contrato verifica su ausencia igual que verifica la ausencia de DNI o contacto.
- El importador conserva el mapeo de `especialidades` sin cambios: el dato puede existir en base sin exponerse, igual que otros campos internos del legajo.
- Si el Colegio adelanta o modifica la decisión, la activación sigue siendo la etapa 9 o una revisión explícita de esta ADR; no se expone el campo «de yapa» en ninguna otra etapa.
- El agregado estadístico interno por especialidad que pudiera existir en el panel de inicio queda sin sentido mientras todos ejercen podología general; su tratamiento se resuelve con la especificación del panel de la etapa 1, no en los perfiles.

## Alternativas descartadas

- **Mostrar «Podología general» fija en todos los perfiles.** Es un dato uniforme que no informa, y convierte una circunstancia transitoria en un dato inventado del dominio.
- **Exponer el arreglo tal cual (vacío o con valores de planilla sin validar).** Lo vacío es ruido de contrato y lo cargado sin catálogo ni validación expone texto libre no verificado por el Colegio en una superficie pública.
- **Eliminar la columna y el mapeo del importador.** Migración destructiva innecesaria: la etapa 9 necesita el campo y la planilla ya lo trae.
- **Mostrar especialidades solo en la ficha interna del legajo.** La reunión no distinguió vistas: sin catálogo ni validación, tampoco aporta al circuito interno y agrega superficie de edición sin gobierno de datos.
