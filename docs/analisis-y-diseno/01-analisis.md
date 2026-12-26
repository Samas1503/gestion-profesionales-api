# 01 — Análisis

> Estado de este documento: actualizado el 2026-12-23 contra el código, las
> migraciones (`db/migrations/global/` y `db/migrations/tenant/`) y los tests.
> Donde el texto difiere del código, el código manda. Lo que está especificado
> pero todavía no implementado se marca **[planificado]**; lo implementado se
> marca **[implementado]** la primera vez que aparece cada bloque.

## Problema

Los colegios profesionales y prestadores de salud de provincia gestionan hoy
sus legajos, credenciales, turnos y contenidos con planillas, papel y canales
informales. El producto es una plataforma multi-institución que le da a cada
institución (tenant) su propio espacio aislado de datos y un mismo backend de
API para:

- administrar legajos de profesionales, su documentación y su formación;
- emitir y revocar credenciales digitales verificables públicamente;
- ofrecer una agenda de turnos con reserva pública, recordatorios por
  WhatsApp, autogestión del paciente y sincronización con Google Calendar;
- publicar un portal institucional (padrón, perfiles, contenidos) y recibir
  solicitudes de matriculación y quejas/sugerencias;
- auditar toda la operación con trazabilidad encadenada.

No implementado todavía (etapas posteriores, **[planificado]**): historia
clínica (etapa 4), economía/tesorería (etapa 5) y comisión por uso de la
plataforma (etapa 6). Los controllers `historia-clinica` y `finanzas` existen
en el código solo como stubs que deniegan (ver «Observaciones de drift» en el
[README](README.md)).

## Actores

Los roles de tenant implementados (persistidos en `public.membresias.rol` y en
la matriz de permisos `src/modules/permisos/matriz.ts`) son:

| Actor                       | Descripción real en el sistema                                                                                                                              |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `presidencia`               | Máxima autoridad del tenant. Lee todo (incluida auditoría), asigna roles, revisa documentos, gestiona sugerencias.                                          |
| `secretaria`                | Operación diaria: legajos, documentos, validación de usuarios registrados, solicitudes de matriculación, agenda solo lectura.                               |
| `tesoreria`                 | Rol presente en la matriz con permisos de lectura de legajos y documentos; sus funciones económicas son de la etapa 5 **[planificado]**.                    |
| `administrador_institucion` | Administra usuarios, roles y personal del tenant; lee auditoría, panel, estadísticas y credenciales.                                                        |
| `profesional`               | Matriculado con legajo: autoedita datos personales, presenta documentos, gestiona su agenda, turnos y su conexión de Google Calendar, registra sugerencias. |
| `paciente`                  | Rol de tenant existente en la matriz, sin alta implementada por API (la identidad del paciente en la agenda es documental, no una cuenta).                  |

Actores fuera de la membresía de tenant:

- **Público general** (sin sesión): consulta padrón, perfiles y contenidos
  públicos, verifica credenciales, reserva turnos, usa el portal del paciente
  con OTP y los enlaces firmados de acciones de turno.
- **`administrador_plataforma`**: existe en la matriz como actor pero su
  implementación pertenece a la etapa 6 **[planificado]**; hoy ningún endpoint
  le da acceso operativo.
- **Sistema** (worker interno): contexto privilegiado `runSistema` que usan los
  workers de notificaciones y calendario, el webhook de WhatsApp y los enlaces
  firmados. No es una cuenta de usuario: es un rol técnico de las políticas
  RLS (`app.tiene_rol('sistema')`).

## Arquitectura multi-tenant (implementado, ADR 0020/0021)

Cada institución vive en un schema propio de Postgres
`tenant_<slug_seguro>_<uuid12>`. La base se divide en dos planos:

**Control plane** — schema `public` y schema `app`, compartidos:

- `public.tenants`: una fila por institución (slug, nombre, tipo
  `colegio|servicio`, zona horaria IANA, `schema_nombre`,
  `estado_provisionamiento`).
- `public.usuarios`, `public.usuario_institucion`, `public.membresias`,
  `public.roles_plataforma`: identidades, pertenencia validada a cada
  institución y roles. En `usuarios` viven también las credenciales de acceso
  propio (`username`, `dni`, `password_hash` argon2id, contador de intentos y
  bloqueo).
- `public.roles`, `public.permisos`, `public.rol_permiso`: catálogos de la
  matriz de autorización, sincronizados desde el código TypeScript.
- `public.auditoria_plataforma`: auditoría de los eventos sin tenant (ingreso,
  ruteo, operaciones de plataforma).
- `public.ruteo_credenciales` y `public.ruteo_oauth_calendario`: índices
  opacos hash → tenant que permiten resolver rutas públicas sin exponer datos.
- schema `app`: funciones de contexto (`current_tenant_id`, `tiene_rol`,
  `current_profesional_id`, `ver_eliminados`…), funciones de acceso
  (`buscar_acceso`, `registrar_fallo_acceso`…), `registrar_auditoria`,
  `habilitar_borrado_logico` y el registro de migraciones
  (`migraciones_globales`, `migraciones_tenant`).

**Data plane** — un schema por tenant, renderizado desde los templates de
`db/migrations/tenant/` con los placeholders `{{schema}}` y `{{tenant_id}}`:

- Todas las tablas operativas (profesionales, documentos, credenciales,
  contenidos, turnos, notificaciones, auditoría del tenant, etc.) llevan
  `tenant_id` con CHECK fijo del UUID del tenant, FK compuestas
  `(tenant_id, id)`, `ENABLE` + `FORCE ROW LEVEL SECURITY` y grants mínimos a
  `app_user`.
- El driver de base abre cada transacción de negocio resolviendo
  `tenant_id → public.tenants.schema_nombre` (solo tenants activos; sin schema
  activo responde 503), ejecuta `SET LOCAL ROLE app_user`, fija el contexto
  con `set_config(..., true)` (tenant, schema, usuario, roles, profesional,
  ver_eliminados) y deja `search_path` en `<schema>,app,public`. Por eso el
  SQL de negocio referencia las tablas tenant sin calificar y las de control
  plane siempre como `public.<tabla>` / `app.<funcion>`.
- El aislamiento es triple: ruteo por schema, CHECK fijo de `tenant_id` y RLS
  forzada. El schema nunca lo elige el cliente: `X-Tenant-Slug` es solo un
  selector de membresía ya autenticada y el slug público viaja en la ruta.

Migraciones: dos líneas activas con timestamp UTC —
`db/migrations/global/` (control plane, una sola corrida registrada en
`app.migraciones_globales`) y `db/migrations/tenant/` (templates con fan-out a
cada schema, registradas por tenant en `app.migraciones_tenant`).
`supabase/migrations/` es la línea legacy anterior a ADR 0020: referencia
histórica, no se aplica.

## Autenticación y autorización implementadas

**Autenticación propia** (implementado): el driver activo es `propio` — JWT
HS256 firmado y verificado por la aplicación con `AUTH_JWT_SECRET`, 8 horas de
duración. El ingreso es `POST /v1/auth/ingreso` con identificador (username,
DNI o correo) y contraseña; el hash es argon2id calculado en la aplicación y
guardado en `public.usuarios.password_hash`.

- Anti-enumeración: el 401 es uniforme para identificador inexistente,
  contraseña errada, cuenta bloqueada o no activa; cuando el identificador no
  existe se verifica contra un hash ficticio para igualar el tiempo de
  respuesta.
- Bloqueo: 5 intentos fallidos consecutivos bloquean la cuenta 15 minutos
  (`app.registrar_fallo_acceso`); el ingreso correcto limpia contador y
  bloqueo.
- Contraseña inicial: generada aleatoria de 8 caracteres (letra, dígito y
  especial del set `!@#$%&*?-_`, sin ambiguos); la respuesta de ingreso trae
  `debeOfrecerCambio` y el primer ingreso se resuelve con
  `POST /v1/auth/cambiar-contrasena` o `POST /v1/auth/mantener-contrasena-inicial`.
- La contraseña nueva exige mínimo 8 caracteres con letra, número y especial,
  y ser distinta del DNI.

Otros drivers: `dev` (usuarios ficticios, prohibido en producción) y
`supabase` (stub que lanza error: no hay Supabase Auth en runtime). Esto es un
drift respecto del diseño original, que preveía JWKS de Supabase — queda
registrado como decisión implementada: la plataforma hoy no depende de ningún
proveedor externo de identidad para el ingreso con contraseña.

**Primer ingreso con Google** (implementado, ADR 0023):
`POST /v1/auth/vincular-google` materializa la cuenta precargada del
matriculado cuando la identidad externa es Google con email verificado y hay
exactamente una precarga pendiente con ese email en
`precargas_cuenta_profesional`. Toda denegación externa es uniforme; el motivo
técnico queda solo en la auditoría del tenant. Emails ambiguos bloquean la
precarga (`email_ambiguo`).

**Autorización**: `AutenticacionGuard` verifica el JWT, resuelve membresías
con `app.membresias_de_usuario`, aplica `X-Tenant-Slug` como selector de
membresía y carga permisos efectivos en el contexto de request.
`RolesGuard` es deny-by-default: toda ruta exige `@RequierePermiso`,
`@Publico` o `@SoloAutenticado`; un permiso en `a_definir` deniega. La matriz
es datos (TypeScript → `public.permisos`/`rol_permiso`), con alcances
`si|propio|no|a_definir` por actor. La RLS de la base es la segunda barrera:
políticas `RESTRICTIVE` por rol sobre cada tabla.

## Requisitos funcionales por módulo

### Fundación y usuarios (etapa 0) [implementado]

- Ingreso, cambio/mantenimiento de contraseña inicial, `GET /v1/auth/me`,
  cierre de sesión auditado, sesión dev solo en desarrollo.
- Registro de persona autenticada en un tenant (`POST /v1/usuarios/registro`):
  queda `pendiente` de validación, sin roles.
- Validación del registro por secretaria/administrador
  (`POST /v1/usuarios/:id/validar`): `validado` activa al usuario;
  `rechazado` queda con motivo. Cada decisión queda en
  `validaciones_registro_usuario` (tabla tenant).
- Asignación y quita de roles con anti-escalamiento: nadie se asigna roles a
  sí mismo ni asigna un rol de nivel igual o superior al propio; la quita es
  borrado lógico de la membresía.
- Designación directa de personal (`POST /v1/personal`): el administrador
  designa secretaría o tesorería, creando la pertenencia y la membresía en una
  transacción.
- Tenant actual (`GET /v1/tenants/actual`) y auditoría consultable
  (`GET /v1/auditoria`, solo presidencia/administrador).

### Legajos y credencial (etapa 1) [implementado]

- Legajo: alta interna, listado con búsqueda por prefijo y cursor, detalle,
  edición con lista blanca; estados de habilitación
  `pendiente|habilitado|no_habilitado`; exportación CSV con permiso
  `profesional.exportar` (las cuentas de prueba `es_prueba` se excluyen de lo
  público y de métricas).
- Datos personales separados en `profesionales_datos_personales` (DNI, fecha
  de nacimiento, teléfono, email, domicilio) con RLS por rol; autoedición del
  profesional por `GET/PATCH /v1/profesionales/yo` con lista blanca de campos
  y auditoría antes/después.
- Tipos de documento: alta/edición con código único vigente por tenant y flag
  `obligatorio`.
- Documentos del legajo con circuito de revisión implementado:
  `presentado → aprobado|observado|rechazado`. Observar/rechazar exige motivo
  de 2 a 500 caracteres; aprobar no. El faltante se deriva (RN-1.18): un tipo
  obligatorio es faltante si el profesional no tiene documento aprobado de ese
  tipo — no existen filas `faltante` ni periodicidad anual. Unicidad activa
  por `(profesional, tipo, coalesce(anio,0))` en estados
  presentado/aprobado/observado. Observar o rechazar invalida las formaciones
  validadas respaldadas por ese documento.
- Formación: tipos `especializacion|diploma|curso|otro`; horas solo en curso;
  año entre 1950 y el próximo; respaldo por documento del propio legajo;
  validación institucional que exige respaldo aprobado; revocación con motivo;
  borrado lógico con restauración. El portal público solo muestra formación
  validada.
- Credencial: emisión que exige documentación obligatoria completa (si falta,
  422 `DOCUMENTACION_INCOMPLETA` con el detalle), revoca la vigente anterior
  en la misma transacción y actualiza el índice público de ruteo. Token de
  verificación de 32 bytes aleatorios en base64url (43 caracteres), nunca
  derivado de matrícula ni DNI; en la base del tenant se guarda el token y en
  `public.ruteo_credenciales` solo su SHA-256. Verificación pública
  `GET /v1/verificacion/:token` con 404 uniforme para formato inválido,
  inexistente, revocado o tenant inactivo, y respuesta mínima: nombre
  completo, matrícula, flag habilitado y nombre de la institución. La URL base
  de verificación es configuración del tenant (`https` obligatorio en
  producción).

### Agenda y turnos (etapa 2) [implementado]

> Nota 2026-12-26: esta subsección describe el runtime implementado y por eso usa `nuevo`. La decisión de la spec/ADR 0030 elimina `nuevo` del modelo objetivo y define el ciclo canónico `reservado`, `confirmado`, `realizado`, `vencido`, `modificado`, `cancelado`; la migración de código/datos sigue pendiente.

- Agenda del profesional: franjas semanales (`dia_semana` 1-7, horas en
  minutos, duración de turno, vigencias opcionales) con exclusión de solape por
  constraint gist; el PUT reemplaza el conjunto completo y nunca toca turnos
  existentes (solo cambia la marca `fueraDeHorario` al listarlos). Bloqueos
  puntuales con borrado físico; todo bloqueo/turno ocupa el mismo índice de
  exclusión `ocupaciones_agenda`, que impide superposiciones por profesional.
- Disponibilidad pública: huecos exactos calculados por la función tenant-local
  `disponibilidad` dentro de la ventana `[hoy, hoy+15]` en la zona horaria del
  tenant; solo profesionales habilitados con franjas vigentes aparecen.
- Reserva pública anónima: documento normalizado (DNI de 7 u 8 dígitos),
  teléfono E.164 opcional, hueco exacto obligatorio, tope de 2 turnos activos
  por documento (configurable en `agenda.maxTurnosActivosPorDocumento`),
  `Idempotency-Key` obligatoria, concurrencia resuelta por la exclusión gist
  (una reserva gana 201, la otra 409). El paciente se crea/actualiza por
  documento (upsert) y el turno nace en estado `nuevo` con recordatorios de
  24 h y 2 h programados solo si caen en el futuro. El valor `reservado`
  existe en el CHECK de estado por compatibilidad pero ningún flujo lo asigna.
- Agenda autenticada: el profesional lista y opera solo sus turnos;
  presidencia/secretaria leen (nunca escriben). Confirmar (`nuevo→confirmado`),
  cancelar (libera el hueco y anula recordatorios pendientes) y reprogramar a
  otro hueco exacto dentro de ventana, que vuelve el turno a `nuevo` y
  recalcula recordatorios.
- Portal del paciente: identificación por documento + OTP de 6 dígitos por
  WhatsApp (hash SHA-256, 10 minutos de vida, máximo 5 intentos, un solo uso;
  la respuesta del pedido es siempre 202 uniforme). El token de portal (30
  minutos) permite listar turnos futuros, cancelar y reprogramar, siempre del
  propio documento: un turno ajeno es el mismo 404 que uno inexistente.
- Enlaces firmados de acción (`confirmar`/`reprogramar`): token de 32 bytes en
  la URL del recordatorio, persistido solo como SHA-256, un solo uso atómico,
  vencimiento al inicio del turno, re-apertura idempotente con 200 y estado
  actual.
- Notificaciones WhatsApp: cola `notificaciones` con worker interno por
  intervalo (o `POST /v1/interno/worker-tick` disparado por cron externo en
  despliegues serverless, protegido con `x-worker-clave` en comparación de
  tiempo constante). Reintentos tras el envío inicial: 5 min, 30 min y 2 h
  (máximo 3 reintentos); errores definitivos marcan `fallida` sin datos
  personales. Los recordatorios llevan botones Confirmo/Reprogramar y enlaces
  web firmados. El webhook de Meta verifica `X-Hub-Signature-256` antes de
  parsear, deduplica por `webhook_eventos` y alimenta el chatbot guiado por
  texto (reserva, mis turnos, cancelar, reprogramar; conversación de 15
  minutos de vigencia).
- SSE de disponibilidad: stream público que sondea la función `disponibilidad`
  cada ~5 s y emite `{profesionalId, fecha}` solo cuando cambian los huecos,
  con heartbeat cada ~30 s. No usa LISTEN/NOTIFY.
- Integración Google Calendar: OAuth con PKCE (state y verifier persistidos
  solo cifrados/hasheados; índice público `ruteo_oauth_calendario` para
  resolver el callback sin tenant), calendario secundario de aplicación,
  eventos espejo mínimos (título fijo «Turno», inicio/fin y zona, sin datos
  del paciente), outbox `sincronizaciones_calendario` con lease, reintentos
  exponenciales (1 min → 15 min, máximo 6) y revocación best effort al
  desconectar. Tokens de Google cifrados con envoltura por clave de datos;
  nunca en logs ni auditoría.

### Portal institucional (etapa 3) [implementado]

- Padrón público de habilitados (nombre y matrícula), buscador de perfiles
  públicos y perfil con formación validada. Excluye siempre cuentas
  `es_prueba`; 404 uniforme para no habilitado, inexistente o de otro tenant.
- Contenidos internos (autoridad, legislación, curso, evento) con borrador/
  publicado, vigencia `inicio/fin`, flag `abiertoOtrasProvincias` solo en
  cursos/eventos, borrado lógico y restauración. Portal público con listado
  vigente, detalle y portada binaria (sin exponer rutas internas).
- Solicitudes de matriculación de egresados: registro público con idempotencia
  y metadata de documentos declarados (1 a 10, sin archivos); circuito interno
  `nueva → observada|aprobada|rechazada`; la aprobación exige matrícula y crea
  el legajo mínimo en la misma transacción; observar/rechazar exigen motivo.
- Quejas y sugerencias internas del profesional: ciclo
  `nueva → en_revision → respondida → cerrada`, respuesta obligatoria para
  responder, texto y autor inmutables por trigger, visibilidad del autor
  configurable por tenant.
- Panel institucional (resumen y documentación faltante) y tablero de
  estadísticas con bloques compuertados por permiso de base.

### Etapas no implementadas [planificado]

- **Etapa 4 — Historia clínica**: sin tablas ni endpoints; el módulo es stub.
- **Etapa 5 — Economía**: sin tablas ni endpoints; el módulo es stub.
- **Etapa 6 — Comisión por uso**: diseño preliminar en specs; sin
  implementación. Incluye contratos/facturas de plataforma y el rol
  `administrador_plataforma` operativo.

## Requisitos no funcionales implementados

- **Aislamiento**: schema por tenant + CHECK fijo de tenant_id + RLS forzada
  en todas las tablas tenant y de control plane; políticas `RESTRICTIVE` por
  rol; funciones públicas `SECURITY DEFINER` con salida mínima.
- **Minimización y anti-enumeración**: respuestas 404/401/202 uniformes en
  verificación de credencial, portal del paciente, ingreso, slugs inexistentes
  y recursos ajenos; los mappers filtran campos y nunca exponen tokens,
  documentos de identidad ajenos ni datos personales internos.
- **Auditoría**: fila de solicitud por request (con la plantilla de la ruta,
  nunca parámetros sensibles) más filas de dominio en la misma transacción de
  la escritura; diff con lista blanca por recurso y enmascarado del resto;
  cadena de hash por tenant; sin valores clínicos, tokens ni contraseñas.
- **Idempotencia**: `Idempotency-Key` obligatoria en reserva de turno y
  registro de solicitud de matriculación (428 si falta), replay con la misma
  respuesta y conflicto 409 si cambia el cuerpo; webhook deduplicado por id de
  evento; acciones firmadas de un solo uso atómico.
- **Rate limiting**: throttlers globales y por clase de ruta (`auth`,
  `verificacion`, `publico`, `reserva`, `webhook`, `formulario`), opt-in por
  decorador `@Limite`.
- **Borrado lógico**: `eliminado_en/eliminado_por/motivo_eliminacion` con
  política `*_vigentes` y restauración donde corresponde; el DELETE físico
  está revocado a `app_user` en esas tablas (excepción: bloqueos de agenda,
  que se borran físicamente por diseño).
- **Paginación**: cursores opacos `(clave, id)` en los listados; formato
  `problem+json` en errores; caché explícito (`no-store` en lo interno,
  `max-age` corto en lo público).
- **Zona horaria**: cada tenant tiene zona IANA; ventanas, recordatorios y
  textos de WhatsApp se calculan en ella.

## Modelo de dominio (resumen)

Institución (tenant) → profesionales (legajo) con datos personales separados,
documentos tipados con circuito de revisión, formación validada y credencial
digital verificable. La agenda del profesional se define por franjas semanales
y bloqueos; los turnos los reservan pacientes identificados por documento (no
por cuenta) y se ocupan en un índice de exclusión compartido. Las
notificaciones salen por una cola con worker; las acciones del paciente se
firman como tokens de un solo uso. El portal publica padrón, perfiles y
contenidos; las solicitudes de matriculación y las sugerencias entran por
canales separados. Todo evento relevante queda en la auditoría encadenada del
tenant o en la de plataforma.

El detalle de entidades, columnas y relaciones está en
[04-modelo-de-datos-er.md](04-modelo-de-datos-er.md) y en
[../modelo-de-datos.md](../modelo-de-datos.md); los flujos, en
[03-secuencias.md](03-secuencias.md).
