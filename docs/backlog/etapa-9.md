# Backlog — Etapa 9, especialidades en los perfiles (planificada)

Estado al 2026-12-14: **planificada, no iniciada**. No implementar hasta la aprobación de la etapa. La reunión del 2026-12-13 confirmó que al inicio los perfiles no muestran especialidades y que esta activación queda diferida por [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md). No hay catálogo de especialidades, endpoints de gestión, asignaciones ni filtro público implementados.

## Decisiones de diseño ya cerradas

- [x] Ubicación en el roadmap: etapa futura posterior a la etapa 6.
- [x] La etapa activa lo diferido por ADR 0022.
- [x] Ejemplos mencionados: pie diabético, heridas, ortopodología y biomecánica; no son la lista definitiva.
- [x] La lista completa la envía presidencia: PA-9.1.
- [x] Permiso fijado: `especialidad.gestionar` con presidencia Sí, secretaría Sí y `administrador_institucion` A definir.
- [x] El profesional no se autoasigna especialidades sin validación.
- [x] La validación debe ser coherente con la formación del legajo; las especializaciones importan más que los cursos.
- [x] Las especialidades validadas se mostrarán en perfiles y padrón, y el portal tendrá filtro/búsqueda por especialidad.

## Trabajo preliminar pendiente

- [ ] Cerrar PA-9.1: lista completa, etiquetas públicas, orden y respaldo esperado por especialidad.
- [ ] Decidir el diseño final del catálogo. Propuesta recomendada: catálogo base de plataforma con ajustes por tenant, coherente con el patrón del anexo B de la etapa 4 pero separado de los catálogos clínicos; alternativa: catálogo por tenant.
- [ ] Definir la regla exacta de validación contra formación/respaldos y su relación con `formacion.validar`.
- [ ] Verificar el estado real de la migración de formación antes de implementar: la especificación actualizada de la etapa 1 define `especializacion`, `diploma`, `curso` y `otro`, pero la migración tenant vigente al 2026-12-14 todavía usa la clasificación anterior; no se infieren equivalencias automáticas.
- [ ] Reconciliar la preparación técnica existente: `profesionales.especialidades text[]` ya fue diseñado en el plan de fase 1 y existe en migraciones tenant; decidir compatibilidad, migración o deprecación.
- [ ] Verificar antes de implementar que contrato, mappers, funciones y vistas sigan sin exponer `especialidades` conforme a ADR 0022; reintroducir la clave solo con el contrato aprobado de esta etapa.
- [ ] Definir historial y revocación de asignaciones, minimización pública y auditoría.
- [ ] Recién después escribir contrato, modelo de datos, migraciones, endpoints, backfill/conciliación y tests de permisos/privacidad.

Criterios: [etapa 9](../roadmap/etapa-9-especialidades-en-perfiles.md) y [spec](../specs/etapa-9-especialidades-en-perfiles.md).
