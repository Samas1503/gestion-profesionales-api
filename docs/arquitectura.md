# Arquitectura

> **Estado de sincronización (2026-12-10):** las secciones operativas ya reflejan la arquitectura de schema por institución de [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md), implementada en la rama `dev`. La tabla de módulos y los ejemplos de integraciones externas siguen siendo el diseño de referencia, no el inventario completo: turnos, notificaciones, historia clínica y finanzas no están implementados. Antes de decidir, verificá [CEREBRO.md](CEREBRO.md), [plan-fase-1.md](plan-fase-1.md), código y `db/migrations/`.

## Vista general

```mermaid
flowchart LR
  subgraph clientes
    Web["Frontend del tenant\nNext.js"]
    WA["WhatsApp\nTwilio o Meta"]
    Cal["Google Calendar"]
  end
  Api["gestion-profesionales-api\nNestJS /v1"]
  Auth["Supabase Auth"]
  Db["Neon Postgres\nRLS"]
  Mail["Resend o Brevo"]

  Web --> Auth
  Web --> Api
  Api --> Auth
  Api --> Db
  Api --> WA
  WA --> Api
  Api --> Mail
  Api --> Cal
```

El frontend inicia sesión en Supabase Auth y llama a esta API con el JWT. La API es la única puerta de las tablas. WhatsApp entra por un webhook. El mail y Google Calendar salen de la API cuando esas etapas existan. Dónde se despliega la API (y el dominio, y el CORS) está abierto. El material de turnos menciona Vercel para la aplicación Next.js; eso es el frontend, no una decisión sobre este proceso.

## Módulos

| Módulo             | Etapa     | Responsabilidad                                                 |
| ------------------ | --------- | --------------------------------------------------------------- |
| `tenants`          | fundación | Institución: slug, tipo, zona horaria, preferencias no secretas |
| `auth`             | 1         | Validar el JWT y leer la membresía                              |
| `profesionales`    | 1         | Legajo y estado de habilitación                                 |
| `documentos`       | 1         | Presentado o faltante, por tipo configurable                    |
| `credenciales`     | 1         | Token del QR y verificación pública mínima                      |
| `turnos`           | 2         | Horarios, bloqueos, reserva, estados                            |
| `notificaciones`   | 2         | Cola, reintentos, WhatsApp y email                              |
| `contenidos`       | 3         | Autoridades, legislación, cursos y eventos                      |
| `historia-clinica` | 4         | Historia, notas y ficha gráfica                                 |
| `finanzas`         | 5         | Movimientos y cuotas                                            |

Un módulo no importa la base de otro para "adelantar" una etapa. Si necesita un dato, lo pide por la interfaz pública de ese módulo o por una tabla que ya es suya. El contrato HTTP está en [openapi/v1.yaml](openapi/v1.yaml).

## Multi-tenant

Un tenant es un colegio o un servicio (`tenants.tipo`). No hay un deploy por cliente. Desde la implementación de [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md) la base se divide en:

- **Control plane** en `public`: `tenants`, `usuarios`, `usuario_institucion`, `membresias`, catálogos `roles`/`permisos`/`rol_permiso`, `roles_plataforma`, `auditoria_plataforma` e índices opacos de ruteo (`ruteo_credenciales`). No contiene datos operativos de ninguna institución.
- **Data plane**: un schema `tenant_<slug_seguro>_<uuid12>` por institución, con sus tablas operativas (configuración, auditoría, idempotencia, validaciones, legajos, documentos, credenciales, contenidos) y sus funciones públicas. Solo existen los packs de los módulos implementados.
- **`app`**: funciones internas, helpers y registro de migraciones.

`slug_seguro` convierte los guiones del slug en guiones bajos y `uuid12` son los últimos 12 hex del UUID interno. Ejemplo ficticio: `tenant_colegio_demo_b_000000000002`. El slug queda inmutable una vez provisionado; cambiarlo requiere una migración operativa explícita ([ADR 0021](adr/0021-nombres-legibles-de-schemas-tenant.md)).

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant D as Postgres
  C->>A: Authorization Bearer, ruta /v1
  A->>A: Validar JWT. Ignorar user_metadata
  A->>D: Leer membresías y schema_nombre del user_id (control plane)
  A->>D: Resolver profesional_id en el schema tenant
  A->>D: BEGIN, SET LOCAL ROLE app_user, search_path tenant y set_config de contexto
  A->>D: Consulta
  D-->>A: Solo filas de ese tenant
```

Reglas:

1. Toda tabla operativa vive en el schema tenant, referenciada sin calificar gracias al `search_path` transaccional; las tablas de control plane se referencian como `public.<tabla>` y las funciones internas como `app.<función>`. Ver [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md) y [ADR 0002](adr/0002-multitenant-y-rls.md) para los principios conservados.
2. La conexión de runtime es `app_user`, sin `BYPASSRLS` y sin `service_role`. El schema es ruteo, no una frontera de privilegios: cada tabla tenant conserva `tenant_id` con CHECK fijo del UUID del tenant, FK compuestas `(tenant_id, id)` y RLS forzada como defensa en profundidad.
3. El tenant lo elige el servidor después de validar el JWT; el schema se resuelve dentro de la transacción desde `public.tenants.schema_nombre` y solo para tenants con `estado_provisionamiento = 'activo'`. El cliente no manda tenant como autorización ni schema jamás.
4. Las rutas públicas (padrón, verificación, contenidos publicados) resuelven el tenant por slug con `app.tenant_id_por_slug`. El slug va en la ruta, no en un header de confianza. La verificación de credencial, que no lleva tenant en la ruta, rutea por el índice opaco `public.ruteo_credenciales` y ejecuta la función `verificar_credencial` del schema tenant.
5. `user_metadata` no se usa para autorizar. Los roles están en `membresias` (control plane); `profesional_id` se resuelve en una consulta separada dentro del schema tenant, porque `profesionales` ya no es tabla pública.
6. La auditoría operativa se escribe en `<schema>.auditoria` por la función `registrar_auditoria` del propio schema; los eventos sin tenant van a `public.auditoria_plataforma` vía `app.registrar_auditoria`.

La RLS actual implementa aislamiento por tenant y políticas de rol para el alcance de la fase 1; la autorización fina de aplicación sale además de la matriz de permisos. Antes de implementar módulos nuevos con datos reales, cada tabla tiene que mantener esa doble defensa.

## Cómo se configura un tenant nuevo

1. Con el rol de migración, insertar en `public.tenants`: `slug`, `nombre`, `tipo` (`colegio` o `servicio`) y `zona_horaria` IANA. Para el Colegio de Jujuy el valor esperado es `America/Argentina/Jujuy`. No hay un default a propósito, para no clavar mal a la provincia siguiente. La fila nace con `estado_provisionamiento = 'provisionando'`.
2. Provisionar el schema: `npm run db:migrate` (o `scripts/apply-migrations.sh` en el camino psql) crea `tenant_<slug_seguro>_<uuid12>` desde los templates de `db/migrations/tenant/`, registra las migraciones y marca el tenant `activo`. Si falla, lo deja en `error_provisionamiento` para inspección. No hace falta un branch nuevo.
3. Crear las cuentas en Supabase Auth.
4. Insertar en control plane `usuario_institucion` y `membresias` (`user_id` de Auth, `rol`).
5. Cargar `<schema>.configuracion` solo con preferencias no secretas. Los tokens de WhatsApp, el JWT y las API keys van en el entorno.
6. Cargar tipos de documento, horarios y contenidos cuando existan los datos, dentro del schema tenant. No inventarlos.

El alta todavía no tiene endpoint: `app_user` no puede insertar tenants ni crear schemas. Quién es el administrador de la plataforma está abierto.

## Datos sensibles

- Legajos, documentos, pacientes e historia clínica no se otorgan a `anon` ni a `authenticated`.
- La verificación pública pasa por la función `verificar_credencial` del schema tenant, ubicada por el índice opaco `public.ruteo_credenciales`, y devuelve nombre, matrícula, si está habilitado y el nombre del tenant. No devuelve documento, teléfono ni el JSON del legajo.
- El padrón público sale de la función `padron_publico` del schema tenant (`SECURITY DEFINER` acotada): solo habilitados, sin datos de contacto ni `id`.
- Los movimientos no tienen `UPDATE` ni `DELETE` para `app_user`. Corregir un asiento editándolo o con un contra-asiento está abierto.
- No se guardan archivos en la base. `storage_path` apunta a un objeto. El almacén (Supabase Storage u otro) no está elegido.

## Qué hay hoy en el proceso

La fase 1 corre en local con PGlite por defecto y tiene implementadas gran parte de las rutas de fundación, legajos y portal público sobre la arquitectura de schemas de ADR 0020. El driver Neon existe y la línea de migraciones fue verificada en Postgres 16 y 18; la branch cloud `dev` ya fue reprovisionada con la línea de schemas y verificada con datos ficticios. Los secretos productivos, `main` y los runbooks todavía no están cerrados. Turnos, historia clínica y finanzas no están implementados. Las migraciones activas son `db/migrations/global/` (control plane) y `db/migrations/tenant/` (templates por institución); `supabase/migrations/` quedó como referencia legacy histórica, no operativa. No hay migración de datos entre líneas: sin datos reales, los entornos se reprovisionan y se siembran de nuevo.
