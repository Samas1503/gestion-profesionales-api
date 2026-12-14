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

## Especificado el 2026-12-14 (reunión del 13/12), sin implementar

Deuda sobre lo ya implementado:

- [ ] T-3.10: quitar `especialidades` del contrato, de los mappers y de las funciones de perfiles, y dejar de exponerla en el legajo (RN-3.22, [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md)). Hoy el mapper del portal y el YAML la exponen como clave requerida: contradice la decisión y queda registrado acá hasta el ajuste.

Solicitud de matriculación de recién egresados:

- [ ] T-3.11: pack tenant `solicitudes_matriculacion` con RLS y función `registrar_solicitud_matriculacion` SECURITY DEFINER.
- [ ] T-3.12: endpoint público de envío con throttler `formulario` nuevo e `Idempotency-Key` (HU-3.8, HU-3.9). Requiere sumar el throttler a la configuración de la etapa 0.
- [ ] T-3.13: listado y detalle interno con lectura auditada (HU-3.10).
- [ ] T-3.14: resolución con alta transaccional del legajo al aprobar (HU-3.11, HU-3.12).
- [ ] T-3.15: permisos `solicitud_matriculacion.*` en la matriz y e2e endpoint × rol.
- [ ] T-3.16: OpenAPI actualizado con los endpoints y la quita de `especialidades`.
- [ ] T-3.17: contenido editorial del ente regulador y aviso de verificación en el frontend; el número de ley queda reservado hasta PA-3.13, sin inventar números.
- [ ] T-3.18: botón destacado y formulario de recién egresados en el frontend.
- [ ] T-3.19: adjuntos digitales de respaldo, bloqueado por PA-3.17 y por el análisis del almacén anónimo.
- [ ] T-3.20: localidad en padrón o perfil, bloqueado por PA-3.14; hasta entonces no se muestra.

Quejas y sugerencias ([anexo](../specs/etapa-3-anexo-quejas-y-sugerencias.md), [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md)):

- [ ] T-3Q.1 a T-3Q.7 según el desglose del anexo: pack tenant `sugerencias`, envío del profesional, lectura y gestión solo de directivos, sin ninguna ruta pública.
- [ ] Cerrar PA-3.15 (roles que además de presidencia ven las quejas) y PA-3.16 (emisor y visualización del autor) con la comisión antes de implementar la gestión.

Preguntas abiertas nuevas: PA-3.13 (número de ley y fecha de creación), PA-3.14 (localidad visible), PA-3.15, PA-3.16 y PA-3.17 (documentos exactos y circuito de la solicitud).

## Planificado post-demo, sin implementar

- [ ] Pack tenant de disertantes, convocatorias e inscripciones (T-3A.1).
- [ ] CRUD de disertantes externos/matriculados y asignación ordenada a cursos (T-3A.2).
- [ ] Upsert de convocatoria con apertura/cierre, destinatarios, cupo y costo (T-3A.3).
- [ ] Inscripción manual y autoinscripción del profesional (T-3A.4, T-3A.5).
- [ ] Cobro integrado con finanzas y comprobante interno (T-3A.6); depende de la etapa 5 o de implementar el vínculo desde este pack.
- [ ] Preguntas PA-3.5 a PA-3.12 antes de implementar.

Criterios: [etapa 3](../roadmap/etapa-3-portal-publico.md) y [spec](../specs/etapa-3-portal-publico.md).
