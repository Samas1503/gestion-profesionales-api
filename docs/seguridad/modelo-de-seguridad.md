# Modelo de seguridad

Estado: **verificado contra la implementación al 2026-12-23**.
Este documento describe los controles que existen hoy en código y migraciones, y registra sus límites conocidos. No es una lista de deseos: cada afirmación sale de `src/`, `db/migrations/` o la configuración validada al arranque. Para los permisos por rol manda la [matriz generada](matriz-roles-permisos.md).

## 1. Autenticación propia

El sistema de sesión vigente es el driver `propio`; el driver `supabase` es un stub que no arranca y `dev` está prohibido en producción.

| Control               | Implementación real                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emisión de sesión     | `POST /v1/auth/ingreso` con username, DNI o correo + contraseña. Devuelve JWT HS256 de 8 horas firmado con `AUTH_JWT_SECRET` (mínimo 32 caracteres, exigido en producción).                                                                                                                                                                                                                                                                                                                                                                    |
| Hash de contraseña    | argon2id en `public.usuarios.password_hash`, columna de control plane. El hash nunca sale en ninguna respuesta.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Anti-enumeración      | La respuesta de ingreso fallido es uniforme (401) para identificador inexistente o contraseña incorrecta. Cuando el identificador no existe se verifica contra un hash imposible para igualar tiempos.                                                                                                                                                                                                                                                                                                                                         |
| Bloqueo               | 5 intentos fallidos consecutivos bloquean la cuenta 15 minutos (`intentos_fallidos`, `bloqueado_hasta`). El contador solo avanza cuando la contraseña no coincidió.                                                                                                                                                                                                                                                                                                                                                                            |
| Contraseña inicial    | 8 caracteres con letra, dígito y especial de un alfabeto sin ambiguos, generada por CLI. `debe_ofrecer_cambio` obliga a resolver la pantalla de primer ingreso, donde cambiarla es opcional (también puede mantenerse, decisión registrada del responsable).                                                                                                                                                                                                                                                                                   |
| Contraseña nueva      | Mínimo 8 caracteres con letra, número y especial; no puede ser el DNI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Acceso a credenciales | Funciones `SECURITY DEFINER` en `app` (`buscar_acceso`, `registrar_fallo_acceso`, `actualizar_password_acceso`, etc.) con `REVOKE` de `PUBLIC` y `GRANT EXECUTE` solo a `app_user`. Ninguna consulta de negocio lee el hash y ningún mapper lo emite. **Límite:** `app_user` conserva `SELECT` a nivel tabla sobre `public.usuarios` (lo necesita para otras lecturas de control plane), así que la restricción del hash es por convención de acceso, no por privilegio de columna; endurecerlo con grants columnares es una mejora pendiente. |

Límites conocidos: no hay endpoint de refresco ni revocación real de JWT; `cerrar-sesion` registra el evento pero el token sigue válido hasta su vencimiento (8 horas). Esto es una decisión vigente, no un defecto accidental; si se necesita revocación inmediata hay que diseñarla.

## 2. Autorización

- La identidad la resuelve `AutenticacionGuard` desde el control plane (`app.membresias_de_usuario`), nunca desde `user_metadata` ni claims de autorización del token.
- `X-Tenant-Slug` es solo selector de membresía; no prueba identidad ni autorización. El slug público va en la ruta y se resuelve en el servidor.
- Los permisos son datos (`public.rol_permiso`) cargados en memoria. Solo cuentan alcances `si` y `propio`; ausencia, `no` o `a_definir` deniegan. Con varios roles gana el alcance más amplio. El alcance `propio` se verifica por recurso (por ejemplo `profesional_id` de la sesión).
- La asignación de roles prohíbe autoasignación y prohíbe otorgar o quitar roles de nivel igual o superior al nivel máximo del actor.
- Todo handler exige decisión explícita: `@Publico`, `@SoloAutenticado` o `@RequierePermiso`. Los tests de arquitectura fallan si falta el decorador.

## 3. Aislamiento multi-tenant

Defensa en profundidad en tres capas independientes:

1. **Ruteo físico por schema.** Cada institución vive en `tenant_<slug_seguro>_<uuid12>`, resuelto dentro de la transacción desde `public.tenants.schema_nombre` y solo para tenants `activo`. El cliente nunca envía el schema.
2. **`tenant_id` con CHECK fijo.** Toda tabla tenant conserva `tenant_id NOT NULL` con un CHECK del UUID de esa institución y FK compuestas `(tenant_id, id)`. El schema es ruteo, no la frontera.
3. **RLS forzada.** `ENABLE` y `FORCE ROW LEVEL SECURITY` en todas las tablas tenant, con políticas que exigen `tenant_id = (SELECT app.current_tenant_id())` más políticas restrictivas de rol. El runtime es `app_user`, sin `BYPASSRLS` ni `service_role`.

El contexto transaccional se fija con `SET LOCAL ROLE app_user` y `set_config(..., true)` para tenant, usuario, roles, profesional y `search_path`. Todo muere con la transacción: nada queda pegado a la sesión física del pool, lo cual es obligatorio con PgBouncer en modo transaccional.

## 4. Funciones SECURITY DEFINER

Reglas aplicadas en todas las migraciones:

- `SET search_path = ''` y referencias completamente calificadas dentro del cuerpo.
- `REVOKE` de `PUBLIC` y de `anon`/`authenticated`; `GRANT EXECUTE` solo al rol que corresponde.
- Políticas `*_definidor` en las tablas que el owner de la función necesita atravesar, condicionadas a `current_user <> 'app_user'`: el definer no abre nada al runtime.
- Las operaciones públicas minimizadas (padrón, perfiles, verificación de credencial, turnos del documento, validación de OTP) existen como funciones definer justamente para no otorgar `SELECT` amplio a `app_user`.

## 5. Superficie pública y anti-enumeración

| Superficie                   | Control anti-enumeración real                                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Verificación de credencial   | Token inválido, inexistente, revocado o de tenant suspendido/sin schema producen el mismo 404. La respuesta exitosa solo expone nombre completo, matrícula, habilitado y nombre del tenant.            |
| OTP del portal paciente      | `POST .../otp` responde 202 uniforme exista o no el documento. El código es de 6 dígitos, vence a los 10 minutos, se guarda solo SHA-256, máximo 5 intentos y crear uno nuevo invalida los anteriores. |
| Token de portal              | HMAC de 30 minutos ligado a tenant y documento, firmado con `PORTAL_TOKEN_SECRET` (mínimo 32 caracteres en producción).                                                                                |
| Acciones de turno por enlace | Token de 32 bytes base64url; solo SHA-256 en base. Consumo atómico de un solo uso; re-apertura devuelve el estado actual sin reaplicar. Inexistente o vencido responden el mismo 404.                  |
| Contenidos no publicados     | Inexistente, no publicado y eliminado producen el mismo 404 en la superficie pública.                                                                                                                  |
| Callback OAuth Google        | Cualquier `state` inválido, vencido o reutilizado produce el mismo redirect opaco de error; el índice público guarda solo el hash del state.                                                           |

## 6. Secretos y tokens almacenados

| Material                         | Almacenamiento real                                                                                                                                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token de credencial              | Claro solo dentro del schema tenant; en `public.ruteo_credenciales` solo SHA-256. 32 bytes aleatorios, nunca derivado de la matrícula.                                                                                            |
| Código OTP                       | Solo SHA-256 en `otp_paciente`.                                                                                                                                                                                                   |
| Token de acción de turno         | Solo SHA-256 en `acciones_turno`.                                                                                                                                                                                                 |
| `state` y verifier PKCE de OAuth | Solo hash del state en base; el verifier se guarda cifrado con la misma envoltura de secretos.                                                                                                                                    |
| Refresh token de Google          | Cifrado envelope AES-256-GCM: DEK por secreto envuelta con la KEK de configuración (`GOOGLE_TOKEN_ENCRYPTION_KEY`), AAD ligado a tenant/usuario/conexión/proveedor/tipo. Fallo de descifrado → `requiere_reconexion`, sin bypass. |
| Contraseñas                      | argon2id, ver sección 1.                                                                                                                                                                                                          |
| Secretos de plataforma           | Solo por variables de entorno; producción exige longitudes mínimas y TLS con `channel_binding=require` en `DATABASE_URL`. Nunca en el repo ni en la base.                                                                         |

## 7. Integraciones externas

- **Webhook de Meta:** handshake con verify token; verificación `X-Hub-Signature-256` sobre el cuerpo crudo (`rawBody`) con comparación en tiempo constante; deduplicación por `webhook_eventos` sin persistir contenido personal del mensaje. Configuración todo-o-nada de las cuatro variables.
- **Google OAuth:** PKCE, inicio de 10 minutos de un solo uso (se marca usado antes del intercambio para impedir replay), solo el último inicio queda válido, redirect final a URL configurada del servidor — nunca a una URL del cliente. El payload espejo en Calendar no copia datos del paciente.
- **Envíos:** el provider sale fuera de la transacción; los códigos de error que se persisten son acotados, sin cuerpos del proveedor ni datos personales.

## 8. Archivos

- MIME por lista blanca (imágenes, PDF, texto, Word) y tamaño máximo `UPLOADS_MAX_BYTES` (default 10 MiB, acotado entre 64 KiB y 50 MiB).
- Ruta relativa validada contra path traversal; escritura con `IfNoneMatch: '*'`/flag exclusivo, sin sobrescritura; sha256 calculado en metadata.
- No existen URLs públicas ni firmadas: el contenido se descarga solo por endpoints autorizados de la API.
- Si la transacción de metadata falla, el objeto huérfano se borra best effort.
- Producción rechaza `STORAGE_DRIVER=local`.

## 9. Auditoría y minimización

- Las escrituras de dominio se auditan en la misma transacción; si la operación falla no queda evento huérfano.
- El diff se rige por lista blanca de campos por recurso; lo no auditable queda enmascarado o fuera. No se registran valores clínicos, tokens, contraseñas ni cuerpos de mensajes.
- La cadena de hash de auditoría está activa por defecto.
- El filtrado final de campos sensibles va en mappers y funciones públicas minimizadas: los endpoints públicos devuelven exactamente lo necesario (el padrón no expone `id` ni contacto; los huecos no exponen profesional interno; el portal paciente solo ve sus propios turnos tras OTP). La localidad pública decidida el 2026-12-26 será el único dato de ubicación permitido en padrón/perfil cuando se implemente; el lugar exacto, domicilio, modalidad a domicilio y la declaración jurada completa permanecen internos o no publicables salvo decisión expresa futura.

## 10. Transporte y cabeceras

- helmet con CSP `default-src 'none'` y `frame-ancestors 'none'` en JSON (documentación con CSP propia), HSTS en producción, `referrer-policy: no-referrer`, `x-powered-by` deshabilitado.
- CORS por orígenes exactos desde configuración, sin comodín y `credentials: false`.
- `trust proxy` acotado a entero de saltos o lista CIDR; nunca `true` ni `*`.
- Límite de body JSON configurable (`BODY_LIMIT`, default 100 kB); subidas de archivos limitadas por `UPLOADS_MAX_BYTES`.
- Errores en formato RFC 9457 (`application/problem+json`) sin filtrar internals en producción.

## 11. Rate limiting

Límites implementados con `@nestjs/throttler` en memoria del proceso: global (120/min por defecto), `auth` (30/min), `publico` (60/min), `verificacion` (20/min), `reserva` (10/min), `webhook` (240/min), `formulario` (5/min) y `formulario-dia` (10/día). Los throttlers acotados son opt-in por `@Limite('<nombre>')`; el global aplica a todo.

Límites conocidos:

1. En serverless el store es memoria del contenedor: protección best-effort por instancia, no contador distribuido exacto.
2. `THROTTLE_VERIFICACION_POR_DIA` existe en configuración (default 300/día) pero **no está cableado a ningún throttler**: es deriva registrada, no un control activo. No documentarlo como implementado.

## 12. Configuración endurecida en producción

El arranque falla en producción si: `DB_DRIVER=pglite`, `AUTH_DRIVER=dev`, falta o es débil `AUTH_JWT_SECRET`/`PORTAL_TOKEN_SECRET`/`CURSOR_SECRET`/`GOOGLE_TOKEN_ENCRYPTION_KEY`, `DATABASE_URL` sin TLS o sin `channel_binding=require`, `CORS_ORIGINS` ausente o con comodines, `TRUST_PROXY` inválido, `STORAGE_DRIVER=local`, configuración parcial de Meta o de Google, o `ENLACES_BASE_URL` que no sea HTTPS (la base de verificación admite HTTP solo para localhost fuera de producción).

## 13. Deudas y límites declarados

Estado real que no debe presentarse como control implementado:

1. Sin revocación ni refresco de JWT de sesión (ver sección 1).
2. `THROTTLE_VERIFICACION_POR_DIA` sin uso real (ver sección 11).
3. La purga de auditoría no corre dentro de la aplicación: la retención configurable es criterio, la ejecución es procedimiento externo pendiente.
4. La custodia de la KEK de Google es una variable de entorno; KMS/secret manager sigue pendiente.
5. El cron externo de `worker-tick` es mecanismo soportado pero no verificable desde el repo: sin scheduler configurado no hay recordatorios ni sincronización de calendario en serverless.
6. En modo simulado de WhatsApp sin app secret no se exige firma del webhook: ayuda de desarrollo, inaceptable en producción.
7. No hay provider de email aunque el canal exista en el modelo de notificaciones.
8. `administrador_plataforma` existe como rol de plataforma sin endpoint de alta de tenants: la provisión sigue siendo operación manual del rol owner/migración.
