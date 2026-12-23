# 05 — Arquitectura en capas

Estado: **verificado contra la implementación al 2026-12-23**.
Base normativa: [ADR 0007](../adr/0007-arquitectura-mvc-en-capas.md), [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md), [ADR 0021](../adr/0021-nombres-legibles-de-schemas-tenant.md) y RN-0.1 a RN-0.5.

Este documento describe cómo está construido el backend hoy. Donde el comportamiento difiere del diseño original, prevalecen el código, las migraciones y los tests.

## 1. Vista general

```mermaid
flowchart TB
  subgraph HTTP["Borde HTTP NestJS"]
    CTRL["Controllers\nrutas, DTO y decoradores"]
    PIPE["Pipes globales\nvalidación y transformación"]
    GUARD["Guards\nautenticación, tenant, permisos, límites"]
    INT["Interceptors\nidempotencia y auditoría de acciones"]
    FILTER["ProblemDetailsFilter\nRFC 9457"]
  end

  subgraph DOMINIO["Aplicación y dominio"]
    SVC["Services\ncasos de uso y reglas"]
    MAP["Mappers\nminimización de salida"]
    REP["Repositories\nSQL parametrizado"]
    AUD["AuditoriaService\neventos de solicitud y dominio"]
    RUNNER["TransactionRunner\ncomposición transaccional"]
  end

  subgraph DATOS["Acceso a datos"]
    DRV["DatabaseDriver\npglite o postgres"]
    CTX["ContextoRequest ALS\nrequest_id, tenant, usuario"]
    SQLF["Funciones SQL SECURITY DEFINER\noperaciones públicas/atomícas"]
    RLS["Postgres/Neon\nschemas tenant, RLS, CHECK, triggers"]
  end

  CTRL --> SVC
  CTRL --> MAP
  SVC --> RUNNER
  SVC --> REP
  SVC --> AUD
  REP --> DRV
  RUNNER --> DRV
  DRV --> RLS
  SVC --> SQLF
  SQLF --> RLS
  CTX -. contexto transaccional .-> DRV
  GUARD -. protege .-> CTRL
  INT -. envuelve .-> CTRL
  PIPE -. valida .-> CTRL
  CTRL -. errores .-> FILTER
  SVC -. errores .-> FILTER
```

La regla central sigue siendo la de ADR 0007: el controller traduce HTTP, el service compone el caso de uso y abre transacciones, y el repository solo ejecuta SQL. La diferencia respecto de la primera versión del documento es que hoy esa estructura convive con:

- control plane/data plane por schema;
- un pipeline de autenticación y tenant obligatorio;
- permisos cargados como datos;
- idempotencia y auditoría transversal;
- workers de infraestructura;
- funciones SQL `SECURITY DEFINER` para operaciones públicas o atomícas que no pueden implementarse bien solo desde Nest.

## 2. Capas y responsabilidades reales

| Capa                  | Ubicación típica                               | Responsabilidad implementada                                                                                                   | No hace                                                                       |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Controller            | `src/modules/*/controllers`                    | Ruta versionada `/v1`, decoradores de acceso, DTO de entrada/salida, códigos HTTP y delegación al service.                     | SQL, imports de `database/`, reglas de negocio ni formato interno de errores. |
| DTO y pipe            | `src/modules/*/dto`, `ValidationPipe` global   | Validación por `class-validator`, `whitelist`, `forbidNonWhitelisted` y transformación.                                        | Autorizar; la validación de formato no sustituye permisos.                    |
| Decoradores de acceso | `src/common/decorators`                        | `@Publico`, `@SoloAutenticado`, `@RequierePermiso`, `@Roles` legacy y `@Limite`. Todo handler necesita una decisión explícita. | Resolver identidad: eso lo hace el guard.                                     |
| Guards                | `src/common/guards`                            | Verificación de bearer token, membresía, selección de tenant, permisos efectivos y throttlers por nombre.                      | Consultar reglas de negocio del módulo.                                       |
| Service               | `src/modules/*/services`                       | Caso de uso, invariantes, composición transaccional, errores de dominio y auditoría de dominio cuando corresponde.             | Conocer Express/Nest HTTP ni lanzar `HttpException` de formato de respuesta.  |
| Repository            | `src/modules/*/repositories`                   | SQL parametrizado sobre la transacción recibida y lectura de filas.                                                            | Decidir reglas de negocio ni abrir su propia conexión de tenant.              |
| Mapper                | `src/modules/*/mappers`                        | Conversión entidad/fila → DTO y minimización de salida.                                                                        | Completar datos con consultas ocultas fuera del service.                      |
| TransactionRunner     | `src/database`                                 | Abre la transacción correcta con o sin tenant y propaga `ContextoRequest`.                                                     | Implementar reglas del dominio.                                               |
| DatabaseDriver        | `src/database`                                 | PGlite embebido en desarrollo/test o Postgres/Neon en entornos reales; aplica `SET LOCAL ROLE` y `set_config(..., true)`.      | Saltear RLS ni usar el rol owner/migración en runtime.                        |
| Funciones SQL         | `db/migrations/global`, `db/migrations/tenant` | Reserva/cancelación atomícas, OTP, acciones de turno, credenciales, vistas públicas minimizadas y funciones del control plane. | Exponer tablas completas ni campos internos.                                  |

Los tests de arquitectura y ESLint sostienen esta separación. En particular, los handlers sin decorador de acceso visible fallan; las tablas tenant no pueden referenciarse como `public.<tabla>` desde `src/`; y `set_config(..., false)` está prohibido fuera de la infraestructura porque el contexto de tenant debe morir con la transacción.

## 3. Control plane y data plane

Desde ADR 0020, `public` no contiene tablas operativas de negocio. El control plane se divide conceptualmente así:

- `public`: tenants, usuarios, membresías, catálogos de roles/permisos, auditoría de plataforma e índices opacos de ruteo;
- schema `app`: funciones auxiliares del control plane y registros de migraciones;
- `tenant_<slug_seguro>_<uuid12>`: data plane completo de una institución.

```mermaid
flowchart LR
  subgraph CP["Control plane"]
    PUB["public.tenants\nusuarios, membresías, roles"]
    APP["app.*\nfunciones y registro de migraciones"]
    RUT["public.ruteo_credenciales\nruteo_oauth_calendario"]
    AP["public.auditoria_plataforma"]
  end

  subgraph DP1["tenant_colegio_ab12cd34ef56"]
    T1["profesionales, documentos\ncontenidos, agenda, notificaciones"]
    A1["auditoria del tenant"]
  end

  subgraph DP2["tenant_otra_inst_98dcba32fe10"]
    T2["mismas tablas template"]
    A2["auditoria del tenant"]
  end

  PUB -- "schema_nombre" --> DP1
  PUB -- "schema_nombre" --> DP2
  RUT -. hash opaco .-> DP1
  RUT -. hash opaco .-> DP2
  APP -. provisión y acceso .-> PUB
```

Las tablas tenant conservan `tenant_id` y una restricción fija con el UUID de esa institución. Las FK compuestas siguen siendo `(tenant_id, id)`. Esto no es redundancia accidental: el schema actúa como ruteo físico y el par `(tenant_id, RLS)` conserva la frontera lógica si una consulta o una operación administrativa toca más de un schema.

Las migraciones globales se registran en `app.migraciones_globales`; las tenant se aplican como templates con placeholders `{{schema}}` y `{{tenant_id}}` y se registran por institución en `app.migraciones_tenant`. El migrador valida ambos valores antes de sustituirlos. La línea `supabase/migrations/` es histórica y no se aplica.

## 4. Pipeline HTTP real

La secuencia conceptual de una request autenticada es:

```mermaid
flowchart TD
  A["Request HTTPS"] --> B["Express/Nest\ntrust proxy acotado, x-powered-by off"]
  B --> C["helmet y CSP especial para documentación"]
  C --> D["CORS por orígenes exactos\nsin credentials"]
  D --> E["JSON body parser\nlímite BODY_LIMIT, rawBody conservado"]
  E --> F["ContextoMiddleware\nrequest_id y AsyncLocalStorage"]
  F --> G["AuditoriaSolicitudMiddleware\nevento de solicitud"]
  G --> H["ThrottlerGuard\nglobal y límites opt-in por ruta"]
  H --> I["AutenticacionGuard\nbearer, membresías y tenant"]
  I --> J["RolesGuard\npermiso efectivo"]
  J --> K["IdempotenciaInterceptor\npre-procesamiento si aplica"]
  K --> L["ValidationPipe\nwhitelist y transformación"]
  L --> M["Controller"]
  M --> N["Service / repository / SQL"]
  N --> O["Interceptor post-procesamiento\npersiste respuesta idempotente"]
  O --> P["Response"]
  M -. error .-> Q["ProblemDetailsFilter"]
  N -. error .-> Q
  Q --> P
```

Notas de implementación:

1. El pipeline HTTP exacto depende de Nest: middlewares antes que guards; guards antes que interceptors; pipes antes del método del controller; filtros al final. El diagrama muestra ese orden conceptual, no una lista de imports.
2. `main.ts` crea la aplicación con `rawBody: true` y además configura el límite del parser JSON. En Nest 11 ambos mecanismos conviven: el webhook de WhatsApp puede verificar la firma sobre el cuerpo crudo sin perder el límite global.
3. Los throttlers específicos (`auth`, `publico`, `verificacion`, `reserva`, `webhook`, `formulario` y `formulario-dia`) se activan solo si el handler usa `@Limite('<nombre>')`; el throttler `global` aplica a todo.
4. `IdempotenciaInterceptor` es global, pero solo actúa en métodos mutadores que declaran idempotencia. Persiste clave, hash de payload, estado y respuesta dentro del schema tenant. Una repetición con el mismo cuerpo devuelve la respuesta almacenada; una repetición con cuerpo distinto produce 409.
5. `ProblemDetailsFilter` es único y global. Los errores de dominio se traducen a `application/problem+json`; el log no incluye cuerpos, documentos, teléfonos, valores clínicos ni tokens.

## 5. Autenticación, tenant activo y autorización

`AutenticacionGuard` concentra la resolución de identidad. La fuente de verdad no es metadata del token: es el control plane.

```mermaid
sequenceDiagram
  participant R as Request
  participant G as AutenticacionGuard
  participant D as AuthDriver
  participant CP as Control plane
  participant T as Schema tenant
  participant P as RolesGuard

  R->>G: Bearer token + X-Tenant-Slug opcional
  alt ruta @Publico
    G-->>R: continúa sin sesión autenticada
  else ruta protegida
    G->>D: verificar token
    D-->>G: userId, email y claims mínimos
    G->>CP: app.membresias_de_usuario(userId)
    CP-->>G: membresías válidas y roles
    alt una sola membresía sin header
      G->>G: selecciona esa membresía
    else varias membresías sin header
      G-->>R: 400 TENANT_REQUERIDO
    else header inválido o sin membresía
      G-->>R: 400 o 403 según corresponda
    end
    G->>T: resolver profesional por user_id
    T-->>G: profesional_id si existe
    G->>P: permiso requerido del handler
    P-->>R: 200/201 permitido o 403 denegado
  end
```

Reglas implementadas:

- `@Publico` salta autenticación; `@SoloAutenticado` exige un token válido pero no membresía de institución.
- `X-Tenant-Slug` es solo selector. Formato inválido da 400; slug sin membresía da 403; con varias membresías y sin selector se exige `TENANT_REQUERIDO`.
- La membresía sale de `app.membresias_de_usuario`; nunca de `user_metadata` ni `app_metadata`.
- `profesional_id` no viene en la membresía: se resuelve dentro del schema tenant por `user_id`.
- `PermisosService` carga `public.rol_permiso` al iniciar y la mantiene en memoria. Cuentan únicamente alcances `si` y `propio`; ausencia, `no` o `a_definir` deniegan. Con varios roles gana el alcance más amplio.
- `@Roles` existe por compatibilidad, pero los endpoints nuevos deben usar `@RequierePermiso('recurso.accion')`.

Drivers de autenticación actuales:

| Driver     | Estado real                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `propio`   | Implementado. JWT HS256 de 8 horas firmado/verificado con `AUTH_JWT_SECRET`; único admitido en producción junto con ingreso por identificador y contraseña. |
| `dev`      | Implementado solo para desarrollo/test. Usuarios ficticios, prohibido en producción.                                                                        |
| `supabase` | Stub deliberado: lanzar al construirse. `AUTH_DRIVER=supabase` no arranca hoy.                                                                              |

El ingreso propio acepta username, DNI o correo. La contraseña se guarda como argon2id; la respuesta de ingreso fallido es uniforme y el control plane aplica bloqueo de 15 minutos al quinto intento consecutivo. Para igualar tiempos cuando el identificador no existe se verifica contra un hash imposible. El token es opaco para el cliente, sin endpoint de refresco ni revocación real: `cerrar-sesion` deja el evento auditado, pero el JWT sigue siendo válido hasta su vencimiento.

## 6. Contexto transaccional

Toda operación de negocio con tenant corre por `TransactionRunner.runEnTenant()`. La composición real es:

```sql
begin;
set local role app_user;
select set_config('app.current_tenant_id', '<uuid validado>', true);
select set_config('app.current_user_id', '<uuid o vacío>', true);
select set_config('app.current_roles', '<roles separados por coma>', true);
select set_config('app.current_profesional_id', '<uuid o vacío>', true);
select set_config('app.ver_eliminados', '', true);
select set_config('statement_timeout', '5s', true);
select set_config('app.current_tenant_schema', '<schema validado>', true);
select set_config('search_path', '<schema>,app,public', true);
-- SQL del repository o función tenant-local
commit;
```

Los valores de configuración se pasan como parámetros a `set_config(..., true)`: no se interpolan en SQL. El schema se valida contra el formato permitido antes de usarlo en `search_path`. `SET LOCAL ROLE` y el tercer argumento `true` de cada `set_config` hacen que el contexto no sobreviva a la transacción. Esto es especialmente importante con PgBouncer en modo transaccional.

`runSinTenant()` se usa para control plane: ingreso, membresías, validación de usuarios, ruteo opaco, auditoría de plataforma y operaciones administrativas. No es una puerta trasera a datos tenant.

## 7. Auditoría transversal

Hay dos tipos de eventos:

1. **Solicitud HTTP.** `AuditoriaSolicitudMiddleware` registra método, ruta, estado, duración, IP y actor disponible. Sirve para trazabilidad operativa y seguridad.
2. **Dominio.** `AuditoriaService` registra acciones de negocio dentro de la misma transacción que el cambio. Si falla la transacción, no queda evento huérfano.

La ubicación depende del contexto:

- dentro de tenant, `registrar_auditoria` escribe en la tabla `auditoria` del schema tenant;
- sin tenant, `app.registrar_auditoria` escribe en `public.auditoria_plataforma`.

El diff no es un volcado libre. Se rige por lista blanca por recurso/campo; lo no auditable queda enmascarado o fuera. La cadena de hash está activa por defecto y puede desactivarse solo explícitamente con configuración. La retención mínima configurable es 3650 días; la purga no corre dentro de la aplicación por diseño y queda como procedimiento externo con rol propietario.

## 8. Módulos por estado de implementación

| Módulo                      | Estado real al 2026-12-23 | Notas de arquitectura                                                                          |
| --------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------- |
| `auth`                      | Implementado              | Ingreso propio/dev, sesión, contraseñas, drivers intercambiables.                              |
| `usuarios`                  | Implementado              | Registro, validación de pertenencia, roles y personal.                                         |
| `tenants`                   | Implementado parcialmente | Lectura del tenant actual; no existe endpoint operativo de alta de instituciones.              |
| `permisos`                  | Implementado              | Matriz TypeScript sincronizada a control plane y cargada en memoria.                           |
| `auditoria`                 | Implementado              | Middleware, interceptor, eventos de dominio y cadena de hash.                                  |
| `profesionales`             | Implementado              | Legajo, habilitación, datos personales por rol y autoedición de perfil.                        |
| `formacion`                 | Implementado              | Formación validada con respaldo documental.                                                    |
| `documentos`                | Implementado              | Tipos, presentación, revisión y vinculación con formación/matriculación.                       |
| `archivos`                  | Implementado              | Metadata tenant-local y driver de almacenamiento local/R2 detrás de la API.                    |
| `credenciales`              | Implementado              | Emisión/revocación, índice opaco y verificación pública mínima.                                |
| `contenidos`                | Implementado              | Administración y lectura pública de contenidos.                                                |
| `portal-publico`            | Implementado              | Padrón, perfiles minimizados, disponibilidad y SSE de agenda.                                  |
| `turnos`                    | Implementado              | Agenda, horarios, bloqueos, reserva pública, acciones por token y estado del turno.            |
| `notificaciones`            | Implementado              | Outbox transaccional, worker, WhatsApp Meta o simulado; email solo existe como canal previsto. |
| `integraciones`             | Implementado              | Google Calendar OAuth, secretos cifrados, sincronización espejo mínima.                        |
| `solicitudes-matriculacion` | Implementado              | Formulario, documentos, revisión y alta de legajo.                                             |
| `sugerencias`               | Implementado              | Buzón con ciclo restringido y respuesta.                                                       |
| `historia-clinica`          | Stub protegido            | Etapa futura; deniega por defecto/no implementado según ruta.                                  |
| `finanzas`                  | Stub protegido            | Etapa futura; deniega por defecto/no implementado según ruta.                                  |
| `cli/importador`            | Implementado              | Importación conciliada de legajos ficticios/externos operada fuera del runtime web.            |

## 9. Integraciones y workers dentro de la arquitectura

Las integraciones se implementan como puertos adaptadores, no como llamadas sueltas desde controllers:

- **WhatsApp/Meta:** provider real si están todas las credenciales; provider simulado en desarrollo/test cuando faltan. El webhook verifica `X-Hub-Signature-256` sobre el cuerpo crudo. Los errores se clasifican como reintentables o definitivos.
- **Google Calendar:** metadata y secretos separados. Los secretos usan cifrado envelope AES-256-GCM con DEK por secreto, KEK derivada de configuración y AAD ligado a tenant/usuario/sujeto/proveedor/tipo. Si el descifrado falla, la conexión pasa a `requiere_reconexion`.
- **Notificaciones:** workers fuera del camino HTTP. En un proceso persistente usan intervalo con guarda contra solapamiento; en serverless deben ser disparados por el endpoint interno de tick y un scheduler externo.
- **Almacenamiento:** los objetos no salen por URL pública; el contenido se sirve o autoriza a través de la API según el recurso.

## 10. Límites vigentes

Estas decisiones son parte de la arquitectura real y no deuda accidental:

- No se crean logins de Postgres por usuario final.
- `app_user` no es rol operativo de migraciones.
- El runtime nunca usa `service_role` ni el owner/migración.
- Las funciones `SECURITY DEFINER` van con `search_path` vacío, grants acotados y políticas `*_definidor` cuando el owner atraviesa RLS.
- El filtrado final de campos sensibles se hace en mappers y funciones públicas minimizadas.
- Los módulos de etapas no implementadas no deben devolver datos de mentira.
- No hay infraestructura compartida de eventos ni `LISTEN/NOTIFY` como base del SSE o de los workers.

La vista operativa de componentes y despliegue está en [06 — Componentes y despliegue](06-componentes-y-despliegue.md); el inventario de schemas está en [08 — Schema por institución](08-schema-por-institucion.md); el modelo de controles está en [Seguridad](../seguridad/modelo-de-seguridad.md).
