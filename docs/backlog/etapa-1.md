# Backlog — Etapa 1, legajos y credencial

Estado al 2026-12-14: núcleo implementado en local sobre PGlite y cubierto por tests. «Hecho» acá significa implementado en la rama `dev` en local; no significa desplegado ni listo para datos reales. **2026-12-14:** presidencia aprobó la etapa en la [reunión del 13/12](../referencias/reunion-2026-12-13.md) y fijó la entrega al **2026-12-19**; la reunión sumó el circuito de revisión de documentos, el bloqueo de emisión, la validación de formación, el panel de inicio y la exportación CSV (sección «Sumado por la reunión» más abajo, detalle en la [spec, sección 16](../specs/etapa-1-legajos-y-credencial.md)).

## Hecho en local

- [x] Cargar membresías y seleccionar el tenant autenticado sin autorizar con `user_metadata` ni `app_metadata`. Hoy usa auth dev; Supabase Auth queda pendiente abajo.
- [x] Fijar tenant, usuario, roles y profesional por transacción con el rol lógico `app_user`.
- [x] Alta, edición, listado, detalle y lectura propia del legajo con nombre, matrícula, estado de habilitación y datos extensibles validados.
- [x] Datos personales internos filtrados por rol y formación del legajo con alta, edición, borrado lógico y restauración.
- [x] Tipos de documento, documentación presentada y faltante, y listado de quienes no presentaron un tipo obligatorio.
- [x] Importador CLI conciliado de CSV, con simulación, conflictos, resoluciones explícitas y reporte sin datos personales. Ver [migración](../migracion-de-datos.md).
- [x] Emisión idempotente, consulta y revocación de credenciales; `GET /v1/verificacion/{token}` público con respuesta mínima y 404 uniforme.
- [x] Guard, RBAC por permisos, RLS, auditoría y borrado lógico activos en los flujos implementados.

## Pendiente para cerrar la etapa y la demo

- [ ] WI-H: sincronizar `docs/openapi/v1.yaml`, servir Swagger/Scalar y agregar el test/diff de contrato.
- [ ] WI-R: matriz endpoint × rol y e2e completo de endpoints de las etapas 0, 1 y 3.
- [ ] WI-K: demo de punta a punta con frontend, README final y runbook operativo de cuentas.
- [ ] Validar JWT de Supabase por JWKS para producción. El driver `supabase` hoy es un stub; auth dev está prohibida en producción.
- [ ] Completar el proyecto Neon, Supabase Auth JWKS, alojamiento, runbooks y configuración de producción antes de usar datos reales.
- [ ] Definir e implementar el almacén real de archivos en la nube antes de producción con datos reales (PA-0.15, PA-1.2, PA-1.7); la operativa está en el [anexo de lanzamiento](../specs/etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md). El módulo `/v1/archivos` ya existe en local sobre `UPLOADS_DIR`.
- [ ] Cerrar las preguntas de legajo que condicionan campos y comportamiento: periodicidad de documentos (PA-1.1), campos exactos de verificación (PA-1.3), revocación al inhabilitar (PA-1.6), campos definitivos del legajo (PA-1.8) y acceso a datos personales (PA-1.11). Ver [preguntas abiertas](../preguntas-abiertas.md).
- [ ] Cuando el Colegio entregue las fuentes reales, exportarlas fuera del repo, correr el importador primero en simulación y resolver las contradicciones con el Colegio antes de aplicar.

## Sumado por la reunión del 2026-12-13 (entrega 2026-12-19)

Especificado en la [spec, sección 16](../specs/etapa-1-legajos-y-credencial.md). Son tareas de implementación nueva, ninguna está hecha.

- [ ] Circuito de revisión de documentos: estados `presentado`/`aprobado`/`observado`/`rechazado`, presentación propia del profesional (`POST/GET/PATCH /v1/profesionales/yo/documentos`), revisión por presidencia o secretaría (`POST /v1/documentos/{documentoId}/aprobar|observar|rechazar`, permiso `documento.revisar`), motivo obligatorio al observar/rechazar, re-presentación sobre la misma fila y auditoría de cada transición. Reemplaza el estado `faltante` explícito y el índice `documentos_presentado_unico` (spec RN-1.15 a RN-1.17). Depende del almacén para el respaldo digital obligatorio en producción.
- [ ] Bloqueo de emisión de credencial cuando falta al menos un documento obligatorio aprobado: `409 DOCUMENTACION_INCOMPLETA` en problem+json con la extensión `documentosFaltantes`; la revocación no cambia (spec RN-1.18 y RN-1.19).
- [ ] Validación de formación: enum de `tipo` nuevo (`especializacion`, `diploma`, `curso`, `otro`), `estadoValidacion` y `validadaEn`, endpoints `/validar` y `/revocar-validacion` (permiso `formacion.validar`), validación solo con respaldo aprobado (`422 RESPALDO_NO_APROBADO`), reset al editar, orden de exhibición con especializaciones primero y perfil público solo con ítems validados (spec RN-1.20 y RN-1.21).
- [ ] Panel de inicio para presidencia y secretaría (permiso `panel.leer`): `GET /v1/panel/resumen` con conteos y actividad reciente minimizada (lista blanca, sin actor/IP/diff — secretaría no tiene `auditoria.leer`) y `GET /v1/panel/documentacion-faltante` con el desglose por situación (spec RN-1.22). Tesorería pendiente de PA-1.15.
- [ ] Exportación CSV del listado de legajos (permiso `profesional.exportar`): `GET /v1/profesionales/exportacion`, UTF-8 con BOM, delimitador `;`, encabezados en español, escape anti inyección de fórmulas, columnas de datos personales solo con `datos_personales.leer`, tope de 10.000 filas y fila de auditoría `profesional.exportar` (spec RN-1.23 a RN-1.25). Tesorería pendiente de PA-1.15.
- [ ] Cargar los tipos de documento reales cuando el Colegio confirme la lista de los 15 y cuáles son obligatorios (PA-1.13).
- [ ] Confirmar si las credenciales se imprimen antes de fin de año (PA-1.12) y el contenido exacto de la credencial (PA-1.14); las credenciales reales se generan recién con el dominio propio ([ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md)).
- [ ] Recorrer la prueba de aceptación (T-1.12) y la capacitación (T-1.13) también sobre el circuito de revisión, el panel y la exportación, antes de la entrega del 2026-12-19.

Criterios: [etapa 1](../roadmap/etapa-1-legajos-y-credencial.md) y [spec](../specs/etapa-1-legajos-y-credencial.md).
