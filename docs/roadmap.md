# Roadmap

Cinco etapas, en el orden de la propuesta, más una sexta etapa planificada para unos 12 meses después de la puesta en marcha (cuotas y auditoría de pagos). Se pueden ajustar con el Colegio. Cada una se entrega probada y con una capacitación breve a quien la vaya a usar. La capacitación es trabajo operativo, no un módulo de esta API.

Esta fundación no cierra ninguna etapa. El estado de abajo es el del backend.

| Etapa | Nombre                                                                               | Estado del backend                                       |
| ----- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| 1     | [Legajos digitales y credencial con QR](roadmap/etapa-1-legajos-y-credencial.md)     | No iniciada. Hay tablas y rutas 501                      |
| 2     | [Agenda de turnos](roadmap/etapa-2-agenda-de-turnos.md)                              | No iniciada. Hay schema, exclusión de solapes y spec     |
| 3     | [Portal público, cursos y eventos](roadmap/etapa-3-portal-publico.md)                | No iniciada                                              |
| 4     | [Historia clínica digital](roadmap/etapa-4-historia-clinica.md)                      | No iniciada                                              |
| 5     | [Gestión económica: ingresos, gastos y fondos](roadmap/etapa-5-gestion-economica.md) | No iniciada                                              |
| 6     | [Cuotas y auditoría de pagos](roadmap/etapa-6-cuotas-y-auditoria.md)                 | Planificada (~1 año). No implementar hasta su aprobación |

Backlog por etapa, en forma de lista para issues: [etapa 1](backlog/etapa-1.md), [etapa 2](backlog/etapa-2.md), [etapa 3](backlog/etapa-3.md), [etapa 4](backlog/etapa-4.md), [etapa 5](backlog/etapa-5.md), [etapa 6](backlog/etapa-6.md) (planificada).

## Specs verificables

La carpeta [specs](specs/README.md) detalla cómo se implementa y cómo se prueba cada etapa. Incluye la etapa 0 de fundación, que no pertenece a la propuesta pero es prerequisito técnico.

| Etapa | Spec                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------- |
| 0     | [Fundación y arquitectura](specs/etapa-0-fundacion-arquitectura.md)                                                  |
| 1     | [Legajos digitales y credencial con QR](specs/etapa-1-legajos-y-credencial.md)                                       |
| 2     | [Agenda de turnos](specs/etapa-2-agenda-de-turnos.md)                                                                |
| 3     | [Portal público, cursos y eventos](specs/etapa-3-portal-publico.md)                                                  |
| 4     | [Historia clínica digital](specs/etapa-4-historia-clinica.md)                                                        |
| 5     | [Gestión económica: ingresos, gastos y fondos](specs/etapa-5-gestion-economica.md)                                   |
| 6     | [Cuotas y auditoría de pagos](specs/etapa-6-cuotas-y-auditoria.md) (planificada, no implementar hasta su aprobación) |

Después de las seis etapas, la reunión mencionó videoconsultas y otras funciones que hoy tiene Geblix. No están en este roadmap.

El detalle de turnos, que cruza la propuesta con la referencia en video, está en [modulos/turnos.md](modulos/turnos.md).
