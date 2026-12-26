# 04 — Modelo de datos ER

Estado: **verificado contra migraciones vigentes al 2026-12-23**.
Fuentes ejecutables: `db/migrations/global/` y `db/migrations/tenant/`. Este documento es un modelo de lectura; si difiere de una migración, se corrige el documento.

## 1. Convenciones de lectura

- Los diagramas muestran el modelo lógico implementado. No dibujan tablas de historia clínica, economía ni comisión porque **no existen** en la base actual.
- `TENANT_SCHEMA` no es una tabla: representa que las entidades operativas viven en el schema `tenant_<slug_seguro>_<uuid12>` de la institución. `public` contiene control plane y `app` funciones/registros internos.
- Toda tabla tenant lleva `tenant_id` con CHECK fijo del UUID de la institución. Las FK internas son compuestas `(tenant_id, id)` cuando cruzan entidades tenant; para legibilidad las relaciones se dibujan por la entidad.
- Las columnas comunes `created_at`, `updated_at` y, donde corresponde, `eliminado_en`, `eliminado_por`, `motivo_eliminacion` se resumen en el texto y no siempre se repiten en las entidades.
- Los tipos se simplifican a sintaxis compatible con Mermaid (`text_array` representa `text[]`). Los valores de CHECK se documentan debajo de cada diagrama.
- «Técnica» significa ciclo de idempotencia, token, OTP, webhook, outbox, secreto o proyección; no implica recurso restaurable por API.

## 2. Vista completa implementada

```mermaid
erDiagram
  TENANTS ||--o{ USUARIO_INSTITUCION : agrupa
  USUARIOS ||--o{ USUARIO_INSTITUCION : pertenece
  USUARIOS ||--o{ MEMBRESIAS : recibe_roles
  TENANTS ||--o{ MEMBRESIAS : contiene_roles
  ROLES ||--o{ MEMBRESIAS : clasifica
  ROLES ||--o{ ROL_PERMISO : tiene
  PERMISOS ||--o{ ROL_PERMISO : concede

  TENANTS ||--o{ PROFESIONALES : data_plane
  USUARIOS ||--o{ PROFESIONALES : puede_vincular
  PROFESIONALES ||--o| PROFESIONALES_DATOS_PERSONALES : tiene
  PROFESIONALES ||--o{ FORMACIONES : registra
  PROFESIONALES ||--o{ DOCUMENTOS : presenta
  TIPOS_DOCUMENTO ||--o{ DOCUMENTOS : clasifica
  DOCUMENTOS ||--o{ FORMACIONES : respalda
  ARCHIVOS ||--o{ DOCUMENTOS : puede_respaldar
  PROFESIONALES ||--o{ CREDENCIALES : emite

  PACIENTES ||--o{ TURNOS : reserva
  PROFESIONALES ||--o{ TURNOS : atiende
  PROFESIONALES ||--o{ HORARIOS : publica_grilla
  PROFESIONALES ||--o{ BLOQUEOS : bloquea
  TURNOS ||--o{ OCUPACIONES_AGENDA : ocupa
  BLOQUEOS ||--o{ OCUPACIONES_AGENDA : ocupa
  TURNOS ||--o{ NOTIFICACIONES : genera
  TURNOS ||--o{ ACCIONES_TURNO : habilita
  NOTIFICACIONES ||--o{ ACCIONES_TURNO : transporta

  PROFESIONALES ||--o{ CONEXIONES_CALENDARIO : conecta
  CONEXIONES_CALENDARIO ||--o| CONEXIONES_CALENDARIO_SECRETOS : cifra
  CONEXIONES_CALENDARIO ||--o{ SINCRONIZACIONES_CALENDARIO : encola
  TURNOS ||--o{ SINCRONIZACIONES_CALENDARIO : refleja
  PROFESIONALES ||--o{ OAUTH_INICIOS_CALENDARIO : inicia_oauth

  TENANTS ||--o{ CONTENIDOS : publica
  CONTENIDOS ||--o{ ARCHIVOS : portada_por_metadata
  SOLICITUDES_MATRICULACION ||--o{ SOLICITUD_MATRICULACION_DOCUMENTOS : declara
  SOLICITUDES_MATRICULACION ||--o| PROFESIONALES : puede_convertirse
  PROFESIONALES ||--o{ SUGERENCIAS : emite
  PROFESIONALES ||--o{ PRECARGAS_CUENTA_PROFESIONAL : precarga
```

Relaciones que no son FK directa:

- `CONTENIDOS` ↔ `ARCHIVOS` se materializa por `archivos.entidad_tipo = 'contenido'` y `archivos.entidad_id`; no hay `contenidos.portada_archivo_id`.
- `PACIENTES` no depende de un profesional; la relación asistencial se da a través de `TURNOS`.
- `PROFESIONALES.user_id` es una columna hacia la identidad de control plane, sin FK simple suficiente para el aislamiento tenant.

## 3. Control plane (`public` y `app`)

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    text schema_nombre
    text estado_provisionamiento
  }
  USUARIOS {
    uuid id PK
    text auth_proveedor
    text username UK
    text dni
    text email
    text nombre_visible
    text password_hash
    boolean debe_ofrecer_cambio
    smallint intentos_fallidos
    timestamptz bloqueado_hasta
    text estado
    boolean es_prueba
  }
  USUARIO_INSTITUCION {
    uuid tenant_id FK
    uuid user_id FK
    text estado_validacion
    uuid validado_por
    timestamptz validado_en
    uuid designado_por
  }
  MEMBRESIAS {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    text rol FK
    uuid otorgado_por
  }
  ROLES {
    text codigo PK
    text nombre
    text ambito
    smallint nivel
  }
  PERMISOS {
    text codigo PK
    smallint etapa
    text descripcion
  }
  ROL_PERMISO {
    text rol FK
    text permiso FK
    text alcance
  }
  ROLES_PLATAFORMA {
    uuid user_id FK
    text rol FK
  }
  AUDITORIA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    uuid actor_user_id
    text_array actor_roles
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    text origen
    text metodo
    text ruta
    smallint status
    text resultado
    inet ip
    jsonb diff
    timestamptz ocurrido_en
  }
  RUTEO_CREDENCIALES {
    text token_hash PK
    uuid tenant_id FK
    uuid credencial_id
    timestamptz revocado_en
  }
  RUTEO_OAUTH_CALENDARIO {
    text state_hash PK
    uuid tenant_id FK
    timestamptz expira_en
  }

  TENANTS ||--o{ USUARIO_INSTITUCION : agrupa
  USUARIOS ||--o{ USUARIO_INSTITUCION : pertenece
  USUARIO_INSTITUCION ||--o{ MEMBRESIAS : habilita
  TENANTS ||--o{ MEMBRESIAS : contiene
  USUARIOS ||--o{ MEMBRESIAS : recibe
  ROLES ||--o{ MEMBRESIAS : clasifica
  ROLES ||--o{ ROL_PERMISO : tiene
  PERMISOS ||--o{ ROL_PERMISO : concede
  USUARIOS ||--o{ ROLES_PLATAFORMA : plataforma
  TENANTS ||--o{ AUDITORIA_PLATAFORMA : puede_referenciar
  TENANTS ||--o{ RUTEO_CREDENCIALES : rutea
  TENANTS ||--o{ RUTEO_OAUTH_CALENDARIO : rutea
```

Valores principales:

- `tenants.tipo`: `colegio`, `servicio`.
- `tenants.estado_provisionamiento`: `provisionando`, `activo`, `error_provisionamiento`, `suspendido`.
- `usuarios.auth_proveedor`: `dev`, `supabase`, `propio`; producción usa `propio`.
- `usuarios.estado`: `pendiente`, `activo`, `suspendido`.
- `usuario_institucion.estado_validacion`: `pendiente`, `validado`, `rechazado`.
- Roles tenant: `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente`. `administrador_plataforma` vive en `roles_plataforma`.
- `rol_permiso.alcance`: `si`, `propio`, `a_definir`; ausencia y `a_definir` se resuelven como denegado.
- `membresias` tiene una fila por rol vigente o histórico; la unicidad parcial activa es `(tenant_id, user_id, rol)` solo cuando `eliminado_en IS NULL`.

Registro de migraciones en `app`: `migraciones_globales(nombre, aplicada_en)` y `migraciones_tenant(tenant_id, schema_nombre, nombre, aplicada_en)`. No son tablas de negocio.

## 4. Núcleo de cada schema tenant

```mermaid
erDiagram
  TENANT_SCHEMA ||--|| CONFIGURACION : contiene
  TENANT_SCHEMA ||--o{ AUDITORIA_TENANT : contiene
  TENANT_SCHEMA ||--o{ IDEMPOTENCIA : contiene
  TENANT_SCHEMA ||--o{ VALIDACIONES_REGISTRO_USUARIO : contiene

  CONFIGURACION {
    uuid tenant_id PK
    jsonb datos
  }
  AUDITORIA_TENANT {
    uuid id PK
    uuid tenant_id FK
    uuid actor_user_id
    text_array actor_roles
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle
    text origen
    text metodo
    text ruta
    smallint status
    text resultado
    inet ip
    jsonb diff
    timestamptz ocurrido_en
  }
  IDEMPOTENCIA {
    uuid tenant_id FK
    uuid clave
    text ruta
    text hash_cuerpo
    smallint status
    jsonb respuesta
    timestamptz creada_en
    timestamptz expira_en
  }
  VALIDACIONES_REGISTRO_USUARIO {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    text resultado
    uuid validado_por
    text validado_por_rol
    text motivo
    timestamptz creado_en
  }
```

- `AUDITORIA_TENANT` representa la tabla física `auditoria` dentro del schema tenant; el nombre se cambia en el diagrama para distinguirla de la de plataforma.
- Auditoría y validaciones son append-only en operación normal.
- `idempotencia` es técnica: mismo `Idempotency-Key`, ruta y hash de cuerpo devuelve la respuesta original; mismo key con otro cuerpo produce conflicto.

## 5. Legajos, documentos, formación, credenciales y archivos

```mermaid
erDiagram
  PROFESIONALES ||--o| PROFESIONALES_DATOS_PERSONALES : tiene
  PROFESIONALES ||--o{ FORMACIONES : registra
  PROFESIONALES ||--o{ DOCUMENTOS : presenta
  TIPOS_DOCUMENTO ||--o{ DOCUMENTOS : clasifica
  DOCUMENTOS ||--o{ FORMACIONES : respalda
  ARCHIVOS ||--o{ DOCUMENTOS : archivo_respaldo
  PROFESIONALES ||--o{ CREDENCIALES : emite

  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text nombre
    text apellido
    text matricula
    text estado_habilitacion
    date fecha_alta_matricula
    text foto_url
    text lugar_atencion
    jsonb datos
    text_array especialidades
    boolean es_prueba
  }
  PROFESIONALES_DATOS_PERSONALES {
    uuid tenant_id FK
    uuid profesional_id FK
    text dni
    date fecha_nacimiento
    text telefono
    text email
    text domicilio
  }
  TIPOS_DOCUMENTO {
    uuid id PK
    uuid tenant_id FK
    text codigo
    text nombre
    boolean obligatorio
  }
  DOCUMENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid tipo_documento_id FK
    text estado
    smallint anio
    uuid archivo_id FK
    text storage_path
    text motivo_revision
    timestamptz revisado_en
    timestamptz presentado_en
  }
  FORMACIONES {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text tipo
    text titulo
    text institucion
    date fecha
    smallint anio
    integer horas
    text detalle
    uuid documento_id FK
    text estado_validacion
    timestamptz validada_en
  }
  CREDENCIALES {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text token_verificacion
    timestamptz emitida_en
    timestamptz revocada_en
  }
  ARCHIVOS {
    uuid id PK
    uuid tenant_id FK
    text contexto
    text entidad_tipo
    uuid entidad_id
    text nombre_original
    text mime_type
    text extension
    integer tamano_bytes
    text sha256
    text ruta_relativa
    uuid subido_por
  }
```

Reglas físicas importantes:

- `profesionales.estado_habilitacion`: `habilitado`, `no_habilitado`, `pendiente`.
- `profesionales.especialidades` persiste como columna histórica/importable, pero no forma parte del contrato público ni del perfil por ADR 0022/etapa 9.
- `profesionales.lugar_atencion` es texto libre y no se publica completo. Objetivo pendiente 2026-12-26: derivar/estructurar una `localidad` minimizada para padrón/perfil y agregar el modelo de declaración jurada interna de consultorio/s o tratamientos a domicilio; ninguna de esas tablas/columnas existe todavía en este ER físico.
- `documentos.estado`: `presentado`, `aprobado`, `observado`, `rechazado`. No existen filas `faltante`: el faltante se deriva por ausencia de documento aprobado.
- Índice único parcial `documentos_activo_unico`: una sola fila vigente por tenant/profesional/tipo/año normalizado en estados `presentado`, `aprobado` u `observado`.
- `formaciones.tipo`: `especializacion`, `diploma`, `curso`, `otro`; `estado_validacion`: `pendiente`, `validada`. El perfil público solo expone validadas.
- `credenciales.token_verificacion` es opaco; el índice de ruteo público guarda hash, no el token.
- `archivos` guarda metadata; el objeto binario está en disco local en desarrollo/test o Cloudflare R2 privado en producción. No hay borrado lógico ni endpoint de eliminación implementado.

## 6. Agenda, pacientes, notificaciones y portal del paciente

```mermaid
erDiagram
  PROFESIONALES ||--o{ HORARIOS : grilla
  PROFESIONALES ||--o{ BLOQUEOS : bloquea
  PROFESIONALES ||--o{ TURNOS : atiende
  PACIENTES ||--o{ TURNOS : reserva
  TURNOS ||--o{ OCUPACIONES_AGENDA : ocupa
  BLOQUEOS ||--o{ OCUPACIONES_AGENDA : ocupa
  TURNOS ||--o{ NOTIFICACIONES : genera
  TURNOS ||--o{ ACCIONES_TURNO : habilita
  NOTIFICACIONES ||--o{ ACCIONES_TURNO : transporta

  PACIENTES {
    uuid id PK
    uuid tenant_id FK
    text documento_tipo
    text documento_numero
    text nombre_completo
    text telefono
  }
  HORARIOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    smallint dia_semana
    smallint hora_inicio_min
    smallint hora_fin_min
    smallint duracion_turno_minutos
    date vigencia_desde
    date vigencia_hasta
  }
  BLOQUEOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text motivo
  }
  TURNOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid paciente_id FK
    timestamptz inicio
    timestamptz fin
    text estado
    text origen
    text telefono_contacto
    text google_event_id
  }
  OCUPACIONES_AGENDA {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text origen
    uuid turno_id FK
    uuid bloqueo_id FK
  }
  NOTIFICACIONES {
    uuid id PK
    uuid tenant_id FK
    uuid turno_id FK
    text canal
    text plantilla
    text destino
    jsonb payload
    timestamptz programada_para
    text estado
    integer intentos
    text ultimo_error_codigo
    timestamptz enviada_en
  }
  ACCIONES_TURNO {
    uuid id PK
    uuid tenant_id FK
    uuid turno_id FK
    uuid notificacion_id FK
    text accion
    text token_hash
    timestamptz expira_en
    timestamptz usado_en
  }
  OTP_PACIENTE {
    uuid id PK
    uuid tenant_id FK
    text documento_tipo
    text documento_numero
    text codigo_hash
    timestamptz expira_en
    smallint intentos
    timestamptz usado_en
  }
  CONVERSACIONES_CHATBOT {
    uuid id PK
    uuid tenant_id FK
    text telefono
    text paso
    jsonb datos
    timestamptz ultimo_mensaje_en
    timestamptz expira_en
  }
  WEBHOOK_EVENTOS {
    uuid tenant_id FK
    text proveedor
    text evento_id
    timestamptz recibido_en
  }
```

Reglas físicas importantes:

- `turnos.estado` implementado hoy: `nuevo`, `reservado`, `confirmado`, `cancelado`. `reservado` queda por compatibilidad SQL, pero el camino implementado inserta `nuevo`. Decisión objetivo 2026-12-26 todavía no migrada: eliminar `nuevo`, usar `reservado` como inicial y agregar `realizado`, `vencido`, `modificado`; ver spec de etapa 2 §17.3.
- `turnos.origen`: `web`, `whatsapp`, `admin`.
- `ocupaciones_agenda` es proyección: una exclusión `tstzrange(inicio, fin, '[)')` impide solapes por tenant/profesional. No tiene `vigente` ni borrado lógico; los triggers borran e insertan filas al cambiar turno/bloqueo.
- `horarios` y `bloqueos` no tienen borrado lógico. Reemplazar horarios elimina físicamente la colección previa en la transacción; borrar un bloqueo también es físico. Es deuda frente a ADR 0014.
- `notificaciones.canal`: `whatsapp`, `email` a nivel SQL; el envío real implementado es WhatsApp/Meta o simulado. Estados: `pendiente`, `enviada`, `fallida`, `cancelada`.
- `acciones_turno.accion`: `confirmar`, `reprogramar`; guarda solo `token_hash`.
- `otp_paciente` guarda hash, vencimiento, intentos y uso. No hay cuenta persistente de paciente ni `pacientes.user_id`.
- `conversaciones_chatbot` expira a los 15 minutos de inactividad.
- `webhook_eventos` deduplica por tenant/proveedor/evento.

## 7. Integración Google Calendar

```mermaid
erDiagram
  PROFESIONALES ||--o{ CONEXIONES_CALENDARIO : conecta
  USUARIOS ||--o{ CONEXIONES_CALENDARIO : autoriza
  CONEXIONES_CALENDARIO ||--o| CONEXIONES_CALENDARIO_SECRETOS : secreto
  PROFESIONALES ||--o{ OAUTH_INICIOS_CALENDARIO : inicia
  CONEXIONES_CALENDARIO ||--o{ SINCRONIZACIONES_CALENDARIO : encola
  TURNOS ||--o{ SINCRONIZACIONES_CALENDARIO : refleja

  CONEXIONES_CALENDARIO {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text proveedor
    text estado
    text cuenta_google_id
    text email_cuenta
    text google_calendar_id
    text_array scopes
    timestamptz conectada_en
    timestamptz desconectada_en
    text ultimo_error_codigo
  }
  CONEXIONES_CALENDARIO_SECRETOS {
    uuid tenant_id FK
    uuid conexion_id FK
    bytea refresh_token_cifrado
    bytea clave_datos_envuelta
    integer version_clave
    integer version_secreto
    boolean revocacion_pendiente
    timestamptz proxima_revocacion_en
  }
  OAUTH_INICIOS_CALENDARIO {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text state_hash
    bytea pkce_verifier_cifrado
    bytea clave_datos_envuelta
    timestamptz expira_en
    timestamptz usado_en
  }
  SINCRONIZACIONES_CALENDARIO {
    uuid id PK
    uuid tenant_id FK
    uuid conexion_id FK
    uuid turno_id FK
    text estado
    text google_event_id
    timestamptz turno_actualizado_en
    timestamptz reclamada_en
    timestamptz reclamada_hasta
    integer intentos
    timestamptz programada_para
    text ultimo_error_codigo
  }
```

Reglas físicas importantes:

- `conexiones_calendario.estado`: `conectada`, `requiere_reconexion`, `desconectada`; la API expone `desconectada` como ausencia de conexión.
- Una sola conexión vigente por profesional (`conectada`/`requiere_reconexion`).
- Los access tokens no se persisten; el refresh token y el verifier PKCE se guardan cifrados con clave de datos envuelta.
- `sincronizaciones_calendario.estado`: `pendiente`, `enviada`, `fallida`, `cancelada`. Es outbox con lease e idempotencia por `google_event_id` opaco; como máximo una pendiente por turno.
- Los eventos copiados a Google contienen título genérico, inicio, fin y zona horaria; nunca datos del paciente.

## 8. Portal institucional, matriculación, sugerencias y precargas

```mermaid
erDiagram
  TENANTS ||--o{ CONTENIDOS : publica
  CONTENIDOS ||--o{ ARCHIVOS : portada_por_metadata
  SOLICITUDES_MATRICULACION ||--o{ SOLICITUD_MATRICULACION_DOCUMENTOS : declara
  SOLICITUDES_MATRICULACION ||--o| PROFESIONALES : resolucion
  PROFESIONALES ||--o{ SUGERENCIAS : emite
  PROFESIONALES ||--o{ PRECARGAS_CUENTA_PROFESIONAL : precarga

  CONTENIDOS {
    uuid id PK
    uuid tenant_id FK
    text tipo
    text titulo
    text cuerpo
    boolean publicado
    timestamptz inicio
    timestamptz fin
    boolean abierto_otras_provincias
  }
  SOLICITUDES_MATRICULACION {
    uuid id PK
    uuid tenant_id FK
    text nombre_completo
    text email
    text telefono
    text estado
    text motivo_resolucion
    uuid resuelta_por
    timestamptz resuelta_en
    uuid profesional_id FK
  }
  SOLICITUD_MATRICULACION_DOCUMENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid solicitud_id FK
    text tipo
    text detalle
  }
  SUGERENCIAS {
    uuid id PK
    uuid tenant_id FK
    text tipo
    text texto
    uuid autor_profesional_id FK
    text estado
    text respuesta
    uuid respondida_por
    timestamptz respondida_en
    timestamptz cerrada_en
  }
  PRECARGAS_CUENTA_PROFESIONAL {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text email
    text estado
    uuid user_id
    text motivo_bloqueo
    timestamptz vinculada_en
  }
```

Reglas físicas importantes:

- `contenidos.tipo`: `autoridad`, `legislacion`, `curso`, `evento`. `abierto_otras_provincias` solo puede ser verdadero en cursos/eventos. No hay tablas de convocatorias ni inscripciones implementadas.
- `solicitudes_matriculacion.estado`: `nueva`, `observada`, `aprobada`, `rechazada`. La aprobación crea legajo en estado `pendiente`, datos personales mínimos y precarga; no crea una cuenta operativa por sí sola.
- `solicitud_matriculacion_documentos.tipo` usa los mismos tipos de formación (`especializacion`, `diploma`, `curso`, `otro`); son antecedentes declarados, no adjuntos binarios.
- `sugerencias.tipo`: `queja`, `sugerencia`; `estado`: `nueva`, `en_revision`, `respondida`, `cerrada`.
- `precargas_cuenta_profesional.estado`: `pendiente`, `vinculada`, `bloqueada`. Implementa la base de ADR 0023, pero no es vía operativa de ingreso con el driver `propio` actual.

## 9. Borrado lógico y unicidad

Tablas tenant con la convención aplicada: `profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales`, `contenidos`, `pacientes`, `turnos`, `conexiones_calendario`, `sincronizaciones_calendario`, `solicitudes_matriculacion`, `solicitud_matriculacion_documentos`, `sugerencias`.

Excepciones físicas verificadas: `archivos`, `horarios`, `bloqueos`, `ocupaciones_agenda`, `notificaciones`, `acciones_turno`, `otp_paciente`, `conversaciones_chatbot`, `webhook_eventos`, `idempotencia`, `validaciones_registro_usuario`, `oauth_inicios_calendario`, `conexiones_calendario_secretos` y las tablas de auditoría.

La convención y las desviaciones se detallan en [el anexo de borrado lógico](../specs/etapa-0-anexo-borrado-logico.md). La lista corta del helper TypeScript no es inventario del schema.

## 10. RLS y grants

Patrón implementado:

1. `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY` en tablas tenant.
2. Política de aislamiento `tenant_id = app.current_tenant_id()` para `app_user`.
3. Políticas restrictivas por rol/alcance encima del aislamiento.
4. `GRANT` explícito solo a `app_user`; sin acceso para `anon` ni `authenticated`.
5. Funciones públicas o de negocio `SECURITY DEFINER` con `search_path = ''`, `REVOKE` de público y políticas `*_definidor` para poder leer bajo FORCE RLS sin convertir al rol runtime en owner.
6. Transacciones con `SET LOCAL ROLE app_user`, settings de tenant/usuario/roles/profesional y `search_path` transaccional `<schema>,app,public`.

Los detalles de amenazas y mitigaciones están en [seguridad/modelo-de-seguridad.md](../seguridad/modelo-de-seguridad.md).

## 11. Funciones SQL vigentes relevantes

- Control plane: `app.current_tenant_id`, `app.current_user_id`, `app.current_roles`, `app.current_profesional_id`, `app.ver_eliminados`, `app.tiene_rol`, `app.membresias_de_usuario`, `app.es_administrador_plataforma`, `app.tenant_id_por_slug`, `app.sha256_seguro`.
- Funciones públicas en cada schema tenant: `padron_publico`, `perfiles_publicos`, `perfil_publico`, `formaciones_publicas`, `contenidos_publicos`, `contenido_publico`, `contenido_portada`, `verificar_credencial` y funciones de agenda/portal.
- Agenda: `reservar_turno`, `confirmar_turno`, `cancelar_turno`, `reprogramar_turno`, disponibilidad y helpers de OTP/acciones.
- Google/vinculación: `completar_vinculacion_google` y funciones internas de ruteo/calendario.

La lista exacta y firma están en migraciones; no copiar nombres desde diagramas sin verificar el archivo vigente.

## 12. No implementado en la base actual

No existen tablas productivas de:

- historia clínica, entradas, fichas, afecciones ni catálogos clínicos (etapa 4);
- movimientos, cuotas ni economía (etapa 5);
- contratos/facturación/comisión de plataforma (etapa 6);
- tipos configurables de turno, validación manual de pacientes ni código de acceso único (iteración especificada de etapa 2);
- convocatorias e inscripciones a cursos (anexo de etapa 3).

Los modelos de esas etapas en specs son diseño planificado y no deben interpretarse como ER aplicado.
