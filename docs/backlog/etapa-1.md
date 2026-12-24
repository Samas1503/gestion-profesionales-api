# Backlog — Etapa 1, legajos y credencial

Estado al 2026-12-24: implementada y desplegada en producción. `GET /v1/credenciales` ya está promovido y la migración `20261223171500_admin_lectura_credenciales.sql` ya está aplicada en Neon producción con la matriz y las políticas RLS verificadas. La etapa no está cerrada funcionalmente porque faltan datos institucionales finales y pendientes menores opcionales: catálogo documental 2026, alta de documentación recibida en papel y autosubida en _Mi formación_.

## Hecho

- [x] Cargar membresías y seleccionar el tenant autenticado sin autorizar con `user_metadata` ni `app_metadata`.
- [x] Fijar tenant, usuario, roles y profesional por transacción con el rol lógico `app_user`.
- [x] Alta, edición, listado, detalle y lectura propia del legajo con nombre, matrícula, estado de habilitación y datos extensibles validados.
- [x] Autoedición del profesional con `PATCH /v1/profesionales/yo`, limitada a `fechaNacimiento`, `email`, `telefono` y `domicilio`; RLS permite solo la fila propia y la auditoría no registra valores personales.
- [x] Datos personales internos filtrados por rol y formación del legajo con alta, edición, borrado lógico y restauración.
- [x] Validación de formación con `estadoValidacion`, `validadaEn`, endpoints de validar/revocar, reset al editar y exhibición pública solo de ítems validados.
- [x] Tipos de documento, documentación presentada/faltante, listado de faltantes y lectura del catálogo por profesionales.
- [x] Circuito de revisión: presentación propia, aprobar/observar/rechazar con motivo, re-presentación sobre la misma fila y auditoría de transiciones.
- [x] Bloqueo de emisión cuando falta documentación obligatoria aprobada: `409 DOCUMENTACION_INCOMPLETA` con la extensión `documentosFaltantes`.
- [x] Importador CLI conciliado de legajos con simulación, conflictos, resoluciones explícitas y reporte sin datos personales.
- [x] Importador CLI de usuarios iniciales, padrón y asociados con contraseñas iniciales en archivo protegido y sin datos sensibles en consola.
- [x] Emisión idempotente, consulta y revocación de credenciales; `GET /v1/verificacion/{token}` público con respuesta mínima y 404 uniforme.
- [x] `GET /v1/credenciales` interno implementado y desplegado en producción con listado paginado, filtros y minimización por rol; migración RLS aplicada en Neon producción.
- [x] Panel operativo `GET /v1/panel/resumen` y `GET /v1/panel/documentacion-faltante` con actividad reciente minimizada.
- [x] Exportación CSV de legajos con UTF-8 BOM, `;`, escape anti inyección de fórmulas, límite de filas, filtrado por rol y auditoría.
- [x] Estadísticas públicas agregadas sin datos personales.
- [x] Guard, RBAC por permisos, RLS, auditoría y borrado lógico activos en los flujos implementados.
- [x] Producción inicial con datos reales del primer tenant y migración de autoedición aplicada manualmente en Neon `main`.

## Pendiente para cerrar la etapa

- [ ] Verificar en producción la puerta de salida definitiva para las URL de verificación antes de imprimir credenciales reales: el dominio del frontend ya existe y PA-0.14 está resuelta; falta confirmar `credencial.urlVerificacionBase`, una credencial controlada y la resolución pública end-to-end ([ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md)).
- [x] Capacidad técnica de impresión de credenciales verificada en el frontend (PA-1.12 cerrada como capacidad; la logística de impresión de una tanda real es operativa, no una pregunta de contrato).
- [ ] Confirmar el contenido exacto de la credencial física (PA-1.14).
- [ ] Cargar la lista exacta de los 15 tipos de documento requeridos y cuáles son obligatorios cuando el Colegio la confirme (PA-1.13).
- [ ] Definir periodicidad/vencimiento de documentos si corresponde (PA-1.1) y campos definitivos del legajo según el padrón oficial (PA-1.8).
- [ ] Resolver revocación automática de credencial al inhabilitar (PA-1.6) y acceso de otros roles a datos personales (PA-1.11).
- [ ] Definir si tesorería ve el panel y la exportación (PA-1.15).
- [ ] Consolidar la operación de Cloudflare R2 ya configurada en producción (evidencia de smoke de subida/descarga y migración/inventario de archivos si corresponde) antes de depender de respaldos digitales críticos.
- [ ] Decidir el flujo final de foto de credencial/perfil (PA-1.7): el campo `fotoUrl` existe y `/v1/archivos` admite contextos de foto, pero no hay circuito completo de carga/vinculación/reemplazo ni invalidación de credenciales por cambio de foto.
- [ ] Recorrer la prueba de aceptación y la capacitación operativa con el Colegio usando el circuito real de revisión, panel, exportación y credenciales.

## Decisiones históricas ya cerradas

- WI-H y WI-R quedaron sustancialmente cerrados: el contrato cubre las operaciones runtime y la matriz endpoint × rol se genera y verifica con tests.
- Supabase Auth ya no es el camino productivo activo: producción usa el driver `propio`. El ingreso federado con Google de ADR 0023 sigue siendo una decisión futura, no una dependencia de esta etapa.
- «15 documentos» sigue siendo un dato institucional pendiente; no inventar tipos ni obligatoriedad en el seed.

Criterios: [etapa 1](../roadmap/etapa-1-legajos-y-credencial.md) y [spec](../specs/etapa-1-legajos-y-credencial.md).
