# Backlog — Etapa 1, legajos y credencial

Estado al 2026-12-09: núcleo implementado en local sobre PGlite y cubierto por tests. «Hecho» acá significa implementado en la rama `dev` en local; no significa desplegado ni listo para datos reales.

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
- [ ] Definir e implementar el almacén real de archivos antes de adjuntar respaldos, documentación presentada por el profesional o foto de credencial (PA-1.2, PA-1.7).
- [ ] Cerrar las preguntas de legajo que condicionan campos y comportamiento: periodicidad de documentos (PA-1.1), campos exactos de verificación (PA-1.3), revocación al inhabilitar (PA-1.6), campos definitivos del legajo (PA-1.8) y acceso a datos personales (PA-1.11). Ver [preguntas abiertas](../preguntas-abiertas.md).
- [ ] Cuando el Colegio entregue las fuentes reales, exportarlas fuera del repo, correr el importador primero en simulación y resolver las contradicciones con el Colegio antes de aplicar.

Criterios: [etapa 1](../roadmap/etapa-1-legajos-y-credencial.md) y [spec](../specs/etapa-1-legajos-y-credencial.md).
