# 02 — Casos de uso

Estado: análisis documentado.  
Fecha: 2026-12-08.

Mermaid no tiene diagrama de casos de uso. Los actores se dibujan como nodos externos y los casos dentro de `subgraph` “Sistema”.

## Etapa 0 — Fundación

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU01([Iniciar sesión y resolver tenant])
    CU02([Consultar sesión actual])
    CU03([Consultar readiness])
  end
  USR[/Usuario con membresía/] --> CU01
  USR --> CU02
  OP[/Operador/] --> CU03
```

## Etapa 1 — Legajos

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU11([Dar de alta un legajo])
    CU12([Listar faltantes])
    CU13([Emitir credencial])
    CU14([Verificar QR])
    CU15([Importar planillas conciliadas])
    CU16([Leer legajo propio])
  end
  SEC[/Secretaría/] --> CU11
  SEC --> CU12
  SEC --> CU13
  PUB[/Público/] --> CU14
  RESP[/Responsable de migración/] --> CU15
  PROF[/Profesional/] --> CU16
```

## Etapa 2 — Agenda

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU21([Consultar profesionales y disponibilidad])
    CU22([Reservar turno])
    CU23([Gestionar horarios y bloqueos])
    CU24([Cancelar o reprogramar])
    CU25([Enviar recordatorio y confirmar])
  end
  PUB[/Público/] --> CU21
  PUB --> CU22
  PROF[/Profesional/] --> CU23
  PROF --> CU24
  SYS[/Sistema interno/] --> CU25
  PAC[/Paciente sin cuenta/] --> CU25
```

## Etapa 3 — Portal

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU31([Consultar padrón])
    CU32([Ver autoridades y legislación])
    CU33([Ver cursos y eventos])
    CU34([Publicar contenido])
  end
  PUB[/Público/] --> CU31
  PUB --> CU32
  PUB --> CU33
  SEC[/Secretaría/] --> CU34
  PRES[/Presidencia/] --> CU34
```

## Etapa 4 — Historia

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU41([Buscar o registrar paciente])
    CU42([Abrir historia])
    CU43([Registrar entrada con fichas])
    CU44([Registrar afección con mapa])
    CU45([Recibir cambios por SSE])
    CU46([Corregir sin editar])
  end
  PROF[/Profesional/] --> CU41
  PROF --> CU42
  PROF --> CU43
  PROF --> CU44
  PROF --> CU45
  PROF --> CU46
```

## Etapa 5 — Economía

```mermaid
flowchart LR
  subgraph S["Sistema"]
    CU51([Registrar movimiento])
    CU52([Consultar resumen de fondos])
    CU53([Registrar cuota])
    CU54([Cambiar estado o monto de cuota])
    CU55([Importar movimientos y cuotas])
  end
  TES[/Tesorería/] --> CU51
  TES --> CU52
  TES --> CU53
  TES --> CU54
  TES --> CU55
```

## Descripción de casos principales

### CU-0.1 — Iniciar sesión y resolver tenant

- **Actores:** usuario con membresía, Supabase Auth.
- **Precondiciones:** el usuario existe en Auth y tiene al menos una membresía.
- **Postcondiciones:** la API conoce `tenantId`, roles y `profesionalId` del contexto.
- **Flujo principal:**
  1. El navegador autentica al usuario en Supabase Auth.
  2. La API valida el JWT con JWKS.
  3. La API consulta `app.membresias_de_usuario`.
  4. Resuelve tenant por única membresía o `X-Tenant-Slug`.
  5. Responde `200` con `Sesion`.
- **Flujos alternativos:**
  1. Sin token o token inválido: `401 NO_AUTENTICADO`.
  2. Varias membresías sin selector: `400 TENANT_REQUERIDO`.
  3. Slug sin membresía: `403 SIN_PERMISO`.
- **Cubre:** HU-0.1 a HU-0.3; RN-0.6 a RN-0.9.

### CU-1.1 — Alta de legajo

- **Actores:** secretaría o presidencia.
- **Precondiciones:** sesión con rol autorizado; matrícula no repetida en el tenant.
- **Postcondiciones:** existe el profesional con estado inicial y auditoría.
- **Flujo principal:**
  1. `POST /v1/profesionales` con `ProfesionalAlta`.
  2. La API valida campos y rol.
  3. Inserta en la transacción del tenant.
  4. Inserta auditoría en la misma transacción.
  5. Responde `201 ProfesionalDetalle`.
- **Flujos alternativos:**
  1. Matrícula repetida: `409 MATRICULA_DUPLICADA`.
  2. Rol insuficiente: `403 SIN_PERMISO`.
  3. Body inválido: `400 SOLICITUD_INVALIDA`.
- **Cubre:** HU-1.2; RN-1.1, RN-1.2, RN-1.14.

### CU-1.2 — Emitir credencial

- **Actores:** secretaría o presidencia.
- **Precondiciones:** profesional existente; base pública de verificación configurada.
- **Postcondiciones:** una sola credencial vigente; la anterior queda revocada.
- **Flujo principal:**
  1. `POST /v1/profesionales/{profesionalId}/credencial`.
  2. La API genera token de 32 bytes base64url.
  3. Revoca la vigente e inserta la nueva en una transacción.
  4. Arma `urlVerificacion` con la base del tenant.
  5. Responde `201 CredencialDetalle`.
- **Flujos alternativos:**
  1. Profesional inexistente o ajeno: `404 NO_ENCONTRADO`.
  2. Base ausente o inválida: `422 CONFIGURACION_INCOMPLETA`.
- **Cubre:** HU-1.7, HU-1.13; RN-1.5, RN-1.6, RN-1.9.

### CU-1.3 — Verificar QR

- **Actores:** público.
- **Precondiciones:** el QR contiene una URL con token opaco.
- **Postcondiciones:** el público recibe solo el resultado mínimo.
- **Flujo principal:**
  1. El navegador llama directo `GET /v1/verificacion/{token}`.
  2. CORS y throttler `verificacion` evalúan la request.
  3. La API valida formato y ejecuta `app.verificar_credencial`.
  4. Responde `200` con `nombreCompleto`, `matricula`, `habilitado`, `tenantNombre`.
- **Flujos alternativos:**
  1. Formato inválido, desconocido o revocado: `404 NO_ENCONTRADO` uniforme.
  2. Límite superado: `429 DEMASIADAS_SOLICITUDES` con `Retry-After`.
- **Cubre:** HU-1.8, HU-1.9, HU-0.14; RN-1.7, RN-1.8, RN-0.23, RN-0.37.

### CU-1.4 — Listar faltantes

- **Actores:** presidencia, secretaría o tesorería.
- **Precondiciones:** existen tipos obligatorios y documentos del año consultado.
- **Postcondiciones:** el operador ve qué documentación falta.
- **Flujo principal:**
  1. `GET /v1/documentos/faltantes` con filtros.
  2. La API aplica RN-1.4.
  3. Responde `200 Pagina<FaltanteProfesional>`.
- **Flujos alternativos:**
  1. Rol profesional sobre legajo ajeno: `403 SIN_PERMISO` o `404`, según la ruta.
  2. Filtro inválido: `400 SOLICITUD_INVALIDA`.
- **Cubre:** HU-1.4 a HU-1.6, HU-1.14; RN-1.4, RN-1.10.

### CU-1.5 — Importar planillas conciliadas

- **Actores:** responsable de migración.
- **Precondiciones:** CSV fuera del repo; reporte de conflictos con resoluciones completas.
- **Postcondiciones:** legajos/documentos/credenciales cargados en una transacción y auditoría de conteos.
- **Flujo principal:**
  1. Ejecutar simulación y revisar reporte fuera del repo.
  2. Registrar resolución para cada conflicto.
  3. Ejecutar aplicación como `app_user` con tenant fijado.
  4. El proceso termina con código 0 y conteos coincidentes.
- **Flujos alternativos:**
  1. Resoluciones incompletas: código de salida distinto de 0 y sin cambios en base.
  2. Archivo dentro del repo: rechazo operativo.
- **Cubre:** HU-1.10, HU-1.11; RN-1.12.

### CU-2.1 — Reservar turno

- **Actores:** público.
- **Precondiciones:** profesional habilitado con agenda; hueco calculado libre.
- **Postcondiciones:** turno en estado `nuevo`, ocupación creada y notificación planificada si corresponde.
- **Flujo principal:**
  1. Consultar profesionales con agenda.
  2. Consultar disponibilidad.
  3. `POST /v1/publico/{tenantSlug}/turnos` con `Idempotency-Key`.
  4. Validar ventana, hueco exacto y tope.
  5. `app.reservar_turno` crea paciente mínimo si hace falta, turno y notificación.
  6. Responde `201 ReservaConfirmada`.
- **Flujos alternativos:**
  1. Misma idempotencia y mismo cuerpo: respuesta guardada.
  2. Misma clave con cuerpo distinto: `409 IDEMPOTENCIA_CONFLICTO`.
  3. Sin clave: `428 IDEMPOTENCIA_REQUERIDA`.
  4. Hueco inválido: `422 FUERA_DE_HORARIO`; tope superado: `422 TOPE_DE_TURNOS`.
  5. Solape concurrente: `409 TURNO_SUPERPUESTO`.
- **Cubre:** HU-2.1 a HU-2.5; RN-2.1 a RN-2.8, RN-2.13.

### CU-2.2 — Recordatorio y Confirmo

- **Actores:** sistema interno, proveedor de WhatsApp, paciente sin cuenta.
- **Precondiciones:** turno futuro con teléfono y notificación vencida.
- **Postcondiciones:** turno confirmado si el paciente usa Confirmo; token de acción consumido.
- **Flujo principal:**
  1. Cron o worker consulta `app.notificaciones_vencidas`.
  2. Toma la fila con `SKIP LOCKED` en contexto sistema.
  3. Crea acción Confirmo con hash de token y envía WhatsApp.
  4. El paciente confirma por el flujo del proveedor/webhook.
  5. El webhook valida firma e idempotencia y confirma el turno.
- **Flujos alternativos:**
  1. Firma inválida: `401 NO_AUTENTICADO`.
  2. Evento repetido: respuesta rápida sin duplicar efecto.
  3. Falla de envío: reintento con backoff hasta `fallida`.
  4. Token usado o vencido: `404 NO_ENCONTRADO` o `422 TRANSICION_INVALIDA`, según corresponda.
- **Cubre:** HU-2.10, HU-2.11; RN-2.15 a RN-2.18.

### CU-3.1 — Publicar contenido

- **Actores:** presidencia o secretaría.
- **Precondiciones:** rol autorizado y contenido validado.
- **Postcondiciones:** contenido visible si queda publicado.
- **Flujo principal:**
  1. `POST /v1/contenidos` o `PATCH /v1/contenidos/{contenidoId}`.
  2. Validar tipo, fechas y flag de otras provincias.
  3. Persistir y auditar.
  4. Responder `201` o `200` con `Contenido`.
- **Flujos alternativos:**
  1. `abiertoOtrasProvincias` en tipo no permitido: `400`/`422` según validación.
  2. Sin rol: `403 SIN_PERMISO`.
- **Cubre:** HU-3.4, HU-3.5; RN-3.3, RN-3.5 a RN-3.9.

### CU-3.2 — Consultar padrón

- **Actores:** público.
- **Precondiciones:** tenant resuelto por slug.
- **Postcondiciones:** solo habilitados visibles con datos mínimos.
- **Flujo principal:**
  1. `GET /v1/publico/{tenantSlug}/padron`.
  2. La API usa `app.padron_publico`.
  3. Responde `200 Pagina<PadronItem>` con cache pública.
- **Flujos alternativos:**
  1. Tenant desconocido: `404 NO_ENCONTRADO`.
  2. Búsqueda sin resultado: página vacía, sin revelar legajos no habilitados.
- **Cubre:** HU-3.1, HU-3.2; RN-3.1, RN-3.2.

### CU-4.1 — Registrar entrada de historia

- **Actores:** profesional.
- **Precondiciones:** paciente vinculado e historia propia abierta.
- **Postcondiciones:** entrada append-only con autoría y fichas.
- **Flujo principal:**
  1. `POST /v1/historias-clinicas/{historiaId}/entradas` con nota y fichas.
  2. Validar longitud, cantidad y pertenencia.
  3. Insertar entrada y fichas en una transacción.
  4. Auditar y responder `201 Entrada`.
- **Flujos alternativos:**
  1. Historia ajena: `404 NO_ENCONTRADO`.
  2. Nota inválida o demasiadas fichas: `400 SOLICITUD_INVALIDA`.
- **Cubre:** HU-4.5, HU-4.8; RN-4.2 a RN-4.5, RN-4.9.

### CU-4.2 — Registrar afección con mapa en tiempo real

- **Actores:** profesional en dos dispositivos.
- **Precondiciones:** historia propia; catálogo activo; stream abierto si se desea tiempo real.
- **Postcondiciones:** evento append-only creado y otros clientes notificados sin datos clínicos.
- **Flujo principal:**
  1. `POST /v1/historias-clinicas/{historiaId}/afecciones` con `Idempotency-Key`.
  2. Validar código asignable, zona y lateralidad.
  3. Insertar evento `registrada` con `seq` en `afecciones_eventos`.
  4. Auditar `afeccion.registrar` sin contenido clínico.
  5. Otro cliente recibe SSE `{seq, afeccionId, tipo}` y pide el delta por GET.
- **Flujos alternativos:**
  1. Código o zona desconocidos: `422 CODIGO_NO_CATALOGADO` o `422 ZONA_NO_CATALOGADA`.
  2. Zona inusual: `201` con `advertencias` `ZONA_INUSUAL`.
  3. Falta idempotencia: `428 IDEMPOTENCIA_REQUERIDA`.
  4. Stream cortado: reapertura con `Last-Event-ID` o fallback cada 5 s.
- **Cubre:** HU-4A.3, HU-4A.4, HU-4A.8, HU-4A.9; RN-4A.1 a RN-4A.12.

### CU-5.1 — Registrar movimiento

- **Actores:** tesorería.
- **Precondiciones:** rol tesorería e `Idempotency-Key`.
- **Postcondiciones:** movimiento append-only registrado y auditado.
- **Flujo principal:**
  1. `POST /v1/finanzas/movimientos` con tipo, concepto, fecha y `<monto>`.
  2. Validar decimal y rol.
  3. Insertar movimiento y auditoría en la misma transacción.
  4. Responder `201 Movimiento` con forma canónica de dos decimales.
- **Flujos alternativos:**
  1. Monto inválido o cero en movimiento: `400`/`422` según validación.
  2. Idempotencia repetida: respuesta guardada o `409 IDEMPOTENCIA_CONFLICTO`.
  3. Otro rol: `403 SIN_PERMISO`.
- **Cubre:** HU-5.1 a HU-5.4; RN-5.1, RN-5.2, RN-5.9 a RN-5.11.

### CU-5.2 — Registrar o cambiar estado de cuota

- **Actores:** tesorería.
- **Precondiciones:** profesional existente y período válido.
- **Postcondiciones:** cuota registrada o actualizada; auditoría contiene solo campos cambiados permitidos.
- **Flujo principal:**
  1. `POST /v1/finanzas/cuotas` con `monto` cargado o `null`.
  2. Responder `201 Cuota`.
  3. Luego `PATCH /v1/finanzas/cuotas/{cuotaId}` con estado y/o monto.
  4. Actualizar cuota e insertar auditoría en la misma transacción.
- **Flujos alternativos:**
  1. Cuota repetida: `409 CUOTA_EXISTENTE`.
  2. Estado inválido o transición no admitida: `400`/`422` según validación.
  3. Otro rol: `403 SIN_PERMISO`.
- **Cubre:** HU-5.5 a HU-5.8; RN-5.6 a RN-5.11.

## Etapa 6 — Comisión por uso (planificada)

> **Planificada — no implementar hasta su aprobación (~1 año).** Casos de uso orientativos de la [spec de la etapa 6](../specs/etapa-6-comision-por-uso.md). No hay rutas ni endpoints definidos.

```mermaid
flowchart LR
  subgraph S["Sistema (planificado etapa 6)"]
    CU61([Crear o editar contrato de plataforma])
    CU62([Emitir factura mensual con líneas por asociado activo])
    CU63([Consultar reporte entre instituciones])
    CU64([Ver contratos propios, solo lectura])
    CU65([Ver facturas mensuales propias y su detalle por asociado, solo lectura])
    CU66([Registrar pago informado por Mercado Pago])
    CU67([Validar o revocar el registro de un usuario])
    CU68([Corrida de conteo de asociados activos, días 1 a 7])
    CU69([Pedir alta de socio])
    CU70([Aprobar o rechazar alta de socio])
    CU71([Designar o quitar roles de personal])
  end
  AP[/Administrador de plataforma/] --> CU61
  AP --> CU62
  AP --> CU63
  INS[/Presidencia, secretaría, tesorería o administrador de la institución/] --> CU64
  INS --> CU65
  MP[/Mercado Pago/] --> CU66
  VAL[/Administrador de la institución o secretaría/] --> CU67
  SIS[/Sistema, worker/] --> CU68
  VAL --> CU69
  AP --> CU70
  VAL --> CU71
```

### CU-6.1 — Crear o editar contrato de plataforma (planificado)

- **Actores:** administrador de plataforma.
- **Precondiciones:** tenant existente; tipo de vigencia semestral o anual; monto mensual por asociado cargado como configuración, sin valor en el repositorio.
- **Postcondiciones:** contrato de plataforma con inicio, fin y monto mensual por asociado; evento de auditoría.
- **Flujos alternativos:** rol de tenant, cualquiera: `403 SIN_PERMISO`.
- **Cubre:** PA-6.4 (resuelta el 2026-12-08).

### CU-6.2 — Emitir factura mensual (planificado)

- **Actores:** administrador de plataforma.
- **Precondiciones:** contrato de plataforma vigente para el mes.
- **Postcondiciones:** factura del mes con una línea por cada asociado activo (usuario con acceso al sistema y validado por su institución), según la foto de la corrida de conteo de los días 1 a 7; auditoría en `auditoria_plataforma`.
- **Cubre:** PA-6.3 y PA-6.4 (resueltas el 2026-12-08).

### CU-6.3 — Ver contratos y facturas propios (planificado)

- **Actores:** presidencia, secretaría, tesorería y administrador de la institución del tenant.
- **Precondiciones:** sesión con rol `presidencia`, `secretaria`, `tesoreria` o `administrador_institucion` y contexto de tenant.
- **Postcondiciones:** lista y detalle de los contratos y de las facturas mensuales del propio tenant, con las líneas por asociado; sin escritura. Cada consulta queda en la `auditoria` del tenant.
- **Flujos alternativos:** `comision`, `profesional`, `paciente` o público: `403 SIN_PERMISO`, también auditado. Otro tenant: sin filas, por RLS.
- **Cubre:** PA-6.7 (resuelta el 2026-12-08).

### CU-6.4 — Validar o revocar el registro de un usuario (planificado)

- **Actores:** administrador de la institución (`administrador_institucion`, planificado) o secretaría (`secretaria`).
- **Precondiciones:** usuario con cuenta en el tenant.
- **Postcondiciones:** evento en `validaciones_registro_usuario` con quién validó, con qué rol y cuándo; auditoría en la `auditoria` del tenant. Solo los usuarios con validación vigente cuentan como activos.
- **Cubre:** respuesta del responsable del 2026-12-08 sobre la validación del registro.

### CU-6.5 — Corrida de conteo de asociados activos (planificado)

- **Actores:** sistema (worker); el administrador de la plataforma puede dispararla dentro de la ventana.
- **Precondiciones:** día 1 a 7 del mes, zona horaria del tenant; factura del mes no emitida.
- **Postcondiciones:** foto de los usuarios con acceso y validación vigente en el momento de la corrida; `contado_en` guardado; corrida auditada. Altas posteriores: mes siguiente. Bajas posteriores: siguen en la factura del mes.

### CU-6.6 — Pedir alta de socio (planificado)

- **Actores:** administrador de la institución (`administrador_institucion`).
- **Precondiciones:** contrato de plataforma vigente con la institución; socio con cuenta en el tenant.
- **Postcondiciones:** solicitud en `solicitudes_alta_socio` en estado `pendiente`; auditoría en la `auditoria` del tenant. Se puede enviar en cualquier momento. Puede anularla mientras siga pendiente.
- **Cubre:** decisión del responsable del 2026-12-08 sobre solicitudes de alta de socios.

### CU-6.7 — Aprobar o rechazar alta de socio (planificado)

- **Actores:** administrador de plataforma.
- **Precondiciones:** solicitud `pendiente`; `app.es_administrador_plataforma()` verdadero.
- **Postcondiciones:** solicitud `aprobada`, y el socio obtiene acceso, o `rechazada`, con motivo; auditoría en `auditoria_plataforma`. Si la aprobación es hasta el día de corte del contrato (`dia_corte_altas`, por defecto 15) inclusive, línea `alta_extraordinaria` de un mes completo en la factura siguiente; si es después, se factura desde el conteo mensual siguiente.
- **Flujos alternativos:** rol de tenant, cualquiera: `403 SIN_PERMISO`.

### CU-6.8 — Designar o quitar roles de personal (planificado)

- **Actores:** administrador de la institución (`administrador_institucion`).
- **Precondiciones:** usuario con cuenta en el tenant.
- **Postcondiciones:** rol de personal (por ejemplo `secretaria` o `tesoreria`) asignado o quitado en `membresias`; auditoría en la `auditoria` del tenant. No requiere solicitud de alta ni aprobación de plataforma. La cuenta de personal no cuenta como socia activa salvo que la persona también sea socia y tenga una solicitud de alta aprobada.
- **Flujos alternativos:** otro rol del tenant: `403 SIN_PERMISO`.
- **Cubre:** decisión del responsable del 2026-12-08 sobre personal administrativo.
