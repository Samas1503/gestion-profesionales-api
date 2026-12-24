# Roadmap

Cinco etapas, en el orden de la propuesta, más una sexta etapa planificada para unos 12 meses después de la puesta en marcha (comisión por uso del sistema). La reunión del 2026-12-13 con el Colegio agregó tres etapas futuras (7, 8 y 9), planificadas para después de la etapa 6; el resumen está en [referencias/reunion-2026-12-13.md](referencias/reunion-2026-12-13.md). La etapa 10 (correos institucionales) quedó registrada como propuesta el 2026-12-14. Se pueden ajustar con el Colegio. Cada una se entrega probada y con una capacitación breve a quien la vaya a usar. La capacitación es trabajo operativo, no un módulo de esta API.

La fundación técnica se sigue como etapa 0 en las specs. [plan-fase-1.md](plan-fase-1.md) queda como referencia histórica de la primera demo: sus fechas ya pasaron y la etapa 2 fue implementada después. El estado vigente se verifica contra código, migraciones, tests y [CEREBRO.md](CEREBRO.md).

| Etapa | Nombre                                                                                                                                                                                                              | Estado del backend al 2026-12-24                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Fundación técnica ([spec](specs/etapa-0-fundacion-arquitectura.md))                                                                                                                                                 | Implementada y desplegada en producción; pendiente solo endurecimiento operativo menor                                                    |
| 1     | [Legajos digitales y credencial con QR](roadmap/etapa-1-legajos-y-credencial.md)                                                                                                                                    | Implementada y desplegada en producción, incluido `GET /v1/credenciales` y la migración RLS ya aplicada en Neon producción                |
| 2     | [Agenda de turnos](roadmap/etapa-2-agenda-de-turnos.md)                                                                                                                                                             | Oleada 1 implementada y desplegada en producción; Oleada 2 (tipos de turno y validación/código de pacientes) especificada sin implementar |
| 3     | [Portal público, cursos y eventos](roadmap/etapa-3-portal-publico.md)                                                                                                                                               | Implementada y desplegada en producción; convocatorias/inscripciones especificadas sin implementar                                        |
| 4     | [Historia clínica digital](roadmap/etapa-4-historia-clinica.md)                                                                                                                                                     | No iniciada; specs y anexos actualizados; solo stubs 501/contrato objetivo donde aplique                                                  |
| 5     | [Gestión económica](roadmap/etapa-5-gestion-economica.md)                                                                                                                                                           | No iniciada; solo stubs 501/contrato objetivo donde aplique                                                                               |
| 6     | [Comisión por uso del sistema](roadmap/etapa-6-comision-por-uso.md): suscripción de plataforma por asociado activo, con contratos semestrales o anuales y facturas mensuales por institución                        | Planificada (~1 año). No implementar hasta su aprobación                                                                                  |
| 7     | [Dictado por voz de la historia clínica con IA propia](roadmap/etapa-7-dictado-por-voz-con-ia-propia.md)                                                                                                            | Planificada (después de la etapa 6). No implementar hasta su aprobación                                                                   |
| 8     | [Simulador 3D ampliado: impacto en el resto del cuerpo](roadmap/etapa-8-simulador-3d-ampliado.md)                                                                                                                   | Planificada (después de la etapa 6). No implementar hasta su aprobación                                                                   |
| 9     | [Especialidades en los perfiles](roadmap/etapa-9-especialidades-en-perfiles.md)                                                                                                                                     | Planificada (después de la etapa 6). No implementar hasta su aprobación                                                                   |
| 10    | [Correos institucionales](roadmap/etapa-10-correos-institucionales.md): casilla real por profesional, gestionada desde el panel a través de un proveedor de correo con API, multi-institución por dominio de tenant | Propuesta registrada. No implementar hasta su aprobación y la decisión de proveedor                                                       |

«Implementada» significa que el backend tiene el flujo desplegado desde `main` con migraciones aplicadas y tests; no implica que cada integración externa opcional esté configurada ni que la iteración especificada posterior esté hecha. Al 2026-12-24 `main` y `dev` están alineados tras la promoción PR #20 y el deploy del commit `ffad70681e12b0b290dec33fa9e1972047a4e643`. El detalle operativo está en [CEREBRO.md](CEREBRO.md).

Backlog por etapa, en forma de lista para issues: [etapa 0](backlog/etapa-0.md), [etapa 1](backlog/etapa-1.md), [etapa 2](backlog/etapa-2.md), [etapa 3](backlog/etapa-3.md), [etapa 4](backlog/etapa-4.md), [etapa 5](backlog/etapa-5.md), [etapa 6](backlog/etapa-6.md) (planificada), [etapa 7](backlog/etapa-7.md), [etapa 8](backlog/etapa-8.md) y [etapa 9](backlog/etapa-9.md) (planificadas), [etapa 10](backlog/etapa-10.md) (propuesta).

## Specs verificables

La carpeta [specs](specs/README.md) detalla cómo se implementa y cómo se prueba cada etapa. Incluye la etapa 0 de fundación, que no pertenece a la propuesta pero es prerequisito técnico.

| Etapa | Spec                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------- |
| 0     | [Fundación y arquitectura](specs/etapa-0-fundacion-arquitectura.md)                                                  |
| 1     | [Legajos digitales y credencial con QR](specs/etapa-1-legajos-y-credencial.md)                                       |
| 2     | [Agenda de turnos](specs/etapa-2-agenda-de-turnos.md)                                                                |
| 3     | [Portal público, cursos y eventos](specs/etapa-3-portal-publico.md)                                                  |
| 4     | [Historia clínica digital](specs/etapa-4-historia-clinica.md)                                                        |
| 5     | [Gestión económica](specs/etapa-5-gestion-economica.md)                                                              |
| 6     | [Comisión por uso del sistema](specs/etapa-6-comision-por-uso.md) (planificada, no implementar hasta su aprobación)  |
| 7     | [Dictado por voz con IA propia](specs/etapa-7-dictado-por-voz-con-ia-propia.md) (planificada)                        |
| 8     | [Simulador 3D ampliado](specs/etapa-8-simulador-3d-ampliado.md) (planificada)                                        |
| 9     | [Especialidades en los perfiles](specs/etapa-9-especialidades-en-perfiles.md) (planificada)                          |
| 10    | [Correos institucionales](specs/etapa-10-correos-institucionales.md) (propuesta, no implementar hasta su aprobación) |

Después de la etapa 6, la reunión del 2026-12-13 definió las etapas 7, 8 y 9 (arriba). Otras funciones mencionadas alguna vez, como videoconsultas y lo que hoy tiene Geblix, no están en este roadmap.

El detalle de turnos, que cruza la propuesta con la referencia en video, está en [modulos/turnos.md](modulos/turnos.md).
