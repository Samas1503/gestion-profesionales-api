# Backlog — Etapa 3, portal público

Estado al 2026-12-09: implementación inicial en local sobre PGlite y cubierta por tests. «Hecho» acá significa implementado en la rama `dev` en local; no significa desplegado ni integrado al frontend final.

## Hecho en local

- [x] Lectura pública del padrón, solo profesionales habilitados, alineada al estado del legajo y sin exponer `id` ni datos internos.
- [x] Listado y detalle de perfiles públicos con la lista blanca de campos y formación pública.
- [x] CRUD administrativo de contenidos para los tipos de autoridades, legislación, cursos y eventos.
- [x] Publicar y despublicar sin deploy mediante `PATCH` del campo `publicado`, auditado como `contenido.publicar` o `contenido.despublicar`.
- [x] Lectura pública de contenidos publicados, filtro por tipo, vigencia y `abiertoOtrasProvincias`, con paginación por cursor.
- [x] Marca `abiertoOtrasProvincias` y exposición pública sin sesión. La experiencia fina para matriculados de otras provincias sigue pendiente de definición.
- [x] Borrado lógico y restauración de contenidos, con listados administrativos que pueden incluir eliminados solo para roles autorizados.

## Pendiente para cerrar la etapa y la demo

- [ ] WI-H: sincronizar estas rutas en `docs/openapi/v1.yaml`, servir Swagger/Scalar y agregar test/diff de contrato.
- [ ] WI-R: cubrir los endpoints de portal y contenidos en la matriz endpoint × rol.
- [ ] WI-K: integración de la demo con el frontend y README final.
- [ ] Cerrar PA-3.1: orden de autoridades y campos estructurados como cargo y período.
- [ ] Cerrar PA-3.2: enlace a la fuente de cada norma de legislación.
- [ ] Cerrar PA-3.3: si el padrón necesita un campo “título” que hoy no existe en el legajo.
- [ ] Cerrar PA-3.4: imágenes/adjuntos de contenidos, bloqueado por el almacén de archivos.
- [ ] Confirmar si el portal de este sistema reemplaza el sitio actual.
- [x] Decidir inscripción a cursos: resuelta el 2026-12-10, entra en la planificación de la etapa. Especificada en el [anexo de convocatorias e inscripciones](../specs/etapa-3-anexo-inscripciones-y-convocatorias.md) con disertantes externos, destinatarios por convocatoria y comprobante interno integrado con finanzas.

## Planificado post-demo, sin implementar

- [ ] Pack tenant de disertantes, convocatorias e inscripciones (T-3A.1).
- [ ] CRUD de disertantes externos/matriculados y asignación ordenada a cursos (T-3A.2).
- [ ] Upsert de convocatoria con apertura/cierre, destinatarios, cupo y costo (T-3A.3).
- [ ] Inscripción manual y autoinscripción del profesional (T-3A.4, T-3A.5).
- [ ] Cobro integrado con finanzas y comprobante interno (T-3A.6); depende de la etapa 5 o de implementar el vínculo desde este pack.
- [ ] Preguntas PA-3.5 a PA-3.12 antes de implementar.

Criterios: [etapa 3](../roadmap/etapa-3-portal-publico.md) y [spec](../specs/etapa-3-portal-publico.md).
