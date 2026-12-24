# 06 — Componentes y despliegue

Estado: **verificado contra la implementación al 2026-12-23**.
Complementa a [05 — Arquitectura en capas](05-arquitectura-en-capas.md) y al modelo operativo de [08 — Schema por institución](08-schema-por-institucion.md).

## 1. Inventario real de componentes

```mermaid
flowchart LR
  subgraph CLIENTES["Clientes"]
    NAV["Navegador\nportal administrativo y público"]
    CRON["Scheduler externo\ncron operativo"]
    META["Meta WhatsApp Cloud API"]
    GOOG["Google Calendar / OAuth"]
  end

  subgraph VERCEL["Vercel · región gru1"]
    FE["Frontend Next.js\nrepositorio separado"]
    API["api/index.ts\nfunción serverless Node 22"]
  end

  subgraph DATOS["Datos y objetos"]
    NEON[(Neon Postgres\nbranch main/dev/preview)]
    R2[(Cloudflare R2\nbucket privado)]
    LOCAL[(Disco local / PGlite\nsolo desarrollo y test)]
  end

  subgraph OPERACION["Operación"]
    GH["GitHub Actions CI\nNode 22 + Postgres 16/18"]
    CLI["npm run db:migrate\nrol owner/migración"]
  end

  NAV --> FE
  NAV -->|llamadas directas públicas acotadas| API
  FE -->|HTTPS /v1| API
  META -->|webhook firmado| API
  API -->|envíos y lectura de estados| META
  GOOG -->|callback OAuth| API
  API -->|eventos espejo mínimos| GOOG
  CRON -->|POST /v1/interno/worker-tick\nx-worker-clave| API
  API --> NEON
  API --> R2
  CLI --> NEON
  GH --> NEON
  API -. desarrollo/test .-> LOCAL
```

### Componentes activos

| Componente            | Estado real                                   | Descripción operativa                                                                                                                                                    |
| --------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API NestJS serverless | Implementada                                  | `api/index.ts` crea Nest una vez por contenedor cálido y reutiliza la instancia. `vercel.json` redirige todo a `/api`, fija `maxDuration` 60 y región `gru1`.            |
| Base Neon Postgres    | Implementada                                  | Control plane en `public`/`app` y un schema por institución. Runtime por URL pooled; operación/migración por URL directa.                                                |
| Cloudflare R2         | Implementado como driver                      | `STORAGE_DRIVER=r2` usa AWS SDK S3 contra endpoint R2. El bucket es privado y la API controla lectura/escritura. En producción `local` está rechazado por configuración. |
| Almacenamiento local  | Solo desarrollo/test                          | `STORAGE_DRIVER=local` guarda en disco. No es una opción válida de producción.                                                                                           |
| WhatsApp Meta         | Implementado con modo simulado                | Provider real cuando hay credenciales completas; si no hay token ni phone number id se usa provider simulado en memoria/log. Configuración parcial es error de arranque. |
| Google Calendar       | Implementado                                  | OAuth, secretos cifrados y worker de sincronización de eventos espejo mínimos.                                                                                           |
| Email                 | **No implementado**                           | `email` existe como canal previsto en entidades/SQL, pero no hay provider ni servicio de envío. No documentarlo como componente activo.                                  |
| Supabase Auth         | Stub                                          | El driver existe pero lanza al construirse. No es un componente operativo.                                                                                               |
| Workers               | Implementados                                 | Notificaciones y calendario pueden correr por intervalo en proceso persistente; en serverless dependen de `worker-tick` disparado por un scheduler externo.              |
| Scheduler externo     | Mecanismo soportado, no verificado en el repo | No hay configuración de cron dentro del repositorio. La operación serverless debe crearlo fuera y proteger `WORKER_TICK_CLAVE`.                                          |

## 2. Frontend y consumo de la API

El frontend vive en otro repositorio. Desde el backend solo se fijan estas fronteras:

- las rutas protegidas usan bearer token y `X-Tenant-Slug` como selector cuando el usuario tiene varias membresías;
- las rutas públicas de verificación, disponibilidad, reserva, formularios y webhook resuelven el tenant por slug de ruta o por índice opaco en servidor;
- SSE del portal público es un stream HTTP con sondeo/latido periódico, no una infraestructura realtime compartida;
- CORS usa orígenes exactos, sin comodines y sin credenciales de navegador.

La decisión de qué llamada sale directamente del navegador y cuál pasa por una ruta del frontend pertenece al frontend. El backend no exige que la verificación pública o la agenda pública pasen por un proxy.

## 3. API serverless en Vercel

`vercel.json` actual:

- rewrite `/(.*)` → `/api`;
- `functions["api/index.ts"].maxDuration = 60`;
- `regions = ["gru1"]`;
- build declarado como serverless sin salida estática propia.

`api/index.ts` usa `ExpressAdapter` y cachea la promesa de creación de Nest en el contenedor cálido. Si el arranque falla, la promesa se descarta para que la próxima invocación reintente. Se crea con `rawBody: true` porque el webhook de WhatsApp verifica la firma sobre el cuerpo crudo. `configureApp` aplica el mismo pipeline que `main.ts`: seguridad HTTP, CORS, límite de body, versión `/v1`, validación, Problem Details, idempotencia y shutdown hooks.

### Consecuencias serverless que no hay que ocultar

| Tema          | Comportamiento real                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workers       | `setInterval` solo sirve en proceso persistente. En Vercel puede no ejecutarse entre invocaciones. El camino correcto es `POST /v1/interno/worker-tick` con cron externo. |
| SSE           | La conexión muere como máximo con la duración de la función. El diseño usa latidos y reconexión del cliente; no hay garantía realtime durable.                            |
| Rate limiting | El throttler usa memoria del proceso/contenedor salvo que se configure otro store. Es protección best-effort por instancia, no un contador global exacto en serverless.   |
| Pool Postgres | Cada contenedor cálido mantiene su propio pool con `DB_POOL_MAX` (default 10). En concurrencia serverless no equivale a un límite global de base.                         |
| Duración      | Una operación HTTP no debe depender de trabajo mayor a 60 segundos; trabajos diferidos van al outbox.                                                                     |
| Estado local  | El disco de la función es efímero. Por eso producción exige R2 para archivos.                                                                                             |

## 4. Neon Postgres

Hay dos patrones de conexión separados:

1. **Runtime:** `DATABASE_URL`, normalmente pooled. La aplicación valida `sslmode=require` o `verify-full`; en producción también exige `channel_binding=require`. El driver crea pool con timeout de conexión de 5 s, idle de 10 s y `enableChannelBinding`.
2. **Operación/migración:** `DATABASE_URL_UNPOOLED` o `DATABASE_MIGRATION_URL`, directa, con rol owner/migración. Nunca se imprime la URL ni se usa en runtime.

Cada transacción de negocio ejecuta `SET LOCAL ROLE app_user` y configura tenant, usuario, roles, profesional, visibilidad de eliminados, `statement_timeout` de 5 s y `search_path` con `set_config(..., true)`. Esto es compatible con PgBouncer en modo transaccional porque nada queda pegado a la sesión física.

### Topología de branches

```mermaid
flowchart TD
  DEVDB["Neon branch dev\nentorno compartido de desarrollo"]
  MAINDB["Neon branch main\nproducción"]
  PREV["Branches efímeras/preview\nsi se crean para PR"]
  DEVDB --> MAINDB
  DEVDB --> PREV
```

La base cloud no se usa como descartable de desarrollo local. Para trabajo local se usa PGlite o el Postgres de Docker/CI. Las migraciones no se aplican automáticamente por deploy: hay que ejecutarlas contra la branch correspondiente.

## 5. Almacenamiento de archivos

La metadata vive en la tabla `archivos` del schema tenant. El objeto binario vive detrás de `AlmacenamientoArchivosService`:

- `local`: valida rutas relativas y evita path traversal; solo desarrollo/test;
- `r2`: valida la misma ruta como clave S3, escribe con `IfNoneMatch: '*'`, conserva `ContentType`, verifica existencia antes de streamear y usa credenciales R2 dedicadas.

La API valida MIME permitido, tamaño máximo (`UPLOADS_MAX_BYTES`, default 10 MiB, acotado entre 64 KiB y 50 MiB), permisos por contexto y propiedad antes de registrar metadata. No hay URLs públicas ni firmadas implementadas: el contenido se descarga por endpoints autorizados.

## 6. WhatsApp/Meta

Configuración todo-o-nada de cuatro variables: `META_WHATSAPP_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`, `META_WHATSAPP_VERIFY_TOKEN` y `META_WHATSAPP_APP_SECRET`. Una configuración parcial impide arrancar. Si no hay token ni phone number id se instala el provider simulado; esa caída al simulado **no está prohibida por configuración en producción**, así que el checklist operativo debe verificar explícitamente qué modo quedó activo.

El webhook:

- verifica el token de suscripción en el handshake;
- exige `X-Hub-Signature-256` cuando hay app secret;
- calcula HMAC sobre el cuerpo crudo y compara en tiempo constante;
- deduplica por `webhook_eventos`;
- no persiste contenido personal del mensaje para idempotencia.

En modo simulado sin secret la firma no se exige: es una ayuda de desarrollo/test, no una configuración deseable para producción.

## 7. Google Calendar

La integración está implementada como una conexión por profesional:

1. El inicio OAuth crea un estado/opacidad en el tenant y una entrada de ruteo en control plane.
2. El callback valida identidad Google y actualiza metadata/secretos.
3. Los secretos se separan de la metadata y se cifran con envelope AES-256-GCM. El AAD liga tenant, usuario, sujeto, proveedor y tipo de secreto.
4. Un fallo AEAD o una versión desconocida marca `requiere_reconexion`; no hay bypass.
5. El worker crea, actualiza o borra eventos espejo mínimos. No copia datos clínicos ni notas internas. Un 404 al borrar se trata como borrado idempotente.

`GOOGLE_TOKEN_ENCRYPTION_KEY` es la KEK configurada actualmente. La custodia por KMS/secret manager sigue siendo una mejora operativa pendiente, no una funcionalidad ya implementada.

## 8. Workers y `worker-tick`

Hay dos ciclos principales:

- notificaciones: reclama pendientes vencidas, envía por provider y programa reintentos 5 minutos / 30 minutos / 2 horas según corresponda;
- calendario: procesa sincronizaciones pendientes vencidas y actualiza su resultado.

En proceso persistente se inician por intervalo (`NOTIFICACIONES_INTERVALO_MS` y `SINCRONIZACION_CALENDARIO_INTERVALO_MS`, ambos default 30 s), con guarda contra solapamiento dentro del proceso y `unref()`. En serverless el endpoint oculto `POST /v1/interno/worker-tick` ejecuta un ciclo de ambos. Sus reglas son:

- sin `WORKER_TICK_CLAVE` responde 404 como si no existiera;
- con clave, exige `x-worker-clave` en comparación de tiempo constante;
- un ciclo fallido responde 503 para que el scheduler pueda reintentar/alertar;
- no aparece en el OpenAPI público porque es superficie operativa.

El repositorio no contiene la configuración del cron externo. Por tanto, la documentación operativa no debe afirmar que ese scheduler existe: debe verificarlo en el entorno antes de considerar la agenda notificada como operación completa.

## 9. CI, migraciones y promoción

CI de GitHub Actions ejecuta dos familias de verificación:

1. Build Node 22: `npm ci`, lint, format, tests unitarios/arquitectura y build.
2. Migraciones contra Postgres 16 y 18: crea `app_user`, corre `scripts/apply-migrations.sh` y luego `scripts/db-smoke.sh`.

`scripts/apply-migrations.sh` aplica globales, crea un tenant ficticio fijo de CI y provisiona/fan-out por psql. Es una verificación de infraestructura; no sustituye la sincronización completa de permisos. El camino completo de aplicación es:

```bash
npm run db:migrate
```

Ese comando:

- aplica migraciones globales pendientes;
- sincroniza la matriz TypeScript en `public.permisos` y `public.rol_permiso`;
- provisiona tenants pendientes creando su schema;
- aplica migraciones tenant pendientes en todos los tenants provisionados, incluidos suspendidos, sin reactivarlos.

Flujo vigente de cambios:

```mermaid
flowchart LR
  A["Rama de trabajo"] --> B["PR contra dev"]
  B --> C["CI verde y revisión"]
  C --> D["Merge a dev"]
  D --> E["Migración manual en Neon dev\nsi aplica"]
  E --> F["Decisión controlada de promoción"]
  F --> G["Merge/promoción a main"]
  G --> H["Deploy manual en Vercel"]
  H --> I["npm run db:migrate manual\ncontra Neon main si aplica"]
```

El deploy de Vercel no aplica migraciones. Producción se despliega manualmente desde `main`; la promoción y migración son pasos controlados, no efectos automáticos del merge. Nunca se usa `app_user` para migrar ni el owner/migración para runtime.

## 10. Configuración endurecida en producción

La validación de arranque falla en producción si falta o es insegura alguna de estas piezas:

- `DB_DRIVER` no puede ser `pglite`;
- `AUTH_DRIVER` no puede ser `dev`;
- `AUTH_DRIVER=propio` exige `AUTH_JWT_SECRET` de al menos 32 caracteres;
- `DATABASE_URL` exige TLS y `channel_binding=require`;
- `CURSOR_SECRET`, `PORTAL_TOKEN_SECRET` y `GOOGLE_TOKEN_ENCRYPTION_KEY` son obligatorias y fuertes;
- `CORS_ORIGINS` es obligatoria, sin comodines;
- `TRUST_PROXY` es obligatoria y solo admite entero no negativo o CIDR;
- `STORAGE_DRIVER` no puede ser `local` y R2 exige endpoint/account, credenciales y bucket;
- `ENLACES_BASE_URL` debe ser HTTPS;
- documentación HTTP habilitada exige usuario/contraseña;
- Meta y Google son todo-o-nada cuando se configuran.

## 11. Deriva y brechas conocidas

Estos puntos quedan registrados como estado real, no como diseño deseado:

1. `THROTTLE_VERIFICACION_POR_DIA` se parsea en configuración, pero no existe un throttler de verificación diaria registrado en `ThrottlerModule`. El límite diario implementado es `formulario-dia` para formularios.
2. La purga de auditoría no está implementada dentro de la app. La retención configurable define el criterio mínimo; la ejecución queda como procedimiento externo con rol propietario.
3. No hay evidencia en el repositorio de un cron externo configurado para `worker-tick`.
4. No hay provider de email.
5. El comentario histórico que sugiere incompatibilidad entre `rawBody` y el límite del body parser está desactualizado: la combinación actual funciona en Nest 11 y está cubierta por tests e2e.
6. El rate limiting serverless no es un contador distribuido exacto.
7. La alta de tenants no es self-service ni endpoint: sigue siendo operación administrativa con rol owner/migración.
