# Backlog — Etapa 1, legajos y credencial

Estado al 2026-12-23: implementada en gran parte, integrada en `dev` y desplegada en producción inicial. La etapa no está cerrada funcionalmente porque faltan datos institucionales finales, la verificación productiva de la puerta de salida para credenciales impresas reales y algunos pendientes operativos. `GET /v1/credenciales` ya está implementado en `dev`, pero todavía no está promovido ni aplicado en producción junto con su migración RLS.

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
- [x] `GET /v1/credenciales` interno implementado en `dev` con listado paginado, filtros y minimización por rol; pendiente de promoción/aplicación en producción.
- [x] Panel operativo `GET /v1/panel/resumen` y `GET /v1/panel/documentacion-faltante` con actividad reciente minimizada.
- [x] Exportación CSV de legajos con UTF-8 BOM, `;`, escape anti inyección de fórmulas, límite de filas, filtrado por rol y auditoría.
- [x] Estadísticas públicas agregadas sin datos personales.
- [x] Guard, RBAC por permisos, RLS, auditoría y borrado lógico activos en los flujos implementados.
- [x] Producción inicial con datos reales del primer tenant y migración de autoedición aplicada manualmente en Neon `main`.

## Pendiente para cerrar la etapa

- [ ] Verificar en producción la puerta de salida definitiva para las URL de verificación antes de imprimir credenciales reales: el dominio del frontend ya existe, pero falta confirmar `credencial.urlVerificacionBase`, una credencial controlada y la resolución pública end-to-end ([ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md), PA-0.14).
- [ ] Confirmar si las credenciales se imprimen antes de fin de año (PA-1.12) y el contenido exacto de la credencial física (PA-1.14).
- [ ] Cargar la lista exacta de los 15 tipos de documento requeridos y cuáles son obligatorios cuando el Colegio la confirme (PA-1.13).
- [ ] Definir periodicidad/vencimiento de documentos si corresponde (PA-1.1) y campos definitivos del legajo según el padrón oficial (PA-1.8).
- [ ] Resolver revocación automática de credencial al inhabilitar (PA-1.6) y acceso de otros roles a datos personales (PA-1.11).
- [ ] Definir si tesorería ve el panel y la exportación (PA-1.15).
- [ ] Completar la operación real de Cloudflare R2 (validación de bucket/credenciales, smoke test de subida/descarga y migración de archivos si corresponde) antes de depender de respaldos digitales en producción.
- [ ] Decidir el flujo final de foto de credencial/perfil (PA-1.7): el campo `fotoUrl` existe y `/v1/archivos` admite contextos de foto, pero no hay circuito completo de carga/vinculación/reemplazo ni invalidación de credenciales por cambio de foto.
- [ ] Aplicar en Neon `main` la migración `20261223171500_admin_lectura_credenciales.sql`, sincronizar la matriz y promover el backend cuando se habilite `GET /v1/credenciales` en producción.
- [ ] Recorrer la prueba de aceptación y la capacitación operativa con el Colegio usando el circuito real de revisión, panel, exportación y credenciales.

## Decisiones históricas ya cerradas

- WI-H y WI-R quedaron sustancialmente cerrados: el contrato cubre las operaciones runtime y la matriz endpoint × rol se genera y verifica con tests.
- Supabase Auth ya no es el camino productivo activo: producción usa el driver `propio`. El ingreso federado con Google de ADR 0023 sigue siendo una decisión futura, no una dependencia de esta etapa.
- «15 documentos» sigue siendo un dato institucional pendiente; no inventar tipos ni obligatoriedad en el seed.

Criterios: [etapa 1](../roadmap/etapa-1-legajos-y-credencial.md) y [spec](../specs/etapa-1-legajos-y-credencial.md).
