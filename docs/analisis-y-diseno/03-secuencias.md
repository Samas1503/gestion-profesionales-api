# 03 — Secuencias

> Estado: actualizado el 2026-12-23 contra el código. Cada diagrama describe el
> flujo real del runtime (services, functions SQL y workers implementados), no
> el diseño de las specs. Todos son flujos **[implementados]**. Los nombres de
> funciones SQL son los de las migraciones `db/migrations/global/` y
> `db/migrations/tenant/`; los no calificados viven en el schema tenant.
> Nota 2026-12-26: los estados de turno que aparecen en las secuencias (`nuevo`
> incluido) son los del runtime. El ciclo objetivo de ADR 0030/spec de etapa 2
> §17.3 todavía no está implementado y no reemplaza estas secuencias hasta la
> migración correspondiente.

## Ingreso con identificador y contraseña

`POST /v1/auth/ingreso` — driver `propio` (JWT HS256, 8 h). El 401 uniforme es
parte del diseño anti-enumeración.

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant API as AccesoController / IngresoService
    participant DB as Postgres (control plane)
    participant AUD as Auditoría plataforma

    C->>API: POST /v1/auth/ingreso {identificador, contrasena}
    API->>API: detectarIdentificador() (username / DNI / correo)
    API->>DB: runSinTenant: select app.buscar_acceso(tipo, valor)
    DB-->>API: fila de acceso o vacío
    alt identificador inexistente
        API->>API: verificarContrasena(hashFicticio, contrasena) (iguala tiempo)
    else identificador existente
        API->>API: verificarContrasena(password_hash argon2id, contrasena)
    end
    alt fallo (inexistente, contraseña errada, bloqueada o no activa)
        opt contraseña errada sin bloqueo vigente
            API->>DB: app.registrar_fallo_acceso(user_id) (5º intento → bloqueo 15 min)
        end
        API->>AUD: marca auth.login_fallido en la fila de solicitud
        API-->>C: 401 uniforme (problem+json)
    else éxito
        API->>DB: app.registrar_exito_acceso(user_id) (limpia contador y bloqueo)
        API->>API: firmar JWT HS256 (AUTH_JWT_SECRET, 8 h)
        API->>AUD: marca auth.login en la fila de solicitud
        API-->>C: 200 {accessToken, expiraEn, debeOfrecerCambio}
    end
```

## Request autenticado con resolución de tenant y contexto RLS

Flujo común de toda ruta interna. El schema lo resuelve el servidor; el cliente
nunca lo envía.

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant G as AutenticacionGuard / RolesGuard
    participant S as Service de dominio
    participant DB as Postgres (driver de base)

    C->>G: request con Bearer + X-Tenant-Slug
    G->>G: driver.verificar(token) → userId
    G->>DB: app.membresias_de_usuario(sub)
    DB-->>G: membresías validadas (tenant, rol)
    G->>G: selecciona membresía por X-Tenant-Slug#59; carga permisos efectivos y profesionalId
    G->>G: RolesGuard: ¿@RequierePermiso satisfecho? (deny-by-default)
    G->>S: invoca el service (contexto en AsyncLocalStorage)
    S->>DB: runEnTenant: BEGIN#59; resolve schema_nombre (tenant activo)
    DB->>DB: SET LOCAL ROLE app_user#59; set_config(tenant, user, roles, profesional, ver_eliminados)
    DB->>DB: search_path = <schema tenant>, app, public
    S->>DB: SQL de negocio (tablas tenant sin calificar#59; RLS aplica)
    opt escritura de dominio
        S->>DB: registrar_auditoria(...) en la misma transacción
    end
    DB-->>S: COMMIT
    S-->>C: respuesta (mapper con minimización)
```

## Verificación pública de credencial

`GET /v1/verificacion/:token` — 404 uniforme para formato inválido,
inexistente, revocada o tenant inactivo.

```mermaid
sequenceDiagram
    autonumber
    participant N as Navegador (QR)
    participant API as VerificacionController / CredencialesService
    participant CP as Control plane (public)
    participant TN as Schema tenant

    N->>API: GET /v1/verificacion/:token
    API->>API: ¿formato 43 chars base64url? — no: 404
    API->>CP: runSinTenant: tenant_id por sha256(token) en public.ruteo_credenciales
    CP-->>API: tenant_id o null (revocada e inexistente son indistinguibles)
    API->>TN: runEnTenantId: verificar_credencial(token)
    TN-->>API: nombre_completo, matricula, habilitado, tenant_nombre
    API-->>N: 200 mínimo (sin foto interna ni datos de legajo) o 404 uniforme
```

## Reserva pública de turno

`POST /v1/publico/:tenantSlug/turnos` — idempotencia obligatoria y concurrencia
resuelta por la exclusión gist.

```mermaid
sequenceDiagram
    autonumber
    participant P as Paciente (público)
    participant I as IdempotenciaReservaInterceptor
    participant API as TurnosService
    participant DB as Postgres (schema tenant)

    P->>I: POST .../turnos + Idempotency-Key + {profesionalId, documento, inicio, fin}
    I->>I: ¿clave registrada? replay → misma respuesta#59; cuerpo distinto → 409
    I->>API: reservar(...)
    API->>API: normalizar documento (DNI 7-8 dígitos) y teléfono E.164
    API->>DB: runSinTenant: app.tenant_id_por_slug(slug) (404 uniforme si no hay)
    API->>DB: runEnTenantId: BEGIN
    API->>DB: profesionalConAgenda() (habilitado con franjas#59; else 404)
    API->>DB: contexto temporal (zona del tenant, hoy, ahora)
    API->>API: validar ventana [hoy, hoy+15] e instante futuro
    API->>DB: existeOcupacion(profesional, inicio, fin) — sí: 409 TURNO_SUPERPUESTO
    API->>DB: disponibilidad(profesional, inicio, fin) — hueco exacto o 422 FUERA_DE_HORARIO
    API->>DB: turnos_de_documento(tipo, numero) — al tope (default 2): 422 TOPE_DE_TURNOS
    API->>DB: reservar_turno(...) upsert paciente + insert turno (estado nuevo, origen web)
    DB->>DB: trigger sincronizar_ocupacion_turno → ocupaciones_agenda
    Note over DB: carrera real: exclusion constraint 23P01 → una gana 201, la otra 409
    API->>DB: programar recordatorios 24 h / 2 h solo si caen en el futuro
    API->>DB: registrar_auditoria turno.crear (misma transacción)
    DB-->>API: COMMIT
    API-->>P: 201 {turnoId, inicio, fin, estado: nuevo, profesional}
```

## Portal del paciente: OTP y autogestión

```mermaid
sequenceDiagram
    autonumber
    participant P as Paciente
    participant API as PortalPacienteService
    participant DB as Postgres (schema tenant)
    participant W as Worker de notificaciones
    participant WA as WhatsApp (Meta)

    P->>API: POST .../paciente/otp {documento}
    API->>DB: crear_otp_paciente(tipo, numero, sha256(código), expira 10 min)
    DB-->>API: teléfono de turnos previos (o null)
    opt hay teléfono
        API->>DB: encolar notificación plantilla otp {codigo}
    end
    API-->>P: 202 vacío (siempre igual: anti-enumeración)
    W->>DB: procesar vencidas → enviar texto por proveedor
    W->>WA: mensaje con el código
    P->>API: POST .../paciente/sesion {documento, codigo}
    API->>DB: validar_otp_paciente (hash, ≤5 intentos, no vencido, un solo uso atómico)
    alt válido
        API->>API: firmar token de portal (30 min)
        API-->>P: 200 {tokenPortal, expiraEn}
    else inválido
        API-->>P: 401 uniforme
    end
    P->>API: GET .../mios (Bearer portal)
    API->>DB: turnos_de_documento (futuros no cancelados del documento del token)
    API-->>P: lista de turnos
    P->>API: POST .../mios/:id/reprogramar {inicio, fin}
    API->>DB: turno propio (ajeno → 404) + hueco exacto + reprogramar_turno
    API->>DB: registrar_auditoria turno.reprogramar via portal_paciente
    API-->>P: 200 turno actualizado (estado nuevo)
```

## Recordatorio, enlace firmado y webhook de WhatsApp

```mermaid
sequenceDiagram
    autonumber
    participant W as NotificacionesWorkerService
    participant DB as Postgres (schema tenant)
    participant M as Meta Cloud API
    participant P as Paciente
    participant WH as WhatsappWebhookService

    W->>DB: runSistema: notificaciones_vencidas(lote 50) por tenant activo
    W->>DB: turno vigente + crear acciones_turno (sha256 de tokens confirmar/reprogramar, expiran al inicio del turno)
    W->>M: enviarBotones(destino, texto + enlaces firmados)
    alt envío exitoso
        W->>DB: resolver_envio_notificacion(exito) solo si sigue pendiente (claim)
    else error reintentable
        W->>DB: reprogramar (5 min, 30 min, 2 h#59; máx. 3) o marcar fallida
    end
    M->>P: recordatorio con botones Confirmo / Reprogramar y enlaces web
    P->>M: pulsa Confirmo
    M->>WH: POST /v1/webhooks/whatsapp/:tenantSlug (firma X-Hub-Signature-256)
    WH->>WH: verificar HMAC sobre cuerpo crudo antes de parsear (401 si inválida)
    WH->>DB: registrar webhook_eventos (dedupe por id de evento)
    WH->>DB: resolver acción por sha256(token)#59; consumir_accion atómico (un solo uso)
    WH->>DB: confirmar_turno + auditoría (origen whatsapp_webhook)
    WH->>DB: encolar respuesta chatbot (texto de confirmación)
    WH-->>M: 200 {ok: true}
    opt paciente usa el enlace web en vez del botón
        P->>WH: POST .../turnos/acciones/:token
        WH->>DB: consumir atómico + confirmar/reprogramar (hueco validado antes de consumir)
        WH-->>P: 200 estado resultante (re-apertura idempotente#59; vencido/inexistente → 404)
    end
```

## Conexión de Google Calendar (OAuth + PKCE)

```mermaid
sequenceDiagram
    autonumber
    participant PR as Profesional
    participant API as CalendarioController / services
    participant CP as Control plane (public)
    participant DB as Postgres (schema tenant)
    participant G as Google

    PR->>API: POST /v1/agenda/calendario/conexion
    API->>API: exige integración configurada y sin conexión vigente (409/503)
    API->>DB: invalidar inicios previos no usados#59; insertar oauth_inicios_calendario (state_hash, verifier cifrado, expira 10 min)
    API->>CP: insertar public.ruteo_oauth_calendario (state_hash → tenant)
    API-->>PR: 200 {urlAutorizacion, expiraEn} (Cache-Control: no-store)
    PR->>G: autoriza en Google (redirect con code + state)
    G->>API: GET /v1/agenda/calendario/google/callback?code&state
    API->>CP: tenant por state_hash en ruteo_oauth_calendario (sin sesión)
    API->>DB: runSistema: marcar inicio usado ANTES del intercambio (anti-replay)
    API->>API: descifrar verifier PKCE
    API->>G: intercambio code → tokens (exige scope Calendar y refresh token)
    API->>G: crear/ubicar calendario de aplicación
    API->>DB: persistir conexión (refresh token cifrado con clave envuelta)#59; desconectar anteriores#59; borrar verifier
    API-->>PR: 302 al frontend configurado ?calendario=conectado|error (siempre opaco)
```

## Sincronización espejo de turnos (worker de calendario)

```mermaid
sequenceDiagram
    autonumber
    participant TR as Trigger de turnos
    participant DB as Postgres (schema tenant)
    participant W as CalendarioWorkerService
    participant G as Google Calendar

    TR->>DB: encolar_sincronizacion_turno en cada escritura de turno con conexión vigente
    loop cada intervalo (o worker-tick externo)
        W->>DB: tenants activos#59; por tenant: bajas de profesionales, limpieza OAuth, revocaciones
        W->>DB: reclamar pendiente con lease (tx corta, escritura condicionada)
        W->>G: upsert evento espejo mínimo (título fijo Turno, inicio/fin, zona) — fuera de transacción
        alt éxito
            W->>DB: confirmar en tx nueva solo si turno_actualizado_en no cambió#59; else reprogramar
        else error de Google
            W->>DB: reintento backoff (1 min → 15 min, máx. 6) o conexión requiere_reconexion
        end
    end
```

## Revisión documental con cascada a formación

```mermaid
sequenceDiagram
    autonumber
    participant S as Secretaría
    participant API as DocumentosService
    participant DB as Postgres (schema tenant)

    S->>API: POST /v1/documentos/:id/observar {motivo}
    API->>DB: runEnTenant: BEGIN
    API->>DB: documento en presentado o aprobado (else TRANSICION_INVALIDA)#59; motivo 2-500 chars
    API->>DB: update estado = observado, motivo_revision, revisado_en
    API->>DB: formaciones validadas con documento_id = id → estado_validacion = pendiente
    API->>DB: registrar_auditoria documento.observar (diff lista blanca, misma tx)
    DB-->>API: COMMIT
    API-->>S: 200 documento revisado
    Note over S,DB: El perfil público deja de mostrar esa formación (solo validadas) hasta revalidar con respaldo aprobado
```

## Aprobación de solicitud de matriculación

```mermaid
sequenceDiagram
    autonumber
    participant S as Secretaría
    participant API as SolicitudesMatriculacionService
    participant DB as Postgres (schema tenant)

    S->>API: POST /v1/solicitudes-matriculacion/:id/resolver {resolucion: aprobada, matricula}
    API->>API: validar combinación (matrícula solo en aprobación#59; motivo en observar/rechazar)
    API->>DB: runEnTenant: BEGIN#59; buscar solicitud FOR UPDATE
    API->>API: ya aprobada/rechazada → 409 SOLICITUD_YA_RESUELTA
    API->>DB: crearLegajoPorAprobacionEnTrx (legajo mínimo: nombre, matrícula, email, teléfono)
    API->>DB: update solicitud estado = aprobada, profesional_id, resuelta_por/en
    API->>DB: registrar_auditoria solicitud_matriculacion.resolver (misma tx)
    DB-->>API: COMMIT
    API-->>S: 200 solicitud resuelta con profesionalId
```

## Notas de lectura

- **Workers**: en proceso persistente corren por `setInterval` interno; en
  despliegues serverless un cron externo llama `POST /v1/interno/worker-tick`
  una vez por minuto con el header `x-worker-clave` (comparación de tiempo
  constante; sin clave configurada el endpoint responde 404). Un tick ejecuta
  un ciclo completo de notificaciones y de calendario.
- **SSE de disponibilidad**: el stream
  `GET /v1/publico/:tenantSlug/turnos/disponibilidad/eventos` no usa
  LISTEN/NOTIFY: cada conexión sondea la función `disponibilidad` cada ~5 s y
  emite `{profesionalId, fecha}` solo por las fechas cuyos huecos cambiaron,
  con heartbeat de comentario cada ~30 s.
- **Chatbot**: la máquina de estados vive en `conversaciones_chatbot` por
  (tenant, teléfono) con vigencia de 15 minutos. Las respuestas se encolan
  como notificaciones plantilla `chatbot` y salen por el mismo worker, con los
  mismos reintentos.
