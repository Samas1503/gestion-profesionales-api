# Etapa 8 — Simulador 3D ampliado: impacto en el resto del cuerpo

Estado al 2026-12-24: **planificada, no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

La reunión del 2026-12-13 dejó como función futura ampliar el simulador 3D del pie de la etapa 4 hacia un modelo de cuerpo completo que muestre el posible impacto de afecciones del pie en otras zonas. El ejemplo mencionado fue mala pisada y columna, pendiente de validación clínica.

## Objetivo previsto

Cuando se apruebe, ofrecer al profesional una visualización educativa y de apoyo clínico con correlaciones curadas, versionadas y con fuentes. No es un diagnóstico automatizado, no calcula probabilidades y no escribe por sí solo en la historia clínica.

La etapa no agrega permisos nuevos: usa `historia.leer` y `historia.escribir` de la etapa 4. El código interno de afecciones nunca se muestra a pacientes ni público.

## Alcance previsto

- Solo a nivel funcional: cuerpo completo 3D, correlaciones curadas por expertos, fuentes visibles, capa educativa y capa contextual sobre historias propias.
- Sin modelo de zonas corporales definido todavía; extender el catálogo será una decisión posterior.
- Sin endpoints, migraciones, catálogos, correlaciones ni frontend por ahora.
- Pendiente: PA-8.1 fuentes clínicas del impacto corporal y validación por matriculados expertos, coordinada con PA-4.12.

Detalle en la [spec de la etapa 8](../specs/etapa-8-simulador-3d-ampliado.md).
