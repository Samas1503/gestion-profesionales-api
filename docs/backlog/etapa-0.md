# Backlog — Etapa 0, fundación técnica

Estado al 2026-12-10: implementada en local sobre PGlite, con la arquitectura de schema por institución de ADR 0020 ya implementada y verificada también contra la branch cloud `dev` de Neon. «Hecho» no significa desplegado en producción ni listo para datos reales.

## Hecho en local

- [x] Pipeline HTTP: helmet, CORS exacto, límite de body, `TRUST_PROXY`, request id, problem+json, throttling, idempotencia y readiness.
- [x] Runner propio de migraciones SQL planas, ejecutado sobre PGlite y con camino de verificación en Postgres 16/18 de CI.
- [x] `DbDriver` con PGlite y Neon implementados; Supabase retirado como driver de base. `AuthDriver` con auth dev implementado y stub de Supabase Auth.
- [x] Schema por institución de ADR 0020/0021: control plane en `public` (tenants, usuarios, pertenencia, membresías, roles/permisos, roles de plataforma, auditoría de plataforma y ruteo opaco de credenciales), schemas legibles `tenant_<slug_seguro>_<uuid12>` con los packs núcleo/legajos/portal, provisión por CLI o script psql y fan-out de migraciones tenant con registro por tenant. El slug queda acotado a 43 bytes e inmutable una vez provisionado.
- [x] Resolución de schema dentro de la transacción con `search_path` transaccional `<schema>,app,public`, `SET LOCAL ROLE app_user` y settings de contexto; tenant sin schema activo → HTTP 503. En Neon también `statement_timeout` de 5 segundos.
- [x] RLS, CHECK fijo de `tenant_id` por schema, índices únicos parciales y aislamiento entre tenants verificados por tests, incluido el smoke A/B de `scripts/db-smoke.sh` en Postgres 16 y 18.
- [x] Políticas `*_definidor` para las funciones `SECURITY DEFINER`. La operación de migración/provisión/seed/importación quedó explícitamente reservada al rol owner/migración con ownership o bypass suficiente; `app_user` nunca es rol operativo.
- [x] Borrado lógico, restauración y revocación de `DELETE` físico para `app_user` en las tablas del alcance implementado, con las excepciones documentadas de las proyecciones de turnos.
- [x] Auditoría separada por schema tenant con hash encadenado, diff enmascarado/lista blanca y lectura autorizada; eventos sin tenant en `public.auditoria_plataforma`.
- [x] Usuarios, validación de registro, membresías, roles, permisos como datos y matriz sincronizada.
- [x] Paginación por cursor firmada y seed ficticio idempotente de dos tenants, sembrado dentro de sus schemas.
- [x] Arquitectura por capas verificada con lint/tests de arquitectura, incluido el test que prohíbe `public.<tabla tenant>` y `public.auditoria` en `src/`.
- [x] Migraciones, rollback transaccional, seed ficticio y aislamiento RLS del driver Neon verificados contra Postgres 16 y 18 locales en Docker.
- [x] CLI de migración, seed e importación desacoplados de PGlite, con carga de `.env` que no pisa variables exportadas; la URL directa queda fuera de la configuración de la API.

## Verificado contra Neon cloud, branch `dev`, sin datos reales

- [x] Proyecto Neon creado desde la integración administrada por Vercel en `gru1` (`aws-sa-east-1`), Postgres 18, con Neon Auth y Realtime deshabilitados.
- [x] Branch `dev` creada desde `main`; `main` quedó sin migraciones, sin seed y sin datos de negocio.
- [x] Rol login `app_user` habilitado sin superuser, sin `BYPASSRLS` y sin `neon_superuser`; las credenciales quedaron solo en `.env` local ignorado y con permisos restrictivos.
- [x] La línea legacy de migraciones y el seed ficticio corrieron contra Neon `dev` antes del corte a schemas (30 y 5 legajos ficticios por tenant), y la API arrancó con `DB_DRIVER=neon` respondiendo `/health`, `/health/ready`, padrón público, `auth/me` y legajos.
- [x] Reprovisión posterior de Neon `dev` con ADR 0020: cuarentena de objetos legacy fuera de `public`, migración global de endurecimiento del estado de usuarios, matriz sincronizada y fan-out verificado en dos schemas. La API real respondió verificación válida 200 con las cuatro claves mínimas, token inválido 404 y el `UPDATE` directo de `usuarios.estado` quedó bloqueado para `app_user`.
- [x] Renombre ADR 0021 aplicado en Neon `dev`: `colegio-podologos-jujuy` quedó en `tenant_colegio_podologos_jujuy_000000000001` y `colegio-demo-b` en `tenant_colegio_demo_b_000000000002`; los schemas legacy ya no existen, las 11 tablas por tenant se conservaron, las funciones quedaron reescritas y la verificación pública/RLS volvieron a pasar.

## Pendiente para cerrar la fase 1

- [ ] WI-H: Swagger `/docs`, Scalar `/reference`, sincronización completa de `docs/openapi/v1.yaml` y test/diff de contrato.
- [ ] WI-R: `docs/matriz-endpoints-roles.md` y e2e endpoint × rol de todas las rutas implementadas de etapas 0, 1 y 3.
- [ ] WI-K: README/demo final de punta a punta con frontend local y runbook operativo de cuentas. El README ya describe el estado local, pero falta cerrar la guía de demo integrada y el runbook.
- [ ] Integración y arreglos de demo con el frontend; después del congelamiento, solo fixes.

## Pendiente antes de producción

- [ ] Promover una configuración gobernada a `main`/producción solo cuando corresponda: migraciones de `main`, secretos del entorno real, runbooks y validación operativa. No cargar datos reales en `dev` ni tratar el seed como producción.
- [ ] Implementar Supabase Auth por JWKS y retirar auth dev de cualquier entorno real.
- [ ] Definir alojamiento del API/worker, runtime, store compartido de rate limit, cron o worker, CORS final y dominio.
- [ ] Cerrar región/transferencia internacional de datos, retención de backups, custodia de respaldos y circuito legal de datos personales.
- [ ] Definir almacén real de archivos para respaldos, adjuntos e imágenes.
- [ ] Escribir runbooks de operación, cuentas, migraciones, restauración y respuesta a incidentes.
- [ ] Revisar las 21 vulnerabilidades moderadas reportadas por `npm audit` en dependencias transitivas y fijar política de cadena de suministro (T-0.23/T-0.24).
- [ ] Endurecimiento operativo de ADR 0020 (fase 5 del análisis 08): exportador lógico por tenant con custodia/retención propia, runbooks de provisión/suspensión/restauración, monitoreo de drift entre schemas y benchmark de fan-out.
- [ ] Evaluar PA-0.13 antes de producción/datos reales: project-per-institution solo si se confirma una necesidad real de restauración/PITR independiente, residencia regional, cómputo aislado o custodia contractual separada; schema-per-institution no resuelve eso.
- [ ] Resolver la carrera de idempotencia concurrente: hoy dos requests simultáneos con la misma clave pueden ejecutar ambos el handler antes de que uno registre la respuesta; requiere diseño transaccional/locks o una decisión operativa explícita.
- [ ] Definir el alta operativa de tenants reales y quién la ejecuta. `administrador_plataforma` existe como tabla/rol de base y usuario ficticio, pero no como circuito funcional.

Spec: [etapa 0](../specs/etapa-0-fundacion-arquitectura.md). Plan activo: [plan de la fase 1](../plan-fase-1.md).
