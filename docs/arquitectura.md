# Arquitectura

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
  Db["Postgres\nSupabase, RLS"]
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

Un tenant es un colegio o un servicio (`tenants.tipo`). No hay un deploy por cliente.

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant D as Postgres
  C->>A: Authorization Bearer, ruta /v1
  A->>A: Validar JWT. Ignorar user_metadata
  A->>D: Leer membresias del user_id
  A->>D: BEGIN y set_config app.current_tenant_id
  A->>D: Consulta
  D-->>A: Solo filas de ese tenant
```

Reglas:

1. Toda tabla de negocio tiene `tenant_id` y RLS forzado. Ver [ADR 0002](adr/0002-multitenant-y-rls.md).
2. La conexión de runtime es `app_user`, sin `BYPASSRLS` y sin `service_role`.
3. El `tenant_id` del setting lo elige el servidor después de validar el JWT. El cliente no lo manda como autorización.
4. Las rutas públicas (padrón, verificación, contenidos publicados) resuelven el tenant por slug con `app.tenant_id_por_slug`. El slug va en la ruta, no en un header de confianza.
5. Las claves foráneas entre tablas del tenant son compuestas, para que un id de otro colegio no sea un padre válido.
6. `user_metadata` no se usa para autorizar. Los roles están en `membresias`.

La RLS actual no aplica la matriz de permisos, que sigue abierta. La excepción es la historia clínica: solo la ve el profesional de la fila. Antes de salir a producción con datos reales, cada módulo tiene que sumar la política de rol que se acuerde. Con el aislamiento por tenant solo, cualquier membresía del tenant podría leer legajos o finanzas si la API se equivoca.

## Cómo se configura un tenant nuevo

1. Con el rol de migración, insertar `tenants`: `slug`, `nombre`, `tipo` (`colegio` o `servicio`) y `zona_horaria` IANA. Para el Colegio de Jujuy el valor esperado es `America/Argentina/Jujuy`. No hay un default a propósito, para no clavar mal a la provincia siguiente.
2. Crear las cuentas en Supabase Auth.
3. Insertar `membresias` (`user_id` de Auth, `rol`).
4. Cargar `configuracion` solo con preferencias no secretas. Los tokens de WhatsApp, el JWT y las API keys van en el entorno.
5. Cargar tipos de documento, horarios y contenidos cuando existan los datos. No inventarlos.
6. No hace falta un branch ni un schema nuevo.

El alta todavía no tiene endpoint: `app_user` no puede insertar tenants. Quién es el administrador de la plataforma está abierto.

## Datos sensibles

- Legajos, documentos, pacientes e historia clínica no se otorgan a `anon` ni a `authenticated`.
- La verificación pública pasa por `app.verificar_credencial` y devuelve nombre, matrícula, si está habilitado y el nombre del tenant. No devuelve documento, teléfono ni el JSON del legajo.
- El padrón público es la vista `padron_publico` (`security_invoker = true`): solo habilitados, sin datos de contacto.
- Los movimientos no tienen `UPDATE` ni `DELETE` para `app_user`. Corregir un asiento editándolo o con un contra-asiento está abierto.
- No se guardan archivos en la base. `storage_path` apunta a un objeto. El almacén (Supabase Storage u otro) no está elegido.

## Qué hay hoy en el proceso

La API arranca, responde `GET /health` y el resto de las rutas de los módulos tiran `501 Not Implemented`. No abre un pool a Postgres. El schema está en `supabase/migrations` y se puede aplicar con `scripts/apply-migrations.sh`. El guard de JWT no está conectado: no exponer este proceso a internet.
