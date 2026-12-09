# 03 — Secuencias

Estado: análisis documentado.  
Fecha: 2026-12-08.

Las rutas siguen las specs. Las diferencias con el YAML vigente están en [Notas de coherencia](README.md#notas-de-coherencia).

## Login, sesión y contexto de tenant en RLS

```mermaid
sequenceDiagram
  autonumber
  actor U as Usuario
  participant B as Navegador
  participant SA as Supabase Auth
  participant API as API NestJS
  participant DB as Neon Postgres

  U->>B: Inicia sesión
  B->>SA: Login
  SA-->>B: JWT firmado ES256/RS256
  B->>API: GET /v1/auth/me + Authorization + X-Tenant-Slug opcional
  API->>SA: Consulta JWKS cacheada
  Note over API,SA: Cache ≤ 10 min, alg ES256/RS256, iss, aud y exp obligatorios
  API->>API: AuthGuard valida firma y claims
  API->>DB: app.membresias_de_usuario(sub)
  DB-->>API: tenant, roles y profesionalId
  alt varias membresías y sin selector
    API-->>B: 400 TENANT_REQUERIDO
  else selector sin membresía
    API-->>B: 403 SIN_PERMISO
  else tenant resuelto
    API->>API: RolesGuard evalúa la ruta
    API->>API: TransactionRunner.runEnTenant
    API->>DB: BEGIN
    API->>DB: set_config tenant, user, roles y profesional en una sentencia
    Note over API,DB: Los cuatro set_config usan true dentro de la transacción, false está prohibido por el pooler
    API->>DB: Consulta de sesión bajo RLS
    DB-->>API: Filas del tenant
    API->>DB: COMMIT
    API-->>B: 200 Sesion
  end
  Note over API: user_metadata nunca se lee para autorizar
```

## Alta de matriculado

```mermaid
sequenceDiagram
  autonumber
  actor S as Secretaría
  participant API as API NestJS
  participant DB as Neon Postgres

  S->>API: POST /v1/profesionales con ProfesionalAlta
  API->>API: AuthGuard, RolesGuard y ValidationPipe
  API->>DB: BEGIN + contexto RLS
  API->>DB: INSERT profesionales
  alt matrícula repetida en tenant
    DB-->>API: unique violation
    API->>DB: ROLLBACK
    API-->>S: 409 MATRICULA_DUPLICADA
  else alta válida
    DB-->>API: profesional insertado
    API->>DB: INSERT auditoria profesional.registrar
    API->>DB: COMMIT
    API-->>S: 201 ProfesionalDetalle
  end
  Note over API,DB: La auditoría queda en la misma transacción que el alta
```

## Emisión de credencial

```mermaid
sequenceDiagram
  autonumber
  actor S as Secretaría
  participant API as API NestJS
  participant DB as Neon Postgres

  S->>API: POST /v1/profesionales/{id}/credencial
  API->>DB: BEGIN + contexto RLS
  API->>DB: Lee profesional y configuración del tenant
  alt urlVerificacionBase ausente o inválida
    API->>DB: ROLLBACK
    API-->>S: 422 CONFIGURACION_INCOMPLETA
  else configuración válida
    API->>API: Genera token de 32 bytes base64url
    API->>DB: UPDATE credencial vigente SET revocada_en
    API->>DB: INSERT credencial nueva
    API->>DB: INSERT auditoria credencial.emitir
    API->>DB: COMMIT
    API-->>S: 201 CredencialDetalle + Cache-Control no-store
  end
  Note over API: urlVerificacion = base configurada + barra + token, el token no viaja suelto
```

## Verificación pública directa desde el navegador

```mermaid
sequenceDiagram
  autonumber
  actor P as Público
  participant B as Navegador
  participant VP as Proxy de Vercel
  participant API as API NestJS
  participant DB as Neon Postgres

  P->>B: Escanea el QR
  B->>VP: GET /v1/verificacion/{token}
  VP->>API: Reenvía request y sobrescribe X-Forwarded-For con la IP pública del cliente
  Note over VP,API: TRUST_PROXY=1, la clave es req.ip, ningún otro header de IP se acepta, según RN-0.23
  API->>API: CORS: origen permitido y credentials false
  alt origen no permitido por navegador
    API-->>B: respuesta sin acceso CORS
  end
  API->>API: Throttler verificacion por req.ip
  alt límite superado
    API-->>B: 429 DEMASIADAS_SOLICITUDES + Retry-After
  else dentro del límite
    API->>API: Valida formato del token (43 caracteres base64url)
    alt formato inválido
      API-->>B: 404 NO_ENCONTRADO uniforme, sin consultar la base
    else formato válido
      API->>DB: runSinTenant + app.verificar_credencial(token)
      alt token vigente
        DB-->>API: nombre, matrícula, habilitado y tenant
        API-->>B: 200 con exactamente 4 claves
      else desconocido o revocado
        DB-->>API: sin fila
        API-->>B: 404 NO_ENCONTRADO uniforme
      end
    end
  end
  API-->>B: Cache-Control no-store + X-Robots-Tag noindex
  Note over B,API: RN-0.37: llamada directa del navegador, sin X-Tenant-Slug y control real por IP
  Note over P,API: HU-0.14: aunque el cliente falsifique X-Forwarded-For o X-Real-IP, la clave sigue siendo req.ip y recibe 429 al superar el límite
```

## Reserva de turno

```mermaid
sequenceDiagram
  autonumber
  actor P as Público
  participant B as Navegador
  participant API as API NestJS
  participant DB as Neon Postgres

  B->>API: GET /v1/publico/{tenantSlug}/turnos/profesionales
  API->>DB: app.profesionales_con_agenda(tenant)
  DB-->>API: profesionales habilitados con franja
  API-->>B: 200 Pagina ProfesionalAgenda
  B->>API: GET /v1/publico/{tenantSlug}/turnos/disponibilidad
  API->>DB: Calcula horarios menos ocupaciones y pasado
  DB-->>API: huecos exactos
  API-->>B: 200 Disponibilidad
  B->>API: POST /v1/publico/{tenantSlug}/turnos + Idempotency-Key
  API->>DB: Busca idempotencia por tenant, clave y ruta
  alt misma clave y mismo cuerpo
    DB-->>API: respuesta guardada
    API-->>B: respuesta guardada
  else misma clave y cuerpo distinto
    API-->>B: 409 IDEMPOTENCIA_CONFLICTO
  else falta la clave requerida
    API-->>B: 428 IDEMPOTENCIA_REQUERIDA
  else request nueva
    API->>DB: BEGIN + runPublico tenant
    API->>DB: Valida ventana, hueco exacto y tope por documento
    alt consulta o reserva fuera de ventana/hueco
      API->>DB: ROLLBACK
      API-->>B: 422 FUERA_DE_HORARIO
    else tope superado
      API->>DB: ROLLBACK
      API-->>B: 422 TOPE_DE_TURNOS
    else válida
      API->>DB: app.reservar_turno(..., p_recordatorio_en)
      DB->>DB: upsert mínimo de paciente + INSERT turno
      DB->>DB: trigger sincroniza ocupación
      opt p_recordatorio_en no nulo
        DB->>DB: INSERT notificación pendiente
      end
      alt exclusión gist violada
        DB-->>API: SQLSTATE 23P01
        API->>DB: ROLLBACK
        API-->>B: 409 TURNO_SUPERPUESTO
      else sin solape
        API->>DB: INSERT idempotencia y auditoría permitidas por tenant
        API->>DB: COMMIT
        API-->>B: 201 ReservaConfirmada
      end
    end
  end
  par dos reservas simultáneas del mismo hueco
    B->>API: Reserva A para el mismo intervalo
    API-->>B: 201 ReservaConfirmada
  and
    B->>API: Reserva B para el mismo intervalo
    API-->>B: 409 TURNO_SUPERPUESTO
  end
```

## Historia clínica con mapa de afecciones y SSE

```mermaid
sequenceDiagram
  autonumber
  actor PR as Profesional
  participant D1 as Dispositivo 1
  participant D2 as Dispositivo 2
  participant FE as Servidor de Next
  participant API as API NestJS
  participant DB as Neon Postgres

  PR->>D1: Completa nota y fichas
  D1->>FE: Envía nota y fichas (Server Action)
  FE->>API: POST /v1/historias-clinicas/{id}/entradas + Authorization
  API->>DB: INSERT entrada append-only y fichas en transacción
  DB-->>API: entrada creada
  API-->>FE: 201 Entrada
  FE-->>D1: Entrada guardada
  PR->>D1: Marca afección en el mapa
  D1->>FE: Envía la afección marcada (Server Action)
  FE->>API: POST /v1/historias-clinicas/{id}/afecciones + Authorization + Idempotency-Key
  API->>DB: Valida código CIE-10 asignable, zona y lateralidad
  opt zona inusual para el código
    API->>API: agrega advertencia ZONA_INUSUAL sin bloquear
  end
  API->>DB: INSERT afecciones_eventos tipo registrada con seq
  API->>DB: INSERT auditoria afeccion.registrar sin código, zona, severidad ni nota
  DB-->>API: afeccionId y seq
  API-->>FE: 201 Afeccion
  FE-->>D1: Afección guardada
  par stream del dispositivo 2
    D2->>FE: EventSource al route handler con cookie de sesión
    Note over D2,FE: El navegador no llama directo a la API ni recibe el Bearer token
    FE->>API: GET /v1/historias-clinicas/{id}/afecciones/stream + Authorization
    API->>DB: valida JWT, membresía, profesional y RLS
    loop cada 2 segundos
      API->>DB: SELECT seq, afeccion_id, tipo WHERE seq > último
      DB-->>API: eventos nuevos bajo RLS
      API-->>FE: event afeccion con seq, afeccionId y tipo
      FE-->>D2: reenvía SSE sin datos clínicos
    end
    D2->>FE: GET /api/historias/[historiaId]/afecciones?desde=<seq> con cookie de sesión
    FE->>API: GET /v1/historias-clinicas/{id}/afecciones?desde=<seq> + Authorization
    API-->>FE: 200 Pagina Afeccion con contenido autorizado
    FE-->>D2: 200 Pagina Afeccion
  end
  opt corte del stream
    API-->>FE: event reabrir o cierre por límite de duración
    D2->>FE: reabre con Last-Event-ID
    opt stream falla tres veces
      D2->>FE: fallback GET /api/historias/[historiaId]/afecciones?desde=<seq> cada 5 s
      FE->>API: GET afecciones?desde=<seq> + Authorization
      API-->>FE: 200 Pagina Afeccion
      FE-->>D2: 200 Pagina Afeccion
    end
  end
  Note over API: ping cada 25 s, stream máximo 15 min, la carga SSE nunca lleva datos clínicos
```

## Registro de cuota por tesorería con auditoría

```mermaid
sequenceDiagram
  autonumber
  actor T as Tesorería
  participant API as API NestJS
  participant DB as Neon Postgres
  participant LOG as Logs

  T->>API: POST /v1/finanzas/cuotas
  API->>DB: BEGIN + contexto RLS tesorería
  API->>DB: INSERT cuota con monto null o cargado por tesorería
  alt cuota repetida por profesional y período
    DB-->>API: unique violation
    API->>DB: ROLLBACK
    API-->>T: 409 CUOTA_EXISTENTE
  else alta válida
    API->>DB: INSERT auditoria cuota.registrar
    API->>DB: COMMIT
    API-->>T: 201 Cuota
  end
  T->>API: PATCH /v1/finanzas/cuotas/{cuotaId}
  API->>DB: BEGIN + contexto RLS tesorería
  API->>DB: UPDATE cuota solo campos recibidos
  API->>DB: INSERT auditoria cuota.cambiar_estado o cuota.actualizar
  API->>DB: COMMIT
  API-->>T: 200 Cuota
  API->>LOG: línea JSON de request sin cuerpo
  Note over API,DB: RN-5.11: monto siempre lo carga tesorería, nunca hay default ni cálculo desde configuración
  Note over DB,LOG: forma de detalle.cambios: estado.anterior/estado.nuevo y monto.anterior/monto.nuevo según los campos recibidos, solo lista blanca de cuotas, únicamente en auditoria de lectura por presidencia y nunca en logs
  Note over DB: La auditoría nunca guarda datos clínicos ni de identificación. Para todo lo demás conserva solo nombres de campos, según RN-0.21
```

## Etapa 6 — Factura mensual y consulta del tenant (planificada)

> **Planificada — no implementar hasta su aprobación (~1 año).** Rutas sin definir; los mensajes nombran la operación, no un endpoint.

```mermaid
sequenceDiagram
  autonumber
  actor AP as Administrador de plataforma
  actor TES as Presidencia, secretaría, tesorería o administrador de la institución
  participant W as Worker (sistema)
  participant API as API NestJS
  participant DB as Neon Postgres
  participant MP as Mercado Pago

  W->>DB: corrida de conteo entre el día 1 y el 7 (zona horaria del tenant)
  DB-->>W: usuarios con acceso y validación vigente en ese momento
  W->>DB: guardar foto y contado_en, y auditar la corrida
  AP->>API: emitir factura mensual de un contrato vigente
  API->>DB: app.es_administrador_plataforma() sobre roles_plataforma
  API->>DB: INSERT factura_plataforma y una línea por asociado activo (foto del mes)
  API->>DB: INSERT auditoria_plataforma sin valores de arancel
  API-->>AP: factura emitida con sus líneas
  TES->>API: consultar facturas mensuales propias
  API->>DB: SELECT con contexto RLS del tenant
  alt rol sin permiso
    API->>DB: INSERT auditoria del tenant (intento rechazado)
    API-->>TES: 403 SIN_PERMISO
  else presidencia, secretaría, tesorería o administrador de la institución
    DB-->>API: facturas y líneas solo del tenant
    API->>DB: INSERT auditoria del tenant (lectura)
    API-->>TES: lista y detalle, solo lectura
  end
  MP-->>API: webhook de pago (firma validada, idempotente)
  API->>DB: INSERT pago_plataforma_eventos si el evento es nuevo
  API->>DB: UPDATE estado_pago de la factura
  API->>DB: INSERT auditoria_plataforma del cambio de estado
```
