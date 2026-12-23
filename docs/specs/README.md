# Specs por etapa

**Estado:** especificadas; implementación de las etapas 0, 1 y 3 en curso sobre PGlite.

**Actualizado:** 2026-12-09. El estado real y los pendientes están en [../CEREBRO.md](../CEREBRO.md).

## Qué es esta carpeta

El [roadmap](../roadmap.md) y los archivos de `docs/roadmap/` dicen **qué** promete cada etapa. Las specs de esta carpeta dicen **cómo** se implementa y cómo se verifica. No reemplazan el contrato: los cambios al contrato se aplican a `docs/openapi/v1.yaml` en el mismo PR que implementa cada endpoint, como indica [AGENT.md](../AGENT.md).

Las tareas `T-x.y` expanden el [backlog](../backlog/). El backlog sigue siendo la lista corta para issues.

Los diagramas de análisis y diseño están en [analisis-y-diseno](../analisis-y-diseno/README.md).

## Índice

1. [Etapa 0 — Fundación y arquitectura](etapa-0-fundacion-arquitectura.md): plataforma transversal, Neon, auth, errores, pruebas y contrato.
   - [Anexo — Auditoría global](etapa-0-anexo-auditoria.md): toda acción con usuario, hora con zona e IP; append-only.
   - [Anexo — Borrado lógico](etapa-0-anexo-borrado-logico.md): columnas `eliminado_*`, sin DELETE físico, restauración.
   - [Anexo — Usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md): modelo, matriz en [roles-y-permisos](../roles-y-permisos.md), tres capas.
   - [Anexo — Lanzamiento: dominio y almacenamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md): dominio propio requerido para credenciales reales y almacenamiento en la nube de imágenes y fotos.
2. [Etapa 1 — Legajos y credencial](etapa-1-legajos-y-credencial.md): legajos, documentación, credencial QR, verificación e importación.
3. [Etapa 2 — Agenda de turnos](etapa-2-agenda-de-turnos.md): disponibilidad, reserva, agenda, recordatorios y webhook.
   - [Anexo — Google Calendar](etapa-2-anexo-google-calendar.md): OAuth por profesional, calendario secundario, cifrado envelope de tokens, sincronización unidireccional y operación.
4. [Etapa 3 — Portal público](etapa-3-portal-publico.md): padrón, autoridades, legislación, cursos y eventos.
   - [Anexo — Convocatorias, inscripciones y disertantes](etapa-3-anexo-inscripciones-y-convocatorias.md): cursos dictados por externos, convocatoria con destinatarios, registro de inscripciones y comprobante interno integrado con finanzas. Especificado, sin implementar.
   - [Anexo — Quejas y sugerencias](etapa-3-anexo-quejas-y-sugerencias.md): pestaña interna solo para directivos, según la reunión del 2026-12-13.
5. [Etapa 4 — Historia clínica](etapa-4-historia-clinica.md): pacientes, historias, entradas, fichas e inalterabilidad.
   - [Anexo A — Mapa corporal y afecciones (CIE-10)](etapa-4-anexo-mapa-corporal-y-afecciones.md): catálogo versionado de códigos y zonas, registro append-only de afecciones y tiempo real por SSE.
   - [Anexo C — Código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md): 30 símbolos propios, complementarios del CIE-10, solo para profesionales.
   - [Anexo B — Plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md): historia clínica genérica por plantillas versionadas; el Colegio de Jujuy es la primera instancia.
6. [Etapa 5 — Gestión económica](etapa-5-gestion-economica.md): movimientos, resumen de fondos, cuotas e importación.
7. [Etapa 6 — Comisión por uso del sistema](etapa-6-comision-por-uso.md): **planificada, no implementar hasta su aprobación (~1 año)**. Suscripción de plataforma por asociado activo, con contratos semestrales o anuales por institución y facturas mensuales con una línea por asociado activo; cobro por Mercado Pago planificado. El reporte entre instituciones es solo del administrador de la plataforma; cada institución ve en solo lectura sus contratos y facturas. Hoy solo un plan.
8. [Etapa 7 — Dictado por voz de la historia clínica con IA propia](etapa-7-dictado-por-voz-con-ia-propia.md): **planificada, después de la etapa 6; no implementar hasta su aprobación**. Cada profesional conecta y paga su propia suscripción de IA; el texto dictado entra como borrador revisado por el profesional.
9. [Etapa 8 — Simulador 3D ampliado](etapa-8-simulador-3d-ampliado.md): **planificada, después de la etapa 6**. Impacto de las afecciones del pie en el resto del cuerpo, con correlaciones curadas por profesionales expertos.
10. [Etapa 9 — Especialidades en los perfiles](etapa-9-especialidades-en-perfiles.md): **planificada, después de la etapa 6**. Activa lo diferido por el ADR 0022: especialidades validadas en los perfiles y el padrón.

Plan de trabajo de esta rama: [plan-specs-etapas.md](plan-specs-etapas.md).

## Cómo se lee una spec

Cada spec tiene las mismas 15 secciones:

1. Objetivo y alcance
2. Dentro / fuera de alcance
3. Roles
4. Historias de usuario con criterios Dado/Cuando/Entonces
5. Reglas de negocio
6. Cambios al modelo de datos
7. Endpoints de la API
8. Validaciones y errores
9. Seguridad y privacidad
10. Requisitos no funcionales
11. Estrategia de tests
12. Dependencias
13. Riesgos y mitigaciones
14. Preguntas abiertas
15. Desglose de tareas

Convenciones:

- `HU-x.y`: historia de usuario de la etapa `x`.
- `RN-x.y`: regla de negocio.
- `CA-x.y`: criterio de aceptación de la propuesta, en el orden de `docs/roadmap/`.
- `RT-0.y`: requisito transversal de etapa 0.
- `PA-x.y`: pregunta abierta.
- `T-x.y`: tarea de implementación.
- **Dado / Cuando / Entonces** describe un caso convertible en test: actor, estado inicial, request concreto, status y cuerpo esperado.
- Una celda **A definir** de la matriz de roles significa sin acceso hasta que se cierre la pregunta.
- “Cambios al contrato” indica trabajo que debe aplicarse a `docs/openapi/v1.yaml` en el mismo PR que implementa cada endpoint. La sincronización pendiente se registra en [../CEREBRO.md](../CEREBRO.md).
- Ejemplos ficticios oficiales: matrícula `MP-0000`; nombre `Ana Ejemplo` o `Profesional de prueba`; DNI `00000000`; teléfono `+540000000000`; email `persona@ejemplo.invalid`. Nunca se documenta un monto concreto: se usa el placeholder `<monto>` o `null`.

## Mapa de dependencias

```mermaid
flowchart LR
  E0[Etapa 0 Fundación] --> E1[Etapa 1 Legajos]
  E1 --> E2[Etapa 2 Turnos]
  E1 --> E3[Etapa 3 Portal]
  E1 --> E5[Etapa 5 Economía]
  E1 --> E4[Etapa 4 Historia clínica]
  E2 --> E4
  SA[Supabase Auth] --> E0
  NE[Neon] --> E0
  WA[Proveedor WhatsApp] --> E2
  GO[Google Calendar] -. opcional por profesional .-> E2
  ST[Almacén de archivos] -. bloquea partes .-> E1
  ST -. bloquea partes .-> E3
  ST -. bloquea partes .-> E4
```

Etapa 3 puede avanzar en paralelo con etapa 2 una vez cerrada etapa 1.

## Matriz de trazabilidad

| Requisito | HU                                       | Endpoint(s)                                                            | Test(s) sugerido(s)                                                              |
| --------- | ---------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| RT-0.1    | HU-0.1, HU-0.2, HU-0.3                   | `GET /v1/auth/me`, rutas autenticadas                                  | `test/e2e/auth.e2e-spec.ts`                                                      |
| RT-0.2    | HU-0.3, HU-0.9                           | todas las rutas de negocio                                             | `test/rls/tenants.rls-spec.ts`, `test/integration/transaction-runner.spec.ts`    |
| RT-0.3    | HU-0.1, HU-0.6                           | todas                                                                  | `test/unit/problem-details.filter.spec.ts`                                       |
| RT-0.4    | HU-0.7, HU-0.8                           | `/docs`, `/reference`, `/docs/openapi.json`                            | `test/contract/openapi.contract.spec.ts`                                         |
| RT-0.5    | HU-0.10                                  | operaciones sensibles                                                  | `test/integration/auditoria.spec.ts`                                             |
| RT-0.6    | HU-0.11, HU-0.14                         | rutas públicas                                                         | `test/e2e/throttler.e2e-spec.ts`, `test/e2e/ip-cliente.e2e-spec.ts`              |
| RT-0.7    | HU-0.5, HU-0.12                          | `GET /health/ready`                                                    | `test/unit/config.spec.ts`, `test/e2e/health.e2e-spec.ts`                        |
| RT-0.8    | HU-0.4, HU-0.9                           | conexión de base                                                       | `test/rls/roles.spec.ts`                                                         |
| RT-0.9    | HU-0.13                                  | n/a                                                                    | `test/architecture/capas.spec.ts`                                                |
| CA-1.1    | HU-1.1, HU-1.12, HU-1.14                 | `GET /v1/profesionales`, `GET /v1/profesionales/yo`, `GET /v1/auth/me` | `test/e2e/profesionales.e2e-spec.ts`, `test/e2e/legajo-propio.e2e-spec.ts`       |
| CA-1.2    | HU-1.2, HU-1.3                           | `POST/PATCH /v1/profesionales*`                                        | `test/e2e/profesionales.e2e-spec.ts`                                             |
| CA-1.3    | HU-1.4, HU-1.5, HU-1.6                   | `/v1/tipos-documento`, `/v1/documentos`, `/v1/documentos/faltantes`    | `test/e2e/documentos.e2e-spec.ts`                                                |
| CA-1.4    | HU-1.7, HU-1.8, HU-1.9, HU-1.13, HU-1.15 | `/v1/profesionales*/credencial`, `/v1/verificacion/{token}`            | `test/e2e/verificacion.e2e-spec.ts`, `test/e2e/credencial-impresion.e2e-spec.ts` |
| CA-1.5    | HU-1.10, HU-1.11                         | importador CLI                                                         | `test/integration/importador-legajos.spec.ts`                                    |
| CA-2.1    | HU-2.1 a HU-2.3, HU-2.7, HU-2.8          | `/v1/publico/{slug}/turnos*`, `/v1/agenda/*`                           | `test/e2e/reservas.e2e-spec.ts`                                                  |
| CA-2.2    | HU-2.4, HU-2.5, HU-2.8                   | `POST /v1/publico/{slug}/turnos`, reprogramar                          | `test/e2e/turnos-concurrencia.e2e-spec.ts`                                       |
| CA-2.3    | HU-2.6, HU-2.9                           | `GET /v1/turnos`, `GET /v1/pacientes/{id}/turnos`                      | `test/e2e/agenda.e2e-spec.ts`                                                    |
| CA-2.4    | HU-2.10, HU-2.11                         | worker, webhook WhatsApp                                               | `test/e2e/whatsapp-webhook.e2e-spec.ts`                                          |
| CA-2.5    | HU-2.12, HU-2.13                         | `/v1/agenda/calendario/*`                                              | `test/integration/google-calendar.spec.ts`                                       |
| CA-2.6    | HU-2.14                                  | flujo público de tres llamadas                                         | `test/e2e/reserva-movil.e2e-spec.ts`                                             |
| CA-3.1    | HU-3.1 a HU-3.3, HU-3.7                  | `/v1/publico/{slug}/padron`, `/v1/publico/{slug}/contenidos*`          | `test/e2e/portal-publico.e2e-spec.ts`                                            |
| CA-3.2    | HU-3.4, HU-3.5                           | `/v1/contenidos*`                                                      | `test/e2e/contenidos-admin.e2e-spec.ts`                                          |
| CA-3.3    | HU-3.6                                   | `GET /v1/publico/{slug}/contenidos`                                    | `test/e2e/contenidos-publicos.e2e-spec.ts`                                       |
| CA-3.4    | HU-3.1, HU-3.2                           | `GET /v1/publico/{slug}/padron`                                        | `test/e2e/padron.e2e-spec.ts`                                                    |
| CA-4.1    | HU-4.1 a HU-4.6, HU-4.8                  | `/v1/pacientes*`, `/v1/historias-clinicas*`                            | `test/e2e/historias.e2e-spec.ts`                                                 |
| CA-4.2    | HU-4.5, HU-4.6                           | `POST /v1/historias-clinicas/{id}/entradas`                            | `test/e2e/fichas.e2e-spec.ts`                                                    |
| CA-4.3    | HU-4.7, HU-4.9                           | `/v1/historias-clinicas*`                                              | `test/rls/historias.rls-spec.ts`                                                 |
| CA-5.1    | HU-5.1 a HU-5.4, HU-5.10                 | `/v1/finanzas/movimientos`, `/v1/finanzas/resumen`                     | `test/e2e/movimientos.e2e-spec.ts`                                               |
| CA-5.2    | HU-5.5 a HU-5.8, HU-5.10                 | `/v1/finanzas/cuotas*`                                                 | `test/e2e/cuotas.e2e-spec.ts`                                                    |
| CA-5.3    | HU-5.9                                   | importador CLI                                                         | `test/integration/importador-finanzas.spec.ts`                                   |

## Resumen de cambios al contrato

Transversales de etapa 0: `Problema` reemplaza `Error`; listados pasan a `Pagina<T>`; `Sesion` cambia; `GET /v1/tenants/actual` reemplaza `GET /v1/tenants`; se agrega `GET /health/ready`; operaciones pendientes usan `x-implementado: false`.

Por etapa:

- Etapa 1: tipos de documento, documentos, faltantes, credencial imprimible, lectura propia y verificación detallada. Ver [sección 7](etapa-1-legajos-y-credencial.md#7-endpoints-de-la-api).
- Etapa 2: rutas públicas con slug, reserva idempotente, agenda, bloqueos, notificaciones y webhook con slug. Ver [sección 7](etapa-2-agenda-de-turnos.md#7-endpoints-de-la-api).
- Etapa 3: padrón paginado y minimizado, contenidos públicos y administración. Ver [sección 7](etapa-3-portal-publico.md#7-endpoints-de-la-api).
- Etapa 4: pacientes, historias, detalle y entradas; se quita ficha independiente por historia. Ver [sección 7](etapa-4-historia-clinica.md#7-endpoints-de-la-api).
- Etapa 5: movimientos idempotentes, resumen y cuotas. Ver [sección 7](etapa-5-gestion-economica.md#7-endpoints-de-la-api).

## Contrato consolidado

Es la fuente única para el frontend. Deriva de las secciones 7 de cada etapa; ante una diferencia manda la sección 7 de la etapa, que se corrige junto con esta tabla. Los parámetros de query no van en esta tabla.

| Etapa | Método | Ruta                                                   | Acceso (rol o público)                             | Request DTO                     | Response DTO                  | operationId                    |
| ----- | ------ | ------------------------------------------------------ | -------------------------------------------------- | ------------------------------- | ----------------------------- | ------------------------------ |
| 0     | GET    | `/health`                                              | público                                            | —                               | `{status}`                    | `getHealth`                    |
| 0     | GET    | `/health/ready`                                        | público                                            | —                               | `{status}`                    | `getReadiness`                 |
| 0     | GET    | `/v1/auth/me`                                          | cualquier membresía                                | —                               | `Sesion`                      | `getMe`                        |
| 0     | GET    | `/v1/tenants/actual`                                   | cualquier membresía                                | —                               | `Tenant`                      | `getCurrentTenant`             |
| 1     | GET    | `/v1/profesionales`                                    | presidencia, secretaria, tesoreria                 | —                               | `Pagina<Profesional>`         | `listProfesionales`            |
| 1     | POST   | `/v1/profesionales`                                    | presidencia, secretaria                            | `ProfesionalAlta`               | `ProfesionalDetalle`          | `createProfesional`            |
| 1     | GET    | `/v1/profesionales/yo`                                 | profesional                                        | —                               | `LegajoPropio`                | `getMiLegajo`                  |
| 1     | PATCH  | `/v1/profesionales/yo`                                 | profesional                                        | `DatosPersonalesPropiosCambios` | `LegajoPropio`                | `updateMiLegajo`               |
| 1     | GET    | `/v1/profesionales/yo/credencial`                      | profesional                                        | —                               | `CredencialDetalle`           | `getMiCredencial`              |
| 1     | GET    | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria, tesoreria                 | —                               | `ProfesionalDetalle`          | `getProfesional`               |
| 1     | PATCH  | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria                            | `ProfesionalCambios`            | `ProfesionalDetalle`          | `updateProfesional`            |
| 1     | GET    | `/v1/tipos-documento`                                  | presidencia, secretaria, tesoreria, profesional    | —                               | `Pagina<TipoDocumento>`       | `listTiposDocumento`           |
| 1     | POST   | `/v1/tipos-documento`                                  | presidencia, secretaria                            | `TipoDocumentoAlta`             | `TipoDocumento`               | `createTipoDocumento`          |
| 1     | PATCH  | `/v1/tipos-documento/{tipoDocumentoId}`                | presidencia, secretaria                            | `TipoDocumentoCambios`          | `TipoDocumento`               | `updateTipoDocumento`          |
| 1     | GET    | `/v1/documentos`                                       | presidencia, secretaria, tesoreria                 | —                               | `Pagina<Documento>`           | `listDocumentos`               |
| 1     | POST   | `/v1/documentos`                                       | presidencia, secretaria, tesoreria                 | `DocumentoAlta`                 | `Documento`                   | `createDocumento`              |
| 1     | PATCH  | `/v1/documentos/{documentoId}`                         | presidencia, secretaria, tesoreria                 | `DocumentoCambios`              | `Documento`                   | `updateDocumento`              |
| 1     | GET    | `/v1/documentos/faltantes`                             | presidencia, secretaria, tesoreria                 | —                               | `Pagina<FaltanteProfesional>` | `listDocumentosFaltantes`      |
| 1     | GET    | `/v1/credenciales`                                     | presidencia, secretaria, administrador_institucion | —                               | `PaginaCredenciales`          | `listCredenciales`             |
| 1     | GET    | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria, administrador_institucion | —                               | `CredencialDetalle`           | `getCredencial`                |
| 1     | POST   | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria                            | —                               | `CredencialDetalle`           | `issueCredencial`              |
| 1     | POST   | `/v1/profesionales/{profesionalId}/credencial/revocar` | presidencia, secretaria                            | —                               | `204 —`                       | `revokeCredencial`             |
| 1     | GET    | `/v1/verificacion/{token}`                             | público                                            | —                               | `Verificacion`                | `verifyCredencial`             |
| 2     | GET    | `/v1/publico/{tenantSlug}/turnos/profesionales`        | público                                            | —                               | `Pagina<ProfesionalAgenda>`   | `listProfesionalesAgenda`      |
| 2     | GET    | `/v1/publico/{tenantSlug}/turnos/disponibilidad`       | público                                            | —                               | `Disponibilidad`              | `getDisponibilidadPublica`     |
| 2     | POST   | `/v1/publico/{tenantSlug}/turnos`                      | público                                            | `Reserva`                       | `ReservaConfirmada`           | `createReservaPublica`         |
| 2     | POST   | `/v1/webhooks/whatsapp/{tenantSlug}`                   | público proveedor                                  | payload del proveedor           | `200/202 —`                   | `receiveWhatsappWebhook`       |
| 2     | GET    | `/v1/webhooks/whatsapp/{tenantSlug}`                   | público proveedor Meta                             | —                               | `200 texto plano`             | `verifyWhatsappWebhook`        |
| 2     | GET    | `/v1/turnos`                                           | profesional propio                                 | —                               | `Pagina<TurnoAgenda>`         | `listTurnos`                   |
| 2     | GET    | `/v1/turnos/{turnoId}`                                 | profesional propio                                 | —                               | `TurnoAgenda`                 | `getTurno`                     |
| 2     | POST   | `/v1/turnos/{turnoId}/confirmar`                       | profesional propio                                 | —                               | `TurnoAgenda`                 | `confirmTurno`                 |
| 2     | POST   | `/v1/turnos/{turnoId}/cancelar`                        | profesional propio                                 | —                               | `TurnoAgenda`                 | `cancelTurno`                  |
| 2     | POST   | `/v1/turnos/{turnoId}/reprogramar`                     | profesional propio                                 | `ReprogramacionTurno`           | `TurnoAgenda`                 | `rescheduleTurno`              |
| 2     | GET    | `/v1/pacientes/{pacienteId}/turnos`                    | profesional propio                                 | —                               | `Pagina<TurnoAgenda>`         | `listTurnosPaciente`           |
| 2     | GET    | `/v1/agenda/calendario/conexion`                       | profesional propio                                 | —                               | `ConexionCalendario`          | `getCalendarConnection`        |
| 2     | POST   | `/v1/agenda/calendario/conexion`                       | profesional propio                                 | —                               | `InicioConexionCalendario`    | `startCalendarConnection`      |
| 2     | DELETE | `/v1/agenda/calendario/conexion`                       | profesional propio                                 | —                               | `204 —`                       | `deleteCalendarConnection`     |
| 2     | GET    | `/v1/agenda/calendario/google/callback`                | público desde Google                               | —                               | `302 redirect`                | `finishGoogleCalendarCallback` |
| 2     | GET    | `/v1/agenda/horarios`                                  | profesional propio                                 | —                               | `HorarioSemanal`              | `listHorarios`                 |
| 2     | PUT    | `/v1/agenda/horarios`                                  | profesional propio                                 | `HorarioSemanal`                | `HorarioSemanal`              | `replaceHorarios`              |
| 2     | GET    | `/v1/agenda/bloqueos`                                  | profesional propio                                 | —                               | `Pagina<Bloqueo>`             | `listBloqueos`                 |
| 2     | POST   | `/v1/agenda/bloqueos`                                  | profesional propio                                 | `BloqueoAlta`                   | `Bloqueo`                     | `createBloqueo`                |
| 2     | DELETE | `/v1/agenda/bloqueos/{bloqueoId}`                      | profesional propio                                 | —                               | `204 —`                       | `deleteBloqueo`                |
| 2     | GET    | `/v1/notificaciones`                                   | profesional propio                                 | —                               | `Pagina<Notificacion>`        | `listNotificaciones`           |
| 3     | GET    | `/v1/publico/{tenantSlug}/padron`                      | público                                            | —                               | `Pagina<PadronItem>`          | `getPadronPublico`             |
| 3     | GET    | `/v1/publico/{tenantSlug}/contenidos`                  | público                                            | —                               | `Pagina<ContenidoPublico>`    | `listContenidosPublicos`       |
| 3     | GET    | `/v1/publico/{tenantSlug}/contenidos/{contenidoId}`    | público                                            | —                               | `ContenidoPublico`            | `getContenidoPublico`          |
| 3     | GET    | `/v1/contenidos`                                       | presidencia, secretaria                            | —                               | `Pagina<Contenido>`           | `listContenidos`               |
| 3     | POST   | `/v1/contenidos`                                       | presidencia, secretaria                            | `ContenidoAlta`                 | `Contenido`                   | `createContenido`              |
| 3     | GET    | `/v1/contenidos/{contenidoId}`                         | presidencia, secretaria                            | —                               | `Contenido`                   | `getContenido`                 |
| 3     | PATCH  | `/v1/contenidos/{contenidoId}`                         | presidencia, secretaria                            | `ContenidoCambios`              | `Contenido`                   | `updateContenido`              |
| 3     | DELETE | `/v1/contenidos/{contenidoId}`                         | presidencia, secretaria                            | —                               | `204 —`                       | `deleteContenido`              |
| 4     | GET    | `/v1/pacientes`                                        | profesional                                        | —                               | `Pagina<PacienteResumen>`     | `listPacientes`                |
| 4     | POST   | `/v1/pacientes`                                        | profesional                                        | `PacienteAlta`                  | `PacienteResumen`             | `createPaciente`               |
| 4     | PATCH  | `/v1/pacientes/{pacienteId}`                           | profesional                                        | `PacienteCambios`               | `PacienteResumen`             | `updatePaciente`               |
| 4     | GET    | `/v1/historias-clinicas`                               | profesional                                        | —                               | `Pagina<HistoriaResumen>`     | `listHistorias`                |
| 4     | POST   | `/v1/historias-clinicas`                               | profesional                                        | `HistoriaAlta`                  | `HistoriaResumen`             | `createHistoria`               |
| 4     | GET    | `/v1/historias-clinicas/{historiaId}`                  | profesional                                        | —                               | `HistoriaDetalle`             | `getHistoria`                  |
| 4     | POST   | `/v1/historias-clinicas/{historiaId}/entradas`         | profesional                                        | `EntradaAlta`                   | `Entrada`                     | `createEntrada`                |
| 5     | GET    | `/v1/finanzas/movimientos`                             | tesoreria                                          | —                               | `Pagina<Movimiento>`          | `listMovimientos`              |
| 5     | POST   | `/v1/finanzas/movimientos`                             | tesoreria                                          | `MovimientoAlta`                | `Movimiento`                  | `createMovimiento`             |
| 5     | GET    | `/v1/finanzas/resumen`                                 | tesoreria                                          | —                               | `ResumenFondos`               | `getResumenFondos`             |
| 5     | GET    | `/v1/finanzas/cuotas`                                  | tesoreria                                          | —                               | `Pagina<Cuota>`               | `listCuotas`                   |
| 5     | POST   | `/v1/finanzas/cuotas`                                  | tesoreria                                          | `CuotaAlta`                     | `Cuota`                       | `createCuota`                  |
| 5     | PATCH  | `/v1/finanzas/cuotas/{cuotaId}`                        | tesoreria                                          | `CuotaCambios`                  | `Cuota`                       | `updateCuota`                  |

Los endpoints de Google Calendar ya forman parte del diseño cerrado porque PA-2.7 está resuelta. Como el resto de la etapa 2, se aplican a `docs/openapi/v1.yaml` en el mismo cambio que implemente cada endpoint; mientras tanto el diseño normativo está en [el anexo](etapa-2-anexo-google-calendar.md).

## Decisiones de alcance

| Fecha      | Decisión                                                                                                                                                                                                                    | Link                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | El profesional tiene lectura propia de legajo resumido, faltantes y credencial; no ve `datos`. Escritura, edición y presentación documental quedan en PA-1.2.                                                               | [etapa 1, registro de decisiones](etapa-1-legajos-y-credencial.md#registro-de-decisiones)                                          |
| 2026-12-08 | `CredencialDetalle` para impresión no incluye DNI, vencimiento ni estado de habilitación; la verificación viva se hace por QR.                                                                                              | [etapa 1, registro de decisiones](etapa-1-legajos-y-credencial.md#registro-de-decisiones)                                          |
| 2026-12-08 | Solo verificación, disponibilidad y reserva se llaman desde el navegador. Padrón, contenidos públicos y `turnos/profesionales` se piden desde el servidor de Next, con caché de 60 s o 300 s.                               | [etapa 0, RN-0.37](etapa-0-fundacion-arquitectura.md)                                                                              |
| 2026-12-09 | Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.                         | [roles y permisos](../roles-y-permisos.md)                                                                                         |
| 2026-12-09 | Auditoría global, borrado lógico y modelo de usuarios, roles y permisos como base de la etapa 0.                                                                                                                            | [ADR 0013](../adr/0013-auditoria-global.md), [0014](../adr/0014-borrado-logico.md), [0015](../adr/0015-usuarios-roles-permisos.md) |
| 2026-12-09 | La historia clínica es genérica: núcleo fijo más plantillas versionadas por institución.                                                                                                                                    | [etapa 4](etapa-4-historia-clinica.md), [anexo B](etapa-4-anexo-b-plantillas-configurables.md)                                     |
| 2026-12-09 | Google Calendar se integra de forma opcional por profesional, con OAuth, calendario secundario de aplicación, evento mínimo y refresh tokens cifrados con envelope encryption; nunca con claves derivadas de DNI/matrícula. | [anexo Calendar](etapa-2-anexo-google-calendar.md), [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md) |

## Inconsistencias con el frontend

| Tema                     | Frontend dice                             | Backend especifica                                 | Propuesta/PA                                                   |
| ------------------------ | ----------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| Tenant                   | `X-Tenant-Slug`                           | selector autenticado; slug en rutas públicas       | ajustar cliente                                                |
| Sesión                   | `/v1/auth/sesion`                         | `/v1/auth/me`                                      | ajustar cliente                                                |
| Padrón                   | `/v1/padron`                              | `/v1/publico/{tenantSlug}/padron`                  | ajustar cliente                                                |
| Verificación             | por matrícula en `/verificar/[matricula]` | QR por token opaco recibido en `urlVerificacion`   | el frontend acepta token; manual con `?matricula=` en padrón   |
| Legajo propio            | `/profesional/mi-legajo`                  | `GET /v1/profesionales/yo`                         | ajustar cliente                                                |
| Credencial propia        | `/profesional/mi-credencial`              | `GET /v1/profesionales/yo/credencial`              | ajustar cliente                                                |
| Campos de verificación   | matrícula y habilitación                  | nombre, matrícula, habilitación, Colegio           | PA-1.3                                                         |
| Legajos                  | `/v1/legajos`                             | `/v1/profesionales`                                | ajustar cliente                                                |
| Documentación pendiente  | `/v1/documentacion/pendiente`             | `/v1/documentos/faltantes`                         | ajustar cliente                                                |
| Disponibilidad           | `/v1/disponibilidad` por prestación       | `/v1/publico/{slug}/turnos/disponibilidad`         | PA-2.1                                                         |
| Cursos/eventos           | `/v1/cursos`, `/v1/eventos`               | `/v1/contenidos?tipo=`                             | ajustar cliente                                                |
| Finanzas                 | `/v1/movimientos`, `/v1/cuotas`           | `/v1/finanzas/movimientos`, `/v1/finanzas/cuotas`  | ajustar cliente                                                |
| Rol                      | `matriculado`                             | código `profesional`                               | docs y specs del frontend alineados; su código queda en T-0.01 |
| Tiempo real              | Supabase Realtime                         | no aplica con Neon; refresco y 409                 | PA-2.4                                                         |
| Agenda del panel         | `/panel/agenda` para roles del panel      | backend solo profesional propio                    | PA-2.8                                                         |
| Teléfono en reserva      | la UX no lo pide en el formulario         | es necesario para el recordatorio, opcional en DTO | pregunta existente de teléfono y foto                          |
| Próximo turno por DNI    | se podía mostrar                          | rechazado por privacidad                           | no implementar                                                 |
| Título en padrón         | esperado                                  | no existe en legajo                                | PA-3.3                                                         |
| Fuente de legislación    | esperada                                  | no hay columna                                     | PA-3.2                                                         |
| Foto del paciente        | identificación esperada                   | depende de almacén                                 | PA-4.4                                                         |
| Cancelación del paciente | referencia UX                             | no implementada                                    | PA-2.5                                                         |
| Errores                  | cliente usa status                        | problem+json                                       | compatible                                                     |
| Listados                 | no definidos                              | `Pagina<T>`                                        | ajustar cliente                                                |
| Origen de sesión         | pregunta abierta                          | Supabase Auth emite; API valida                    | ADR 0003 y ADR 0008                                            |

## Fuera de las cinco etapas

Videoconsultas, campañas y otras funciones mencionadas como futuras quedan fuera de estas specs. Ver [vision-y-alcance.md](../vision-y-alcance.md).
