# Backlog — Etapa 0, fundación técnica

Estado al 2026-12-24: implementada y desplegada en producción. Incluye multi-tenant por schema en Neon, autenticación propia, roles/permisos, auditoría, borrado lógico, almacenamiento Cloudflare R2 productivo y dominio institucional del frontend activo. «Implementada» no significa endurecimiento operativo terminado: quedan runbooks completos, exportaciones/respaldos gobernados, observabilidad y varios insumos externos menores.

## Hecho

- [x] Pipeline HTTP: helmet, CORS exacto, límite de body, `TRUST_PROXY`, request id, problem+json, throttling por contexto, idempotencia y readiness.
- [x] Runner propio de migraciones SQL planas, ejecutado sobre PGlite y con verificación en Postgres 16/18 de CI.
- [x] `DbDriver` con PGlite y Neon implementados; Supabase retirado como driver de base.
- [x] Autenticación activa `propio` con username, DNI o correo, contraseña argon2id, bloqueo tras intentos fallidos, resolución del primer ingreso y JWT HS256 de 8 horas firmado con `AUTH_JWT_SECRET`.
- [x] Autenticación de desarrollo para local/tests (`AUTH_DRIVER=dev`), prohibida en producción; `AUTH_DRIVER=supabase` queda como alternativa histórica/stub no operativa.
- [x] Endpoints de acceso propios: ingreso, cambio de contraseña, mantener contraseña inicial, cierre de sesión auditado y login dev acotado fuera de producción.
- [x] Schema por institución de ADR 0020/0021: control plane en `public`, schemas `tenant_<slug_seguro>_<uuid12>`, provisión por CLI o script psql y fan-out de migraciones tenant con registro por tenant.
- [x] Resolución de schema dentro de la transacción con `search_path` transaccional `<schema>,app,public`, `SET LOCAL ROLE app_user` y settings de contexto; tenant sin schema activo → HTTP 503.
- [x] RLS, CHECK fijo de `tenant_id` por schema, índices únicos parciales y aislamiento entre tenants verificados por tests y por el smoke A/B en Postgres 16/18.
- [x] Políticas `*_definidor` para las funciones `SECURITY DEFINER`; operación de migración/provisión/seed/importación separada del rol runtime.
- [x] Borrado lógico, restauración y revocación de `DELETE` físico para `app_user` en las tablas del alcance implementado, con las excepciones documentadas de las proyecciones de turnos.
- [x] Auditoría separada por schema tenant con hash encadenado, diff enmascarado/lista blanca y lectura autorizada; eventos sin tenant en `public.auditoria_plataforma`.
- [x] Usuarios, validación de registro, membresías, roles, permisos como datos y matriz sincronizada.
- [x] Importador CLI de usuarios iniciales y de padrón/asociados, con credenciales iniciales solo en archivo de salida fuera del repo o en `data-local/` con permisos 600.
- [x] Paginación por cursor firmada y seed ficticio idempotente de dos tenants.
- [x] Arquitectura por capas verificada con lint/tests de arquitectura, incluido el test que prohíbe tablas tenant en `public`.
- [x] CLI de migración, seed e importación desacoplados de PGlite, con carga de `.env` que no pisa variables exportadas; la URL directa queda fuera de la configuración runtime.
- [x] Contrato OpenAPI sincronizado en lo sustancial, Swagger `/docs`, Scalar `/reference`, tests de documentación/contrato y matriz endpoint × rol generada y verificada.
- [x] Producción inicial en Vercel + Neon `main` con datos reales del primer tenant, healthcheck público operativo y migraciones aplicadas manualmente con `npm run db:migrate`.
- [x] Driver de almacenamiento `local`/`r2` detrás de `AlmacenamientoArchivosService`; R2 usa SDK S3, no pisa objetos, mantiene descargas proxificadas por la API y falla cerrado si falta configuración.

## Verificado en entornos compartidos

- [x] Neon cloud administrado por Vercel en `gru1` (`aws-sa-east-1`), Postgres 18, con Neon Auth y Realtime deshabilitados.
- [x] Branch `dev` reprovisionado con la línea de schemas y datos ficticios; branch `main` promovida por PRs y usada en producción.
- [x] Migración tenant de autoedición aplicada manualmente en Neon producción el 2026-12-23, con matriz de permisos sincronizada.
- [x] Migración tenant `20261223171500_admin_lectura_credenciales.sql` aplicada en Neon producción el 2026-12-24; matriz verificada con `credencial.leer` para `administrador_institucion` y `turno.crear` propio para `profesional`, y políticas RLS de lectura verificadas.
- [x] Healthcheck de producción `GET /health` responde 200.

## Pendiente de endurecimiento operativo

- [ ] Documentar custodia del dominio ya activo y verificar en producción la puerta de salida estable para credenciales reales/QR impresos (`credencial.urlVerificacionBase`, emisión e impresión de prueba controlada; la compra/activación del dominio de PA-0.14 ya está resuelta y queda la verificación operativa de ADR 0027).
- [ ] Cierre legal/operativo de región y transferencia internacional de datos (PA-0.3).
- [ ] Política de retención, exportaciones lógicas por tenant, custodia cifrada y procedimiento de restauración (PA-0.4).
- [ ] Runbooks operativos completos: alta/baja de tenant, migración, rollback, rotación de secretos, incidente de RLS/auditoría, recuperación y retención.
- [ ] Store compartido de rate limit si el despliegue escala a más de una instancia/serverless; revisar timeouts/pool y comportamiento serverless (PA-0.2).
- [ ] Configurar cron externo y `WORKER_TICK_CLAVE` donde corresponda; observar fallos de `POST /v1/interno/worker-tick` y de los workers.
- [ ] Documentar la verificación operativa del bucket privado de Cloudflare R2 ya configurado en producción y ejecutar/consolidar una prueba controlada de subida/descarga antes de depender de archivos productivos críticos.
- [ ] Inventariar archivos existentes en disco, migrarlos con verificación de hash, conciliar huérfanos y cortar a R2 de forma auditada si hubiera objetos previos.
- [ ] Insumos externos de Meta/WhatsApp, Google Cloud OAuth/Calendar y KMS/secret manager antes de habilitar esas integraciones con datos reales.
- [ ] Revisión de vulnerabilidades moderadas reportadas por `npm ci` y política de actualización de dependencias.
- [ ] Automatización de branches de Neon por PR y chequeos de drift operativo (PA-0.6).
- [ ] Adopción opcional de `fast-check` para tests de propiedades (PA-0.7).
- [ ] Valores definitivos de rate limit y objetivos p95 (PA-0.9).
- [ ] Definir si la ruta server-to-server del frontend necesita throttler separado o mecanismo de confianza (PA-0.11).
- [ ] Decisión final sobre identidad federada con Google para profesionales (ADR 0023) y destino del stub `supabase`.

## Deuda técnica registrada

- [ ] `useBodyParser` de `app.setup` pierde `rawBody` y `bodyLimit`; hoy el webhook de WhatsApp firma con un fallback byte-idéntico documentado en código.
- [ ] El runtime interno de permisos no distingue alcance al listar colecciones: varios endpoints internos deniegan al profesional en servicio aunque su sesión tenga el permiso con alcance propio. El OpenAPI documenta el comportamiento efectivo; la mejora de metadata queda pendiente.
- [ ] `POST /v1/interno/worker-tick` está intencionalmente excluido del OpenAPI público por ser superficie operativa; documentarlo solo en runbook/contrato operativo si hace falta.
- [x] ~~`GET /v1/historias-clinicas` y `GET /v1/finanzas/movimientos` existen como stubs denegados por defecto~~ Resuelto para historias en la rama de etapa 4 (2026-12-26): el núcleo clínico reemplaza al stub; `GET /v1/finanzas/movimientos` sigue como stub de la etapa 5.
- [ ] La cobertura de `x-implementado` del contrato quedó mejorada, pero conviene una verificación automática más estricta en una iteración posterior.

Criterios: [spec etapa 0](../specs/etapa-0-fundacion-arquitectura.md) y [CEREBRO](../CEREBRO.md).
