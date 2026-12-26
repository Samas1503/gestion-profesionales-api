# 02 — Casos de uso

> Estado: actualizado el 2026-12-23 contra el código. Cada caso se marca
> **[implementado]** o **[planificado]**. Los implementados describen lo que
> hace el runtime hoy (endpoint real, reglas reales); los planificados son
> alcance de specs de etapas 4 a 6, sin código detrás. Los endpoints citados
> van sin el prefijo común `/v1`.

## Mapa por etapa y módulo

### Etapa 0 — Fundación [implementado]

| Caso de uso                                    | Endpoint real                                                                  | Actor                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------- |
| CU-0.1 Ingresar con identificador y contraseña | `POST /auth/ingreso`                                                           | público (sin sesión)                        |
| CU-0.2 Resolver la contraseña inicial          | `POST /auth/cambiar-contrasena`, `POST /auth/mantener-contrasena-inicial`      | cualquier membresía                         |
| CU-0.3 Consultar la sesión actual              | `GET /auth/me`                                                                 | cualquier membresía                         |
| CU-0.4 Cerrar sesión                           | `POST /auth/cerrar-sesion`                                                     | cualquier membresía                         |
| CU-0.5 Materializar primer ingreso con Google  | `POST /auth/vincular-google`                                                   | identidad Google verificada                 |
| CU-0.6 Leer el tenant actual                   | `GET /tenants/actual`                                                          | cualquier membresía                         |
| CU-0.7 Registrarse en un tenant                | `POST /usuarios/registro`                                                      | persona autenticada sin membresía           |
| CU-0.8 Listar usuarios y validar registros     | `GET /usuarios`, `POST /usuarios/:id/validar`                                  | secretaria, administrador_institucion       |
| CU-0.9 Asignar y quitar roles                  | `POST /usuarios/:id/roles`, `DELETE /usuarios/:id/roles/:rol`                  | presidencia, administrador_institucion      |
| CU-0.10 Designar personal administrativo       | `POST /personal`                                                               | administrador_institucion                   |
| CU-0.11 Consultar auditoría                    | `GET /auditoria`                                                               | presidencia, administrador_institucion      |
| CU-0.12 Ver panel y estadísticas               | `GET /panel/resumen`, `GET /panel/documentacion-faltante`, `GET /estadisticas` | roles con `panel.leer` / `estadistica.leer` |
| CU-0.13 Subir y descargar archivos             | `POST /archivos`, `GET /archivos/:id/contenido`                                | según alcance de `archivo.crear/leer`       |
| CU-0.14 Sesión de desarrollo                   | `POST /auth/dev/sesion`                                                        | solo entorno dev/test                       |

### Etapa 1 — Legajos y credencial [implementado]

| Caso de uso                                  | Endpoint real                                                                                        | Actor                                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| CU-1.1 Crear y editar legajos                | `POST /profesionales`, `PATCH /profesionales/:id`, `GET /profesionales`                              | secretaria, presidencia                  |
| CU-1.2 Autoeditar datos personales           | `GET/PATCH /profesionales/yo`                                                                        | profesional                              |
| CU-1.3 Exportar legajos a CSV                | `GET /profesionales/exportacion`                                                                     | rol con `profesional.exportar`           |
| CU-1.4 Administrar tipos de documento        | `GET/POST/PATCH /tipos-documento`                                                                    | secretaria, presidencia                  |
| CU-1.5 Presentar documentos (staff)          | `POST /documentos`, `PATCH /documentos/:id`                                                          | secretaria, presidencia                  |
| CU-1.6 Presentar documentos propios          | `POST/GET/PATCH /profesionales/yo/documentos`                                                        | profesional                              |
| CU-1.7 Revisar documentos                    | `POST /documentos/:id/aprobar                                                                        | observar                                 | rechazar` | secretaria, presidencia |
| CU-1.8 Listar faltantes de documentación     | `GET /documentos/faltantes`                                                                          | roles con `documento.leer` alcance `si`  |
| CU-1.9 Cargar y validar formación            | `POST/PATCH/DELETE /profesionales/:id/formacion`, `…/validar`, `…/revocar-validacion`, `…/restaurar` | secretaria, presidencia                  |
| CU-1.10 Emitir credencial                    | `POST /profesionales/:id/credencial`                                                                 | secretaria, presidencia                  |
| CU-1.11 Revocar credencial                   | `POST /profesionales/:id/credencial/revocar`                                                         | secretaria, presidencia                  |
| CU-1.12 Ver credencial propia o de un legajo | `GET /profesionales/yo/credencial`, `GET /profesionales/:id/credencial`                              | profesional / staff                      |
| CU-1.13 Galería interna de credenciales      | `GET /credenciales`                                                                                  | roles con `credencial.leer` alcance `si` |
| CU-1.14 Verificar credencial por QR          | `GET /verificacion/:token`                                                                           | público                                  |

### Etapa 2 — Agenda y turnos [implementado]

> Nota 2026-12-26: los casos de uso siguientes describen transiciones implementadas (`nuevo` incluido). El ciclo canónico objetivo decidido en ADR 0030/spec de etapa 2 §17.3 aún no está implementado: elimina `nuevo`, hace inicial `reservado` y agrega `realizado`, `vencido` y `modificado`.

| Caso de uso                                            | Endpoint real                                                                            | Actor                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| CU-2.1 Listar profesionales con agenda                 | `GET /publico/:tenantSlug/turnos/profesionales`                                          | público                                                 |
| CU-2.2 Consultar disponibilidad                        | `GET /publico/:tenantSlug/turnos/disponibilidad`                                         | público                                                 |
| CU-2.3 Reservar turno anónimo                          | `POST /publico/:tenantSlug/turnos`                                                       | público                                                 |
| CU-2.4 Definir horarios de agenda                      | `GET/PUT /agenda/horarios`                                                               | profesional                                             |
| CU-2.5 Gestionar bloqueos                              | `GET/POST /agenda/bloqueos`, `DELETE /agenda/bloqueos/:id`                               | profesional                                             |
| CU-2.6 Ver la agenda de turnos                         | `GET /turnos`, `GET /turnos/:id`                                                         | profesional (propios); presidencia/secretaria (lectura) |
| CU-2.7 Confirmar / cancelar / reprogramar turno        | `POST /turnos/:id/confirmar                                                              | cancelar                                                | reprogramar` | profesional |
| CU-2.8 Ver turnos de un paciente                       | `GET /pacientes/:id/turnos`                                                              | profesional                                             |
| CU-2.9 Identificarse en el portal del paciente         | `POST /publico/:tenantSlug/turnos/paciente/otp`, `…/sesion`                              | público                                                 |
| CU-2.10 Autogestionar turnos propios                   | `GET /publico/:tenantSlug/turnos/mios`, `…/:id/cancelar`, `…/:id/reprogramar`            | paciente con token de portal                            |
| CU-2.11 Confirmar/reprogramar por enlace firmado       | `POST /publico/:tenantSlug/turnos/acciones/:token`                                       | público con token de acción                             |
| CU-2.12 Seguir cambios de disponibilidad (SSE)         | `GET /publico/:tenantSlug/turnos/disponibilidad/eventos`                                 | público                                                 |
| CU-2.13 Recibir recordatorios y responder por WhatsApp | worker interno + `GET/POST /webhooks/whatsapp/:tenantSlug`                               | sistema / Meta                                          |
| CU-2.14 Reservar y gestionar por chatbot de WhatsApp   | conversación vía webhook                                                                 | paciente por WhatsApp                                   |
| CU-2.15 Listar notificaciones propias                  | `GET /notificaciones`                                                                    | profesional                                             |
| CU-2.16 Conectar Google Calendar                       | `GET/POST/DELETE /agenda/calendario/conexion` + `GET /agenda/calendario/google/callback` | profesional                                             |
| CU-2.17 Sincronizar eventos espejo                     | worker interno de calendario                                                             | sistema                                                 |
| CU-2.18 Disparo externo de workers (serverless)        | `POST /interno/worker-tick`                                                              | cron externo con clave                                  |

### Etapa 3 — Portal institucional [implementado]

| Caso de uso                                  | Endpoint real                                                                          | Actor                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------- |
| CU-3.1 Consultar padrón público              | `GET /publico/:tenantSlug/padron`                                                      | público                         |
| CU-3.2 Buscar y ver perfiles públicos        | `GET /publico/:tenantSlug/profesionales[/:id]`                                         | público                         |
| CU-3.3 Administrar contenidos                | `GET/POST/PATCH/DELETE /contenidos`, `POST /contenidos/:id/restaurar`                  | roles con permisos de contenido |
| CU-3.4 Leer contenidos públicos y portadas   | `GET /publico/:tenantSlug/contenidos[/:id][/portada]`                                  | público                         |
| CU-3.5 Registrar solicitud de matriculación  | `POST /publico/:tenantSlug/solicitudes-matriculacion`                                  | público (egresado)              |
| CU-3.6 Resolver solicitudes de matriculación | `GET /solicitudes-matriculacion[/:id]`, `POST /solicitudes-matriculacion/:id/resolver` | secretaria, presidencia         |
| CU-3.7 Registrar queja o sugerencia          | `POST /sugerencias`                                                                    | profesional                     |
| CU-3.8 Gestionar sugerencias                 | `GET/PATCH/DELETE /sugerencias`, `POST /sugerencias/:id/restaurar`                     | presidencia                     |

### Etapas 4 a 6 [planificado]

| Caso de uso                                                                        | Etapa | Estado real                                                              |
| ---------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------ |
| Historia clínica del paciente (entradas, mapa de afecciones, adjuntos)             | 4     | sin implementar: el controller `historia-clinica` es un stub que deniega |
| Economía del tenant (cuotas, movimientos, tesorería)                               | 5     | sin implementar: el controller `finanzas` es un stub que deniega         |
| Comisión por uso de plataforma (contratos, facturas, rol administrador_plataforma) | 6     | sin implementar                                                          |

No se describen flujos de estas etapas en este documento porque no hay runtime
contra el cual verificarlos; sus specs están en `docs/specs/` y se incorporarán
cuando exista implementación.

## Descripción de casos principales implementados

### CU-0.1 — Ingresar con identificador y contraseña

**Actor**: cualquier persona con cuenta. **Ruta pública**, con rate limit `auth`.

1. El cliente envía `identificador` (username, DNI o correo) y `contrasena`.
2. El servidor detecta el tipo de identificador, busca la fila con
   `app.buscar_acceso` en control plane y verifica el hash argon2id. Si el
   identificador no existe, verifica contra un hash ficticio para no revelar
   existencia por tiempo de respuesta.
3. Cualquier fallo (inexistente, contraseña errada, cuenta bloqueada o no
   activa) responde el mismo 401. Un fallo de contraseña registra el intento:
   al quinto consecutivo la cuenta se bloquea 15 minutos.
4. Éxito: se limpia el contador, se firma un JWT HS256 de 8 horas y se
   responde `{accessToken, expiraEn, debeOfrecerCambio}`. Login y login
   fallido quedan marcados en la auditoría de plataforma.

**Postcondición**: el cliente usa el token como Bearer; el tenant se selecciona
por request con `X-Tenant-Slug` solo entre las membresías validadas del usuario.

### CU-0.2 — Resolver la contraseña inicial

**Actor**: usuario autenticado con `debeOfrecerCambio` pendiente.

- Cambiar: envía la contraseña actual y la nueva. La nueva exige mínimo 8
  caracteres con letra, número y carácter especial del set `!@#$%&*?-_`, y ser
  distinta del DNI. El hash se calcula en la aplicación (argon2id) y baja la
  marca de primer ingreso.
- Mantener: `POST /auth/mantener-contrasena-inicial` resuelve la pantalla de
  primer ingreso sin cambiar la contraseña.

### CU-0.5 — Materializar primer ingreso con Google

**Actor**: persona que ingresó con una identidad externa de Google (email
verificado). **Implementado con alcance limitado**: hoy ningún driver de
producción transporta identidad federada de Google (el driver `propio` firma
tokens locales y el driver `supabase` es un stub), así que la materialización
queda lista pero dormida hasta que exista verificación de tokens de Google.

1. El cliente invoca `POST /auth/vincular-google` con el `tenantSlug`.
2. El servidor exige identidad de proveedor `google` con email verificado;
   busca exactamente una precarga pendiente con ese email en
   `precargas_cuenta_profesional` del tenant.
3. Con coincidencia única: materializa usuario, pertenencia validada,
   membresía `profesional` y vínculo del legajo en una transacción; la
   precarga queda `vinculada`.
4. Sin coincidencia, identidad inválida o email ambiguo: denegación uniforme;
   el motivo técnico solo queda en la auditoría del tenant. Email repetido en
   varias precargas las bloquea con motivo `email_ambiguo`.

### CU-0.8 — Validar el registro de un usuario

**Actor**: secretaria o administrador_institucion.

1. Lista `GET /usuarios?estadoValidacion=pendiente` (cursor incluido).
2. Valida con `POST /usuarios/:id/validar` y resultado `validado` o
   `rechazado` (con motivo opcional). La decisión queda en
   `validaciones_registro_usuario` con el rol de mayor nivel del validador.
3. `validado` activa la cuenta en `public.usuarios`; el usuario sigue sin
   roles hasta que se los asignen (CU-0.9) o se lo designe personal (CU-0.10).

**Reglas anti-escalamiento de CU-0.9**: nadie se asigna o quita roles a sí
mismo; nadie asigna un rol de nivel igual o superior a su nivel máximo; rol
duplicado vigente da 409; la quita es borrado lógico de la membresía.

### CU-1.2 — Autoeditar datos personales

**Actor**: profesional con legajo vinculado.

1. `GET /profesionales/yo` devuelve su legajo con datos personales.
2. `PATCH /profesionales/yo` acepta solo campos de la lista blanca (datos
   personales como teléfono, email, domicilio, fecha de nacimiento, DNI);
   cualquier clave fuera de la lista se rechaza. La escritura corre en la fila
   propia por RLS (`profesional_id = app.current_profesional_id()`).
3. Toda lectura y edición queda auditada con diff enmascarado/lista blanca.
4. Si cambia el email, se actualiza la precarga de cuenta pendiente asociada
   (mecanismo del primer ingreso Google).

### CU-1.7 — Revisar documentos del legajo

**Actor**: secretaria o presidencia con `documento.revisar`.

1. El profesional presenta (o re-presenta) por
   `/profesionales/yo/documentos` — o el staff por `/documentos` — y el
   documento nace en `presentado`, con `archivo_id` opcional al archivo subido.
   Solo un documento activo por `(profesional, tipo, año)`.
2. Aprobar: pasa a `aprobado` sin motivo (re-aprobar uno ya aprobado es
   idempotente). Observar o rechazar: exige motivo de 2 a 500 caracteres y
   deja `motivo_revision` visible al profesional. La revisión parte de
   `presentado` o de `aprobado` (un documento aprobado puede observarse o
   rechazarse después); desde `observado`/`rechazado` no hay transición — el
   profesional re-presenta uno nuevo.
3. Observar o rechazar invalida en cascada las formaciones validadas cuyo
   respaldo sea ese documento: vuelven a `pendiente` y dejan de mostrarse en
   el perfil público hasta revalidarse.
4. El faltante no es una fila: se deriva en `GET /documentos/faltantes` como
   tipo obligatorio sin documento aprobado, con situación priorizada
   (presentado en revisión, observado, rechazado, sin presentar).

### CU-1.10 — Emitir credencial

**Actor**: secretaria o presidencia con `credencial.emitir`. Idempotencia
opcional por header.

1. Exige documentación obligatoria completa: si algún tipo obligatorio no
   tiene documento aprobado responde 422 `DOCUMENTACION_INCOMPLETA` con el
   detalle de faltantes.
2. En una sola transacción: revoca la credencial vigente anterior (si hay),
   genera un token nuevo de 32 bytes aleatorios (base64url, 43 caracteres),
   inserta la credencial en el schema tenant y actualiza el índice público
   `public.ruteo_credenciales` con el SHA-256 del token → tenant/credencial.
3. Exige configurada la URL base de verificación del tenant
   (`credencial.urlVerificacionBase`), `https` en producción; si falta, 422
   `CONFIGURACION_INCOMPLETA`.
4. El token nunca se persiste en claro fuera del schema tenant ni aparece en
   auditoría: la respuesta solo lo transporta como último segmento de
   `urlVerificacion`. Emisión y revocación quedan auditadas.

### CU-1.14 — Verificar credencial pública

**Actor**: público general desde el navegador (QR). Rate limit `verificacion`;
headers `noindex`, `no-referrer`, `no-store`.

1. `GET /verificacion/:token`: el formato se valida antes de tocar la base
   (43 caracteres base64url). Formato inválido, token inexistente, credencial
   revocada o tenant inactivo responden el mismo 404 uniforme.
2. El hash del token se busca en `public.ruteo_credenciales` (control plane);
   con tenant resuelto, la función tenant-local `verificar_credencial`
   devuelve solo cuatro columnas: nombre completo, matrícula, flag
   `habilitado` y nombre de la institución.
3. No se exponen foto interna, documentos, ni dato alguno fuera de esa lista.

### CU-2.3 — Reservar turno anónimo

**Actor**: público general. Rate limit `reserva`; `Idempotency-Key` obligatoria
(428 si falta; replay devuelve la respuesta original; mismo key con cuerpo
distinto da 409).

1. El cliente elige profesional de `GET …/turnos/profesionales` (solo
   habilitados con agenda vigente, payload mínimo id + nombre) y un hueco
   exacto de `GET …/turnos/disponibilidad` (ventana `[hoy, hoy+15]` en la zona
   del tenant).
2. `POST …/turnos` con documento, teléfono opcional y `[inicio, fin)`. El
   servidor normaliza el documento (DNI: 7 u 8 dígitos sin puntos) y valida:
   instante futuro dentro de ventana, coincidencia exacta con un hueco libre
   recalculado, sin ocupación solapada y tope de turnos activos por documento
   (default 2, configurable por tenant).
3. En una transacción: upsert del paciente por `(tipo, número)`, inserción del
   turno en estado `nuevo` con origen `web`, ocupación del intervalo y
   programación de recordatorios 24 h/2 h solo si caen en el futuro.
4. Carrera por el mismo hueco: la exclusión gist de `ocupaciones_agenda`
   decide — una reserva obtiene 201, la otra 409 `TURNO_SUPERPUESTO`.
5. La reserva queda auditada; la respuesta trae id, inicio, fin, estado y
   profesional (id + nombre).

### CU-2.7 — Operar turnos del profesional

**Actor**: profesional sobre turnos propios (un turno ajeno es el mismo 404 que
uno inexistente). Presidencia/secretaria solo leen.

- Confirmar: `nuevo → confirmado`; cualquier otra transición da 422
  `TRANSICION_INVALIDA`.
- Cancelar: libera la ocupación (el trigger borra la fila de
  `ocupaciones_agenda`) y anula los recordatorios pendientes.
- Reprogramar: exige hueco exacto libre dentro de ventana, excluyendo la
  ocupación del propio turno del chequeo de solape; vuelve a `nuevo` y
  recalcula recordatorios.
- Los cambios de franja horaria (`PUT /agenda/horarios`) nunca mueven turnos:
  solo cambian la marca `fueraDeHorario` con que se listan.

### CU-2.9/2.10 — Portal del paciente con OTP

1. `POST …/paciente/otp` con documento: responde siempre 202 vacío, exista o
   no el documento. Si hay teléfono registrado en turnos previos, encola el
   envío del código de 6 dígitos por WhatsApp (hash SHA-256 en base, 10
   minutos de vida, máximo 5 intentos, un solo uso atómico).
2. `POST …/paciente/sesion` con el código: cualquier fallo es 401 uniforme.
   Éxito: token de portal de 30 minutos.
3. Con ese token (Bearer): `GET …/mios` lista turnos futuros no cancelados del
   documento; `…/:id/cancelar` y `…/:id/reprogramar` operan solo turnos del
   propio documento (uno ajeno es el mismo 404). La reprogramación exige hueco
   exacto disponible.

### CU-2.11 — Acciones por enlace firmado

1. El recordatorio de WhatsApp incluye botones y enlaces web con tokens de 32
   bytes (persistidos solo como SHA-256 en `acciones_turno`, vencen al inicio
   del turno).
2. `POST …/acciones/:token`: `confirmar` consume el token atómicamente y
   confirma el turno; `reprogramar` sin cuerpo devuelve el estado actual y el
   `profesionalId` para consultar disponibilidad sin consumir, y con
   `{inicio, fin}` valida el hueco antes de consumir (si el hueco no sirve, el
   enlace sigue vivo).
3. Re-abrir un token ya consumido responde 200 con el estado resultante;
   inexistente o vencido da el mismo 404.
4. El botón de WhatsApp recorre el webhook: confirmar aplica directo;
   reprogramar inicia el flujo guiado del chatbot.

### CU-2.16 — Conectar Google Calendar

**Actor**: profesional con `integracion.conectar` (alcance propio).

1. `POST /agenda/calendario/conexion` genera state y verifier PKCE (en base
   solo sus formas protegidas: hash y cifrado), invalida inicios anteriores no
   usados, registra el índice público `ruteo_oauth_calendario` y devuelve la
   URL de autorización de Google. Si ya hay conexión vigente: 409. Si la
   integración no está configurada en el despliegue: 503.
2. Google redirige a `GET /agenda/calendario/google/callback` (público): el
   state resuelve el tenant por el índice, el inicio se marca usado antes del
   intercambio (anti-replay), se intercambia el `code` con el verifier, se
   exige el scope de Calendar y refresh token, se crea/ubica el calendario de
   aplicación y se persiste la conexión con el refresh token cifrado.
3. El callback nunca devuelve datos ni errores detallados: siempre redirige al
   frontend configurado con `?calendario=conectado|error`.
4. `DELETE /agenda/calendario/conexion` es idempotente: desconecta, cancela
   sincronizaciones pendientes y deja la revocación del token en Google como
   tarea best effort del worker.

### CU-2.17 — Sincronización espejo de turnos

El trigger de escritura de turnos encola `sincronizaciones_calendario` cuando
el profesional tiene conexión vigente. El worker (intervalo interno o tick
externo) reclama cada fila con lease en una transacción corta, llama a Google
fuera de transacción y confirma en otra transacción condicionada al
`turno_actualizado_en` leído: si el turno cambió en el ínterin, la fila se
reprograma. El evento espejo es mínimo por diseño: título fijo «Turno»,
inicio/fin con zona horaria, visibilidad privada, sin datos del paciente.
Reintentos con backoff exponencial (1 min inicial, tope 15 min, máximo 6);
agotados, la conexión puede quedar `requiere_reconexion`. El worker también
procesa revocaciones pendientes, bajas de profesionales y limpieza de inicios
OAuth vencidos.

### CU-3.5/3.6 — Solicitudes de matriculación

1. Registro público: nombre completo, email, teléfono E.164 y entre 1 y 10
   documentos declarados (tipo + detalle, sin archivos). Idempotencia
   obligatoria. La escritura entra por la función definer
   `registrar_solicitud_matriculacion` (no hay INSERT directo de `app_user`).
2. Secretaría lista y lee (ambas lecturas auditadas) y resuelve:
   - `aprobada`: exige matrícula; crea el legajo mínimo (nombre, matrícula,
     email, teléfono) en la misma transacción y vincula `profesional_id`.
   - `observada`/`rechazada`: exigen motivo. Una observada no puede volver a
     observarse; aprobadas y rechazadas son finales (409
     `SOLICITUD_YA_RESUELTA`).

### CU-3.7/3.8 — Quejas y sugerencias

1. El profesional vinculado registra (`queja` o `sugerencia`, texto 10-5000).
   El autor se persiste pero su visibilidad en las respuestas depende de la
   configuración del tenant (`sugerencias.mostrarAutor`, default true).
2. Presidencia gestiona: transiciones fijas `nueva → en_revision → respondida
→ cerrada`; pasar a `respondida` exige respuesta (10-5000). El texto y el
   autor son inmutables por trigger. Borrado lógico y restauración con
   permisos propios.
3. Las lecturas quedan auditadas; el listado nunca expone el texto completo
   (solo el detalle).

## Casos de uso planificados (etapas 4 a 6)

Se mantienen como referencia de alcance, sin implementación detrás:

- **CU-4.x Historia clínica**: entradas clínicas por paciente, mapa de
  afecciones, adjuntos de imagen, acceso restringido al profesional tratante.
  El contexto de archivos `historias-clinicas/imagen` ya existe en la tabla
  `archivos` como previsión, pero no hay endpoints ni tablas clínicas.
- **CU-5.x Economía**: cuotas, movimientos y estado de cuenta del matriculado;
  tesorería como actor operativo. Sin tablas ni endpoints.
- **CU-6.x Comisión por uso**: contratos y facturas de la plataforma a los
  tenants, alta de socios de plataforma, rol `administrador_plataforma`
  operativo y corrida mensual de conteo. Sin implementación; la etapa 6 queda
  fuera del alcance de este documento por decisión del responsable.
