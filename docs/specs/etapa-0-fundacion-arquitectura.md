# Etapa 0 — Fundación y arquitectura

**Estado al 2026-12-24:** implementada y desplegada en producción; pendiente solo endurecimiento operativo menor. Incluye schema por institución en Neon, autenticación propia activa, roles/permisos, auditoría, borrado lógico, almacenamiento Cloudflare R2 productivo y dominio institucional del frontend activo. Las referencias históricas a Supabase Auth/JWKS de esta spec quedan corregidas por esta actualización y por el ADR de autenticación propia.

**Fecha de la especificación:** 2026-12-08. Estado actualizado: 2026-12-09; detalle en [../CEREBRO.md](../CEREBRO.md).

Referencias: [roadmap](../roadmap.md), [backlog](../backlog/), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [modelo de datos](../modelo-de-datos.md).

## 1. Objetivo y alcance

Dejar lista la plataforma transversal para que la etapa 1 pueda implementarse y salir a producción con datos reales. Esta etapa no pertenece a la propuesta comercial y no tiene criterios CA de la propuesta. Sus historias trazan a requisitos transversales RT-0.x.

Cubre arquitectura MVC en capas, base de datos en Neon, documentación OpenAPI con Swagger y Scalar, pipeline HTTP, autenticación, autorización, manejo de errores, configuración, auditoría, idempotencia, paginación, rate limiting, pruebas y cadena de suministro.

Requisitos transversales:

- RT-0.1 Solo personas autorizadas acceden.
- RT-0.2 Aislamiento entre tenants en API y base.
- RT-0.3 Formato de error único.
- RT-0.4 Contrato publicado y sincronizado.
- RT-0.5 Auditoría global de toda acción: acción, usuario, cuándo (con zona horaria) e IP, sin datos personales ni clínicos. Reformulado el 2026-12-09: ver [anexo de auditoría](etapa-0-anexo-auditoria.md).
- RT-0.6 Protección de rutas públicas.
- RT-0.7 Configuración segura validada al arrancar.
- RT-0.8 Base en Neon compatible con migraciones y RLS existentes.
- RT-0.9 Arquitectura en capas verificable.
- RT-0.10 Borrado lógico en todas las tablas, con restauración auditada. Ver [anexo de borrado lógico](etapa-0-anexo-borrado-logico.md).

Anexos de seguridad del 2026-12-09: [auditoría global](etapa-0-anexo-auditoria.md) ([ADR 0013](../adr/0013-auditoria-global.md)), [borrado lógico](etapa-0-anexo-borrado-logico.md) ([ADR 0014](../adr/0014-borrado-logico.md)) y [usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md) ([ADR 0015](../adr/0015-usuarios-roles-permisos.md)), que amplía RT-0.1. Donde un anexo y esta spec difieren, rige el anexo.

**2026-12-10 — Schema por institución implementado.** [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md) adoptó schema por institución con control plane en `public` y ya está implementado en la rama `dev`. Esta spec y sus anexos describen en varias partes la implementación compartida original: donde una regla mencione tablas operativas o de auditoría en `public`, se interpreta corregida por ADR 0020 (tablas operativas en el schema `tenant_<slug_seguro>_<uuid12>`, auditoría separada, funciones públicas dentro del schema tenant). Las RN corregidas al implementar quedaron anotadas inline; las notas de implementación de la ADR mandan en lo físico.

## 2. Dentro / fuera de alcance

| Dentro                                                       | Fuera                                                            | Lo cubre                        |
| ------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------- |
| Pipeline HTTP y configuración validada                       | Implementación de endpoints de negocio                           | Etapas 1 a 5                    |
| Neon, pooler, transacciones y migraciones                    | Crear proyectos o recursos reales en la nube                     | Tarea operativa posterior       |
| Autenticación propia o proveedor externo solo para identidad | Consolidar/retirar proveedores históricos sin decisión operativa | PA-0.1 y registro de decisiones |
| Auditoría, idempotencia, errores, logging, rate limit        | Lectura HTTP de auditoría: ver anexo                             | PA-0.5, resuelta en el anexo    |
| Swagger, Scalar y test de contrato                           | Edición final del YAML en esta entrega                           | Tarea de implementación         |
| Pruebas de capas, contrato, integración, RLS, e2e            | Dependencia nueva sin revisión                                   | Reglas de cadena de suministro  |
| `.gitignore` para planillas                                  | Carga de `matriculados.csv` o planillas reales                   | Nunca entran al repo            |

## 3. Roles

| Rol         | Qué hace en esta etapa                                          | Fuente                                          |
| ----------- | --------------------------------------------------------------- | ----------------------------------------------- |
| presidencia | Queda representado en sesión y auditoría                        | [matriz](../seguridad/matriz-roles-permisos.md) |
| secretaria  | Queda representado en sesión y auditoría                        | [matriz](../seguridad/matriz-roles-permisos.md) |
| tesoreria   | Queda representado en sesión y auditoría                        | [matriz](../seguridad/matriz-roles-permisos.md) |
| profesional | Puede autenticarse si tiene membresía                           | [matriz](../seguridad/matriz-roles-permisos.md) |
| paciente    | Puede autenticarse si tiene membresía; sin endpoints de negocio | [matriz](../seguridad/matriz-roles-permisos.md) |
| público     | Accede solo a rutas `@Publico()`                                | [matriz](../seguridad/matriz-roles-permisos.md) |

Las celdas **A definir** de la matriz no habilitan acceso. Se aplican como deny by default hasta cerrar la pregunta correspondiente.

2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-0.1 — Ruta protegida sin token

Traza a RT-0.1 y RT-0.3.

**Dado** un cliente HTTP sin encabezado `Authorization`.  
**Cuando** envía `GET /v1/profesionales`.  
**Entonces** la respuesta es `401`, `Content-Type: application/problem+json`, cuerpo con `codigo: "NO_AUTENTICADO"`, `status: 401`, `requestId` UUID y encabezado `X-Request-Id`.

### HU-0.2 — Sesión desde membresías

Traza a RT-0.1.

**Dado** un JWT válido cuyo `sub` tiene una membresía `secretaria` en el tenant `dev`, y `user_metadata` con otro rol.  
**Cuando** envía `GET /v1/auth/me` con `Authorization: Bearer <token>`.  
**Entonces** la respuesta es `200` con cuerpo `Sesion` donde `tenant.slug` es `dev`, `roles` contiene `secretaria` y ningún rol sale de `user_metadata`.

### HU-0.3 — Selección de tenant

Traza a RT-0.2.

**Dado** una persona con membresías en dos tenants.  
**Cuando** envía `GET /v1/auth/me` sin `X-Tenant-Slug`.  
**Entonces** la respuesta es `400` con `codigo: "TENANT_REQUERIDO"`.  
**Y cuando** repite con el slug de un tenant propio, la respuesta es `200`.  
**Y cuando** repite con un slug sin membresía, la respuesta es `403` con `codigo: "SIN_PERMISO"` y el cuerpo no revela si el tenant existe.

### HU-0.4 — Rol de base inseguro

Traza a RT-0.8.

**Dado** una base donde el usuario actual tiene `BYPASSRLS` o membresía en `neon_superuser`.  
**Cuando** la API intenta arrancar.  
**Entonces** el proceso termina con código distinto de 0 antes de escuchar el puerto, y el log nombra la condición (`rolbypassrls`, `rolsuper` o `neon_superuser`) sin incluir la URL de conexión.

### HU-0.5 — Configuración peligrosa

Traza a RT-0.7.

**Dado** `NODE_ENV=production` y una de estas condiciones: `CORS_ORIGINS` vacío, `API_DOCS_ENABLED=true` sin credenciales, `TRUST_PROXY=true` o `TRUST_PROXY` ausente.  
**Cuando** la API intenta arrancar.  
**Entonces** el proceso termina con código distinto de 0 antes de escuchar el puerto, y el mensaje nombra la variable sin imprimir su valor.

### HU-0.6 — Propiedad no declarada

Traza a RT-0.3.

**Dado** un endpoint implementado con un DTO que no declara `campoExtra`.  
**Cuando** recibe un body JSON con `{"campoExtra":"x"}`.  
**Entonces** responde `400` con `codigo: "SOLICITUD_INVALIDA"` y `errores` contiene el campo.

### HU-0.7 — Contrato sincronizado

Traza a RT-0.4.

**Dado** una operación implementada que no existe en `docs/openapi/v1.yaml` o un `operationId` distinto.  
**Cuando** corre el test de contrato en CI.  
**Entonces** el CI falla y `npm run openapi:diff` muestra la diferencia.

### HU-0.8 — Documentación HTTP

Traza a RT-0.4 y RT-0.7.

**Dado** la app en desarrollo con `API_DOCS_ENABLED=true`.  
**Cuando** se abre `/docs` o `/reference`.  
**Entonces** `GET /docs` y `GET /reference` responden `200`, y `GET /docs/openapi.json` responde `200` con el documento OpenAPI que consumen ambas.  
**Y dado** producción con `API_DOCS_ENABLED=false`, **cuando** se abre cualquiera de esas rutas, **entonces** responde `404`.  
**Y dado** producción con documentación habilitada, **cuando** falta basic auth, **entonces** responde `401`.

### HU-0.9 — Tenant no filtrado entre transacciones

Traza a RT-0.2 y RT-0.8.

**Dado** una conexión reutilizada del pool.  
**Cuando** una primera transacción fija el tenant A, termina con `COMMIT`, y una segunda transacción fija el tenant B.  
**Entonces** una consulta de control en la segunda transacción devuelve 0 filas del tenant A y, después del primer `COMMIT`, `current_setting('app.current_tenant_id', true)` no conserva el valor de A.

### HU-0.10 — Auditoría atómica

Traza a RT-0.5.

**Dado** una operación sensible exitosa.  
**Cuando** la operación confirma su transacción.  
**Entonces** existe una fila de `auditoria` en la misma transacción con actor, acción, recurso, tenant, fecha y `request_id`. `detalle` contiene solo nombres de campos o valores permitidos por la lista blanca de la etapa, nunca nombre, documento, teléfono, email ni notas clínicas.

### HU-0.11 — Límite de solicitudes

Traza a RT-0.6.

**Dado** una IP que supera el throttler aplicable.  
**Cuando** envía una nueva request.  
**Entonces** recibe `429` con `codigo: "DEMASIADAS_SOLICITUDES"` y encabezado `Retry-After`.

### HU-0.12 — Readiness

Traza a RT-0.7.

**Dado** la base sin responder dentro de 2 segundos.  
**Cuando** un operador consulta `GET /health/ready`.  
**Entonces** responde `503` en formato problem+json.

### HU-0.13 — Dependencia prohibida entre capas

Traza a RT-0.9.

**Dado** un controller que importa un repository, `kysely` o `pg`.  
**Cuando** corren lint y `test/architecture/capas.spec.ts`.  
**Entonces** ambos procesos terminan con código distinto de 0 y su salida nombra el archivo infractor.

### HU-0.14 — IP de cliente no falsificable

Traza a RT-0.6.

**Dado** `TRUST_PROXY=1` y el throttler `verificacion` con su límite.  
**Cuando** un cliente envía las requests rotando la primera entrada de `X-Forwarded-For` (por ejemplo `203.0.113.1, <ip-real>`, `203.0.113.2, <ip-real>`) y además `X-Real-IP` distinto en cada una.  
**Entonces** al superar el límite recibe `429` igual, porque la clave es la última entrada, la que agrega el proxy de confianza.  
**Y dado** `TRUST_PROXY=0`, **cuando** envía `X-Forwarded-For` arbitrario, **entonces** `req.ip` es la IP del socket, verificada en el log de la request.  
**Test:** `test/e2e/fundacion/throttler-ip.e2e-spec.ts`.

## 5. Reglas de negocio

Estructura por módulo:

```text
src/
  main.ts                 bootstrap HTTP
  worker.ts               bootstrap del worker de notificaciones
  app.module.ts
  app.setup.ts            pipes, filtros, interceptores, helmet, cors, versionado y docs
  config/                 esquema y validación de entorno
  common/
    errors/               ErrorDeDominio y subclases con codigo
    filters/              ProblemDetailsFilter único global
    interceptors/         RequestIdInterceptor, LoggingInterceptor, IdempotenciaInterceptor
    guards/               AuthGuard y RolesGuard
    decorators/           @Publico(), @Roles(...), @Sesion(), @Idempotente()
    pagination/           Pagina<T> y cursor encode/decode
    tenant/               tenant-context.ts con AsyncLocalStorage
  database/
    database.module.ts    Pool pg
    transaction-runner.ts runEnTenant(ctx, fn), runPublico(slug, fn), runSistema(tenantId, fn), runSinTenant(fn)
    db.types.ts           tipos de tablas
  modules/<modulo>/
    <modulo>.module.ts
    controllers/<modulo>.controller.ts
    services/<modulo>.service.ts
    repositories/<modulo>.repository.ts
    dto/                  request y response con class-validator y ApiProperty
    entities/             tipos TypeScript de dominio
    mappers/              entity a response DTO
test/
  e2e/ integration/ rls/ contract/ architecture/
```

Orden del pipeline en `app.setup.ts`: helmet → CORS → límite de body → RequestId → Logging → Throttler global → AuthGuard global → RolesGuard global → ValidationPipe global → controller → ProblemDetailsFilter global.

- RN-0.1 La arquitectura es feature-first: `src/modules/<modulo>` contiene controllers, services, repositories, dto, entities y mappers. La estructura queda verificada por lint y tests de arquitectura.
- RN-0.2 Controller: solo HTTP. Recibe un DTO validado, llama a un método del service y devuelve un DTO. No importa repositories, `kysely`, `pg` ni `database/`, y no contiene reglas de negocio.
- RN-0.3 Service: casos de uso y reglas. Abre transacciones con `TransactionRunner`, pasa `trx` a repositories y lanza `ErrorDeDominio`. No importa `HttpException`, `express`, `kysely` ni `pg`.
- RN-0.4 Repository: único lugar con SQL parametrizado. Recibe `trx` como primer parámetro, incluye `tenant_id` en el `WHERE` además de RLS y devuelve entities.
- RN-0.5 Un módulo exporta solo su service. Sin dependencias circulares. Providers singleton; `Scope.REQUEST` está prohibido.
- RN-0.6 Toda ruta exige Bearer salvo `@Publico()`. Todo handler declara `@Publico()`, `@SoloAutenticado()` o `@RequierePermiso(...)`; sin ninguno, deny by default. `@Roles` queda solo como compatibilidad histórica.
- RN-0.7 La autenticación productiva vigente es `AUTH_DRIVER=propio`: ingreso por username, DNI o correo y contraseña argon2id, bloqueo temporario tras intentos fallidos, resolución de primer ingreso y JWT HS256 de 8 horas firmado con `AUTH_JWT_SECRET`. En local/tests puede usarse `AUTH_DRIVER=dev`, también HS256 pero prohibido en producción. `AUTH_DRIVER=supabase` queda como alternativa histórica/stub no operativa; si se retoma, su validación JWKS exige un anexo nuevo. Nunca se autoriza con `user_metadata` ni `app_metadata`.
- RN-0.8 El tenant sale solo de membresías. `X-Tenant-Slug` es selector, no prueba de identidad. Sin header y un tenant: se usa ese. Sin header y varios: `400 TENANT_REQUERIDO`. Slug sin membresía: `403 SIN_PERMISO` uniforme. `profesionalId` es `profesionales.id` de la fila con `user_id = sub` dentro de ese tenant. No se cachean membresías: la revocación es inmediata. (2026-12-10, ADR 0020 implementado: `profesionales` es tabla tenant, así que `app.membresias_de_usuario` ya no la une —devuelve tenant/slug/nombre/schema/rol— y el guard resuelve `profesionalId` en una consulta separada dentro del schema tenant por `user_id`, habilitada por la política bootstrap de la tabla.)
- RN-0.9 `TransactionRunner.runEnTenant` toma el contexto de AsyncLocalStorage, abre transacción y ejecuta en una sola sentencia `set_config('app.current_tenant_id', …, true)`, `set_config('app.current_user_id', …, true)`, `set_config('app.current_roles', …, true)` y `set_config('app.current_profesional_id', …, true)`; luego corre `fn(trx)`. `runPublico(slug, fn)` resuelve el tenant y fija solo tenant con roles vacíos. `runSistema(tenantId, fn)` fija tenant y `app.current_roles = 'sistema'`, sin usuario ni profesional; lo usan solo `worker.ts` y el webhook después de validar la firma y resolver el token de acción. `runSinTenant(fn)` queda para verificación de credencial y barrido del worker. `sistema` nunca sale de membresías: el CHECK de `membresias.rol` no lo admite y el guard descarta cualquier rol fuera del enum `Rol`. La auditoría del contexto sistema usa `actor_user_id` null y `actor_roles = '{sistema}'`. Está prohibido `set_config(..., false)` en `src/`. (2026-12-10, ADR 0020 implementado: la transacción de tenant además resuelve `schema_nombre` en control plane exigiendo `estado_provisionamiento = 'activo'` —sin schema activo, `ErrorTenantSinSchema` → 503—, ejecuta `SET LOCAL ROLE app_user` y fija `app.current_tenant_schema` y `search_path` transaccional `<schema>,app,public`; sin tenant, `search_path` queda `app,public`.)
- RN-0.10 Neon usa Postgres 18 en el recurso administrado por Vercel (ADR 0018). El SQL conserva compatibilidad con Postgres 16. `main` es producción. `dev` es desarrollo compartido: se crea como hijo de `main` solo al inicio y después se resetea desde un branch vacío con schema, no desde producción. Los branches `preview/pr-<n>` son hijos de `dev`, nunca de `main`, y se borran al cerrar el PR.
- RN-0.11 `DATABASE_URL` es pooled y con rol `app_user`. `DATABASE_URL_UNPOOLED` es directa, solo migraciones, `pg_dump` y operación; la API no la declara en su esquema de configuración. Reemplaza a `DATABASE_MIGRATION_URL`; los scripts aceptan ambos durante la transición.
- RN-0.12 En producción la conexión exige `sslmode=require` o `verify-full` y `channel_binding=require`. El validador rechaza `sslmode=disable`.
- RN-0.13 Al arrancar, la API consulta el rol actual. Si tiene `rolsuper`, `rolbypassrls` o membresía `neon_superuser`, no arranca. En Neon la verificación mira `session_user` antes de cualquier `SET ROLE`; en producción además exige que el rol login sea `app_user`.
- RN-0.14 El acceso a datos usa `pg` con SQL parametrizado sobre `Trx.query`. Las migraciones siguen siendo SQL plano. No se usa Kysely, Prisma, TypeORM ni Drizzle en esta etapa; el motivo está en ADR 0012 y ADR 0017. (2026-12-10, ADR 0020 implementado: la línea activa es `db/migrations/global/` para control plane y `db/migrations/tenant/` como templates de schema tenant; `supabase/migrations/` quedó como referencia legacy y no se aplica más.)
- RN-0.15 No se usa `LISTEN/NOTIFY` ni advisory locks de sesión por el pooler. Los prepared statements de protocolo sí están permitidos; `PREPARE` de SQL no.
- RN-0.16 Supabase no se usa como base ni como autenticación operativa en la línea actual. La identidad inicial de producción se provisiona con el importador de usuarios y el driver `propio`. El ingreso federado con Google de ADR 0023 sigue siendo una decisión futura y no una dependencia implementada.
- RN-0.17 Los workers de notificaciones/calendario corren dentro del proceso cuando este es persistente. En despliegues serverless un cron externo llama `POST /v1/interno/worker-tick`, protegido por `WORKER_TICK_CLAVE` y excluido del OpenAPI público por ser superficie operativa.
- RN-0.18 El formato único de error es RFC 9457 problem+json. Incluye `type`, `title`, `status`, `detail`, `instance`, `codigo`, `requestId` y, solo en 400, `errores`. Nunca incluye stack, SQL, constraints ni el valor recibido.
- RN-0.19 Mapeo Postgres: `23P01` a `409` específico, `23505` a `409` según constraint, `23503` a `422 REFERENCIA_INVALIDA`, `42501` a `403 SIN_PERMISO` con log warn, `57014` y errores de conexión a `503 SERVICIO_NO_DISPONIBLE`.
- RN-0.20 Una línea de log por request, JSON, con método, ruta enmascarada, status, duración, requestId, tenantId y userId. Nunca registra credenciales, cuerpos, query con documentos, DNI, nombres, teléfonos, notas clínicas ni montos.
- RN-0.21 La auditoría se escribe en la misma transacción que la operación. `detalle` registra los nombres de los campos modificados. Una etapa puede declarar una lista blanca de campos de negocio no identificatorios cuyos valores anterior/nuevo se guardan (hoy: `estado` y `monto` de `cuotas`, etapa 5). Nunca se guardan valores de nombre, documento, teléfono, email ni notas clínicas. `auditoria.detalle` nunca va a logs. Ampliada por las RN-0.A del [anexo de auditoría](etapa-0-anexo-auditoria.md).
- RN-0.22 Rate limiting inicial por throttler con nombre: `global` 120 req/min por IP y usuario; `publico` 60 req/min por IP; `verificacion` 20 req/min y 300 req/día por IP; `reserva` 5 req/min y 20 req/día por IP; `auth` 30 req/min por IP; `webhook` 300 req/min por IP. Ningún valor admite 0 como sin límite.
- RN-0.23 `TRUST_PROXY` se pasa a `app.set('trust proxy', …)` de Express. Valores válidos: entero ≥ 0 (cantidad de saltos de proxy de confianza) o lista de CIDR de proxies propios. Inválidos: `true`, `*`, vacío en producción y negativos. En producción es obligatorio declararlo, sin valor por defecto. En el despliegue en Vercel se usa `TRUST_PROXY=1`: la documentación de Vercel (Request headers) dice que Vercel sobrescribe `X-Forwarded-For` con la IP pública del cliente y no reenvía IPs externas, para prevenir spoofing; que `x-real-ip` y `x-vercel-forwarded-for` llevan el mismo valor; y que confiar en un `X-Forwarded-For` propio requiere el “Trusted Proxy” del plan Enterprise. Con un salto, `req.ip` es la IP del cliente. No se usan rangos de IP porque Vercel no publica rangos estables de su proxy hacia las funciones. En desarrollo local y tests sin proxy se usa `TRUST_PROXY=0`: `X-Forwarded-For` se ignora y `req.ip` es la IP del socket. Si se agrega otro proxy o CDN delante de Vercel, Vercel igual sobrescribe el header y la IP vista sería la del proxy: no se pone otro proxy delante sin rehacer esta regla o sin el Trusted Proxy de Vercel. Cualquier cambio de topología cambia `TRUST_PROXY` en el mismo PR. Anti-spoofing: la API nunca lee `X-Real-IP`, `X-Vercel-Forwarded-For`, `CF-Connecting-IP`, `True-Client-IP`, `Forwarded` ni la primera entrada de `X-Forwarded-For` para identificar al cliente. La única fuente es `req.ip` con `trust proxy` configurado. El logging usa la misma IP, sin loguear el header crudo.
- RN-0.24 `CORS_ORIGINS` contiene orígenes exactos. En producción vacío impide arrancar. `*` está rechazado. `credentials: false`.
- RN-0.25 Body JSON máximo 100 kB por defecto. Rutas de negocio solo aceptan `application/json`; el webhook puede aceptar el content-type del proveedor con body crudo para firma.
- RN-0.26 La idempotencia usa `Idempotency-Key` UUID. Misma clave, ruta y hash devuelve la respuesta guardada. Misma clave y cuerpo distinto da `409 IDEMPOTENCIA_CONFLICTO`. Si es requerida y falta, `428 IDEMPOTENCIA_REQUERIDA`. Vence a las 24 h.
- RN-0.27 La paginación es por cursor opaco base64url `{ k, id }` firmado con HMAC usando `CURSOR_SECRET`. `limite` entre 1 y 100, default 50. Respuesta `Pagina<T>` con `datos` y `siguienteCursor`.
- RN-0.28 `GET /health` es liveness sin base. `GET /health/ready` hace `SELECT 1` con timeout de 2 segundos y responde `200` o `503`.
- RN-0.29 La documentación usa Swagger UI en `/docs`, JSON en `/docs/openapi.json` y Scalar en `/reference`. En producción queda deshabilitada por defecto; si se habilita exige basic auth.
- RN-0.30 La fuente de verdad del contrato es `docs/openapi/v1.yaml`. El documento generado por Swagger tiene que ser equivalente según el test de contrato. La normalización ignora las claves `x-` del YAML salvo `x-implementado`.
- RN-0.31 El rol `app_user` se crea por SQL, no desde consola/API/CLI de Neon, porque los roles creados ahí son miembros de `neon_superuser` con `BYPASSRLS`. Habilitar login y clave es paso operativo manual con la URL directa, fuera del repo.
- RN-0.32 `DB_POOL_MAX` arranca en 10. `statement_timeout` se fija por transacción con `set_config`; valor inicial 5 segundos y 15 para reportes. `idle_in_transaction_session_timeout` se configura en el rol como paso operativo.
- RN-0.33 Las migraciones corren en Postgres 16/18 vanilla y Neon: sin `auth.uid()`, sin `pg_cron` y sin extensiones fuera de `pgcrypto` y `btree_gist`.
- RN-0.34 La restauración a punto en el tiempo usa la ventana del branch de Neon. Para retención larga se suma `pg_dump` periódico cifrado fuera de Neon; custodia y retención en PA-0.4.
- RN-0.35 La región se elige por latencia a Jujuy al crear el proyecto. Toda región fuera de Argentina implica transferencia internacional y queda condicionada por PA-0.3.
- RN-0.36 helmet produce en respuestas JSON CSP `default-src 'none'; frame-ancestors 'none'`, HSTS en producción, `noSniff` y `Referrer-Policy: no-referrer`; `x-powered-by` queda deshabilitado. `/docs` y `/reference` usan la CSP propia definida en ADR 0009.
- RN-0.37 Llamadas directas del navegador. Solo tres rutas públicas se llaman directo desde el navegador del frontend, sin pasar por el servidor de Next.js: `GET /v1/verificacion/{token}`, `GET /v1/publico/{tenantSlug}/turnos/disponibilidad` y `POST /v1/publico/{tenantSlug}/turnos`. Son las únicas interactivas y sensibles al abuso, y el límite por IP tiene que ver a cada visitante. Las demás rutas públicas (`GET /v1/publico/{tenantSlug}/padron`, `GET /v1/publico/{tenantSlug}/contenidos`, su detalle y `GET /v1/publico/{tenantSlug}/turnos/profesionales`) se piden desde el servidor de Next.js (decisión del responsable del 2026-12-08): son listados de lectura pública sin parámetros por visitante, y el frontend los cachea hasta 60 s (padrón) o 300 s (contenidos y profesionales con agenda), como indican los `Cache-Control` de cada ficha. `turnos/profesionales` va por el servidor porque es un listado cacheable de profesionales, como el padrón, y no depende de la interacción de quien reserva; las rutas que sí dependen de ella (disponibilidad y reserva) siguen en el navegador. CORS exige que el origen del frontend esté en `CORS_ORIGINS` para las tres rutas del navegador, usa `credentials: false`, permite preflight para `Content-Type` e `Idempotency-Key` y responde `Access-Control-Max-Age: 600`. CORS no es un control de seguridad, porque un cliente fuera del navegador lo ignora; el control real de abuso es el límite por IP del throttler. Las llamadas desde el servidor de Next comparten la IP de salida del frontend, así que el throttler `publico` las ve como un solo cliente: por eso esas rutas dependen de la caché del frontend y del tope `limite` máximo de 100 (riesgo en la sección 13 y PA-0.11). En las rutas públicas no se envía ni se lee `X-Tenant-Slug`: el tenant va en la ruta. Los throttlers `verificacion`, `publico` y `reserva` (RN-0.22) usan como clave la IP de cliente que resuelve Express (`req.ip`), nunca otro header.

## 6. Cambios al modelo de datos

(2026-12-10: esta sección es el registro del diseño de la línea legacy compartida, ya implementada y luego reemplazada en lo físico por ADR 0020. La auditoría operativa vive en `<schema>.auditoria`, la de plataforma en `public.auditoria_plataforma` y las funciones públicas en el schema tenant; ver las notas de implementación de [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md). No usar esta sección como guía de ubicación física.)

Migración aplicada en su momento en la línea legacy: `supabase/migrations/<timestamp>_plataforma_auth_auditoria.sql`.

Funciones nuevas en schema `app`:

- `current_user_id()` SECURITY INVOKER, STABLE, `search_path = ''`, grant solo a `app_user`.
- `current_roles()` SECURITY INVOKER, STABLE, devuelve `text[]` parseando `app.current_roles` separado por comas; vacío produce `'{}'`.
- `tiene_rol(text)` SECURITY INVOKER, STABLE, boolean.
- `membresias_de_usuario(p_user_id uuid)` SECURITY DEFINER en schema `app`, `search_path = ''`; devuelve `tenant_id`, `tenant_slug`, `tenant_nombre`, `rol`, `profesional_id`; `REVOKE ALL FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE TO app_user`.

Tabla `auditoria`:

```sql
CREATE TABLE public.auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  actor_user_id uuid,
  actor_roles text[] NOT NULL DEFAULT '{}',
  accion text NOT NULL CHECK (accion ~ '^[a-z_]+\.[a-z_]+$'),
  recurso_tipo text NOT NULL,
  recurso_id uuid,
  request_id uuid,
  detalle jsonb NOT NULL DEFAULT '{}',
  ocurrido_en timestamptz NOT NULL DEFAULT now()
);
```

Requisitos: `tenant_id NOT NULL`, índices `(tenant_id, ocurrido_en desc)` y `(tenant_id, recurso_tipo, recurso_id)`, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, INSERT con `WITH CHECK (tenant_id = (SELECT app.current_tenant_id()))`, SELECT solo si el tenant coincide y `app.tiene_rol('presidencia')`, `GRANT SELECT, INSERT TO app_user`. Sin UPDATE ni DELETE para `app_user`.

Tabla `idempotencia`:

```sql
CREATE TABLE public.idempotencia (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  clave uuid NOT NULL,
  ruta text NOT NULL,
  hash_cuerpo text NOT NULL,
  status smallint NOT NULL,
  respuesta jsonb NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  expira_en timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, clave)
);
```

Requisitos: índice `(expira_en)`, RLS por tenant con `ENABLE` y `FORCE`, `GRANT SELECT, INSERT, DELETE TO app_user`. No se otorgan permisos a `anon` ni `authenticated`.

No se modifican las tablas existentes en esta etapa. `sistema` es un contexto de ejecución interno, no un rol de `membresias`; no requiere admitirlo en el CHECK de esa tabla.

## 7. Endpoints de la API

| Método | Ruta                 | Rol                 | Throttler | Cambio principal        |
| ------ | -------------------- | ------------------- | --------- | ----------------------- |
| GET    | `/v1/auth/me`        | cualquier membresía | `auth`    | `Sesion` nueva          |
| GET    | `/v1/tenants/actual` | cualquier membresía | `global`  | reemplaza `/v1/tenants` |
| GET    | `/health`            | público             | `publico` | liveness existente      |
| GET    | `/health/ready`      | público             | `publico` | endpoint nuevo          |

### GET /v1/auth/me

- operationId previsto: `getMe`.
- Autenticación: Bearer.
- Roles: cualquier membresía.
- Request DTO: ninguno. Header opcional `X-Tenant-Slug` como selector.
- Response `200 Sesion`:

| Campo         | Tipo               | Regla                                     |
| ------------- | ------------------ | ----------------------------------------- |
| userId        | string uuid        | `sub` del JWT                             |
| tenant.id     | string uuid        | tenant resuelto por membresía             |
| tenant.slug   | string             | slug del tenant                           |
| tenant.nombre | string             | nombre institucional                      |
| roles         | array de enum      | roles de `membresias` en ese tenant       |
| profesionalId | string uuid o null | legajo vinculado al usuario en ese tenant |

Errores: `401 NO_AUTENTICADO`, `403 SIN_PERMISO`, `400 TENANT_REQUERIDO`, `429 DEMASIADAS_SOLICITUDES`.

### GET /v1/tenants/actual

- operationId previsto: `getCurrentTenant`.
- Roles: cualquier membresía.
- Response `200 Tenant`: `{ id, slug, nombre, tipo, zonaHoraria }`.
- Errores: `401`, `403`, `400 TENANT_REQUERIDO`, `429`.
- Idempotencia: no aplica. Sin cache compartida.

### GET /health

- operationId existente: `getHealth`.
- Público, fuera de `/v1`.
- Response `200`: `{ "status": "ok" }`.
- No consulta la base; es solo liveness.

### GET /health/ready

- operationId previsto: `getReadiness`.
- Público, fuera de `/v1`.
- Response `200`: `{ "status": "ready" }`.
- Response `503`: problem+json `SERVICIO_NO_DISPONIBLE` si `SELECT 1` no responde en 2 segundos.
- No hace throttle global, pero entra en el throttler `publico`.

### Cambios al contrato `docs/openapi/v1.yaml`

- Cambiar `components.schemas.Error` por `Problema`.
- Agregar `components.responses`: `SolicitudInvalida`, `NoAutenticado`, `SinPermiso`, `NoEncontrado`, `Conflicto`, `DemasiadasSolicitudes`; cambiar `NotImplemented` a `Problema`.
- Cambiar `Sesion`: `tenantId` pasa a objeto `tenant`; agregar `profesionalId`.
- Cambiar `GET /v1/tenants` por `GET /v1/tenants/actual`; mantener `getCurrentTenant` y quitar `listTenants`.
- Agregar `GET /health/ready` con `getReadiness`.
- Cambiar todos los listados a `Pagina<T>`.
- Agregar `x-implementado: false` a operaciones aún no implementadas.

## 8. Validaciones y errores

| Campo/variable     | Regla                                                                       |
| ------------------ | --------------------------------------------------------------------------- |
| `Authorization`    | Bearer JWT válido salvo `@Publico()`                                        |
| `X-Request-Id`     | se acepta solo UUID v4 válido; si no, se genera                             |
| `X-Tenant-Slug`    | selector opcional; debe corresponder a una membresía                        |
| `Idempotency-Key`  | UUID cuando el endpoint lo declara                                          |
| `limite`           | entero 1 a 100, default 50                                                  |
| `cursor`           | base64url firmado; inválido produce 400                                     |
| `DATABASE_URL`     | requerida; en producción `sslmode=require` o `verify-full`                  |
| `SUPABASE_URL`     | requerida; HTTPS en producción                                              |
| `CORS_ORIGINS`     | orígenes exactos; no vacío en producción; `*` inválido                      |
| `TRUST_PROXY`      | entero ≥ 0 o lista de CIDR; `true`, `*` y vacío en producción son inválidos |
| `CURSOR_SECRET`    | requerido en producción, al menos 32 bytes                                  |
| `API_DOCS_ENABLED` | en producción con `true` exige usuario y clave de documentación             |

| Código                           | Status | Cuándo                                                    |
| -------------------------------- | ------ | --------------------------------------------------------- |
| `SOLICITUD_INVALIDA`             | 400    | body/query inválidos o propiedades no declaradas          |
| `TENANT_REQUERIDO`               | 400    | varias membresías y falta selector                        |
| `NO_AUTENTICADO`                 | 401    | token ausente, inválido o vencido                         |
| `SIN_PERMISO`                    | 403    | sin rol, sin membresía o denegado por política            |
| `NO_ENCONTRADO`                  | 404    | recurso inexistente o no autorizado para saber que existe |
| `CONFLICTO`                      | 409    | conflicto sin código más específico                       |
| `IDEMPOTENCIA_CONFLICTO`         | 409    | misma clave con cuerpo distinto                           |
| `CUERPO_DEMASIADO_GRANDE`        | 413    | supera `BODY_LIMIT`                                       |
| `TIPO_DE_CONTENIDO_NO_SOPORTADO` | 415    | content-type no admitido                                  |
| `REGLA_DE_NEGOCIO`               | 422    | violación de regla sin código específico                  |
| `REFERENCIA_INVALIDA`            | 422    | FK inválida                                               |
| `IDEMPOTENCIA_REQUERIDA`         | 428    | falta la clave en operación que la exige                  |
| `DEMASIADAS_SOLICITUDES`         | 429    | throttler superado; incluye `Retry-After`                 |
| `ERROR_INTERNO`                  | 500    | falla no esperada; detalle solo en logs                   |
| `NO_IMPLEMENTADO`                | 501    | endpoint declarado aún no implementado                    |
| `SERVICIO_NO_DISPONIBLE`         | 503    | base o dependencia no disponible                          |

## 9. Seguridad y privacidad

| Amenaza                                                    | Mitigación concreta                                                                            | Test que la cubre                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Token modificado o secretos cruzados                       | HS256 con secreto por driver, expiración y verificación local estricta                         | `test/e2e/auth/`                                    |
| Escalamiento por claims editables                          | autorización solo desde `membresias`                                                           | `test/e2e/auth/`                                    |
| Tenant fijado por cliente                                  | membresía obligatoria y respuesta 403 uniforme                                                 | `test/e2e/fundacion/`                               |
| Estado de sesión filtrado por pooler                       | `set_config(..., true)` dentro de transacción                                                  | `test/rls/` y `test/architecture/`                  |
| Bypass de RLS                                              | guardia de arranque y rol `app_user` creado por SQL                                            | `test/rls/` y smoke `scripts/db-smoke.sh`           |
| Escalamiento a contexto sistema                            | `sistema` no sale de membresías, el guard lo descarta y solo worker/webhook usan `runSistema`  | `test/e2e/auth/`                                    |
| Rutas sin declaración de acceso                            | deny by default y test de arquitectura                                                         | `test/architecture/capas.spec.ts`                   |
| Datos internos en errores                                  | problem+json y mapeo explícito                                                                 | `test/e2e/fundacion/problem-details-filter.spec.ts` |
| Datos personales en logs                                   | logging mínimo y rutas enmascaradas                                                            | `test/e2e/fundacion/pipeline.e2e-spec.ts`           |
| Abuso de endpoints públicos                                | throttlers con nombre                                                                          | `test/e2e/fundacion/throttler-ip.e2e-spec.ts`       |
| Spoofing de `X-Forwarded-For` para evadir el límite por IP | `TRUST_PROXY` por saltos, nunca `true`, sin headers alternativos; Vercel sobrescribe el header | `test/e2e/fundacion/throttler-ip.e2e-spec.ts`       |
| Reutilización indebida de requests                         | idempotencia con hash de cuerpo y expiración                                                   | `test/e2e/fundacion/idempotencia.e2e-spec.ts`       |
| Cursor fabricado                                           | HMAC y validación                                                                              | `test/unit/cursor.spec.ts`                          |
| Documentación expuesta en producción                       | deshabilitada por defecto o basic auth obligatoria                                             | `test/contract/documentacion.contract.spec.ts`      |
| Dependencia vulnerable o maliciosa                         | lockfile, revisión, edad mínima, auditoría, CI                                                 | chequeo de CI y colector de riesgo                  |

Marco legal: Ley 25.326. Art. 4: calidad, finalidad y minimización. Arts. 2, 7 y 8: datos sensibles de salud y secreto profesional. Arts. 9 y 10: seguridad y confidencialidad. Art. 12: transferencia internacional. Art. 14: acceso dentro de 10 días corridos. Art. 16: rectificación o supresión dentro de 5 días hábiles. Art. 21: registro de bases ante la AAIP. El responsable de la base es cada Colegio tenant. La transferencia internacional por región de Neon queda en PA-0.3. El circuito de derechos y la inscripción ante AAIP quedan en PA-0.8.

Cadena de suministro, medición textual del 2026-12-08 sobre `package.json` y `package-lock.json` en commit `cbc1b31`:

- 21 dependencias directas (6 de producción). Ninguna advisory conocida afecta a las 21 dependencias directas en las versiones resueltas.
- 3 paquetes transitivos con advisories en las versiones bloqueadas, todos solo de build: `glob` 13.0.6 (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g, GHSA-qxr8-q827-836c), `glob` 7.2.3 (GHSA-c6wh-w8c3-cv3g), `minimatch` 10.2.6 (GHSA-c859-jr93-m5j4, GHSA-g3hv-75wg-m249).
- Concentración de publicadores: `@nestjs/common`, `@nestjs/core`, `reflect-metadata` (producción) con un solo publicador humano listado.
- `ts-jest` (dev): Dangerous-Workflow 0/10 en su repositorio (Scorecard).
- Scripts de instalación: 0 de 21 marcados.
- Cobertura: concentración de publicadores evaluada en 18 de 21.

Reglas: versión nueva publicada hace al menos 7 días, lockfile commiteado y `npm ci` en CI, evaluar `npm ci --ignore-scripts`, Dependabot o Renovate con edad mínima, GitHub Actions fijadas por SHA, `npm audit` en CI, y colector nuevo al sumar dependencias.

## 10. Requisitos no funcionales

| Requisito              | Objetivo inicial propuesto                                          |
| ---------------------- | ------------------------------------------------------------------- |
| Latencia               | `GET /v1/auth/me` p95 ≤ 150 ms; `GET /health/ready` p95 ≤ 100 ms    |
| Disponibilidad         | 99,5 % mensual propuesta; valores definitivos en PA-0.9             |
| Statement timeout      | 5 segundos por transacción; 15 segundos para reportes               |
| Pool                   | `DB_POOL_MAX` inicial 10                                            |
| Rate limits            | valores de RN-0.22; definitivos en PA-0.9                           |
| Logs                   | JSON, una línea por request, nivel configurable                     |
| Auditoría              | 100 % de operaciones sensibles en la misma transacción              |
| Backups                | ventana de restauración de Neon más respaldo lógico cifrado externo |
| Prueba de restauración | trimestral, documentada en runbook                                  |
| Cold start             | se reporta aparte; en producción se evalúa desactivar scale-to-zero |
| Cobertura              | 80 % de líneas en services y 100 % de ramas en guards y filtro      |

El respaldo lógico periódico se hace con la URL directa, se cifra y se guarda fuera de Neon. Ubicación y custodia: PA-0.4.

## 11. Estrategia de tests

- Unit: services con repositorios mockeados, reglas, mappers, filtro de errores y validadores de configuración.
- Integración: repositorios contra Postgres real con migraciones, conexión como `app_user`, `TransactionRunner` real y rollback por test.
- RLS: migrar `scripts/db-smoke.sh` a Jest y cubrir aislamiento, ausencia de tenant, no filtrado por pooler, matriz rol × tabla × operación, funciones DEFINER y ausencia de `BYPASSRLS`.
- E2E: app completa contra PGlite/Postgres de test, con tokens del driver configurado. Casos de token ausente, inválido o cruzado, claims ignorados, slug ajeno, matriz ruta × rol, errores sin stack y 429. Además se verifica que ninguna request HTTP autenticada obtiene el rol `sistema`.
- Contrato: documento generado por Swagger normalizado contra YAML, con exclusión explícita de operaciones `x-implementado: false`.
- Arquitectura: imports permitidos y decoradores de acceso en cada handler.
- Propiedades: `fast-check` propuesto; adopción en PA-0.7. Hasta entonces, tablas de ejemplos.
- CI en orden: format, lint, typecheck, unit, arquitectura, contrato, integración, RLS, e2e, build y auditoría de producción alta.

## 12. Dependencias

- Autenticación propia implementada; el eventual proveedor federado de Google queda como decisión futura.
- Neon Postgres 18 y configuración operativa de branches, roles y backups.
- Frontend: consume `/v1/auth/me`, `/v1/tenants/actual`, errores problem+json y `Pagina<T>`.
- Todas las etapas 1 a 5 dependen de esta fundación.
- Alojamiento del proceso y del worker: PA-0.2.

Choque de hosting: el responsable indicó despliegue de la API en Vercel, sin rediseñar esta spec. Consecuencias abiertas: (a) NestJS corre en el runtime Node de Vercel Functions, no en el runtime Edge, porque Nest necesita APIs de Node; (b) el throttler en memoria por instancia no sirve en serverless, con instancias efímeras y múltiples, así que antes de producción el límite por IP necesita un store compartido; (c) el `worker.ts` de larga vida de ADR 0008 no existe en serverless, y el barrido de notificaciones pasa a un cron de la plataforma que llame a un endpoint interno protegido; (d) el pool `pg` por instancia y el driver serverless de Neon se reevalúan, como ya preveía ADR 0008. Las cuatro quedan bajo PA-0.2 y bloquean la salida a producción, no la especificación.

## 13. Riesgos y mitigaciones

| Riesgo                                                            | Mitigación                                                                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Configuración de pooler filtra tenant entre requests              | transacción obligatoria, test de reutilización, lint                                                 |
| Rol creado desde Neon salta RLS                                   | rol por SQL y guardia de arranque                                                                    |
| Copia de datos reales a previews                                  | previews solo desde `dev` sin datos reales                                                           |
| Cold start de Neon                                                | medición separada y configuración de suspensión                                                      |
| Documentación pública en producción                               | deshabilitada por defecto y basic auth obligatoria                                                   |
| Operación real de R2 sin verificar                                | smoke de subida/descarga, conciliación de objetos y backup antes de depender de adjuntos productivos |
| Rate limit por instancia insuficiente con varias réplicas         | PA-0.2 decide store compartido                                                                       |
| Serverless fragmenta rate limit/pool y dificulta observar workers | cron/`worker-tick` implementado; PA-0.2 sigue para store compartido, observabilidad y ajustes        |
| Servidor de Next agota el throttler `publico` por IP compartida   | caché del frontend (60 s y 300 s), `limite` máximo 100 y PA-0.11                                     |
| Dependencias nuevas vulnerables                                   | reglas de cadena de suministro y CI                                                                  |

## 14. Preguntas abiertas

- [PA-0.1](../preguntas-abiertas.md#plataforma-e-infraestructura): consolidar Auth en Neon Auth o seguir con Supabase solo para Auth.
- [PA-0.2](../preguntas-abiertas.md#plataforma-e-infraestructura): alojamiento de API y worker.
- [PA-0.3](../preguntas-abiertas.md#plataforma-e-infraestructura): región de Neon y transferencia internacional.
- [PA-0.4](../preguntas-abiertas.md#plataforma-e-infraestructura): retención y custodia del respaldo cifrado.
- [PA-0.5](../preguntas-abiertas.md#plataforma-e-infraestructura): lectura y conservación de auditoría.
- [PA-0.6](../preguntas-abiertas.md#plataforma-e-infraestructura): automatizar branches de Neon por PR.
- [PA-0.7](../preguntas-abiertas.md#plataforma-e-infraestructura): adoptar `fast-check`.
- [PA-0.8](../preguntas-abiertas.md#legal-y-datos-personales): inscripción ante AAIP y circuito de derechos.
- [PA-0.9](../preguntas-abiertas.md#plataforma-e-infraestructura): valores definitivos de rate limit y p95.
- [PA-0.10](../preguntas-abiertas.md#plataforma-e-infraestructura): resuelta; verificación, disponibilidad y reserva se llaman directo desde el navegador; padrón, contenidos y profesionales con agenda, desde el servidor de Next.
- [PA-0.11](../preguntas-abiertas.md#plataforma-e-infraestructura): límite por IP de las rutas públicas que llama el servidor de Next (IP compartida).
- Existente: [alojamiento, dominio y CORS](../preguntas-abiertas.md#entrega-y-proyecto).

## 15. Desglose de tareas

| Tarea  | Trabajo                                                                  | Terminado cuando                                                                                                                                                                                                                                                                                                                                                |
| ------ | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-0.1  | Configuración y validador de entorno                                     | Arranque falla en las combinaciones prohibidas y los mensajes no muestran valores; `.env.example` queda actualizado sin valores reales, con `DATABASE_URL_UNPOOLED` documentada como “solo migraciones, no la lee la API”, sin `SUPABASE_JWT_SECRET` ni `SUPABASE_ANON_KEY`                                                                                     |
| T-0.2  | `.gitignore` de planillas (`*.csv`, `*.xlsx`, `*.xls`, `importaciones/`) | Una planilla de prueba dentro del repo queda ignorada y no se puede commitear sin fuerza explícita                                                                                                                                                                                                                                                              |
| T-0.3  | Scripts aceptan `DATABASE_URL_UNPOOLED` y alias transitorio              | `apply-migrations` y `db-smoke` corren con la variable nueva                                                                                                                                                                                                                                                                                                    |
| T-0.4  | Migración plataforma con funciones, `auditoria` e `idempotencia`         | Migración aplica en Postgres 16/18 y tests RLS pasan                                                                                                                                                                                                                                                                                                            |
| T-0.5  | DatabaseModule con `pg` y guardia de rol                                 | API no arranca con rol inseguro y sí con `app_user` local                                                                                                                                                                                                                                                                                                       |
| T-0.6  | TransactionRunner y test de no filtrado                                  | Setting no sobrevive al `COMMIT` en conexión reutilizada; `runSistema` fija tenant y rol sistema sin usuario                                                                                                                                                                                                                                                    |
| T-0.7  | ProblemDetailsFilter, catálogo y mapeo Postgres                          | Tabla de códigos cubierta por tests unitarios                                                                                                                                                                                                                                                                                                                   |
| T-0.8  | RequestId y logging JSON con enmascarado                                 | Logs de prueba no contienen datos prohibidos                                                                                                                                                                                                                                                                                                                    |
| T-0.9  | helmet, CORS y límite de body                                            | Configuraciones inválidas no arrancan; requests inválidas reciben 4xx esperado                                                                                                                                                                                                                                                                                  |
| T-0.10 | AuthGuard con drivers dev/propio y verificación estricta                 | Casos de token de la estrategia e2e pasan                                                                                                                                                                                                                                                                                                                       |
| T-0.11 | Resolución de membresía, RolesGuard y decoradores                        | Matriz ruta × rol pasa y slug ajeno da 403                                                                                                                                                                                                                                                                                                                      |
| T-0.12 | `GET /v1/auth/me` y `GET /v1/tenants/actual`                             | HU-0.2 y HU-0.3 pasan                                                                                                                                                                                                                                                                                                                                           |
| T-0.13 | Throttlers con nombre                                                    | Cada límite configurable tiene test de superación                                                                                                                                                                                                                                                                                                               |
| T-0.14 | Interceptor de idempotencia                                              | Misma clave devuelve respuesta guardada y conflicto detecta cuerpo distinto                                                                                                                                                                                                                                                                                     |
| T-0.15 | Paginación por cursor                                                    | Roundtrip de cursor y rechazo de cursor alterado pasan                                                                                                                                                                                                                                                                                                          |
| T-0.16 | Swagger y Scalar con flag y basic auth                                   | `/docs` y `/reference` comparten documento y producción falla cerrado                                                                                                                                                                                                                                                                                           |
| T-0.17 | Test de contrato y actualización del YAML                                | `openapi:diff` no muestra diferencias para lo implementado                                                                                                                                                                                                                                                                                                      |
| T-0.18 | Reglas ESLint de capas y test de arquitectura                            | Import prohibido de ejemplo hace fallar ambos                                                                                                                                                                                                                                                                                                                   |
| T-0.19 | Migración de `db-smoke` a Jest RLS                                       | Matriz inicial rol × tabla × operación corre en CI                                                                                                                                                                                                                                                                                                              |
| T-0.20 | CI ampliado                                                              | Pipeline ejecuta el orden definido                                                                                                                                                                                                                                                                                                                              |
| T-0.21 | Runbook Neon                                                             | Documento operativo sin secretos describe proyecto, branches, rol, URLs, restauración y prueba                                                                                                                                                                                                                                                                  |
| T-0.22 | Runbook de autenticación propia                                          | Documento describe provisionamiento de cuentas, secretos, bloqueo y rotación sin exponer valores                                                                                                                                                                                                                                                                |
| T-0.23 | Actualizar transitivas de build con advisories                           | `glob` y `minimatch` vulnerables dejan las versiones bloqueadas                                                                                                                                                                                                                                                                                                 |
| T-0.24 | Re-correr colector de cadena de suministro                               | Reporte nuevo queda enlazado sin secretos ni datos personales                                                                                                                                                                                                                                                                                                   |
| T-0.25 | Sincronizar docs existentes en el mismo PR que la implementación         | `docs/contrato-api.md` cubre problem+json y paginación; `docs/arquitectura.md` muestra base en Neon y Supabase solo Auth; `docs/modelo-de-datos.md` incluye tablas y funciones nuevas; `README.md` actualiza stack y variables; `docs/AGENT.md` documenta variables de migración; ninguno menciona la base en Supabase ni `DATABASE_MIGRATION_URL` como vigente |

Tareas bloqueadas: ninguna para especificar; la automatización de branches depende de PA-0.6 y el store compartido de rate limit depende de PA-0.2.
