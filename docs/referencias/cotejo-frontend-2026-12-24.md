# Cotejo backend ↔ frontend — 2026-12-24, actualizado 2026-12-26

Cotejo documental de solo lectura contra `Samas1503/colegio-podologos-jujuy-web`. No copia el cerebro del frontend ni cambia estados propios de ese repositorio: separa hechos compartidos de contrato/operación, documentación frontend desactualizada y decisiones que siguen abiertas. La actualización del 2026-12-26 incorpora las decisiones nuevas de Etapas 2 y 3 y reverifica el frontend después de su PR documental #24.

Fuentes leídas:

- frontend `origin/dev` en `7c4f7cee11744a7de9d6facf77e87a321aee4d90` y `origin/main` en `11b45b110454b7694ea69b8d97efd22e630c6491` para el cotejo original; reverificación posterior de frontend `origin/dev` en `73b2ab42c49a76322a06758ce9f4502c857185af`, que ya mergeó su PR #24;
- documentación backend de esta rama al 2026-12-24, actualizada por el cierre documental de decisiones del 2026-12-26;
- producción backend promovida en `ffad70681e12b0b290dec33fa9e1972047a4e643`.

## 1. Hechos compartidos que el frontend debe espejar

1. **Migración RLS de credenciales.** En Neon producción ya se aplicó `20261223171500_admin_lectura_credenciales.sql`; la matriz quedó sincronizada con `credencial.leer` para `administrador_institucion` alcance `si` y `turno.crear` para `profesional` alcance `propio`, y las políticas `credenciales_roles_lectura`/`profesionales_roles_lectura` fueron verificadas. El frontend debe retirar esa deuda como pendiente de producción. Si corresponde verificar Neon `dev`, debe tratarse como un pendiente por entorno, no afirmar que producción sigue sin aplicar.
2. **`GET /v1/credenciales` y `x-roles`.** La autorización efectiva exige `credencial.leer` con alcance general para la colección. El OpenAPI estático publica `presidencia`, `secretaria` y `administrador_institucion`; la metadata generada desde el permiso puede incluir `profesional` porque el mismo permiso tiene alcance propio en otra ruta. Es una deuda de metadata/documentación, no una ambigüedad de autorización ni una vía para que un profesional use la colección.
3. **Tipos documentales.** `GET /v1/tipos-documento` ya está implementado y `tipo_documento.leer` incluye al profesional con alcance `si`. La deuda frontend sobre si el profesional puede consumir ese catálogo queda cerrada.
4. **OpenAPI.** El backend verificó que las operaciones runtime implementadas coinciden en método/ruta/operationId con `docs/openapi/v1.yaml`; no queda una diferencia general de sincronización. La excepción conocida es la metadata `x-roles` del listado de credenciales y las rutas objetivo marcadas `x-implementado: false`.
5. **Dominio y almacenamiento.** El dominio institucional está activo y Cloudflare R2 es el destino productivo configurado. Los pendientes son endurecimiento operativo —evidencia de smoke, inventario/migración de objetos, backup/retención y evaluación legal/regional— no reabrir la elección de dominio ni de proveedor.
6. **Producción backend.** El backend productivo corre el merge `ffad70681e12b0b290dec33fa9e1972047a4e643`; `/health` respondió 200. Este estado no implica por sí solo el estado de despliegue del frontend, que se promueve y verifica en su propio repositorio.

## 2. Etapa 2: documentación frontend desactualizada tras los merges

El frontend ya mergeó la Oleada 1 (`#20` a `dev`, `#21` a `main`) y la normalización telefónica argentina (`#22` a `dev`, `#23` a `main`). Su documentación base quedó escrita antes de esos merges. **Nota 2026-12-26:** la lista numerada siguiente fue el desfase detectado el 2026-12-24 y sirvió de base a la PR frontend #24; no debe repetirse como pendiente si ya quedó absorbida. El nuevo desfase vigente por las decisiones del 2026-12-26 está en la sección 7.

Puntos exactos históricos que se pidieron actualizar:

1. `docs/CEREBRO.md`: tabla de etapas, estado del código, lista de preguntas y próximos pasos todavía presentan la Oleada 1 como PR abierta/rama pendiente y la migración RLS como pendiente general.
2. `docs/roadmap.md`: la fila de etapa 2 y la lectura del estado siguen diciendo que la Oleada 1 está en PR pendiente.
3. `docs/backlog.md`: la sección de etapa 2 sigue afirmando que nada está implementado en frontend y lista como pendientes piezas ya implementadas: reserva pública, sondeo/SSE, agenda del profesional, portal del paciente, alta manual, mis pacientes y panel institucional.
4. `docs/specs/etapa-2-agenda-de-turnos.md`, encabezado: sigue fechando la implementación en `feat/etapa-2-agenda-turnos` como pendiente de merge.
5. La misma spec, sección «Contrato objetivo»: trata como propuestas o inexistentes endpoints ya implementados/consumidos (`listProfesionalesAgenda`, disponibilidad, reserva, acciones, portal, agenda y pacientes).
6. La misma spec, secciones de alcance y exclusiones: mantiene la autogestión/cancelación/reprogramación y los recordatorios como no habilitados por PA-2.5/P-10/P-11 aunque la Oleada 1 los implementó.
7. La tabla de roles y las historias/secciones de `/panel/agenda`: siguen detrás de P-4/PA-2.8 y afirman que el backend no acepta `profesionalId`; el estado vigente es lectura institucional para presidencia/secretaría, sin escritura, con tesorería fuera por permiso.
8. Las secciones de tiempo real siguen presentando SSE como condicional de PA-2.4; el canal propio ya existe y el sondeo queda como respaldo/refresco.
9. Las secciones de acciones del paciente siguen diciendo que solo existen tokens en el webhook de WhatsApp; ya existen portal OTP y enlaces firmados consumidos por `/mis-turnos` y `/turnos/acciones/[token]`.
10. La lista de preguntas y tareas de esa spec debía mover a resueltas PA-2.4, PA-2.5, PA-2.7 en cuanto contrato/conexión implementada y PA-2.8. Al 2026-12-24 seguían abiertas PA-2.10, PA-2.11, PA-2.12 y la pregunta menor `nuevo`/`reservado`; el cierre posterior de PA-2.12 y `nuevo`/`reservado` se corrige en la sección 7.
11. `docs/preguntas-abiertas.md`: P-28, P-29, P-30/PA-2.5 y PA-2.4 están desactualizadas. P-29 debe reflejar la normalización implementada de teléfonos argentinos con o sin `+549`; el backend sigue exigiendo E.164.
12. P-12 no debía cerrarse por error en el cotejo original: `reservado` existía en el CHECK por compatibilidad pero no se asignaba. Ese estado se resolvió después, el 2026-12-26; ver sección 7.
13. P-16 debe distinguir diseño de activación: Meta Cloud API es el proveedor diseñado/implementado en backend, pero la operación real sigue pendiente de credenciales, verificación del negocio, plantillas y decisión del Colegio. Lo mismo aplica a Google Calendar: implementado como integración opcional, no activado productivamente sin proyecto OAuth/Calendar y KMS/secret manager.
14. Tras el merge, conviene registrar si la corrida e2e completa que quedó pendiente antes del merge se repitió o si el criterio de aceptación operativo la reemplazó; no asumir el resultado.

## 3. Decisiones y preguntas compartidas que hay que alinear

1. **PA-3.13.** Backend y frontend ya pueden marcarla resuelta para el dato bloqueante: Ley 5784/18 confirmada por el listado oficial citado en la orden de implementación. En frontend quedan restos internos que aún la tratan como abierta en RN-3.21, H-3.20 y T-3.20 aunque otra sección ya la marca resuelta.
2. **PA-3.14.** Cerrada el 2026-12-26: la localidad del matriculado debe mostrarse en padrón público y perfil público. La implementación actual backend/frontend todavía la omite; esa omisión es ahora deuda de implementación, no una decisión final negativa. La fuente real verificada es `profesionales.lugar_atencion` como texto libre, sin columna estructurada `localidad`; la implementación debe normalizar/estructurar y usar `localidad: string | null` sin inventar datos. El lugar exacto, domicilio y modalidad de atención a domicilio siguen sin publicarse.
3. **PA-3.18.** Nueva pregunta mínima: texto legal exacto, modalidad de firma/aceptación y momento operativo de la primera regularización de la declaración jurada de lugar de atención. El requisito funcional ya está decidido: cada profesional declara consultorio/s o tratamientos a domicilio; la declaración es interna/legal, versionada y no se publica completa.
4. **PA-1.12.** Cerrada como capacidad técnica de impresión individual/en lote. La logística de una tanda real es operación fuera de contrato.
5. **PA-0.14/PA-0.15.** Cerradas como dominio activo y R2 productivo/configurado. Los pendientes operativos no reabren la decisión.
6. **PA-0.18/PA-0.19.** El backend adopta estas preguntas compartidas: exposición del estado de configuración de verificación y de límites/tipos de archivos. Siguen abiertas.
7. **Asimetría de administración institucional.** Sigue abierta como decisión de negocio: `administrador_institucion` tiene lectura general de credenciales pero no lectura general de legajos. La implementación actual es deliberada para la galería y no habilita escrituras ni legajos.
8. **Recuperación de contraseña.** No hay circuito definido ni implementado en backend; no debe documentarse como pendiente solo de frontend.
9. **Credencial vertical.** Sigue siendo una decisión institucional/visual fuera del contrato actual.

## 4. Etapa 4: anexos, numeración y contrato conceptual

1. **Anexo B con nombre divergente.** El archivo frontend `docs/specs/etapa-4-historia-clinica-podologica.md` es funcionalmente el anexo B, pero el backend lo canonizó como `etapa-4-anexo-b-plantillas-configurables.md`. Hay que renombrar, aliar o enlazar explícitamente para evitar que parezca un documento distinto.
2. **Numeración PA-4B incompatible.** El frontend conserva una numeración legacy PA-4B.1–PA-4B.24 con significados distintos de la numeración backend PA-4B.1–PA-4B.18. No se pueden citar mezcladas. Correspondencia mínima:

   | Frontend legacy                                      | Backend vigente o estado                                                                             |
   | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
   | PA-4B.1 obligatoriedad                               | PA-4B.1                                                                                              |
   | PA-4B.2 firma/validez                                | PA-4B.7                                                                                              |
   | PA-4B.3 contacto de emergencia                       | PA-4B.14                                                                                             |
   | PA-4B.4 fotografías                                  | PA-4B.3                                                                                              |
   | PA-4B.5 efecto de revocación                         | PA-4.10 para adjuntos y PA-4B.4 para atención en curso                                               |
   | PA-4B.6 lectores de la historia                      | PA-4B.5                                                                                              |
   | PA-4B.7 correspondencia de zonas                     | PA-4B.8                                                                                              |
   | PA-4B.8 consentimiento por procedimiento/tratamiento | PA-4B.4                                                                                              |
   | PA-4B.9 página 6                                     | PA-4B.6                                                                                              |
   | PA-4B.10 marca de agua/copia                         | PA-4B.6                                                                                              |
   | PA-4B.11 borrador en servidor                        | decisión de diseño RN-4B.6, no pregunta abierta                                                      |
   | PA-4B.12 número de historia                          | PA-4B.17                                                                                             |
   | PA-4B.13 profesional impreso                         | decisión de diseño: sale del perfil del profesional que atiende                                      |
   | PA-4B.14 menores/tutores                             | PA-4B.13                                                                                             |
   | PA-4B.15 conservación                                | PA-4B.2                                                                                              |
   | PA-4B.16 momento/rechazo del consentimiento          | PA-4B.4                                                                                              |
   | PA-4B.17 edad                                        | decisión de diseño: calculada desde fecha de nacimiento                                              |
   | PA-4B.18 administración de plantillas                | permisos objetivo ya definidos; la ruta es decisión frontend                                         |
   | PA-4B.19 base de plataforma                          | `plantilla_hc.base` conceptual; primera base por migración/seed y superficie administrativa diferida |
   | PA-4B.20 versionado                                  | RN-4B.2 e inmutabilidad de publicadas                                                                |
   | PA-4B.21 instituciones/especialidades                | PA-4B.15                                                                                             |
   | PA-4B.22 administración de catálogos                 | PA-4B.16                                                                                             |
   | PA-4B.23 FHIR                                        | PA-4B.11                                                                                             |
   | PA-4B.24 CIE-10 obligatorio                          | PA-4B.12, con obligatoriedad cerrada y jerarquía pendiente de validación                             |

   Las preguntas backend PA-4B.9, PA-4B.10 y PA-4B.18 no tienen equivalente exacto en la numeración legacy y también deben espejarse. PA-4B.18 bloquea la traducción física ADR 0020 de plantillas/catálogos/respuestas.

3. **Contenido del anexo B desactualizado.** El frontend conserva una instancia embebida con identificadores/tipos/catálogos previos a la consolidación backend. Debe resincronizarse con la interfaz backend vigente antes de implementar: códigos snake_case, catálogos canónicos, `nucleo_destino`, `excluirCodigos`, catálogo cerrado `clasificacion_diabetes`, campo `cie10` obligatorio al publicar, inicio de atención desde turno, idempotencia opcional, advertencias del modelo físico ADR 0020 y separación entre contrato objetivo e implementación.
4. **PA-4A.13.** Backend adopta esa numeración con el mismo sentido del frontend: validar edición/licencia de títulos CIE-10 en español antes de mostrarlos como oficiales.
5. **PA-4C numeración divergente.** Correspondencia mínima:

   | Frontend legacy                   | Backend vigente                                                           |
   | --------------------------------- | ------------------------------------------------------------------------- |
   | PA-4C.1 validación de símbolos    | PA-4C.4                                                                   |
   | PA-4C.2 ortografía                | PA-4C.1                                                                   |
   | PA-4C.3 paciente                  | PA-4C.3, cerrada en negativo en ambos                                     |
   | PA-4C.4 códigos > 30/equivalencia | PA-4C.2 para equivalencia CIE-10 y PA-4C.7 para proceso de códigos nuevos |
   | PA-4C.5 leyenda en exportación    | PA-4C.11                                                                  |

   Backend además mantiene PA-4C.5 (vinculación con plantillas), PA-4C.6 (restricciones por dedo), PA-4C.8 (acceso de no habilitados), PA-4C.9 (`incluirInactivos`) y PA-4C.10 (habilitación por tenant, bloqueante del modelo físico).

6. **PA-4.13.** Debe incorporarse en frontend antes de diseñar el alta/búsqueda clínica: el `GET /v1/pacientes` implementado por agenda usa `q`, `limite` y cursor sobre pacientes que ya comparten agenda; la spec de historia clínica proyectaba búsqueda exacta por `documentoTipo`/`documentoNumero`. No asumir que ambos contratos coexisten sin reconciliación.
7. **Datos personales reales.** Esta rama backend minimiza nombres personales en el texto editable de las referencias y anexos. Si el frontend sincroniza los anexos, debe preservar esa minimización en texto nuevo y tratar cualquier nombre ya existente como deuda editorial separada.

## 5. Etapas 5 a 10

1. **Etapa 5.** No hay implementación en ninguno de los dos repos. El backend solo corrigió el modelo conceptual contra ADR 0020: `movimientos`/`cuotas` no existen como tablas vigentes y la primera migración sería un pack tenant completo. No copiar SQL legacy ni asumir tablas compartidas.
2. **Etapa 6.** El frontend la presenta como si `administrador_institucion`, validación de usuarios, designación de personal, `roles_plataforma` y `auditoria_plataforma` fueran piezas por crear de la etapa. Backend ya las tiene como fundación implementada; la etapa conceptual las reutiliza. También debe espejar las preguntas operativas PA-6.9 a PA-6.16, que no existen en su spec.
3. **Etapas 7 a 9.** Siguen planificadas en ambos. El punto contractual relevante es la reconciliación de permisos: `ficha.escribir` no existe y la escritura clínica prevista se cubre con `historia.escribir`. No agregar permisos nuevos en frontend antes de la matriz backend.
4. **Etapa 10 y resúmenes de etapas.** El frontend no tiene spec/backlog de etapa 10 y `docs/etapas/` solo llega a `06-comision-por-uso.md`. Si la incorpora, debe agregar la Etapa 10 completa, crear/actualizar los resúmenes `docs/etapas/07..10` y marcar todo como propuesta no aprobada, distinguiendo:
   - el instructivo operativo actual de Cloudflare Email Routing + alias corresponde al modo transitorio `reenvio`;
   - el diseño final backend es `casillas` reales con proveedor de correo por API;
   - el reenvío no es una casilla ni satisface el objetivo final;
   - no copiar la spec backend como si ya fuera contrato ni implementar pantallas antes de aprobar la etapa y elegir proveedor (PA-10.1).
5. **Estados repo-específicos.** No sobrescribir «implementado/desplegado» de un repo con el del otro. Backend puede tener Oleada 1 en producción mientras frontend documenta su propio merge/deploy; igualmente, frontend puede promover normalización telefónica sin que eso cambie el contrato E.164 del backend.

## 6. Nuevo desfase vigente al 2026-12-26 por las decisiones de Etapas 2 y 3

La PR frontend #24 absorbió gran parte del cotejo anterior, pero fue anterior a estas decisiones. La reverificación de `origin/dev` en `73b2ab42c49a76322a06758ce9f4502c857185af` encontró estos puntos exactos que el frontend debe espejar en su propio repo; no se edita desde esta orden. En backend quedaron registradas como [ADR 0030](../adr/0030-ciclo-de-estados-y-politica-de-cancelacion-de-turnos.md), [ADR 0031](../adr/0031-validacion-manual-de-pacientes-y-migracion-desde-geblix.md) y [ADR 0032](../adr/0032-localidad-publica-y-declaracion-jurada-de-atencion.md), además de las specs.

### Etapa 2 — agenda de turnos

1. **PA-2.12 cerrada.** `docs/preguntas-abiertas.md`, `docs/specs/etapa-2-agenda-de-turnos.md`, `docs/backlog.md`, `docs/ux-reserva-de-turnos.md`, `docs/etapas/02-agenda-de-turnos.md`, `docs/adr/0009-portal-del-paciente-sin-cuenta.md` y el cerebro frontend todavía describen validación automática por OTP o una validación manual hipotética. Deben actualizar: la validación organizativa la hace manualmente cada profesional sobre sus propios pacientes cuando el paciente ya sacó turno usando WhatsApp; el OTP solo verifica posesión del canal/contacto y habilita el portal.
2. **Permiso conceptual `paciente.validar`.** La spec frontend lo muestra «A definir» para todos. Debe quedar como objetivo `profesional` alcance propio cuando backend lo incorpore a la matriz; el resto denegado/`a_definir` salvo expansión explícita. Hoy no existe permiso, endpoint ni pantalla: no implementar nada todavía. La posible validación por secretaría/administración queda como PA-2.15, sin efectos actuales.
3. **Estado `nuevo`/`reservado` cerrado como objetivo.** `docs/preguntas-abiertas.md` y la spec de etapa 2 siguen tratándolo como abierto. Deben distinguir runtime actual (`nuevo`, `reservado` legacy, `confirmado`, `cancelado`; alta manual `nuevo|confirmado`) del ciclo objetivo (`reservado`, `confirmado`, `realizado`, `vencido`, `modificado`, `cancelado`). La migración backend/frontend está pendiente y no debe anticiparse en código.
4. **Etiquetas visibles.** El texto «Turno reservado» de confirmación de UX no es en sí un problema: es lenguaje de interfaz. Lo que debe actualizarse es el filtro/estado técnico «Nuevo» y cualquier supuesto contractual cuando backend migre el enum. La convención backend documental propone enum masculino singular y permite etiquetas femeninas si UX las decide.
5. **Migración total desde Geblix.** `P-6`, `docs/etapas/02-agenda-de-turnos.md` y el glosario frontend siguen preguntando si hay reemplazo o convivencia. Debe quedar cerrado en lo conceptual: no hay convivencia objetivo, se migra completamente. Solo quedan operativos fecha de corte, export real, mapeo/verificación de pacientes y turnos históricos. La cuestión de historias clínicas de Geblix sigue separada en etapa 4/P-9.
6. **Política de cancelación/reprogramación.** Es objetivo nuevo pendiente de implementación: autogestión sujeta a ventana mínima parametrizable, comunicada antes de reservar y repetida/enlazada en recordatorios/portal. El frontend deberá preparar copy/UX, pero no inventar horas, bloqueos ni consecuencias: PA-2.13 sigue abierta para plazos, consecuencias y ámbito de parametrización. Sin importes ni penalidades.
7. **Inasistencia/vencimiento.** No inventar badge ni flujo todavía. PA-2.13/PA-2.14 dejan abiertas consecuencias de cancelación tardía/inasistencia y semántica fina de `modificado`/`vencido`.

### Etapa 3 — portal público

1. **PA-3.14 cerrada.** `docs/preguntas-abiertas.md`, `docs/specs/etapa-3-portal-publico.md`, `docs/backlog.md`, `docs/GLOSARY.md`, `docs/etapas/03-portal-publico.md` y el cerebro frontend siguen diciendo que la localidad se omite por default o incluso que se decidió no mostrarla. Deben actualizar: la localidad se muestra en padrón y perfil público cuando se implemente; la omisión actual es deuda transitoria.
2. **Contrato objetivo de localidad.** Backend documenta `localidad: string | null` en `PadronItem`, `PerfilPublicoResumen` y `PerfilPublico`. El frontend debe esperar el contrato implementado y no asumir que ya viene en producción. Si es `null`, no inventar ni derivar una localidad en cliente.
3. **Fuente y minimización.** La fuente actual backend es `lugar_atencion` texto libre, sin columna estructurada; la implementación backend debe normalizar/estructurar. El frontend nunca debe mostrar `lugarAtencion` completo, domicilio, dirección exacta, contacto ni modalidad de atención a domicilio. Los adaptadores que hoy descartan localidad deberán invertir solo ese punto cuando el contrato la exponga, manteniendo el descarte del resto.
4. **Declaración jurada.** Es objetivo funcional nuevo, sin endpoints ni pantalla implementados: cada profesional declara consultorio/s donde atiende o si realiza tratamientos a domicilio. La declaración es interna/legal, versionada y auditada; no se publica completa. No maquetar como pública ni como simple edición de perfil sin contrato. PA-3.18 deja solo texto legal, modalidad de firma/aceptación y primera regularización de legajos existentes.
5. **Tareas de implementación futuras.** Cuando backend entregue contrato, frontend deberá actualizar `/padron`, `/profesionales/[profesionalId]`, adaptadores, API simulada, tests de ausencia/presencia y documentación viva. Hasta entonces no hay cambio de código pedido.

## 7. Pendientes que no se resuelven copiando documentación

1. Activación real de Meta/WhatsApp, OTP, chatbot, SSE productivo, workers y Google Calendar exige credenciales, verificación externa, KMS/secret manager, cron/`WORKER_TICK_CLAVE` y prueba operativa real.
2. El trigger del workflow de despliegue del frontend debe verificarse en ese repo: declara deploy productivo en pushes a `dev` y puede contradecir la promoción gobernada `dev` → `main` si está activo.
3. La verificación de impresión/QR end-to-end con una credencial controlada sigue siendo operativa y no debe confundirse con la existencia del dominio.
4. La evaluación legal/regional de Neon/R2 y la política de backup/retención siguen abiertas como endurecimiento transversal.
5. El párrafo «Producción operativa» del cerebro frontend sigue nombrando como último despliegue verificado la PR #16 y debe reverificarse/actualizarse después del merge de la PR #23; es un estado de despliegue del frontend, no algo que este backend pueda afirmar.
6. La nota histórica que dudaba del dominio del instructivo de correo quedó desactualizada: el instructivo leído en `origin/dev` usa `colegiopodologosjujuy.com`. Si todavía existe alguna referencia a `.com.ar`, debe corregirse como deuda editorial, sin confundir dominio web con dominio de correo.
