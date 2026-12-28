# Arquitectura

> **Estado de sincronización (2026-12-23):** verificado contra código, migraciones y `vercel.json`. Reemplaza la vista anterior que describía turnos y notificaciones como no implementados y Supabase Auth como proveedor de sesión. La fuente de verdad sigue siendo el código y [CEREBRO.md](CEREBRO.md); el detalle de capas está en [analisis-y-diseno/05-arquitectura-en-capas.md](analisis-y-diseno/05-arquitectura-en-capas.md) y el despliegue en [analisis-y-diseno/06-componentes-y-despliegue.md](analisis-y-diseno/06-componentes-y-despliegue.md).

## Vista general

```mermaid
flowchart LR
  subgraph clientes
    Web["Frontend del tenant\nNext.js"]
    WA["WhatsApp\nCloud API de Meta"]
    Cal["Google Calendar"]
  end
  Api["gestion-profesionales-api\nNestJS serverless /v1"]
  Db["Neon Postgres\ncontrol plane + schemas tenant"]
  R2["Cloudflare R2\no disco local en dev"]
  Cron["Cron externo\ncada minuto"]

  Web --> Api
  Api --> Db
  WA --> Api
  Api --> WA
  Api --> Cal
  Api --> R2
  Cron -->|POST /v1/interno/worker-tick| Api
```

El frontend llama a esta API y la API es la única puerta de las tablas. La sesión la emite la propia API (`POST /v1/auth/ingreso`, JWT HS256 de 8 horas, contraseñas argon2id en control plane); el driver `supabase` sigue como stub no operativo. WhatsApp entra por webhook firmado (`X-Hub-Signature-256`) y sale por la Cloud API de Meta, o por el provider simulado si no hay credenciales configuradas. Google Calendar se sincroniza en una sola dirección (base → Google) mediante OAuth con tokens cifrados en el schema tenant. Los archivos van a object storage (R2 en producción, disco en desarrollo), nunca dentro de la base.

La API se despliega como función serverless en Vercel (`api/index.ts`, región `gru1`, `maxDuration` 60). Como no hay proceso persistente, los trabajos diferidos (recordatorios de turnos, OTP, sincronización de calendario, revocación de tokens) los dispara un cron externo que llama cada minuto a `POST /v1/interno/worker-tick` con una clave compartida; ese endpoint ejecuta los workers de notificaciones y calendario. El SSE de disponibilidad se corta al vencer la duración máxima y el cliente reconecta.

## Módulos

Inventario real de `src/modules/` al 2026-12-23:

| Módulo                      | Estado       | Responsabilidad                                                                |
| --------------------------- | ------------ | ------------------------------------------------------------------------------ |
| `tenants`                   | implementado | Lectura del tenant actual y configuración operativa del schema                 |
| `auth`                      | implementado | Ingreso propio (identificador + contraseña), JWT, cambio de contraseña, sesión |
| `usuarios`                  | implementado | Registro, validación institucional, membresías y roles, vinculación de cuenta  |
| `permisos`                  | implementado | Matriz como datos y permisos efectivos                                         |
| `profesionales`             | implementado | Legajo, habilitación, datos personales por rol, autoedición acotada            |
| `documentos`                | implementado | Circuito presentado/aprobado/observado/rechazado con respaldo en archivos      |
| `formacion`                 | implementado | Formación del legajo con validación institucional                              |
| `credenciales`              | implementado | Token opaco, emisión, revocación y verificación pública mínima                 |
| `archivos`                  | implementado | Subida/descarga privada con MIME permitido, hash y almacén local o R2          |
| `contenidos`                | implementado | Autoridades, legislación, cursos y eventos; portada pública                    |
| `portal-publico`            | implementado | Padrón, perfiles y contenidos públicos con minimización                        |
| `portal-paciente`           | implementado | OTP por WhatsApp, token de portal, consulta y acciones de turnos del documento |
| `turnos`                    | implementado | Horarios, bloqueos, reserva pública, confirmar/cancelar/reprogramar, SSE       |
| `notificaciones`            | implementado | Cola, reintentos, recordatorios, OTP, chatbot y webhook de Meta                |
| `integracion-calendario`    | implementado | OAuth Google Calendar, espejo unidireccional mínimo, revocación                |
| `solicitudes-matriculacion` | implementado | Solicitud pública de matriculación y su circuito interno                       |
| `sugerencias`               | implementado | Quejas y sugerencias internas del profesional                                  |
| `panel`                     | implementado | Agregados del panel institucional                                              |
| `estadisticas`              | implementado | Estadísticas del tenant                                                        |
| `interno`                   | implementado | `worker-tick` protegido por clave para el cron externo                         |
| `auditoria`                 | implementado | Registro en la misma transacción y lectura auditada                            |
| `historia-clinica`          | implementado | Núcleo clínico de etapa 4 (en revisión en PR, sin mergear ni desplegar)        |
| `finanzas`                  | stub         | Sin tablas de negocio: deniega por defecto hasta que se implemente             |

Un módulo no importa la base de otro para «adelantar» una etapa. Si necesita un dato, lo pide por la interfaz pública de ese módulo o por una tabla que ya es suya. El contrato HTTP está en [openapi/v1.yaml](openapi/v1.yaml).

## Multi-tenant

Un tenant es un colegio o un servicio (`tenants.tipo`). No hay un deploy por cliente. Desde [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md) la base se divide en:

- **Control plane** en `public`: `tenants`, `usuarios` (con credenciales de acceso propio: username, hash argon2id, bloqueo), `usuario_institucion`, `membresias`, catálogos `roles`/`permisos`/`rol_permiso`, `roles_plataforma`, `auditoria_plataforma` e índices opacos de ruteo (`ruteo_credenciales`, `ruteo_oauth_calendario`). No contiene datos operativos de ninguna institución.
- **Data plane**: un schema `tenant_<slug_seguro>_<uuid12>` por institución, con sus tablas operativas (núcleo, legajos, portal, archivos, agenda, integración calendario) y sus funciones públicas. Solo existen los packs de los módulos implementados; el inventario está en [analisis-y-diseno/08-schema-por-institucion.md](analisis-y-diseno/08-schema-por-institucion.md#151-actualización-al-2026-12-23-packs-reales-del-schema-tenant).
- **`app`**: funciones internas, helpers y registro de migraciones.

`slug_seguro` convierte los guiones del slug en guiones bajos y `uuid12` son los últimos 12 hex del UUID interno. El slug queda inmutable una vez provisionado; cambiarlo requiere una migración operativa explícita ([ADR 0021](adr/0021-nombres-legibles-de-schemas-tenant.md)).

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant D as Postgres
  C->>A: Authorization Bearer, ruta /v1
  A->>A: Validar JWT propio (HS256)
  A->>D: Leer membresías y schema_nombre del user_id (control plane)
  A->>D: Resolver profesional_id en el schema tenant
  A->>D: BEGIN, SET LOCAL ROLE app_user, search_path tenant y set_config de contexto
  A->>D: Consulta
  D-->>A: Solo filas de ese tenant
```

Reglas:

1. Toda tabla operativa vive en el schema tenant, referenciada sin calificar gracias al `search_path` transaccional `<schema>,app,public`; las tablas de control plane se referencian como `public.<tabla>` y las funciones internas como `app.<función>`. Ver [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md) y [ADR 0002](adr/0002-multitenant-y-rls.md) para los principios conservados.
2. La conexión de runtime es `app_user`, sin `BYPASSRLS` y sin `service_role`. El schema es ruteo, no una frontera de privilegios: cada tabla tenant conserva `tenant_id` con CHECK fijo del UUID del tenant, FK compuestas `(tenant_id, id)` y RLS forzada como defensa en profundidad.
3. El tenant lo elige el servidor después de validar el JWT; el schema se resuelve dentro de la transacción desde `public.tenants.schema_nombre` y solo para tenants con `estado_provisionamiento = 'activo'`. El cliente no manda tenant como autorización ni schema jamás.
4. Las rutas públicas (padrón, verificación, contenidos publicados, agenda, portal paciente) resuelven el tenant por slug con `app.tenant_id_por_slug`. El slug va en la ruta, no en un header de confianza. La verificación de credencial y el callback OAuth, que no llevan tenant en la ruta, rutean por índices opacos en `public` y ejecutan las funciones del schema tenant correspondiente.
5. `user_metadata` no se usa para autorizar. Los roles están en `membresias` (control plane); `profesional_id` se resuelve en una consulta separada dentro del schema tenant, porque `profesionales` no es tabla pública.
6. La auditoría operativa se escribe en `<schema>.auditoria` por la función `registrar_auditoria` del propio schema; los eventos sin tenant van a `public.auditoria_plataforma` vía `app.registrar_auditoria`.

La RLS implementa aislamiento por tenant y políticas de rol; la autorización fina de aplicación sale además de la matriz de permisos. Cada tabla nueva tiene que mantener esa doble defensa.

## Cómo se configura un tenant nuevo

1. Con el rol de migración, insertar en `public.tenants`: `slug`, `nombre`, `tipo` (`colegio` o `servicio`) y `zona_horaria` IANA. No hay default, para no clavar mal a la provincia siguiente. La fila nace con `estado_provisionamiento = 'provisionando'`.
2. Provisionar el schema: `npm run db:migrate` (o `scripts/apply-migrations.sh` en el camino psql) crea `tenant_<slug_seguro>_<uuid12>` desde los templates de `db/migrations/tenant/`, registra las migraciones y marca el tenant `activo`. Si falla, lo deja en `error_provisionamiento` para inspección. No hace falta un branch nuevo.
3. Crear las cuentas de acceso propio con el CLI (`importar-usuarios`), que genera contraseñas iniciales y deja `debe_ofrecer_cambio`; las credenciales se entregan por archivo privado fuera del repo.
4. Insertar en control plane `usuario_institucion` y `membresias` (`user_id`, `rol`), o importarlas con el mismo CLI.
5. Cargar `<schema>.configuracion` solo con preferencias no secretas. Los tokens de WhatsApp, el secreto JWT, las claves R2 y las credenciales OAuth de Google van en el entorno.
6. Cargar tipos de documento, horarios y contenidos cuando existan los datos, dentro del schema tenant. No inventarlos.

El alta todavía no tiene endpoint: `app_user` no puede insertar tenants ni crear schemas. La provisión es una operación del rol owner/migración.

## Datos sensibles

- Legajos, documentos, pacientes, turnos y archivos no se otorgan a `anon` ni a `authenticated`.
- La verificación pública pasa por la función `verificar_credencial` del schema tenant, ubicada por el índice opaco `public.ruteo_credenciales`, y devuelve nombre, matrícula, si está habilitado y el nombre del tenant. No devuelve documento, teléfono ni el JSON del legajo. Token inválido, inexistente o revocado producen el mismo 404.
- El padrón público sale de la función `padron_publico` del schema tenant (`SECURITY DEFINER` acotada): solo habilitados, sin datos de contacto ni `id`.
- El portal paciente no expone nada sin OTP validado: el token de portal HMAC dura 30 minutos y las respuestas de solicitud de OTP son uniformes aunque el documento no exista.
- Los archivos se guardan fuera de la base (R2 en producción, disco local en desarrollo) con MIME permitido, límite de tamaño y hash sha256; la descarga es siempre a través de la API, nunca por URL pública.
- Los tokens de Google Calendar se guardan cifrados con clave envuelta en el schema tenant; el payload espejo en Google no lleva datos del paciente.
- La contraseña se guarda como hash argon2id en control plane y nunca sale de ahí; el ingreso fallido es uniforme y bloquea la cuenta 15 minutos tras 5 intentos.

## Qué hay hoy en el proceso

La API corre desplegada en Vercel como función serverless contra Neon cloud, con la arquitectura de schemas de ADR 0020 y autenticación propia. Están implementadas las rutas de fundación, legajos, portal institucional, agenda completa (turnos, notificaciones, portal paciente, integración Google Calendar) y archivos. La historia clínica de la etapa 4 está implementada en la rama `feat/etapa-4-historia-clinica` (PR abierta, sin mergear ni desplegar); finanzas sigue como stub que deniega por defecto, sin tablas de negocio. Las migraciones activas son `db/migrations/global/` (control plane) y `db/migrations/tenant/` (templates por institución); `supabase/migrations/` quedó como referencia legacy histórica, no operativa. CI corre lint, tests, build y la matriz de migraciones contra Postgres 16 y 18 con `apply-migrations.sh` y `db-smoke.sh`.

Pendientes operativos relevantes: exportador lógico por tenant, runbooks de provisión/suspensión/restauración, monitoreo de drift entre schemas, alta operativa de tenants con endpoint o procedimiento gobernado. El detalle está en [CEREBRO.md](CEREBRO.md).
