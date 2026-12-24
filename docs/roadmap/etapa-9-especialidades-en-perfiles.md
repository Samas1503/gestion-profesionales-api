# Etapa 9 — Especialidades en los perfiles

Estado al 2026-12-24: **planificada, no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

La reunión del 2026-12-13 decidió diferir las especialidades al inicio: todos ejercen podología general, pero ninguna respuesta ni vista expone especialidades hasta que esta etapa sea aprobada. Ver [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md).

## Objetivo previsto

Cuando se apruebe, activar especialidades validadas en los perfiles y en el padrón, con filtro o búsqueda por especialidad en el portal. Ejemplos mencionados: pie diabético, heridas, ortopodología y biomecánica; la lista completa la envía presidencia en PA-9.1.

Las asignaciones las validan presidencia o secretaría con `especialidad.gestionar`; el profesional no se autoasigna especialidades. La validación debe ser coherente con la formación del legajo, donde las especializaciones pesan más que los cursos.

## Alcance previsto

- Solo a nivel funcional: catálogo controlado de especialidades, asignación validada al legajo, visibilidad pública y filtro en el portal.
- Propuesta de diseño: catálogo base de plataforma con ajustes por tenant, inspirado en los catálogos del anexo B de la etapa 4 pero separado de los catálogos clínicos.
- Sin endpoints, migraciones, catálogos, seeds ni cambios de contrato por ahora.
- Pendiente: PA-9.1 lista de especialidades enviada por presidencia.

Detalle en la [spec de la etapa 9](../specs/etapa-9-especialidades-en-perfiles.md).
