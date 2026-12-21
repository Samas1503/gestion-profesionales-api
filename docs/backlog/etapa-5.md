# Backlog — Etapa 5, gestión económica

Estado al 2026-12-09: **no iniciada** y fuera del entregable de la fase 1. Hay tablas iniciales del schema de fundación, pero no hay flujos ni endpoints implementados. No implementar hasta que se pida esta etapa.

## Antes de implementar

- [ ] Definir con tesorería qué cuotas, fondos, gastos y reportes se controlan, sin volcar aranceles ni valores en el repositorio.
- [ ] Cerrar las preguntas PA-5.x: corrección por contra-asiento o edición, catálogo de conceptos, relación entre cuota e ingreso, fechas futuras y visibilidad del profesional.
- [ ] Conseguir datos reales de validación fuera del repo y acordar cómo tesorería los contrasta.
- [ ] Revisar la interacción con borrado lógico, auditoría y matriz de permisos antes de escribir endpoints.

## Implementación pendiente

- [ ] Registrar un ingreso o un gasto.
- [ ] Consultar el estado de fondos como suma de movimientos.
- [ ] Consultar la cuota de cada matriculado, con el período y los estados que se definan.
- [ ] Cargar datos reales y dejar que tesorería los valide.
- [ ] No hardcodear aranceles. `monto` de la cuota sigue nulo hasta que el Colegio lo fije fuera de este repo.

Criterios: [etapa 5](../roadmap/etapa-5-gestion-economica.md) y [spec](../specs/etapa-5-gestion-economica.md).
