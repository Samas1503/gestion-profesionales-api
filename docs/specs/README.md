# Specs por etapa

**Estado al 2026-12-24:** las etapas 0, 1, 2 (Oleada 1) y 3 están implementadas y desplegadas en producción dentro del alcance verificado. Etapas 4 y 5 no iniciadas (solo specs y stubs donde aplique); etapas 6 a 10 planificadas/propuestas y no implementadas. El estado operativo vigente está en [../CEREBRO.md](../CEREBRO.md) y el backlog corto en [../backlog/](../backlog/).

## Qué es esta carpeta

El [roadmap](../roadmap.md) y los archivos de `docs/roadmap/` dicen **qué** promete cada etapa. Las specs de esta carpeta dicen **cómo** se implementa y cómo se verifica. Las tareas `T-x.y` expanden el backlog. Los diagramas de análisis y diseño están en [analisis-y-diseno](../analisis-y-diseno/README.md).

Las specs conservan decisiones y escenarios verificables incluso cuando una parte todavía no está implementada. Por eso una spec puede describir un objetivo completo y, al mismo tiempo, marcar una iteración como pendiente. Para saber qué responde hoy la API no se usa una tabla manual duplicada: se verifican `src/`, las migraciones, los tests y el contrato.

## Fuentes de verdad para el contrato

1. [`docs/openapi/v1.yaml`](../openapi/v1.yaml) es el contrato compartido con el frontend. En operaciones implementadas debe coincidir con el runtime y tiene tests de documentación/contrato.
2. [`docs/seguridad/matriz-roles-permisos.md`](../seguridad/matriz-roles-permisos.md) se genera desde `src/modules/permisos/matriz.ts`; no se edita a mano.
3. [`docs/matriz-endpoints-roles.md`](../matriz-endpoints-roles.md) se genera desde las rutas y metadata runtime; tiene e2e de coherencia.
4. Las secciones 7 de las specs explican la intención y los invariantes de negocio. Si una operación de una etapa no implementada aparece en OpenAPI, debe llevar `x-implementado: false` o la aclaración correspondiente.

## Índice y estado

1. [Etapa 0 — Fundación y arquitectura](etapa-0-fundacion-arquitectura.md): implementada y desplegada en producción; pendiente endurecimiento operativo menor.
   - [Anexo — Auditoría global](etapa-0-anexo-auditoria.md): implementada en el alcance actual, con separación tenant/plataforma.
   - [Anexo — Borrado lógico](etapa-0-anexo-borrado-logico.md): implementado en los recursos del alcance actual.
   - [Anexo — Usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md): implementado; nombres ejecutables en `matriz.ts` y documento generado.
   - [Anexo — Lanzamiento: dominio y almacenamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md): driver local/R2 implementado y R2/dominio configurados en producción; quedan endurecimientos operativos.
2. [Etapa 1 — Legajos y credencial](etapa-1-legajos-y-credencial.md): implementada y desplegada en producción, incluido el listado interno de credenciales y su migración RLS ya aplicada.
3. [Etapa 2 — Agenda de turnos](etapa-2-agenda-de-turnos.md): Oleada 1 implementada y desplegada; Oleada 2 de tipos de turno y validación/código de pacientes especificada sin implementar.
   - [Anexo — Google Calendar](etapa-2-anexo-google-calendar.md): implementado en backend; insumos externos/KMS pendientes.
4. [Etapa 3 — Portal público](etapa-3-portal-publico.md): implementada y desplegada en producción.
   - [Anexo — Convocatorias, inscripciones y disertantes](etapa-3-anexo-inscripciones-y-convocatorias.md): especificado, sin implementar.
   - [Anexo — Quejas y sugerencias](etapa-3-anexo-quejas-y-sugerencias.md): implementado en backend.
5. [Etapa 4 — Historia clínica](etapa-4-historia-clinica.md): no iniciada; solo stubs denegados y diseño.
   - [Anexo A — Mapa corporal y afecciones (CIE-10)](etapa-4-anexo-mapa-corporal-y-afecciones.md): especificado.
   - [Anexo C — Código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md): especificado.
   - [Anexo B — Plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md): especificado.
6. [Etapa 5 — Gestión económica](etapa-5-gestion-economica.md): no iniciada; solo stub denegado y diseño.
7. [Etapa 6 — Comisión por uso del sistema](etapa-6-comision-por-uso.md): **planificada, no implementar hasta su aprobación**.
8. [Etapa 7 — Dictado por voz de la historia clínica con IA propia](etapa-7-dictado-por-voz-con-ia-propia.md): **planificada, después de la etapa 6**.
9. [Etapa 8 — Simulador 3D ampliado](etapa-8-simulador-3d-ampliado.md): **planificada, después de la etapa 6**.
10. [Etapa 9 — Especialidades en los perfiles](etapa-9-especialidades-en-perfiles.md): **planificada, después de la etapa 6**.
11. [Etapa 10 — Correos institucionales](etapa-10-correos-institucionales.md): **propuesta registrada; no implementar hasta aprobación y decisión de proveedor**.

## Cómo se lee una spec

Las specs usan estas convenciones:

- `HU-x.y`: historia de usuario de la etapa `x`.
- `RN-x.y`: regla de negocio.
- `CA-x.y`: criterio de aceptación de la propuesta, en el orden de `docs/roadmap/`.
- `RT-0.y`: requisito transversal de etapa 0.
- `PA-x.y`: pregunta abierta.
- `T-x.y`: tarea de implementación.
- **Dado / Cuando / Entonces** describe un caso convertible en test: actor, estado inicial, request concreto, status y cuerpo esperado.
- Una celda **A definir** de la matriz conceptual significa sin acceso hasta que se cierre la pregunta; en la implementación es ausencia de permiso y por tanto denegación.
- “Cambios al contrato” significa actualizar `docs/openapi/v1.yaml` en el mismo cambio que implementa el endpoint.
- Ejemplos ficticios oficiales: matrículas `MP-FIC-*`, DNI de prueba reservados y nombres inventados. No copiar datos reales.

## Verificación ejecutable actual

La cobertura real se organiza por módulo dentro de `test/`; estos son los puntos de entrada principales al 2026-12-24:

| Área                                                   | Verificación principal                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Fundación, pipeline, health, idempotencia y throttling | `test/e2e/fundacion/`                                                        |
| Acceso propio, auth dev, sesión y vinculación Google   | `test/e2e/acceso/`, `test/e2e/auth/`                                         |
| Arquitectura y schemas                                 | `test/architecture/`                                                         |
| Permisos, usuarios y documento generado                | `test/permisos/`                                                             |
| RLS por tenant/rol                                     | `test/rls/`                                                                  |
| Auditoría y borrado lógico                             | `test/auditoria/`, `test/borrado-logico/`                                    |
| Contrato y documentación OpenAPI                       | `test/contract/`                                                             |
| Matriz endpoint × rol                                  | `test/e2e/matriz-roles/`                                                     |
| Archivos y almacenamiento local/R2                     | `test/unit/archivos/`                                                        |
| Legajos, autoedición, documentos y formación           | `test/e2e/profesionales/`, `test/e2e/documentos/`, `test/e2e/formacion/`     |
| Credenciales                                           | `test/e2e/credenciales/`, `test/unit/credenciales/`                          |
| Agenda, portal del paciente, SSE y notificaciones      | `test/e2e/turnos/`, `test/e2e/portal-paciente/`, `test/e2e/notificaciones/`  |
| Google Calendar                                        | `test/e2e/integracion-calendario/`, `test/unit/integracion-calendario/`      |
| Portal público, contenidos y estadísticas              | `test/e2e/portal-publico/`, `test/e2e/contenidos/`, `test/e2e/estadisticas/` |
| Solicitudes de matriculación                           | `test/e2e/solicitudes-matriculacion/`                                        |
| Importador de legajos                                  | `test/importador/`                                                           |
| Disparo serverless de workers                          | `test/e2e/interno/`                                                          |

Comandos de verificación del repo: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`. En máquinas con memoria justa puede ser necesario limitar workers de Jest; eso no cambia el resultado funcional.

## Inconsistencias históricas con el frontend

El primer borrador de esta carpeta tenía una tabla de diferencias con el frontend inicial. Ya no se mantiene acá porque quedó desactualizada y duplicaba el contrato. La integración vigente se coordina por [`docs/openapi/v1.yaml`](../openapi/v1.yaml), [../contrato-api.md](../contrato-api.md) y el cerebro del frontend. Las preguntas funcionales siguen en [../preguntas-abiertas.md](../preguntas-abiertas.md).

## Fuera de las etapas implementadas

Videoconsultas, campañas, historia clínica, economía, comisión de plataforma, IA, simulador ampliado, especialidades y correos institucionales quedan fuera del alcance implementado actual hasta su aprobación explícita. Ver [vision-y-alcance.md](../vision-y-alcance.md).
