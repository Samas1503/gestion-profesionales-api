# Backlog — Etapa 3, portal público

Estado al 2026-12-26: implementada y desplegada en producción la base. Las convocatorias/inscripciones/disertantes, la localidad pública y la declaración jurada de atención quedaron implementadas en la rama `feat/etapa-3-portal-publico-fase-2` (PR pendiente contra `dev`; sin mergear, desplegar ni migrar). Algunos contenidos son responsabilidad del frontend y no requieren endpoints nuevos. La redacción legal definitiva del texto de la declaración jurada sigue pendiente en PA-3.18.

## Hecho

- [x] Lectura pública del padrón, solo profesionales habilitados, alineada al estado del legajo y sin exponer `id` ni datos internos.
- [x] Listado y detalle de perfiles públicos con lista blanca de campos y formación pública validada.
- [x] CRUD administrativo de contenidos para autoridades, legislación, cursos y eventos.
- [x] Publicar/despublicar sin deploy mediante el campo `publicado`, auditado como `contenido.publicar` o `contenido.despublicar`.
- [x] Lectura pública de contenidos publicados, filtro por tipo, vigencia y `abiertoOtrasProvincias`, con paginación por cursor.
- [x] Portadas de contenidos usando archivos autorizados y descarga pública proxificada por la API.
- [x] Borrado lógico y restauración de contenidos, con visibilidad de eliminados solo para roles autorizados.
- [x] Omisión de especialidades en salidas públicas y contrato, según ADR 0022. La implementación actual también omite localidad, pero desde el 2026-12-26 esa omisión es deuda pendiente de implementación, no la decisión vigente.
- [x] Solicitud pública de matriculación con `Idempotency-Key` obligatoria, throttler `formulario`, función `SECURITY DEFINER` y respuesta mínima sin id.
- [x] Listado/detalle interno de solicitudes con lectura auditada y resolución aprobar/observar/rechazar.
- [x] Alta transaccional del legajo al aprobar una solicitud.
- [x] Quejas y sugerencias internas del profesional, sin ninguna ruta pública; lectura/gestión restringida a directivos y borrado lógico controlado.
- [x] Estadísticas públicas agregadas para el portal sin datos personales.
- [x] Contrato OpenAPI y matriz endpoint × rol actualizados con estas rutas.

## Pendiente de datos o definición funcional

- [ ] Cerrar PA-3.1: orden de autoridades y campos estructurados como cargo y período.
- [ ] Cerrar PA-3.2: enlace a la fuente de cada norma de legislación.
- [ ] Cerrar PA-3.3: si el padrón necesita un campo “título” que hoy no existe en el legajo.
- [ ] Confirmar si el portal de este sistema reemplaza el sitio actual.
- [x] Número de ley para el aviso de información pública: Ley 5784/18 confirmada por el listado oficial citado en la orden de implementación (PA-3.13 resuelta para el dato bloqueante; sigue la validación editorial del texto final).
- [x] PA-3.14 cerrada el 2026-12-26: se decidió que la localidad del matriculado se publicará en padrón y perfil público.
- [ ] Implementar la localidad pública en funciones SQL, DTOs, contrato, tests y frontend, con normalización/estructuración verificada desde la fuente real (`lugar_atencion` hoy) y `localidad: null` para ausencia/dato no confiable.
- [ ] Definir qué roles además de presidencia ven/gestionan quejas (PA-3.15) y si se muestra el autor/emisor (PA-3.16).
- [ ] Definir documentos exactos y circuito de respaldo de la solicitud de matriculación (PA-3.17); los adjuntos anónimos siguen bloqueados.
- [ ] Contenido editorial final del ente regulador, llamado a recién egresados y aviso de verificación: implementación de frontend, sin endpoints nuevos.
- [ ] Diseñar e implementar la declaración jurada de consultorio/s o tratamientos a domicilio una vez cerrada PA-3.18 (texto legal, modalidad de firma y primera regularización de legajos existentes). Sin endpoints, permisos ni texto legal implementados todavía.

## Implementado en rama (PR pendiente) o especificado sin implementar

> Las convocatorias/inscripciones/disertantes, la localidad pública y la declaración jurada se implementaron en la rama `feat/etapa-3-portal-publico-fase-2`; el detalle abajo sigue siendo el requisito de referencia. Lo demás continúa solo especificado.

Convocatorias e inscripciones a cursos:

- [ ] Pack tenant de disertantes, convocatorias e inscripciones (T-3A.1).
- [ ] CRUD de disertantes externos/matriculados y asignación ordenada a cursos (T-3A.2).
- [ ] Upsert de convocatoria con apertura/cierre, destinatarios, cupo y costo (T-3A.3).
- [ ] Inscripción manual y autoinscripción del profesional (T-3A.4, T-3A.5).
- [ ] Cobro integrado con finanzas y comprobante interno (T-3A.6); depende de la etapa 5 o de implementar el vínculo desde este pack.
- [ ] Preguntas PA-3.5 a PA-3.12 antes de implementar.

Criterios: [etapa 3](../roadmap/etapa-3-portal-publico.md) y [spec](../specs/etapa-3-portal-publico.md).
