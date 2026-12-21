# 04 — Modelo de datos ER

Estado: modelo aplicado y planificado documentado.  
Fecha: 2026-12-08. Nota de ubicación física agregada el 2026-12-10.

Las columnas aplicadas se verificaron en su momento contra `supabase/migrations/20261208120000_init_multitenant.sql` (línea legacy, hoy solo referencia histórica). Las marcadas “planificado” salen de specs y todavía no están migradas. Las FK entre tablas del tenant son compuestas `(tenant_id, id)` aunque el diagrama las resuma por la entidad. Las restricciones `UNIQUE (tenant_id, id)` que solo habilitan esas FK compuestas no se repiten como comentario cuando `id` ya está marcado `PK`; sí se comentan las unicidades compuestas de negocio.

**2026-12-10 — Ubicación física con ADR 0020.** Los diagramas de este documento describen el modelo lógico, no el schema físico. Desde la implementación de [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md): `tenants`, `membresias`, `usuarios`, `usuario_institucion`, catálogos de roles/permisos, `roles_plataforma`, la auditoría de plataforma y los índices opacos de ruteo viven en `public` (control plane); todas las tablas operativas dibujadas (profesionales, documentos, credenciales, contenidos, configuración, auditoría del tenant, idempotencia, validaciones y las planificadas de agenda/historia/finanzas) viven o vivirán en el schema `tenant_<slug_seguro>_<uuid12>` de cada institución, nunca en `public`. Las tablas de etapas no implementadas (turnos, pacientes, historia clínica, movimientos, cuotas y las de comisión por uso) todavía no existen en ningún schema. La verdad física está en `db/migrations/global/` y `db/migrations/tenant/`.

## Diagrama completo

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
  MEMBRESIAS {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "sin FK a auth.users; UK compuesta tenant+user+rol"
    text rol
    timestamptz created_at
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text matricula "UK compuesta tenant+matricula"
    text estado_habilitacion
    jsonb datos
    timestamptz created_at
    timestamptz updated_at
  }
  TIPOS_DOCUMENTO {
    uuid id PK
    uuid tenant_id FK
    text codigo "UK compuesta tenant+codigo"
    text nombre
    boolean obligatorio
    timestamptz created_at
    timestamptz updated_at
  }
  DOCUMENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid tipo_documento_id FK
    text estado
    smallint anio
    text storage_path
    timestamptz presentado_en
    timestamptz created_at
    timestamptz updated_at
  }
  CREDENCIALES {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text token_verificacion UK
    timestamptz emitida_en
    timestamptz revocada_en
    timestamptz created_at
  }
  PACIENTES {
    uuid id PK
    uuid tenant_id FK
    text documento_tipo
    text documento_numero "UK compuesta tenant+tipo+numero"
    text nombre_completo
    text telefono
    text foto_path
    timestamptz created_at
    timestamptz updated_at
  }
  HORARIOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    smallint dia_semana
    time hora_inicio
    time hora_fin
    smallint duracion_turno_minutos "planificado etapa 2"
    timestamptz created_at
    timestamptz updated_at
  }
  BLOQUEOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text motivo
    timestamptz created_at
    timestamptz updated_at
  }
  TURNOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid paciente_id FK
    timestamptz inicio
    timestamptz fin
    estado_turno estado
    text origen
    text telefono_contacto "planificado etapa 2"
    text google_event_id
    timestamptz created_at
    timestamptz updated_at
  }
  OCUPACIONES_AGENDA {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text origen
    uuid turno_id FK "nulo si origen bloqueo"
    uuid bloqueo_id FK "nulo si origen turno"
    timestamptz created_at
  }
  NOTIFICACIONES {
    uuid id PK
    uuid tenant_id FK
    uuid turno_id FK "nulo permitido"
    text canal
    text plantilla
    timestamptz programada_para
    text estado
    int intentos
    text ultimo_error
    timestamptz enviada_en
    timestamptz created_at
    timestamptz updated_at
  }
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
    timestamptz created_at
    timestamptz updated_at
  }
  HISTORIAS_CLINICAS {
    uuid id PK
    uuid tenant_id FK
    uuid paciente_id FK
    uuid profesional_id FK "UK compuesta tenant+paciente+profesional"
    timestamptz created_at
    timestamptz updated_at
  }
  ENTRADAS_HISTORIA {
    uuid id PK
    uuid tenant_id FK
    uuid historia_id FK
    uuid profesional_id FK
    text nota
    uuid corrige_entrada_id FK "planificado etapa 4"
    timestamptz created_at
    timestamptz updated_at
  }
  FICHAS_GRAFICAS {
    uuid id PK
    uuid tenant_id FK
    uuid entrada_id FK
    uuid profesional_id FK
    text zona "codigo de catalogo_zonas"
    text detalle
    timestamptz created_at
    timestamptz updated_at
  }
  MOVIMIENTOS {
    uuid id PK
    uuid tenant_id FK
    text tipo
    text concepto
    numeric monto
    date fecha
    timestamptz created_at
  }
  CUOTAS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text periodo "UK compuesta tenant+profesional+periodo"
    text estado
    numeric monto
    timestamptz created_at
    timestamptz updated_at
  }
  AUDITORIA {
    uuid id PK
    uuid tenant_id FK
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "planificado etapa 0"
    timestamptz ocurrido_en
  }
  IDEMPOTENCIA {
    uuid tenant_id PK, FK "PK compuesta tenant+clave"
    uuid clave PK "PK compuesta tenant+clave"
    text ruta
    text hash_cuerpo
    smallint status
    jsonb respuesta
    timestamptz creada_en
    timestamptz expira_en "planificado etapa 0"
  }
  ACCIONES_TURNO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid turno_id FK
    text accion
    text token_hash UK
    timestamptz expira_en
    timestamptz usado_en
    timestamptz created_at
  }
  WEBHOOK_EVENTOS {
    uuid tenant_id PK, FK "PK compuesta tenant+proveedor+evento"
    text proveedor PK "PK compuesta"
    text evento_id PK "PK compuesta"
    timestamptz recibido_en "planificado etapa 2"
  }
  CONEXIONES_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text proveedor
    text cuenta_google_id
    text email_cuenta "solo visible al profesional"
    text estado
    text google_calendar_id
    text scopes_concedidos
    timestamptz conectada_en
    timestamptz desconectada_en
  }
  CONEXIONES_CALENDARIO_SECRETOS {
    uuid tenant_id FK "planificado etapa 2"
    uuid conexion_id PK, FK
    bytea refresh_token_cifrado "nunca en claro"
    bytea clave_datos_envuelta
    text version_clave
    int version_secreto
    boolean revocacion_pendiente
    timestamptz revocacion_limite_en
  }
  OAUTH_INICIOS_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text state_hash UK
    bytea pkce_verifier_cifrado
    bytea clave_datos_envuelta
    timestamptz expira_en
    timestamptz usado_en
  }
  SINCRONIZACIONES_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid conexion_id FK
    uuid turno_id FK
    text estado
    text google_event_id "propuesto/confirmado"
    timestamptz turno_actualizado_en
    timestamptz reclamada_hasta
    int intentos
    timestamptz programada_para
    text ultimo_error_codigo
  }
  CATALOGO_VERSIONES {
    uuid id PK "planificado anexo 4A"
    text sistema
    text edicion "UK compuesta sistema+edicion"
    text fuente_url
    text archivo_sha256
    text atribucion
    boolean activa "una activa por sistema"
    timestamptz cargada_en
  }
  CATALOGO_CODIGOS {
    uuid id PK "planificado anexo 4A"
    uuid version_id FK
    text codigo "UK compuesta version+codigo"
    text titulo_oms
    text titulo_es
    boolean titulo_es_verificado
    text grupo
    boolean asignable
    text nota_oms
    text cie11_codigo "reservado nulo"
    text snomed_ct_id "reservado nulo"
  }
  CATALOGO_ZONAS {
    uuid id PK "planificado anexo 4A"
    text codigo UK
    text region
    text vista
    text tipo
    text nombre_es
    int orden
    boolean activa
  }
  CATALOGO_CODIGO_ZONAS_USUALES {
    uuid codigo_id PK, FK "PK compuesta"
    text tipo_zona PK "PK compuesta; no FK"
  }
  AFECCIONES_EVENTOS {
    uuid id PK "planificado anexo 4A"
    bigint seq UK
    uuid tenant_id FK
    uuid historia_id FK
    uuid afeccion_id "linaje del primer evento"
    text tipo
    uuid zona_id FK
    uuid codigo_id FK
    text lateralidad
    text severidad
    text nota
    text motivo
    uuid entrada_id FK "nulo; misma consulta"
    date fecha_atencion
    uuid profesional_id FK
    timestamptz creado_en
  }
  TENANTS ||--o{ MEMBRESIAS : "tiene"
  TENANTS ||--o{ PROFESIONALES : "agrupa"
  TENANTS ||--o{ DOCUMENTOS : "contiene"
  TENANTS ||--o{ CREDENCIALES : "emite"
  TENANTS ||--o{ HORARIOS : "contiene"
  TENANTS ||--o{ BLOQUEOS : "contiene"
  TENANTS ||--o{ TURNOS : "contiene"
  TENANTS ||--o{ OCUPACIONES_AGENDA : "contiene"
  TENANTS ||--o{ NOTIFICACIONES : "contiene"
  TENANTS ||--o{ HISTORIAS_CLINICAS : "contiene"
  TENANTS ||--o{ ENTRADAS_HISTORIA : "contiene"
  TENANTS ||--o{ FICHAS_GRAFICAS : "contiene"
  TENANTS ||--o{ CUOTAS : "contiene"
  TENANTS ||--o{ ACCIONES_TURNO : "contiene"
  TENANTS ||--o{ AFECCIONES_EVENTOS : "contiene"
  TENANTS ||--o{ TIPOS_DOCUMENTO : "define"
  TENANTS ||--o{ PACIENTES : "registra"
  TENANTS ||--o{ CONTENIDOS : "publica"
  TENANTS ||--o{ MOVIMIENTOS : "contabiliza"
  TENANTS ||--o{ AUDITORIA : "audita"
  TENANTS ||--o{ IDEMPOTENCIA : "guarda"
  TENANTS ||--o{ WEBHOOK_EVENTOS : "recibe"
  TENANTS ||--o{ CONEXIONES_CALENDARIO : "conecta"
  TENANTS ||--o{ OAUTH_INICIOS_CALENDARIO : "inicia"
  TENANTS ||--o{ SINCRONIZACIONES_CALENDARIO : "encola"
  PROFESIONALES ||--o{ DOCUMENTOS : "presenta"
  TIPOS_DOCUMENTO ||--o{ DOCUMENTOS : "clasifica"
  PROFESIONALES ||--o{ CREDENCIALES : "recibe"
  PROFESIONALES ||--o{ HORARIOS : "define"
  PROFESIONALES ||--o{ BLOQUEOS : "bloquea"
  PROFESIONALES ||--o{ TURNOS : "atiende"
  PACIENTES ||--o{ TURNOS : "reserva"
  PROFESIONALES ||--o{ OCUPACIONES_AGENDA : "ocupa"
  TURNOS |o--o{ OCUPACIONES_AGENDA : "origina"
  BLOQUEOS |o--o{ OCUPACIONES_AGENDA : "origina"
  TURNOS |o--o{ NOTIFICACIONES : "dispara"
  TURNOS ||--o{ ACCIONES_TURNO : "autoriza"
  PROFESIONALES ||--o{ CONEXIONES_CALENDARIO : "autoriza"
  PROFESIONALES ||--o{ OAUTH_INICIOS_CALENDARIO : "inicia"
  CONEXIONES_CALENDARIO ||--o| CONEXIONES_CALENDARIO_SECRETOS : "protege"
  CONEXIONES_CALENDARIO ||--o{ SINCRONIZACIONES_CALENDARIO : "usa"
  TURNOS ||--o{ SINCRONIZACIONES_CALENDARIO : "refleja"
  PACIENTES ||--o{ HISTORIAS_CLINICAS : "tiene"
  PROFESIONALES ||--o{ HISTORIAS_CLINICAS : "atiende"
  HISTORIAS_CLINICAS ||--o{ ENTRADAS_HISTORIA : "contiene"
  PROFESIONALES ||--o{ ENTRADAS_HISTORIA : "firma"
  ENTRADAS_HISTORIA |o--o{ ENTRADAS_HISTORIA : "corrige"
  ENTRADAS_HISTORIA ||--o{ FICHAS_GRAFICAS : "incluye"
  PROFESIONALES ||--o{ FICHAS_GRAFICAS : "registra"
  PROFESIONALES ||--o{ CUOTAS : "debe"
  CATALOGO_VERSIONES ||--o{ CATALOGO_CODIGOS : "publica"
  CATALOGO_CODIGOS ||--o{ CATALOGO_CODIGO_ZONAS_USUALES : "advierte"
  HISTORIAS_CLINICAS ||--o{ AFECCIONES_EVENTOS : "contiene"
  CATALOGO_ZONAS ||--o{ AFECCIONES_EVENTOS : "ubica"
  CATALOGO_CODIGOS ||--o{ AFECCIONES_EVENTOS : "clasifica"
  PROFESIONALES ||--o{ AFECCIONES_EVENTOS : "registra"
  ENTRADAS_HISTORIA |o--o{ AFECCIONES_EVENTOS : "acompaña"
```

## Plataforma y etapa 1

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
  MEMBRESIAS {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "sin FK a auth.users; UK compuesta tenant+user+rol"
    text rol
    timestamptz created_at
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text matricula "UK compuesta tenant+matricula"
    text estado_habilitacion
    jsonb datos
    timestamptz created_at
    timestamptz updated_at
  }
  TIPOS_DOCUMENTO {
    uuid id PK
    uuid tenant_id FK
    text codigo "UK compuesta tenant+codigo"
    text nombre
    boolean obligatorio
    timestamptz created_at
    timestamptz updated_at
  }
  DOCUMENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid tipo_documento_id FK
    text estado
    smallint anio
    text storage_path
    timestamptz presentado_en
    timestamptz created_at
    timestamptz updated_at
  }
  CREDENCIALES {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text token_verificacion UK
    timestamptz emitida_en
    timestamptz revocada_en
    timestamptz created_at
  }
  AUDITORIA {
    uuid id PK
    uuid tenant_id FK
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "planificado etapa 0"
    timestamptz ocurrido_en
  }
  IDEMPOTENCIA {
    uuid tenant_id PK, FK "PK compuesta tenant+clave"
    uuid clave PK "PK compuesta tenant+clave"
    text ruta
    text hash_cuerpo
    smallint status
    jsonb respuesta
    timestamptz creada_en
    timestamptz expira_en "planificado etapa 0"
  }
  TENANTS ||--o{ MEMBRESIAS : "tiene"
  TENANTS ||--o{ PROFESIONALES : "agrupa"
  TENANTS ||--o{ DOCUMENTOS : "contiene"
  TENANTS ||--o{ CREDENCIALES : "emite"
  TENANTS ||--o{ TIPOS_DOCUMENTO : "define"
  TENANTS ||--o{ AUDITORIA : "audita"
  TENANTS ||--o{ IDEMPOTENCIA : "guarda"
  PROFESIONALES ||--o{ DOCUMENTOS : "presenta"
  TIPOS_DOCUMENTO ||--o{ DOCUMENTOS : "clasifica"
  PROFESIONALES ||--o{ CREDENCIALES : "recibe"
```

## Agenda

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text matricula "UK compuesta tenant+matricula"
    text estado_habilitacion
    jsonb datos
    timestamptz created_at
    timestamptz updated_at
  }
  PACIENTES {
    uuid id PK
    uuid tenant_id FK
    text documento_tipo
    text documento_numero "UK compuesta tenant+tipo+numero"
    text nombre_completo
    text telefono
    text foto_path
    timestamptz created_at
    timestamptz updated_at
  }
  HORARIOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    smallint dia_semana
    time hora_inicio
    time hora_fin
    smallint duracion_turno_minutos "planificado etapa 2"
    timestamptz created_at
    timestamptz updated_at
  }
  BLOQUEOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text motivo
    timestamptz created_at
    timestamptz updated_at
  }
  TURNOS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    uuid paciente_id FK
    timestamptz inicio
    timestamptz fin
    estado_turno estado
    text origen
    text telefono_contacto "planificado etapa 2"
    text google_event_id
    timestamptz created_at
    timestamptz updated_at
  }
  OCUPACIONES_AGENDA {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    timestamptz inicio
    timestamptz fin
    text origen
    uuid turno_id FK "nulo si origen bloqueo"
    uuid bloqueo_id FK "nulo si origen turno"
    timestamptz created_at
  }
  NOTIFICACIONES {
    uuid id PK
    uuid tenant_id FK
    uuid turno_id FK "nulo permitido"
    text canal
    text plantilla
    timestamptz programada_para
    text estado
    int intentos
    text ultimo_error
    timestamptz enviada_en
    timestamptz created_at
    timestamptz updated_at
  }
  ACCIONES_TURNO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid turno_id FK
    text accion
    text token_hash UK
    timestamptz expira_en
    timestamptz usado_en
    timestamptz created_at
  }
  WEBHOOK_EVENTOS {
    uuid tenant_id PK, FK "PK compuesta tenant+proveedor+evento"
    text proveedor PK "PK compuesta"
    text evento_id PK "PK compuesta"
    timestamptz recibido_en "planificado etapa 2"
  }
  CONEXIONES_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text proveedor
    text cuenta_google_id
    text email_cuenta "solo visible al profesional"
    text estado
    text google_calendar_id
    text scopes_concedidos
    timestamptz conectada_en
    timestamptz desconectada_en
  }
  CONEXIONES_CALENDARIO_SECRETOS {
    uuid tenant_id FK "planificado etapa 2"
    uuid conexion_id PK, FK
    bytea refresh_token_cifrado "nunca en claro"
    bytea clave_datos_envuelta
    text version_clave
    int version_secreto
    boolean revocacion_pendiente
    timestamptz revocacion_limite_en
  }
  OAUTH_INICIOS_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid user_id FK
    uuid profesional_id FK
    text state_hash UK
    bytea pkce_verifier_cifrado
    bytea clave_datos_envuelta
    timestamptz expira_en
    timestamptz usado_en
  }
  SINCRONIZACIONES_CALENDARIO {
    uuid id PK "planificado etapa 2"
    uuid tenant_id FK
    uuid conexion_id FK
    uuid turno_id FK
    text estado
    text google_event_id "propuesto/confirmado"
    timestamptz turno_actualizado_en
    timestamptz reclamada_hasta
    int intentos
    timestamptz programada_para
    text ultimo_error_codigo
  }
  TENANTS ||--o{ PROFESIONALES : "agrupa"
  TENANTS ||--o{ HORARIOS : "contiene"
  TENANTS ||--o{ BLOQUEOS : "contiene"
  TENANTS ||--o{ TURNOS : "contiene"
  TENANTS ||--o{ OCUPACIONES_AGENDA : "contiene"
  TENANTS ||--o{ NOTIFICACIONES : "contiene"
  TENANTS ||--o{ ACCIONES_TURNO : "contiene"
  TENANTS ||--o{ PACIENTES : "registra"
  TENANTS ||--o{ WEBHOOK_EVENTOS : "recibe"
  TENANTS ||--o{ CONEXIONES_CALENDARIO : "conecta"
  TENANTS ||--o{ OAUTH_INICIOS_CALENDARIO : "inicia"
  TENANTS ||--o{ SINCRONIZACIONES_CALENDARIO : "encola"
  PROFESIONALES ||--o{ HORARIOS : "define"
  PROFESIONALES ||--o{ BLOQUEOS : "bloquea"
  PROFESIONALES ||--o{ TURNOS : "atiende"
  PACIENTES ||--o{ TURNOS : "reserva"
  PROFESIONALES ||--o{ OCUPACIONES_AGENDA : "ocupa"
  TURNOS |o--o{ OCUPACIONES_AGENDA : "origina"
  BLOQUEOS |o--o{ OCUPACIONES_AGENDA : "origina"
  TURNOS |o--o{ NOTIFICACIONES : "dispara"
  TURNOS ||--o{ ACCIONES_TURNO : "autoriza"
  PROFESIONALES ||--o{ CONEXIONES_CALENDARIO : "autoriza"
  PROFESIONALES ||--o{ OAUTH_INICIOS_CALENDARIO : "inicia"
  CONEXIONES_CALENDARIO ||--o| CONEXIONES_CALENDARIO_SECRETOS : "protege"
  CONEXIONES_CALENDARIO ||--o{ SINCRONIZACIONES_CALENDARIO : "usa"
  TURNOS ||--o{ SINCRONIZACIONES_CALENDARIO : "refleja"
```

## Portal

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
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
    timestamptz created_at
    timestamptz updated_at
  }
  TENANTS ||--o{ CONTENIDOS : "publica"
```

## Historia clínica y anexo 4A

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
  PACIENTES {
    uuid id PK
    uuid tenant_id FK
    text documento_tipo
    text documento_numero "UK compuesta tenant+tipo+numero"
    text nombre_completo
    text telefono
    text foto_path
    timestamptz created_at
    timestamptz updated_at
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text matricula "UK compuesta tenant+matricula"
    text estado_habilitacion
    jsonb datos
    timestamptz created_at
    timestamptz updated_at
  }
  HISTORIAS_CLINICAS {
    uuid id PK
    uuid tenant_id FK
    uuid paciente_id FK
    uuid profesional_id FK "UK compuesta tenant+paciente+profesional"
    timestamptz created_at
    timestamptz updated_at
  }
  ENTRADAS_HISTORIA {
    uuid id PK
    uuid tenant_id FK
    uuid historia_id FK
    uuid profesional_id FK
    text nota
    uuid corrige_entrada_id FK "planificado etapa 4"
    timestamptz created_at
    timestamptz updated_at
  }
  FICHAS_GRAFICAS {
    uuid id PK
    uuid tenant_id FK
    uuid entrada_id FK
    uuid profesional_id FK
    text zona "codigo de catalogo_zonas"
    text detalle
    timestamptz created_at
    timestamptz updated_at
  }
  CATALOGO_VERSIONES {
    uuid id PK "planificado anexo 4A"
    text sistema
    text edicion "UK compuesta sistema+edicion"
    text fuente_url
    text archivo_sha256
    text atribucion
    boolean activa "una activa por sistema"
    timestamptz cargada_en
  }
  CATALOGO_CODIGOS {
    uuid id PK "planificado anexo 4A"
    uuid version_id FK
    text codigo "UK compuesta version+codigo"
    text titulo_oms
    text titulo_es
    boolean titulo_es_verificado
    text grupo
    boolean asignable
    text nota_oms
    text cie11_codigo "reservado nulo"
    text snomed_ct_id "reservado nulo"
  }
  CATALOGO_ZONAS {
    uuid id PK "planificado anexo 4A"
    text codigo UK
    text region
    text vista
    text tipo
    text nombre_es
    int orden
    boolean activa
  }
  CATALOGO_CODIGO_ZONAS_USUALES {
    uuid codigo_id PK, FK "PK compuesta"
    text tipo_zona PK "PK compuesta; no FK"
  }
  AFECCIONES_EVENTOS {
    uuid id PK "planificado anexo 4A"
    bigint seq UK
    uuid tenant_id FK
    uuid historia_id FK
    uuid afeccion_id "linaje del primer evento"
    text tipo
    uuid zona_id FK
    uuid codigo_id FK
    text lateralidad
    text severidad
    text nota
    text motivo
    uuid entrada_id FK "nulo; misma consulta"
    date fecha_atencion
    uuid profesional_id FK
    timestamptz creado_en
  }
  TENANTS ||--o{ PROFESIONALES : "agrupa"
  TENANTS ||--o{ HISTORIAS_CLINICAS : "contiene"
  TENANTS ||--o{ ENTRADAS_HISTORIA : "contiene"
  TENANTS ||--o{ FICHAS_GRAFICAS : "contiene"
  TENANTS ||--o{ AFECCIONES_EVENTOS : "contiene"
  TENANTS ||--o{ PACIENTES : "registra"
  PACIENTES ||--o{ HISTORIAS_CLINICAS : "tiene"
  PROFESIONALES ||--o{ HISTORIAS_CLINICAS : "atiende"
  HISTORIAS_CLINICAS ||--o{ ENTRADAS_HISTORIA : "contiene"
  PROFESIONALES ||--o{ ENTRADAS_HISTORIA : "firma"
  ENTRADAS_HISTORIA |o--o{ ENTRADAS_HISTORIA : "corrige"
  ENTRADAS_HISTORIA ||--o{ FICHAS_GRAFICAS : "incluye"
  PROFESIONALES ||--o{ FICHAS_GRAFICAS : "registra"
  CATALOGO_VERSIONES ||--o{ CATALOGO_CODIGOS : "publica"
  CATALOGO_CODIGOS ||--o{ CATALOGO_CODIGO_ZONAS_USUALES : "advierte"
  HISTORIAS_CLINICAS ||--o{ AFECCIONES_EVENTOS : "contiene"
  CATALOGO_ZONAS ||--o{ AFECCIONES_EVENTOS : "ubica"
  CATALOGO_CODIGOS ||--o{ AFECCIONES_EVENTOS : "clasifica"
  PROFESIONALES ||--o{ AFECCIONES_EVENTOS : "registra"
  ENTRADAS_HISTORIA |o--o{ AFECCIONES_EVENTOS : "acompaña"
```

## Economía

```mermaid
erDiagram
  TENANTS {
    uuid id PK
    text slug UK
    text nombre
    text tipo
    text zona_horaria
    jsonb configuracion "preferencias no secretas"
    timestamptz created_at
    timestamptz updated_at
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id
    text nombre_completo
    text matricula "UK compuesta tenant+matricula"
    text estado_habilitacion
    jsonb datos
    timestamptz created_at
    timestamptz updated_at
  }
  MOVIMIENTOS {
    uuid id PK
    uuid tenant_id FK
    text tipo
    text concepto
    numeric monto
    date fecha
    timestamptz created_at
  }
  CUOTAS {
    uuid id PK
    uuid tenant_id FK
    uuid profesional_id FK
    text periodo "UK compuesta tenant+profesional+periodo"
    text estado
    numeric monto
    timestamptz created_at
    timestamptz updated_at
  }
  AUDITORIA {
    uuid id PK
    uuid tenant_id FK
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "planificado etapa 0"
    timestamptz ocurrido_en
  }
  TENANTS ||--o{ PROFESIONALES : "agrupa"
  TENANTS ||--o{ CUOTAS : "contiene"
  TENANTS ||--o{ MOVIMIENTOS : "contabiliza"
  TENANTS ||--o{ AUDITORIA : "audita"
  PROFESIONALES ||--o{ CUOTAS : "debe"
```

## Vistas y tablas excluidas

- `public.padron_publico` es una vista aplicada de la migración inicial. No se dibuja como entidad. Etapa 1 la elimina y la reemplaza por `app.padron_publico(p_tenant_id)` SECURITY DEFINER.
- `public.afecciones_vigentes` es una vista planificada del anexo 4A: último evento por `afeccion_id`, con estado derivado. No es una tabla.
- Las tablas de Google Calendar (`conexiones_calendario`, `conexiones_calendario_secretos`, `oauth_inicios_calendario` y `sincronizaciones_calendario`) se dibujan como planificadas porque PA-2.7 está resuelta. El anexo es la fuente normativa de columnas e invariantes; el diagrama muestra ciphertext solo por nombre de campo y nunca secretos.
- `catalogo_codigo_zonas_usuales.tipo_zona` no es FK a `catalogo_zonas`: guarda un tipo de zona para advertencias, según la spec.

## RLS y grants

| Tabla                           | Origen                            | tenant_id | RLS                                                                                    | Grants a app_user                                            |
| ------------------------------- | --------------------------------- | --------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `tenants`                       | migración inicial                 | sí        | tenant; SELECT solo del tenant                                                         | SELECT                                                       |
| `membresias`                    | migración inicial                 | sí        | tenant; SELECT                                                                         | SELECT                                                       |
| `profesionales`                 | migración inicial + roles etapa 1 | sí        | tenant + roles presidencia/secretaria/tesoreria; profesional propio SELECT planificado | SELECT INSERT UPDATE                                         |
| `tipos_documento`               | migración inicial + roles etapa 1 | sí        | tenant + roles; profesional SELECT planificado                                         | SELECT INSERT UPDATE                                         |
| `documentos`                    | migración inicial + roles etapa 1 | sí        | tenant + roles; profesional propio SELECT planificado                                  | SELECT INSERT UPDATE                                         |
| `credenciales`                  | migración inicial + roles etapa 1 | sí        | tenant + roles; profesional propio SELECT planificado                                  | SELECT INSERT UPDATE                                         |
| `pacientes`                     | migración inicial + etapas 2/4    | sí        | tenant; profesional solo por turno/historia; alta por DEFINER                          | SELECT INSERT UPDATE                                         |
| `horarios`                      | migración inicial + etapa 2       | sí        | tenant; profesional propio; SELECT pública limitada planificada                        | SELECT INSERT UPDATE DELETE                                  |
| `bloqueos`                      | migración inicial + etapa 2       | sí        | tenant; profesional propio                                                             | SELECT INSERT UPDATE DELETE                                  |
| `turnos`                        | migración inicial + etapa 2       | sí        | tenant; profesional propio o sistema                                                   | SELECT INSERT UPDATE                                         |
| `ocupaciones_agenda`            | migración inicial + etapa 2       | sí        | tenant; SELECT pública limitada planificada                                            | SELECT INSERT DELETE                                         |
| `notificaciones`                | migración inicial + etapa 2       | sí        | tenant; profesional propio o sistema                                                   | SELECT INSERT UPDATE                                         |
| `acciones_turno`                | spec etapa 2                      | sí        | tenant; profesional propio o sistema                                                   | SELECT INSERT UPDATE                                         |
| `webhook_eventos`               | spec etapa 2                      | sí        | tenant; profesional propio o sistema según spec                                        | SELECT INSERT                                                |
| `contenidos`                    | migración inicial + etapa 3       | sí        | tenant; publicado o presidencia/secretaria                                             | SELECT INSERT UPDATE DELETE                                  |
| `historias_clinicas`            | migración inicial + etapa 4       | sí        | tenant + profesional propio                                                            | SELECT INSERT; UPDATE aplicado inicial y revocado en etapa 4 |
| `entradas_historia`             | migración inicial + etapa 4       | sí        | tenant + profesional propio; append-only planificado                                   | SELECT INSERT; UPDATE inicial revocado                       |
| `fichas_graficas`               | migración inicial + etapa 4       | sí        | tenant + profesional propio; append-only planificado                                   | SELECT INSERT; UPDATE inicial revocado                       |
| `movimientos`                   | migración inicial + etapa 5       | sí        | tenant + tesoreria RESTRICTIVE planificada                                             | SELECT INSERT                                                |
| `cuotas`                        | migración inicial + etapa 5       | sí        | tenant + tesoreria RESTRICTIVE planificada                                             | SELECT INSERT UPDATE                                         |
| `auditoria`                     | spec etapa 0                      | sí        | tenant; SELECT solo presidencia; INSERT por tenant                                     | SELECT INSERT                                                |
| `idempotencia`                  | spec etapa 0                      | sí        | tenant                                                                                 | SELECT INSERT DELETE                                         |
| `catalogo_versiones`            | spec anexo 4A                     | no        | catálogo global SELECT true para app_user                                              | SELECT; sin INSERT/UPDATE/DELETE                             |
| `catalogo_codigos`              | spec anexo 4A                     | no        | catálogo global SELECT true para app_user                                              | SELECT; sin INSERT/UPDATE/DELETE                             |
| `catalogo_zonas`                | spec anexo 4A                     | no        | catálogo global SELECT true para app_user                                              | SELECT; sin INSERT/UPDATE/DELETE                             |
| `catalogo_codigo_zonas_usuales` | spec anexo 4A                     | no        | catálogo global SELECT true para app_user                                              | SELECT; sin INSERT/UPDATE/DELETE                             |
| `afecciones_eventos`            | spec anexo 4A                     | sí        | tenant + profesional mediante historia propia                                          | SELECT INSERT                                                |

## Funciones del schema app

SECURITY DEFINER, con `search_path` vacío y ejecución solo para `app_user` cuando la spec lo exige:

- `tenant_id_por_slug`
- `verificar_credencial`
- `membresias_de_usuario`
- `padron_publico`
- `profesionales_con_agenda`
- `reservar_turno`
- `notificaciones_vencidas`
- `resolver_accion_turno`
- `buscar_paciente_por_documento`
- `registrar_paciente`

Helpers SECURITY INVOKER de contexto: `current_tenant_id`, `current_profesional_id`, `current_user_id`, `current_roles` y `tiene_rol`.

## Lectura del modelo

- `auditoria`, `idempotencia`, `acciones_turno`, `webhook_eventos`, catálogos y `afecciones_eventos` son planificados.
- `horarios.duracion_turno_minutos`, `turnos.telefono_contacto` y `entradas_historia.corrige_entrada_id` son columnas nuevas planificadas.
- `ocupaciones_agenda` sostiene la exclusión gist por `(tenant_id, profesional_id, rango)`; es la garantía contra solapes.
- Las tablas de catálogo son globales, sin `tenant_id`, porque no tienen datos personales; la carga la hace el rol de migraciones y la API solo lee.

## Comisión por uso (planificada, etapa 6)

> **Planificada — no implementar hasta su aprobación (~1 año).** Ninguna de estas tablas existe ni se migra. Mismo esbozo que la [spec de la etapa 6](../specs/etapa-6-comision-por-uso.md). El monto mensual por asociado es un campo configurable, sin valor en el repositorio.

```mermaid
erDiagram
  TENANTS ||--o{ CONTRATO_PLATAFORMA : "firma (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ FACTURA_PLATAFORMA : "factura cada mes (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ FACTURA_PLATAFORMA_LINEAS : "detalla (planificado etapa 6)"
  FACTURA_PLATAFORMA ||--o{ PAGO_PLATAFORMA_EVENTOS : "registra pagos (planificado etapa 6)"
  PROFESIONALES |o--o{ FACTURA_PLATAFORMA_LINEAS : "asociado activo (planificado etapa 6)"
  TENANTS ||--o{ VALIDACIONES_REGISTRO_USUARIO : "valida usuarios (planificado etapa 6)"
  TENANTS |o--o{ AUDITORIA_PLATAFORMA : "eventos sobre un tenant (planificado etapa 6)"
  TENANTS ||--o{ SOLICITUDES_ALTA_SOCIO : "pide altas (planificado etapa 6)"
  CONTRATO_PLATAFORMA ||--o{ SOLICITUDES_ALTA_SOCIO : "incorpora socios (planificado etapa 6)"
  TENANTS {
    uuid id PK
  }
  PROFESIONALES {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "cuenta del matriculado, si tiene"
  }
  CONTRATO_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    text tipo_vigencia "semestral o anual"
    date fecha_inicio
    date fecha_fin
    numeric arancel_mensual_por_asociado "configurable, sin valor en el repo"
    text estado "borrador, vigente, finalizado (propuesto)"
    smallint dia_corte_altas "configurable, por defecto 15"
    timestamptz created_at
    timestamptz updated_at
  }
  FACTURA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    text periodo "mes facturado"
    integer asociados_activos "cantidad de líneas"
    timestamptz contado_en "corrida de conteo, días 1 a 7"
    text estado_pago "pendiente, en_proceso, pagada, rechazada, vencida, anulada"
    timestamptz emitida_en
  }
  FACTURA_PLATAFORMA_LINEAS {
    uuid id PK
    uuid tenant_id FK
    uuid factura_plataforma_id FK
    uuid profesional_id FK "opcional"
    uuid user_id "cuenta del asociado activo"
    text nombre_visible "foto del mes, sin datos reales en el repo"
    text matricula "foto del mes, si corresponde"
    text tipo_linea "conteo_mensual o alta_extraordinaria"
    uuid solicitud_alta_socio_id FK "si es alta_extraordinaria"
  }
  PAGO_PLATAFORMA_EVENTOS {
    uuid id PK
    uuid tenant_id FK
    uuid factura_plataforma_id FK
    text proveedor "mercado_pago"
    text id_evento_proveedor "idempotencia"
    text estado_informado
    timestamptz recibido_en
  }
  SOLICITUDES_ALTA_SOCIO |o--o{ FACTURA_PLATAFORMA_LINEAS : "alta extraordinaria (planificado etapa 6)"
  SOLICITUDES_ALTA_SOCIO {
    uuid id PK
    uuid tenant_id FK
    uuid contrato_plataforma_id FK
    uuid user_id "socio pedido"
    uuid profesional_id FK "opcional"
    uuid solicitada_por_user_id "administrador_institucion"
    timestamptz solicitada_en
    text estado "pendiente, aprobada, rechazada, anulada"
    uuid resuelta_por_user_id "administrador_plataforma"
    timestamptz resuelta_en
    text motivo "motivo del rechazo o la anulación, sin datos personales"
    text tipo_alta_calculado "alta_extraordinaria o desde_proximo_conteo"
  }
  VALIDACIONES_REGISTRO_USUARIO {
    uuid id PK
    uuid tenant_id FK
    uuid user_id "usuario validado"
    text accion "validado o revocado"
    text estado_resultante "pendiente, validado, revocado"
    uuid validado_por_user_id "quién validó"
    text validado_por_rol "administrador_institucion o secretaria"
    timestamptz ocurrido_en
  }
  ROLES_PLATAFORMA {
    uuid id PK
    uuid user_id "persona con rol de plataforma"
    text rol "administrador_plataforma"
    uuid asignado_por
    timestamptz asignado_en
    timestamptz revocado_en "nulo si sigue vigente"
  }
  AUDITORIA_PLATAFORMA {
    uuid id PK
    uuid tenant_id FK "opcional"
    text alcance "plataforma o tenant"
    uuid actor_user_id
    text actor_roles "array de roles"
    text accion
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "solo nombres de campos, RN-0.21"
    timestamptz ocurrido_en
  }
```

- `solicitudes_alta_socio`: solicitudes de alta de socios creadas por `administrador_institucion` y resueltas por `administrador_plataforma`, con estado, motivo y `tipo_alta_calculado` según el día de corte del contrato (`dia_corte_altas`, por defecto 15).
- `validaciones_registro_usuario`: historial de validaciones y revocaciones del registro de usuarios por `administrador_institucion` (planificado) o `secretaria`, con quién, con qué rol y cuándo. Separada de la habilitación de la etapa 1.
- `roles_plataforma`: asignaciones de `administrador_plataforma` a nivel plataforma, sin `tenant_id` (PA-6.6).
- `auditoria_plataforma`: misma estructura que `auditoria`, con `tenant_id` opcional y `alcance` (PA-6.8). `auditoria` no cambia.
- `factura_plataforma.contado_en`: momento de la corrida de conteo de los días 1 a 7 del mes.
- Acceso previsto: `administrador_plataforma` lee y escribe las tablas de plataforma y lee `auditoria_plataforma`; `presidencia`, `secretaria`, `tesoreria` y `administrador_institucion` del tenant solo leen contratos, facturas y líneas de su propio tenant, por RLS, y cada lectura se audita en `auditoria`.
- `cuotas` y `movimientos` de la etapa 5 no se relacionan con estas tablas.
