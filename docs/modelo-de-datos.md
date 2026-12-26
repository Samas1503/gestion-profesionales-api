# Modelo de datos

Documento vigente al 2026-12-23. Es un modelo de lectura: la fuente ejecutable y exacta son `db/migrations/global/` y `db/migrations/tenant/`. No edites una migración aplicada para corregir este documento; actualizá el documento o agregá una migración nueva según corresponda. Los diagramas detallados están en [analisis-y-diseno/04-modelo-de-datos-er.md](analisis-y-diseno/04-modelo-de-datos-er.md).

## Ubicación física

La base tiene tres zonas:

- **`public` (control plane):** tenants, identidad de usuarios, membresías, catálogos de autorización, auditoría de plataforma e índices opacos de ruteo.
- **`tenant_<slug_seguro>_<uuid12>` (data plane):** todos los datos operativos de cada institución. Las consultas las hace la API con `search_path` transaccional y `SET LOCAL ROLE app_user`.
- **`app`:** funciones internas, helpers y registro de migraciones.

Las tablas tenant conservan `tenant_id` con CHECK fijo y RLS forzada como defensa en profundidad. Las FK internas son compuestas `(tenant_id, id)` cuando cruzan entidades del tenant. El nombre físico del schema nunca viaja al cliente.

## Vista lógica implementada

```mermaid
erDiagram
  TENANTS ||--o{ USUARIO_INSTITUCION : agrupa
  USUARIOS ||--o{ USUARIO_INSTITUCION : pertenece
  USUARIOS ||--o{ MEMBRESIAS : recibe
  TENANTS ||--o{ MEMBRESIAS : define
  USUARIOS ||--o{ PROFESIONALES : puede_vincularse
  PROFESIONALES ||--o| PROFESIONALES_DATOS_PERSONALES : tiene
  PROFESIONALES ||--o{ FORMACIONES : registra
  PROFESIONALES ||--o{ DOCUMENTOS : presenta
  TIPOS_DOCUMENTO ||--o{ DOCUMENTOS : clasifica
  PROFESIONALES ||--o{ CREDENCIALES : emite
  PROFESIONALES ||--o{ HORARIOS : ofrece
  PROFESIONALES ||--o{ BLOQUEOS : bloquea
  PROFESIONALES ||--o{ TURNOS : atiende
  PACIENTES ||--o{ TURNOS : reserva
  TURNOS ||--o{ OCUPACIONES_AGENDA : ocupa
  BLOQUEOS ||--o{ OCUPACIONES_AGENDA : ocupa
  TURNOS ||--o{ NOTIFICACIONES : genera
  TURNOS ||--o{ ACCIONES_TURNO : habilita
  PROFESIONALES ||--o{ CONEXIONES_CALENDARIO : conecta
  CONEXIONES_CALENDARIO ||--o{ SINCRONIZACIONES_CALENDARIO : encola
  CONTENIDOS ||--o{ ARCHIVOS : puede_usar_portada
  DOCUMENTOS ||--o| ARCHIVOS : puede_respaldar
  SOLICITUDES_MATRICULACION ||--o{ SOLICITUD_MATRICULACION_DOCUMENTOS : declara
  PROFESIONALES ||--o{ SOLICITUDES_MATRICULACION : puede_nacer_de
  PROFESIONALES ||--o{ SUGERENCIAS : emite
```

El diagrama es lógico: no muestra `tenant_id` ni todos los índices/constraints. `contenidos` no tiene FK directa a `archivos` en una columna propia; la relación se materializa por metadata de `archivos` (`contexto`, `entidad_tipo`, `entidad_id`). Las etapas 4 y 5 no tienen tablas de historia clínica ni economía implementadas.

## Control plane (`public` y `app`)

### Registro de migraciones (`app`)

- `app.migraciones_globales(nombre, aplicada_en)`: migraciones globales aplicadas una vez por base.
- `app.migraciones_tenant(tenant_id, schema_nombre, nombre, aplicada_en)`: fan-out tenant aplicado por schema.

### Tenants

`public.tenants`:

- `id uuid`, `slug`, `nombre`, `tipo` (`colegio`/`servicio`), `zona_horaria` IANA;
- `schema_nombre`, `estado_provisionamiento` (`provisionando`, `activo`, `error_provisionamiento`, `suspendido`);
- timestamps y borrado lógico.

No guarda configuración operativa ni secretos: esa configuración vive en `<schema>.configuracion(datos)` cuando corresponde.

### Usuarios, validación y roles

`public.usuarios`:

- `id uuid` interno;
- `auth_proveedor` (`propio` en producción actual, `dev` en pruebas/desarrollo; el valor histórico/futuro puede convivir como dato);
- `username` único normalizado, `dni` normalizado opcional, `email` opcional, `nombre_visible`;
- `password_hash` argon2id, `password_actualizada_en`, `debe_ofrecer_cambio`, `intentos_fallidos`, `bloqueado_hasta`;
- `estado` (`pendiente`, `activo`, `suspendido` según reglas de control plane), `es_prueba`, timestamps y borrado lógico.

`public.usuario_institucion` relaciona usuario/tenant con `estado_validacion` (`pendiente`, `validado`, `rechazado`), quién validó/designó y timestamps. La validación activa al usuario por función de control plane.

`public.membresias` guarda una fila por rol de tenant: `tenant_id`, `user_id`, `rol`, `otorgado_por`, timestamps y borrado lógico. Roles tenant vigentes: `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente` como rol lógico. `administrador_plataforma` no es una membresía tenant: se registra en `roles_plataforma`.

`public.roles`, `public.permisos` y `public.rol_permiso` son catálogos de autorización como datos. La fuente de verdad editable es `src/modules/permisos/matriz.ts` y se sincroniza con `npm run db:migrate`.

### Auditoría y ruteo opaco

`public.auditoria_plataforma` registra eventos sin tenant, autenticación inicial y operaciones cross-tenant. Incluye actor/roles, acción, recurso, request, método, plantilla de ruta, status, resultado, IP, user agent, diff enmascarado/lista blanca y hash encadenado.

`public.ruteo_credenciales` mapea `token_hash` → tenant/credencial sin exponer el token ni permitir enumeración. `public.ruteo_oauth_calendario` mapea `state_hash` → tenant para el callback OAuth con vencimiento.

## Núcleo de cada schema tenant

- `configuracion(tenant_id, datos jsonb, timestamps)`: preferencias no secretas del tenant.
- `auditoria`: misma estructura conceptual que auditoría de plataforma, pero dentro del schema y para operaciones del tenant. Append-only en la operación normal.
- `idempotencia(tenant_id, clave, ruta, hash_cuerpo, status, respuesta, creada_en, expira_en)`: replay de mutaciones sensibles. Misma clave+ruta+cuerpo devuelve la respuesta original; mismo key con cuerpo distinto da conflicto.
- `validaciones_registro_usuario`: historial append-only de validaciones de registro (`validado`/`rechazado`), actor y motivo.

## Etapa 1: legajos, documentos y credenciales

### `profesionales`

Columnas principales:

- identidad del legajo: `id`, `tenant_id`, `user_id` nullable, `nombre_completo`, `nombre`, `apellido`, `matricula`;
- habilitación: `estado_habilitacion` (`habilitado`, `no_habilitado`, `pendiente`);
- perfil institucional: `fecha_alta_matricula`, `foto_url`, `lugar_atencion`, `datos jsonb`;
- `especialidades text[]` persiste como columna histórica/importable, pero no forma parte del contrato ni del perfil público por ADR 0022/etapa 9;
- `es_prueba` marca fixtures/cuentas ficticias excluidas de público/métricas/exportaciones;
- timestamps y borrado lógico.

`foto_url` es nullable y, cuando se edita por API, debe ser una URL válida HTTPS. No es una URL pública generada por R2. `datos` conserva claves de planillas no normalizadas para no perder información durante la conciliación.

`lugar_atencion` es texto libre operativo; no existe todavía una columna estructurada `localidad`. Decisión objetivo 2026-12-26 pendiente de implementación: la salida pública debe exponer solo una localidad minimizada y confiable en padrón/perfil, nunca el texto completo ni el domicilio exacto. La declaración jurada de consultorio/s o tratamientos a domicilio es otra pieza objetivo interna/legal, sin tablas ni endpoints implementados.

### `profesionales_datos_personales`

Una fila 1:1 por profesional con `dni`, `fecha_nacimiento`, `telefono`, `email`, `domicilio`, timestamps y borrado lógico. La separación permite políticas más restrictivas. La autoedición propia implementada solo escribe `fechaNacimiento`, `email`, `telefono` y `domicilio`; no escribe DNI.

### `tipos_documento` y `documentos`

`tipos_documento` es catálogo tenant-wide con `codigo`, `nombre`, `obligatorio`, timestamps y borrado lógico. No existe columna `activo`: vigente significa no eliminado lógicamente.

`documentos` representa una presentación real de respaldo, no un marcador de faltante:

- `profesional_id`, `tipo_documento_id`, `anio` opcional;
- `estado` (`presentado`, `aprobado`, `observado`, `rechazado`);
- `archivo_id` opcional hacia `archivos`, además del `storage_path` histórico/compatible;
- `motivo_revision`, `revisado_en`, `presentado_en`, timestamps y borrado lógico.

El faltante se deriva por ausencia de documento aprobado/vigente según el tipo obligatorio. La unicidad operativa evita más de una presentación activa por profesional/tipo/año en estados `presentado`, `aprobado` u `observado`.

### `formaciones`

`tipo` (`especializacion`, `diploma`, `curso`, `otro`), `titulo`, `institucion`, `fecha`, `anio`, `horas`, `detalle`, `documento_id` opcional y validación (`estado_validacion`: `pendiente`/`validada`, `validada_en`). El perfil público solo expone formación validada y la ordena por tipo (`especializacion`, `diploma`, `curso`, `otro`), luego `fecha` descendente con nulos al final y `titulo`.

### `credenciales`

`token_verificacion` opaco, `emitida_en`, `revocada_en`, profesional y tenant. El token no es la matrícula. La verificación pública usa hash/índice de ruteo y devuelve solo nombre, matrícula, habilitación y tenant. La revocación no borra físicamente la credencial.

## Archivos

`archivos` guarda metadata tenant:

- `contexto`, `entidad_tipo`, `entidad_id`;
- `nombre_original`, `mime_type`, `extension`, `tamano_bytes`, `sha256`;
- `ruta_relativa`/clave física, `subido_por`, timestamps.

El objeto binario no vive en Postgres. En desarrollo/test va a disco local; en producción a Cloudflare R2 privado. Las portadas de contenidos y los respaldos documentales referencian esta metadata. No hay URLs públicas ni firmadas.

## Etapa 2: agenda, pacientes y notificaciones

### Agenda

- `pacientes`: documento tipo/número, nombre y teléfono opcionales, timestamps y borrado lógico. No hay cuenta persistente de paciente implementada; el portal usa OTP.
- `horarios`: profesional, día de semana, hora inicio/fin en minutos, duración base de grilla, vigencia. No es una ocupación.
- `bloqueos`: profesional, intervalo y motivo.
- `turnos`: profesional, paciente, `inicio`/`fin`, `estado` implementado (`nuevo`, `reservado`, `confirmado`, `cancelado`), `origen` (`web`, `whatsapp`, `admin`), teléfono de contacto y `google_event_id`. En la implementación `reservado` existe por compatibilidad pero ninguna transición actual lo asigna; las reservas nacen `nuevo`. Decisión objetivo 2026-12-26 pendiente de migración: ciclo canónico `reservado`, `confirmado`, `realizado`, `vencido`, `modificado`, `cancelado`, con `nuevo → reservado` en datos existentes.
- `ocupaciones_agenda`: proyección de turno vigente o bloqueo. La restricción de exclusión impide solapes por profesional/tenant. Se mantiene por triggers/funciones y no es una tabla de edición manual.

### Notificaciones y canal del paciente

`notificaciones`: turno opcional, canal (`whatsapp`/`email` en el modelo), plantilla, destino, payload, `programada_para`, estado (`pendiente`, `enviada`, `fallida`, `cancelada`), intentos, `ultimo_error_codigo` y `enviada_en`. No guarda cuerpos sensibles innecesarios ni errores con datos personales.

`acciones_turno`: acción (`confirmar`/`reprogramar`), `token_hash`, vencimiento y uso único. El token claro solo viaja en el enlace/mensaje.

`otp_paciente`: documento, hash del código, vencimiento, intentos y uso. No persiste el OTP en claro.

`conversaciones_chatbot`: teléfono, paso, datos de máquina de estados, último mensaje y expiración de 15 minutos.

`webhook_eventos`: deduplicación por proveedor/evento/tenant.

## Google Calendar

- `conexiones_calendario`: profesional/user/proveedor, estado (`conectada`, `requiere_reconexion`, `desconectada`), cuenta/calendario de Google, scopes, fechas y último código de error.
- `conexiones_calendario_secretos`: refresh token cifrado, clave de datos envuelta, versión y estado de revocación. Separada de la fila visible de conexión.
- `oauth_inicios_calendario`: `state_hash`, verifier PKCE cifrado, vencimiento y uso único.
- `sincronizaciones_calendario`: outbox por turno/conexión con estado, evento externo, lease de worker, intentos, próxima ejecución y código de error.

Los access tokens no se persisten. Los eventos copiados a Google contienen solo título genérico, inicio, fin y zona horaria.

## Etapa 3: portal, matriculación y sugerencias

### `contenidos`

`tipo` (`autoridad`, `legislacion`, `curso`, `evento`), título, cuerpo, `publicado`, fechas de inicio/fin y `abierto_otras_provincias`, timestamps y borrado lógico. La regla impide marcar `abierto_otras_provincias` fuera de cursos/eventos. Las convocatorias/inscripciones a cursos no tienen tablas implementadas.

### `solicitudes_matriculacion`

Solicitud pública de recién egresado con nombre, email, teléfono, estado (`nueva`, `observada`, `aprobada`, `rechazada`), motivo de resolución, quién resolvió, cuándo y `profesional_id` resultante si se aprueba. Los antecedentes declarados van en `solicitud_matriculacion_documentos` con tipo (`especializacion`, `diploma`, `curso`, `otro`) y detalle. La aprobación crea el legajo en estado `pendiente`, sus datos personales mínimos y la precarga de cuenta profesional; no crea por sí sola una cuenta de usuario operativa. El detalle exacto del contrato está en OpenAPI.

### `sugerencias`

Queja/sugerencia interna: tipo (`queja`/`sugerencia`), texto, autor profesional, estado (`nueva`, `en_revision`, `respondida`, `cerrada`), respuesta, quién respondió y cierres. La migración posterior endureció su inmutabilidad/visibilidad según ADR 0024.

### `precargas_cuenta_profesional`

Precarga de email/profesional para la vinculación federada diseñada en ADR 0023: estado (`pendiente`, `vinculada`, `bloqueada`), usuario materializado, motivo de bloqueo y fecha. En producción actual no es una vía operativa de ingreso porque el driver propio no transporte identidad Google.

## Borrado lógico y excepciones

Tienen borrado lógico por helper las tablas de control plane principales y, en tenant: profesionales, datos personales, formaciones, tipos/documentos, credenciales, contenidos, pacientes, turnos, conexiones/sincronizaciones de calendario, solicitudes de matriculación y sus documentos declarados, y sugerencias. Las excepciones o casos especiales son deliberados:

- auditoría e historiales append-only no se editan ni borran en operación normal;
- idempotencia, OTP, acciones, webhooks, conversaciones, índices de ruteo y secretos/outbox operativos se purgan o resuelven por ciclo técnico;
- horarios, bloqueos, archivos y proyecciones de agenda tienen ciclo propio según endpoints/triggers; no asumir `eliminado_en` sin mirar la migración;
- `REVOKE DELETE` a `app_user` impide borrado físico donde el helper aplica.

## No implementado

No existen tablas productivas de:

- historias clínicas, entradas, fichas gráficas ni catálogos de afecciones (etapa 4);
- movimientos, cuotas ni economía (etapa 5);
- contratos/facturación de plataforma (etapa 6);
- tipos configurables de turno, validación manual de pacientes ni código de acceso único (iteración especificada de etapa 2);
- convocatorias/inscripciones a cursos (anexo de etapa 3).

Esos modelos en specs/anexos son diseño planificado, no estado real.
