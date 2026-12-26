# Guía para agentes

Leé esto junto con [CEREBRO.md](CEREBRO.md) y [GLOSARY.md](GLOSARY.md) antes de tocar el repo. Al cerrar la sesión, actualizá el cerebro como dice la skill `.devin/skills/cerebro/SKILL.md` (si tu entorno no la descubre, leé el archivo; la copia `.cursor` sincronizada es solo compatibilidad).

## Contexto

Backend genérico y multi-tenant para colegios profesionales y prestadores de salud. El primer tenant es el Colegio de Podólogos de la Provincia de Jujuy. El frontend de ese Colegio es [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web), con cerebro propio en `docs/CEREBRO.md`. El contrato compartido es [openapi/v1.yaml](openapi/v1.yaml).

El plan de la fase 1 quedó como referencia histórica de coordinación: sus fechas de demo ya pasaron y la etapa 2 sí fue implementada después. El estado vigente se toma de [CEREBRO.md](CEREBRO.md), [roadmap.md](roadmap.md) y los backlogs, verificando siempre contra código, migraciones y tests. Etapas 4, 5 y 6 no están implementadas; las iteraciones nuevas especificadas no se implementan salvo pedido explícito.

Quien implementa las etapas es el responsable del repositorio. Una sesión de agente no "completa" una etapa de paso: hace un work item acotado, documentación o la tarea que le pidieron.

## Fuentes y confiabilidad

1. Estado vivo y próximo paso: [CEREBRO.md](CEREBRO.md).
2. Estado por etapa y deuda operativa: [roadmap.md](roadmap.md) y `docs/backlog/`.
3. Alcance y criterios verificables: la spec de la etapa en `docs/specs/`.
4. Lo implementado: código, migraciones y tests. Verificá siempre contra estos archivos; ganan sobre cualquier documento.
5. [openapi/v1.yaml](openapi/v1.yaml) es el contrato compartido con el frontend y tiene tests de documentación/contrato. Al 2026-12-23 cubre las operaciones publicadas por el runtime, incluido el stream SSE de disponibilidad; las rutas objetivo de historia/finanzas llevan `x-implementado: false`. `POST /v1/interno/worker-tick` existe pero está excluido deliberadamente del documento público con `@ApiExcludeController`. Igualmente, antes de confiar en un detalle fino contrastalo con código y `/docs/openapi.json` en desarrollo.
6. [arquitectura.md](arquitectura.md) describe la arquitectura vigente y [modelo-de-datos.md](modelo-de-datos.md) el inventario lógico implementado. El detalle físico exacto sigue siendo el de las migraciones; si cualquier documento difiere del código o del cerebro, ganan el código y el cerebro.
7. [plan-fase-1.md](plan-fase-1.md) es histórico: explica cómo se coordinó la primera demo, no el orden ni el estado actuales.

## Límites de los módulos

| Carpeta                                 | Toca                                                                                                  | No adelanta                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `src/common`, `src/config`              | Pipeline HTTP, contexto, errores, paginación                                                          | Reglas de negocio                                                                       |
| `src/database`                          | Drivers, transacciones, migraciones, borrado lógico                                                   | SQL suelto en controllers/services                                                      |
| `src/modules/auth`                      | JWT, ingreso propio, membresía, tenant activo                                                         | Supabase Auth real ni federación nueva sin decisión                                     |
| `src/modules/tenants`                   | Lectura del tenant actual                                                                             | Reglas de un colegio en particular                                                      |
| `src/modules/permisos`                  | Matriz como datos y permisos efectivos                                                                | Excepciones por módulo fuera de la matriz                                               |
| `src/modules/usuarios`                  | Registro, validación, roles, personal y vinculación de cuentas                                        | Alta de tenants                                                                         |
| `src/modules/auditoria`                 | Registro y lectura auditada                                                                           | Datos personales o clínicos en el diff                                                  |
| `src/modules/archivos`                  | Metadata, descarga autorizada y drivers local/R2                                                      | URLs públicas ni buckets/secretos reales en el repo                                     |
| `src/modules/profesionales`             | Legajo, habilitación, datos personales, panel/exportación relacionada                                 | Historia clínica                                                                        |
| `src/modules/formacion`                 | Formación del legajo y validación                                                                     | Contenidos públicos de cursos                                                           |
| `src/modules/documentos`                | Tipos, presentación, revisión y faltantes                                                             | Reglas clínicas                                                                         |
| `src/modules/credenciales`              | Token, emisión, revocación, listado interno y verificación mínima                                     | Datos internos en la respuesta pública                                                  |
| `src/modules/contenidos`                | Administración, portadas y lectura pública de contenidos                                              | Inscripciones: especificadas en el anexo de la etapa 3; implementar solo cuando se pida |
| `src/modules/portal-publico`            | Padrón y perfiles públicos                                                                            | Datos personales internos                                                               |
| `src/modules/solicitudes-matriculacion` | Solicitud pública y resolución interna                                                                | Adjuntos digitales completos ni datos de la solicitud en respuestas públicas            |
| `src/modules/sugerencias`               | Quejas y sugerencias internas                                                                         | Exposición pública                                                                      |
| `src/modules/turnos`                    | Agenda, horarios, bloqueos, reserva y disponibilidad implementados                                    | Tipos de turno ni validación manual/código de paciente: especificados, no implementados |
| `src/modules/notificaciones`            | Cola, worker, webhook, recordatorios y chatbot implementados                                          | Textos o proveedores nuevos sin aprobación                                              |
| `src/modules/portal-paciente`           | OTP, enlaces firmados, autogestión y SSE implementados                                                | Código de acceso único: especificado, no implementado                                   |
| `src/modules/integracion-calendario`    | OAuth, cifrado de tokens, worker y reflejo en Google Calendar                                         | Sincronización desde Google ni datos del paciente en eventos                            |
| `src/modules/estadisticas`              | Tablero agregado según permisos                                                                       | Métricas de negocio sin permiso ni minimización                                         |
| `src/modules/interno`                   | Disparo serverless de workers con clave propia                                                        | Exposición pública ni ejecución sin `WORKER_TICK_CLAVE`                                 |
| `src/modules/historia-clinica`          | Núcleo clínico de etapa 4: historias, encuentros, afecciones, plantillas, consentimientos y catálogos | Finanzas ni anexo C (códigos internos de afecciones, bloqueado por PA-4C.10)            |
| `src/modules/finanzas`                  | Etapa 5, todavía stub                                                                                 | Aranceles inventados                                                                    |
| `src/cli/importador`                    | Importación conciliada de legajos                                                                     | Datos reales dentro del repo                                                            |
| `src/cli/usuarios-iniciales`            | Importación inicial de usuarios/cuentas                                                               | Contraseñas en consola o en el repo                                                     |

## Reglas de tenant y autorización

**2026-12-10:** ADR 0020 está implementado. Cada institución vive en un schema `tenant_<slug_seguro>_<uuid12>` (data plane) y `public` es solo control plane: `tenants`, `usuarios`, `usuario_institucion`, `membresias`, catálogos de roles/permisos, `roles_plataforma`, `auditoria_plataforma` e índices opacos de ruteo. Las tablas operativas (profesionales, documentos, credenciales, contenidos, configuración, idempotencia, auditoría del tenant, etc.) **no existen en `public`** y un test de arquitectura prohíbe referenciarlas como `public.<tabla>` desde `src/`.

- Toda query de negocio corre dentro del schema tenant: el driver fija `search_path` transaccional `<schema>,app,public`, así que las tablas tenant se referencian **sin calificar** y las de control plane siempre como `public.<tabla>` o `app.<función>`. En services usá `contextoRequest.requerirSesion()` y `TransactionRunner.runEnTenant()`.
- Al abrir la transacción, el driver resuelve `tenant_id` → `public.tenants.schema_nombre` (solo tenants con `estado_provisionamiento = 'activo'`; sin schema activo hay `ErrorTenantSinSchema` → 503), ejecuta `SET LOCAL ROLE app_user` y fija tenant, schema, usuario, roles, profesional y `app.ver_eliminados` con `set_config(..., true)`.
- Además del schema, toda tabla tenant conserva `tenant_id` con un CHECK fijo del UUID del tenant y RLS forzada: el schema es ruteo, no una frontera de privilegios. Las FK entre tablas del tenant siguen siendo `(tenant_id, id)`.
- No leas ni escribas con `service_role`.
- No autorices con `user_metadata` ni `app_metadata`. Los roles salen de `membresias` y la validación de `usuario_institucion`, ambas en control plane. `app.membresias_de_usuario` no devuelve `profesional_id`: el guard lo resuelve en una consulta tenant separada por `user_id`.
- No aceptes el tenant desde un header como prueba de identidad. `X-Tenant-Slug` es solo selector de membresía autenticada; el slug público va en la ruta y se resuelve en el servidor. El cliente nunca envía un schema.
- Los endpoints nuevos usan `@RequierePermiso('recurso.accion')`. `@Roles` queda solo por compatibilidad. Sin permiso o con `a_definir` se deniega.
- Tabla operativa nueva: va en un template de `db/migrations/tenant/` (no en `public`), sin calificar el schema en las consultas, con `tenant_id NOT NULL` y su CHECK fijo vía placeholder `{{tenant_id}}`, índice de la FK, `ENABLE` y `FORCE ROW LEVEL SECURITY`, política con `(SELECT app.current_tenant_id())` y `GRANT` explícito a `app_user`. Sin `GRANT` a `anon` ni a `authenticated`. Las funciones `SECURITY DEFINER` del tenant necesitan sus políticas `*_definidor` porque el owner migrador no es superuser ni tiene `BYPASSRLS`.
- La configuración operativa del tenant vive en `<schema>.configuracion(datos)`; `public.tenants` no lleva configuración operativa en la línea nueva.
- El filtrado final de campos sensibles va en mappers. Datos personales, clínicos o internos no se devuelven por defecto.
- Las escrituras de dominio se auditan en la misma transacción llamando a `registrar_auditoria` sin calificar: con tenant resuelve la del schema tenant; sin tenant, `app.registrar_auditoria` escribe en `public.auditoria_plataforma`. La auditoría registra acción, recurso, resultado, IP y diff enmascarado o lista blanca, nunca valores clínicos ni tokens.

## Convenciones

- TypeScript estricto, NestJS 11, módulos en `src/modules/<nombre>` con `controllers/`, `services/`, `repositories/`, `dto/`, `entities/` y `mappers/` cuando corresponda.
- Controller: solo HTTP y decoradores. Service: abre transacción y aplica dominio. Repository: SQL parametrizado. Nada de imports de base en controllers.
- El código y los identificadores van en español de dominio cuando el concepto es del Colegio (`turno`, `matricula`) y en inglés cuando es de plataforma (`controller`, `provider`).
- Los `TODO` citan la etapa: `TODO(etapa-2): …`.
- No dejes un endpoint que devuelva datos de mentira. Hasta implementar, `NotImplementedException` detrás del guard; las rutas fuera de alcance pueden denegar por defecto.
- El OpenAPI se actualiza en el mismo cambio que el endpoint. Si por una integración heredada queda una diferencia, tiene que quedar registrada en el cerebro como deuda.
- Commits convencionales. Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Comandos

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

Desarrollo local normal (sin Docker ni Postgres instalado):

```bash
cp .env.example .env
# Completá DEV_AUTH_SECRET en .env con un valor local generado, por ejemplo:
# openssl rand -base64 32
# Los CLI cargan .env sin pisar variables ya exportadas.
npm run db:migrate
npm run db:seed
npm run start:dev
```

La API escucha en `3001` por defecto. `db:migrate` aplica las migraciones globales de `db/migrations/global/` con el driver configurado (`pglite` por defecto), sincroniza la matriz de permisos, provisiona los tenants pendientes (crea su schema `tenant_<slug_seguro>_<uuid12>` desde los templates de `db/migrations/tenant/`) y aplica el fan-out de migraciones tenant en los activos. `db:seed` inserta dos tenants ficticios en control plane, los provisiona y siembra usuarios dev, legajos y contenidos inventados dentro de sus schemas. `.data/` está ignorada por git.

Atención: en el checkout del responsable `.env` puede apuntar a la branch cloud `dev` de Neon. Antes de correr migraciones, seed o importaciones, mirá `DB_DRIVER` sin imprimir secretos. Para forzar el trabajo local descartable, exportá `DB_DRIVER=pglite`; los CLI no pisan variables ya exportadas. Nunca uses la branch cloud `dev` para datos reales ni como si fuera producción. La branch `main` ya tiene datos reales: no la uses para pruebas, seed ni depuración, y no corras migraciones contra ella sin una orden operativa explícita del responsable.

Verificación contra Postgres local/CI:

```bash
docker compose up -d
export DATABASE_URL_UNPOOLED=postgresql://postgres@localhost:5432/gestion
export DATABASE_URL=postgresql://app_user@localhost:5432/gestion
bash scripts/apply-migrations.sh
bash scripts/db-smoke.sh
```

`apply-migrations.sh` es el camino psql/CI de la misma línea de migraciones: aplica las globales, siembra el tenant mínimo `dev` de CI (UUID fijo e inventado, embebido en el script) y provisiona/fan-out por psql. `db-smoke.sh` verifica aislamiento entre dos schemas tenant, CHECK/RLS, padrón, credencial y ruteo opaco. CI corre ambos contra Postgres 16 y 18. El compose local no tiene clave (`trust`). No copies esa configuración a un entorno compartido.

Ese camino psql es una verificación de infraestructura, no el bootstrap completo de la API: no sincroniza `public.permisos`/`public.rol_permiso` porque la fuente de verdad es la matriz TypeScript. Antes de levantar la API sobre una base armada solo por shell, corré una vez `npm run db:migrate` con esa misma base. Para migrar, provisionar, sembrar o importar, `DATABASE_URL_UNPOOLED` tiene que ser el rol owner/migración de la branch con privilegios suficientes para crear roles/schemas y atravesar la RLS administrativa (por ejemplo owner de Neon o `postgres` local). Nunca uses `app_user` para operación ni ese rol owner para runtime.

Si tu base local PGlite quedó de la línea legacy anterior a ADR 0020, no hay migración de datos: descartá `.data/` y volvé a correr `db:migrate` y `db:seed`. Nunca hubo datos reales, así que la reprovisión es la operación correcta.

## Cómo agregar un módulo o endpoint

1. Carpeta `src/modules/<nombre>` con módulo y capas según la convención.
2. Importarlo en `src/app.module.ts`.
3. Ruta bajo versión `'1'`, con `@RequierePermiso`, `@Publico` o `@SoloAutenticado` explícito.
4. Si usa un permiso nuevo, agregarlo a `src/modules/permisos/matriz.ts`, sincronizar migraciones/seed según corresponda y regenerar `docs/seguridad/matriz-roles-permisos.md` con `npm run docs:matriz`.
5. Documentar la ruta en `docs/openapi/v1.yaml` y, si cambia el dominio, en `docs/modelo-de-datos.md`.
6. Si hay tablas, una migración nueva en la línea que corresponda (ver más abajo). No edites una migración ya aplicada.
7. Tests de permiso, RLS y comportamiento. Si es público, test de minimización de datos.
8. Anotá el estado en `docs/CEREBRO.md`.

## Cómo agregar una migración

Desde ADR 0020 hay dos líneas activas, ambas con timestamp UTC `YYYYMMDDHHMMSS_descripcion.sql`:

- `db/migrations/global/`: control plane (`public` y `app`). Se aplica una sola vez por base y queda registrada en `app.migraciones_globales`.
- `db/migrations/tenant/`: templates del schema tenant. Se aplican con fan-out a cada schema activo y a todo tenant nuevo al provisionarse; se registran en `app.migraciones_tenant` por tenant. El schema nunca se hardcodea: el migrador sustituye los placeholders `{{schema}}` y `{{tenant_id}}` ya validados, así que las tablas tenant se escriben como `{{schema}}.<tabla>` dentro del template.

`supabase/migrations/` es la línea legacy anterior a ADR 0020: queda solo como referencia histórica y **no se aplica** más. Nunca agregues archivos ahí.

La migración tiene que poder correr en Postgres 16/18, PGlite y Neon. No dependas de `auth.uid()` salvo que el archivo declare que es solo para Supabase. Preferí `SECURITY INVOKER`. Un `SECURITY DEFINER` va calificado en el schema que corresponda (`app` en global, `{{schema}}` en tenant), con `search_path` vacío, `REVOKE` de `PUBLIC`, sin otorgarlo a `anon` y con sus políticas `*_definidor` cuando corresponda. Esas políticas endurecen las funciones, pero no convierten a un rol común en rol operativo: provisión, seed e importación se hacen con el rol owner/migración autorizado y con bypass/ownership suficiente. No edites una migración ya aplicada: sumá otra.

## Qué no hacer

- No implementar las etapas 4, 5 ni 6, ni iteraciones especificadas de etapas ya implementadas, salvo pedido explícito.
- No implementar el flujo de una etapa "de yapa".
- No inventar campos de negocio, zonas del pie, tipos de prontuario, precios, cuotas ni textos de chatbot. Si falta un dato, va a `docs/preguntas-abiertas.md`.
- No poner secretos, precios, acuerdos privados ni datos personales en el repo, en el cerebro ni en los ejemplos. Los seeds y fixtures son ficticios.
- No usar la matrícula como token del QR.
- No debilitar la exclusión de `ocupaciones_agenda` para "arreglar" un 409.
- No desactivar RLS para que un test pase.
- No usar datos reales en desarrollo, tests ni seeds. La producción ya existe: no la degrades, no habilites `AUTH_DRIVER=dev` ni PGlite allí, no publiques documentación sin protección y no ejecutes migraciones/seed/importaciones contra `main` sin orden operativa explícita.
- No copiar el cerebro del frontend acá, ni este allá. Se cruzan por el OpenAPI.
- No tratar `docs/openapi/v1.yaml` como inventario completo del runtime sin contrastarlo con código, `/docs/openapi.json` y los tests de contrato.

## Dónde están las specs

- Visión: `docs/vision-y-alcance.md`
- Estado por etapa: `docs/roadmap.md` y `docs/backlog/`
- Plan histórico de la fase 1: `docs/plan-fase-1.md`
- Arquitectura y alta de tenant: `docs/arquitectura.md`
- Datos: `docs/modelo-de-datos.md` (inventario lógico vigente; detalle físico exacto en migraciones)
- Contrato: `docs/openapi/v1.yaml` y `docs/contrato-api.md` (verificar detalles finos contra runtime)
- Roles y permisos: `docs/roles-y-permisos.md` como modelo conceptual y `docs/seguridad/matriz-roles-permisos.md` como matriz generada vigente
- Etapas: `docs/roadmap/`
- Turnos: `docs/modulos/turnos.md`
- Migración desde Excel, papel y Geblix: `docs/migracion-de-datos.md`
- ADRs: `docs/adr/`
- Preguntas: `docs/preguntas-abiertas.md`
