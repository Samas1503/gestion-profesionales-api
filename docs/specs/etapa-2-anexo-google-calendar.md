# Etapa 2 — Anexo Google Calendar

Estado al 2026-12-24: implementado en backend y desplegado; pendiente de activación operativa si el Colegio decide habilitarlo (proyecto Google Cloud, verificación de app, KMS/secret manager y prueba end-to-end con credenciales reales).

Fecha: 2026-12-09.

Referencias: [spec de etapa 2](etapa-2-agenda-de-turnos.md), [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md), [preguntas abiertas](../preguntas-abiertas.md#turnos), [roles y permisos](../roles-y-permisos.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó schemas por institución y ya está implementado. En la implementación vigente sus tablas operativas y secretos cifrados pertenecen al schema del tenant; el callback sin tenant en la ruta usa el índice público mínimo `state_hash → tenant_id`, sin verifier ni secretos. Ver [análisis 08](../analisis-y-diseno/08-schema-por-institucion.md).

Referencias externas verificadas el 2026-12-09: [scopes de Calendar API](https://developers.google.com/workspace/calendar/api/auth), [expiración de refresh tokens OAuth](https://developers.google.com/identity/protocols/oauth2#refresh-token-expiration) y [OpenID Connect de Google](https://developers.google.com/identity/openid-connect/openid-connect). La configuración vigente debe confirmarse de nuevo en Google Cloud Console antes del lanzamiento.

## 1. Decisiones cerradas

- PA-2.7 queda resuelta: la conexión es **opcional y por profesional**. Cada profesional conecta su propia cuenta de Google para reflejar su agenda. No se usa una cuenta de Google del Colegio ni una cuenta compartida.
- Solo el rol `profesional` puede conectar, ver el estado, reconectar o desconectar su integración, con alcance propio. Pacientes y roles administrativos no tienen esta función porque no son titulares de una agenda.
- Google Calendar es un reflejo de consulta personal del profesional. La base de datos sigue siendo la única fuente de verdad de la agenda.
- La sincronización es **unidireccional base → Google**. Nunca se importan ni se aceptan cambios hechos directamente en Google.
- La aplicación crea un calendario secundario propio dentro de la cuenta del profesional. No escribe en el calendario principal ni en calendarios preexistentes.
- El evento visible contiene el mínimo indispensable: título exactamente `Turno`, inicio, fin y zona horaria. No lleva nombre, documento, teléfono, notas, motivo, especialidad ni identificadores del paciente.
- Los refresh tokens de Google se **cifran**, no se hashean. Un hash es irreversible y haría imposible usarlos contra la API de Google. Los access tokens son efímeros y no se persisten.
- Queda prohibido usar DNI, matrícula o un hash de esos datos como clave o material de derivación de claves. Son datos personales, de baja entropía, potencialmente conocidos y sujetos a corrección.

## 2. Alcance y supuestos

Dentro:

- Alta OAuth de una cuenta de Google por profesional y tenant.
- Estado de la conexión para el propio profesional.
- Reconexión cuando Google revoca o invalida el acceso.
- Desconexión voluntaria con revocación del token en Google.
- Creación, actualización y borrado de eventos espejo de turnos futuros o vigentes.
- Reintentos sin bloquear la reserva, cancelación ni reprogramación.

Fuera:

- Leer otros calendarios o eventos personales del profesional.
- Escribir en el calendario principal.
- Importar cambios, cancelaciones o eventos creados manualmente en Google.
- Invitaciones a pacientes por Google Calendar.
- Una integración institucional con una cuenta del Colegio.
- Implementación en la fase 1. Este anexo es diseño de la etapa 2.

Si en el futuro se pide escribir en calendarios existentes del usuario, hace falta una decisión nueva porque el scope necesario sería más amplio y cambiaría el análisis de privacidad y verificación de Google.

## 3. Scope y calendario de aplicación

El acceso a Calendar usa el scope mínimo:

```text
https://www.googleapis.com/auth/calendar.app.created
```

Ese scope permite crear calendarios secundarios y operar sobre calendarios creados por la aplicación. No alcanza para leer el calendario principal ni eventos ajenos, lo cual es intencional. Además se solicitan los scopes de identidad `openid email`, sin `profile`, únicamente para mostrar al propio profesional qué cuenta de Google quedó conectada. No se usa Google como proveedor de autenticación de la plataforma ni se autoriza nada con el email.

Al conectar, el backend crea o reutiliza un calendario secundario llamado por defecto `Turnos del Colegio`. El nombre puede ser configurable por instalación o tenant, pero no debe incluir datos de pacientes. El profesional puede verlo y configurar sus notificaciones en Google Calendar. Debe quedar claro en la interfaz que ese calendario es administrado por la aplicación: los cambios manuales no se sincronizan de vuelta y pueden ser sobrescritos o recreados desde la base.

No se usa `calendar`, `calendar.events` ni otro scope que permita ver o modificar todos los calendarios del usuario. Un cambio de scope exige ADR nuevo, nueva pantalla de consentimiento y revisión de privacidad.

## 4. Flujo OAuth

### 4.1 Inicio desde la agenda

1. El profesional autenticado pide conectar Google Calendar.
2. El backend valida el permiso `integracion.conectar` con alcance propio y que el usuario del contexto esté vinculado al profesional del tenant.
3. Si ya existe una conexión `conectada`, responde conflicto. Si está `desconectada` o `requiere_reconexion`, permite iniciar una reconexión.
4. Genera:
   - `state`: al menos 32 bytes aleatorios, codificado en base64url;
   - `code_verifier` PKCE: aleatorio, de longitud válida para S256;
   - un inicio OAuth efímero asociado a `(tenant_id, user_id, profesional_id)`.
5. Elimina físicamente los inicios anteriores no usados del mismo `(tenant_id, profesional_id)`; solo el último inicio queda válido. Como son efímeros y técnicos, no hace falta conservarlos.
6. Persiste solo `sha256(state)`, la fecha de vencimiento y el `code_verifier` cifrado. No persiste `state` en texto plano.
7. Devuelve una URL de autorización de Google con:
   - `response_type=code`;
   - `client_id` del backend;
   - `redirect_uri` exacto del callback configurado;
   - scopes `openid email https://www.googleapis.com/auth/calendar.app.created` (separados por espacio y codificados en la URL);
   - `access_type=offline`;
   - `prompt=consent` para obtener `refresh_token` también en reconexiones;
   - `include_granted_scopes=false`;
   - `state`;
   - `code_challenge` y `code_challenge_method=S256`.
8. El frontend abre esa URL en la misma pestaña o en el flujo nativo equivalente. La API no expone el client secret ni firma nada en el navegador.

El inicio vence a los 10 minutos y es de un solo uso. Los inicios vencidos se borran por limpieza operativa.

### 4.2 Callback de Google

El callback es público porque llega como redirección del navegador desde Google, pero no acepta datos de conexión sin un `state` válido.

1. Recibe `code`, `state` o `error`.
2. Busca el inicio por `sha256(state)`, valida tenant, profesional, usuario, vencimiento y que no haya sido usado.
3. Marca el inicio como usado antes o dentro de la misma transacción del intercambio, para impedir replay.
4. Si Google devolvió `error` o no hay `code`, termina en error sin exponer detalles.
5. Intercambia el `code` en Google usando client secret y `code_verifier`. El verifier se descifra solo en memoria y se elimina de la copia operativa al terminar.
6. Verifica que el scope concedido cubra el acceso de Calendar necesario y que Google haya devuelto `refresh_token`. Si falta el scope o el refresh token, la conexión no queda activa y los tokens recibidos se descartan de memoria.
7. Si se concedieron los scopes de identidad, consulta `https://openidconnect.googleapis.com/v1/userinfo` server-to-server con el access token recién emitido, solo para obtener `sub` y email de la cuenta autorizante. Si Google no concede esos scopes opcionales o la consulta de identidad no está disponible, la conexión puede quedar activa igual con `cuenta_google_id`/`email_cuenta` nulos: lo indispensable es el scope de Calendar. No acepta un `id_token` enviado por el cliente ni lo persiste; si en implementación se opta por validar el `id_token` de la respuesta, primero hay que verificar firma JWKS, `iss`, `aud`, `exp` y `at_hash` según OpenID Connect. El email nunca se usa como identificador principal ni como credencial de la plataforma.
8. Obtiene o crea el calendario secundario de aplicación.
9. Guarda metadata mínima de la conexión y el refresh token cifrado. En una reconexión se crea una nueva fila de conexión: no se sobrescriben secretos viejos; las filas anteriores quedan `desconectadas`, con sus sincronizaciones canceladas y su material cifrado retenido solo para revocación best effort.
10. Encola la sincronización inicial de turnos futuros o vigentes no cancelados del profesional.
11. Redirige al frontend configurado con un resultado opaco, por ejemplo `calendario=conectado` o `calendario=error`.

El destino del redirect final es una URL configurada del frontend, nunca una URL arbitraria enviada por el cliente. Esto evita open redirects. La respuesta del callback debe llevar `Cache-Control: no-store` y `Referrer-Policy: no-referrer` para no propagar la URL de callback, que transitoriamente contiene `code` y `state`, hacia el frontend o terceros por cabeceras de navegación. La respuesta del inicio OAuth también debe ser `no-store` porque devuelve la URL con `state`.

Un `state` inválido, vencido, reutilizado o ajeno produce el mismo resultado genérico de error. Si el flujo falla después del intercambio pero antes de persistir la conexión, el backend intenta revocar el refresh token recibido antes de descartarlo, en best effort. El `code`, el `state`, el verifier y los tokens no se escriben en logs ni auditoría.

### 4.3 Estado visible

El profesional puede consultar solo su propio estado:

- `sin_conexion`: nunca conectó o desconectó;
- `conectada`: hay un refresh token operativo y un calendario configurado;
- `requiere_reconexion`: Google invalidó el acceso, faltan scopes o la cuenta exige nuevo consentimiento. Google no notifica la revocación en tiempo real: la plataforma la detecta al renovar/usar el token o al recibir `invalid_grant`.

El estado puede mostrar el email de la cuenta conectada para que el profesional detecte si eligió una cuenta incorrecta. Por eso se solicitan `openid email`; no se solicita `profile`. Es un dato personal del propio profesional: no se expone a otros roles, no se copia a auditoría y no sirve para autenticar en la plataforma.

### 4.4 Desconexión

Al desconectar:

1. La fila de metadata pasa a `desconectada` y las sincronizaciones pendientes quedan canceladas en la misma transacción. En esa misma escritura se limpian `cuenta_google_id` y `email_cuenta`, que no son necesarios para conservar el historial técnico. Desde ese momento la aplicación no vuelve a usar el token para sincronizar.
2. El backend intenta revocar el refresh token en Google llamando `POST https://oauth2.googleapis.com/revoke` con el token en el cuerpo formulario, nunca en URL ni logs.
3. Si la revocación confirma éxito, o si Google responde que el token ya era inválido, se eliminan físicamente de la copia operativa el refresh token, las claves envueltas y cualquier material efímero restante.
4. Si la revocación falla por red, timeout o un 5xx transitorio, el material cifrado queda retenido solo como `revocacion_pendiente`, con reintentos por worker durante un máximo de 24 horas. Ese material no puede usarse para sincronizar. Al confirmarse la revocación o al vencer ese plazo se elimina físicamente; si vence sin confirmación, queda alerta operativa y el usuario puede revocar manualmente desde la seguridad de su cuenta Google.
5. La fila de metadata queda `desconectada` para trazabilidad, sin secretos una vez completada o agotada la revocación y sin email/id de cuenta Google desde el paso inicial.

La desconexión **no borra automáticamente** el calendario secundario ni los eventos ya copiados. Ese calendario pertenece a la cuenta de Google del profesional y borrarlo podría eliminar cambios o preferencias que el usuario haya hecho allí. La interfaz debe avisar que los eventos existentes quedan en Google, que ya no se actualizarán y que el usuario puede borrar manualmente ese calendario desde Google Calendar. La revocación del token es la medida principal: aunque una copia antigua del ciphertext apareciera en un respaldo, el token ya no debe servir una vez revocado.

### 4.5 Reconexión

La reconexión repite el flujo OAuth completo y crea una conexión nueva; no reutiliza ni sobrescribe la fila de secretos anterior. Al confirmarse la nueva conexión, las conexiones anteriores quedan `desconectadas` y el worker revoca sus tokens viejos en best effort antes de eliminar ese ciphertext, igual que en una desconexión. Si vuelve la misma cuenta de Google y el calendario previamente creado sigue accesible, se reutiliza. Si es otra cuenta o el calendario ya no existe, se crea uno nuevo y los `google_event_id` de turnos futuros o vigentes se descartan para forzar una recreación limpia. Los eventos viejos que hayan quedado en la otra cuenta o calendario no se copian ni migran.

Al conectar o reconectar no basta crear los turnos activos: también hay que revisar turnos con `google_event_id` que hayan quedado cancelados mientras la integración estaba desconectada y borrar esos eventos espejo, incluso si la fecha ya pasó. Después del borrado confirmado se limpia el id. Así se evita que un turno cancelado reaparezca como vigente al volver a conectar.

### 4.6 Baja del profesional o del tenant

Si el profesional pierde la membresía, queda desactivado o se elimina lógicamente, el sistema debe iniciar la misma desconexión en best effort: revocar token, cancelar sincronizaciones y limpiar secretos. Lo mismo aplica si se desactiva o elimina el tenant. Esa baja no borra automáticamente el calendario de Google por las mismas razones de propiedad de datos, pero la plataforma deja de tener autorización operativa para usarlo.

## 5. Configuración operativa de Google

Antes de implementar el entorno real hace falta:

1. Crear o elegir el proyecto de Google Cloud de la plataforma.
2. Habilitar Google Calendar API.
3. Configurar pantalla de consentimiento OAuth con nombre, contacto, política de privacidad y alcances declarados (`openid`, `email` y Calendar).
4. Crear un cliente OAuth de tipo aplicación web por entorno.
5. Registrar el callback exacto del backend como redirect URI.
6. Guardar client id y client secret en el gestor de secretos del entorno, nunca en el repositorio.
7. Mientras la app esté en estado de prueba, usar usuarios de prueba autorizados y planificar sus límites. Según la documentación vigente de Google, una app externa en prueba tiene cupo de usuarios de prueba y, cuando pide scopes de API como Calendar, los refresh tokens vencen a los 7 días. Por eso el piloto no debe interpretar `invalid_grant` semanal como un defecto de sincronización. Antes de producción hay que pasar la app a producción/verificación según corresponda y confirmar en Cloud Console los requisitos vigentes para los scopes declarados; la clasificación puede cambiar y el tiempo de revisión debe entrar al plan.

Configuración lógica esperada:

- `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` por entorno;
- `GOOGLE_CALENDAR_REDIRECT_URI` con el callback exacto del backend;
- `GOOGLE_CALENDAR_FRONTEND_RESULT_URL` con el destino final permitido del frontend;
- `GOOGLE_TOKEN_ENCRYPTION_KEY` solo en desarrollo/tests, con 32 bytes aleatorios; en producción se reemplaza por configuración del KMS/secret manager decidido en PA-2.10.

No se configura una cuenta de Google del Colegio. El client id/secret son de la aplicación y autorizan el flujo; la agenda que se modifica sigue siendo la de la cuenta que cada profesional consiente.

## 6. Datos que se guardan y datos prohibidos

### Se puede guardar

Por conexión:

- ids internos: tenant, usuario, profesional y conexión;
- proveedor, fijo `google`;
- estado de la conexión;
- id estable de la cuenta de Google (`sub`), cuando el consentimiento de identidad lo devuelve;
- email de la cuenta conectada, solo para mostrar al propio profesional y cuando el scope `email` fue concedido;
- scopes concedidos;
- id del calendario secundario creado por la aplicación;
- fecha de conexión/desconexión; el email y el id de cuenta se limpian al desconectar;
- código acotado del último error;
- refresh token cifrado;
- versión de clave y clave de datos envuelta.

El access token de Google no se guarda: se usa solo en memoria durante el callback o una corrida del worker.

Por turno:

- `turnos.google_event_id`, para actualizar o borrar el evento espejo.

### No se guarda

- contraseña de Google;
- tokens en texto plano;
- `code` OAuth, `state` ni `code_verifier` en texto plano;
- tokens, `id_token`, secretos ni ciphertext en logs, auditoría o respuestas de API;
- contenido de eventos personales ajenos;
- datos del paciente en el evento;
- DNI ni matrícula como material criptográfico.

## 7. Modelo de datos previsto

La migración implementada `db/migrations/tenant/20261213120000_calendario.sql` creó estas tablas. Esta sección se conserva como modelo/invariantes; los detalles físicos exactos se verifican contra esa migración.

### `conexiones_calendario`

Metadata sin secretos:

- `id`, `tenant_id`, `user_id`, `profesional_id`;
- `proveedor` con check `google`;
- `estado` en `conectada`, `requiere_reconexion`, `desconectada`;
- `cuenta_google_id`, `email_cuenta`, `google_calendar_id`, `scopes`;
- `conectada_en`, `desconectada_en`, `ultimo_error_codigo`;
- columnas comunes de auditoría temporal y borrado lógico.

Invariantes:

- FK compuesta `(tenant_id, profesional_id)` hacia `profesionales`;
- `user_id` hacia `usuarios`;
- una sola conexión vigente por `(tenant_id, profesional_id)`, implementada con índice único parcial cuando `estado` es `conectada` o `requiere_reconexion`; las filas `desconectadas` quedan como historial;
- RLS por tenant, FORCE RLS, grants explícitos a `app_user`, sin acceso público.

### `conexiones_calendario_secretos`

Material cifrado separado de la metadata:

- `(tenant_id, conexion_id)` como clave y FK compuesta;
- `refresh_token_cifrado`;
- `clave_datos_envuelta`;
- `version_clave`;
- `version_secreto`, entero que aumenta cada vez que cambia el refresh token;
- `revocacion_pendiente`, `proxima_revocacion_en`, `revocacion_intentos` y `revocacion_limite_en` cuando una desconexión todavía no pudo confirmarse en Google;
- timestamps.

Es una tabla técnica de secretos, no una tabla de negocio. La copia operativa del material se elimina físicamente cuando la revocación se confirma o se agota, o cuando ya no corresponde. Esta excepción al borrado lógico es intencional y debe quedar comentada en la migración. Los respaldos siguen reteniendo ciphertext según su política, pero el token debe revocarse al desconectar y la KEK debe estar fuera de la base.

### `oauth_inicios_calendario`

Estado efímero del flujo OAuth:

- `(tenant_id, id)`;
- `user_id`, `profesional_id`;
- `state_hash` único;
- `pkce_verifier_cifrado`, `clave_datos_envuelta`, `version_clave`;
- `expira_en`, `usado_en`, `created_at`.

También es técnica. No guarda `state` en claro ni `code`. Los usados y vencidos se eliminan físicamente por limpieza. La retención máxima operativa propuesta es 24 horas. Un índice único parcial por `(tenant_id, profesional_id)` mientras `usado_en` sea null evita que dos clicks concurrentes dejen dos inicios válidos.

### `sincronizaciones_calendario`

Outbox por turno:

- `(tenant_id, id)`;
- FK compuesta a la conexión y FK compuesta al turno;
- `estado` en `pendiente`, `enviada`, `fallida`, `cancelada`;
- `google_event_id` propuesto/confirmado para que los reintentos de creación sean idempotentes;
- sin una `operacion` persistida: la fila es una marca de sincronización pendiente y el worker decide crear, actualizar o borrar según el estado actual del turno al ejecutarla, evitando aplicar acciones viejas;
- `turno_actualizado_en`, `reclamada_en`, `reclamada_hasta` para detectar escrituras posteriores y leases de worker;
- `intentos`, `programada_para`, `ultimo_error_codigo`;
- timestamps y columnas de borrado lógico, porque la fila representa trabajo de sincronización vinculado a un turno del tenant.

Debe existir como máximo una sincronización pendiente por turno. Si el turno cambia mientras una sincronización está en curso, la escritura de negocio actualiza `turno_actualizado_en` en esa fila dentro de la misma transacción. Si no hay una pendiente, crea una nueva aunque existan filas históricas `enviada` o `fallida`; una falla definitiva no debe dejar muteada la sincronización de cambios posteriores. La última escritura de la base tiene que provocar una nueva evaluación; no vale aplicar un evento viejo encima del estado final. Las filas `fallida` solo se reintentan manualmente por operación o quedan como señal de incidente.

Todas las tablas cumplen tenant `NOT NULL`, índices de FK, ENABLE/FORCE RLS, grants explícitos y políticas restrictivas por rol según la sección 10.

## 8. Cifrado de tokens

### 8.1 Esquema elegido

Se usa cifrado envelope:

1. Por cada conexión se genera una DEK aleatoria de 256 bits. Cada inicio OAuth efímero usa una DEK propia equivalente, porque todavía no existe `conexion_id`.
2. Cada secreto se cifra con AES-256-GCM y un nonce aleatorio de 96 bits.
3. La DEK se envuelve con una KEK administrada fuera de la base de datos.
4. En la base se guarda ciphertext, nonce/tag dentro del formato binario o envelope elegido, `clave_datos_envuelta` y `version_clave`.
5. Los datos autenticados asociados (AAD) incluyen tenant, usuario, conexión o inicio OAuth, proveedor y tipo de secreto (`refresh_token` o `pkce_verifier`). Así, un ciphertext copiado a otra fila, tipo o tenant no descifra como válido.

El access token nunca se persiste. Se obtiene con el refresh token al inicio del callback o de una corrida del worker, se conserva solo en memoria para esa unidad de trabajo y se descarta. Si una corrida procesa varios turnos de la misma conexión, puede reutilizar ese access token en memoria hasta su vencimiento sin escribirlo en base. El refresh token nunca queda en texto plano en base.

### 8.2 Dónde vive la KEK

- Producción: KEK en un KMS o secret manager con control de acceso independiente de la base. La aplicación recibe permiso de envolver/desenvolver, no acceso a exportar la clave.
- Desarrollo y tests: se permite una clave maestra local de 32 bytes en variable de entorno, generada aleatoriamente por cada desarrollador o fixture.
- Producción no puede usar la clave por variable de entorno como mecanismo final. El proveedor concreto de KMS/secret manager queda en PA-2.10 porque depende de la infraestructura de despliegue y custodia de secretos.

### 8.3 Rotación y ciclo de vida

- `version_clave` permite coexistir varias KEK durante una rotación.
- Al usar un secreto cifrado con una versión vieja, el sistema puede reenvolver la DEK de forma oportunista; también puede existir una tarea operativa de reenvolado.
- Nunca se rota una clave derivando la nueva de DNI, matrícula, email ni datos personales.
- Si Google devuelve un refresh token nuevo, se cifra y reemplaza el anterior.
- Al desconectar, se revoca el token en Google y se elimina la copia operativa del material cifrado y de la DEK envuelta al confirmar o agotar esa revocación.
- La pérdida de la KEK hace ilegibles los refresh tokens guardados; las conexiones pasan a `requiere_reconexion`. No hay recuperación sin nuevo consentimiento del profesional.

### 8.4 Uso del refresh token y access token en memoria

El worker agrupa el trabajo por conexión y no procesa en paralelo dos lotes de la misma conexión. Antes de llamar a Calendar, lee el refresh token y su `version_secreto`, lo usa contra el endpoint de tokens de Google y mantiene el access token resultante solo en memoria para esa corrida. Conserva el refresh token anterior salvo que Google devuelva uno nuevo; en ese caso lo cifra y lo escribe con actualización optimista `WHERE version_secreto = <versión leída>`. Si otra corrida ya actualizó ese secreto, no lo pisa: descarta el token recibido, relee la versión vigente y puede reintentar una vez. Nunca escribe el access token en la base ni en logs. Un `invalid_grant` persistente en este paso no se reintenta como error transitorio: marca `requiere_reconexion` y dispara la limpieza/revocación best effort del secreto inutilizable.

### 8.5 Por qué no DNI + matrícula

La combinación DNI + matrícula no es una clave segura aunque se mezcle con un secreto de entorno:

- si lo que se guarda es un hash del token, ese hash es irreversible y el token ya no puede usarse contra Google;
- si el hash de DNI + matrícula se usa como clave o como entrada de derivación, la matrícula puede ser pública y el DNI es un dato personal de espacio reducido;
- derivar una clave de esos datos ata el cifrado a datos que pueden corregirse;
- una fuga del secreto de entorno junto con la base permitiría probar combinaciones de documentos y matrículas;
- usar datos personales como material criptográfico aumenta el impacto de una fuga sin necesidad.

Si se deriva contexto, se hace con HKDF desde una clave maestra y contexto técnico interno (`tenant_id`, `user_id`, `conexion_id`, proveedor y tipo de secreto), no con DNI ni matrícula.

## 9. Sincronización de eventos

### 9.1 Semántica

- La base manda. Si la base y Google difieren, se corrige Google.
- Crear turno encola sincronización solo si el profesional tiene conexión `conectada`.
- Reprogramar o actualizar horario del turno actualiza el evento.
- Cancelar borra el evento espejo si existe y, cuando el borrado queda confirmado, limpia `turnos.google_event_id` para no reintentarlo como si siguiera vigente. Un turno eliminado lógicamente se trata como cancelado para Calendar.
- Si no hay conexión al momento del cambio, no se genera backlog histórico. Al conectar, se sincronizan turnos futuros o vigentes no cancelados —es decir, `fin` posterior al momento de conexión— y se limpian eventos previamente sincronizados cuyo turno haya quedado cancelado.
- Los turnos pasados no se crean en una conexión nueva por minimización de datos. Los eventos de turnos que ya estaban sincronizados permanecen como historial en la cuenta del profesional, salvo que representen un turno cancelado y la reconexión los limpie.
- Cambios manuales en Google no se leen ni se importan. Si el usuario edita o borra un evento espejo, una sincronización posterior puede actualizarlo o recrearlo según el estado de la base.
- El alcance inicial es sincronización automática por eventos de negocio y sincronización inicial/reconexión. No incluye una reconciliación completa periódica ni adopción de eventos manuales desconocidos dentro del calendario de aplicación. Si esa reconciliación se necesita, se diseña como mejora posterior con límites de cuota y privacidad.

### 9.2 Contenido exacto del evento

El payload lógico es:

```json
{
  "summary": "Turno",
  "start": { "dateTime": "<inicio ISO>", "timeZone": "<zona IANA del tenant>" },
  "end": { "dateTime": "<fin ISO>", "timeZone": "<zona IANA del tenant>" },
  "visibility": "private",
  "reminders": { "useDefault": true }
}
```

Reglas:

- `description` y `location` se omiten.
- `attendees` se omite o queda vacío; nunca se invita al paciente.
- No se guardan IDs internos en `extendedProperties` salvo que una necesidad operativa futura lo justifique con una revisión de privacidad.
- El backend genera el id del evento antes de llamar a Google: al menos 128 bits aleatorios codificados en base32hex minúsculo (`a-v` y `0-9`), dentro de la longitud exigida por Google. No usa el UUID del turno, DNI, matrícula ni un identificador legible del paciente. Mientras la creación no se confirma, ese id queda en la fila de `sincronizaciones_calendario`; recién al confirmarse se copia a `turnos.google_event_id`. Reintentar el insert con el mismo id vuelve idempotente una creación cuya respuesta se perdió; un conflicto por ese id dentro del calendario de aplicación se trata como creación ya efectuada y se reconcilia. La actualización de `turnos` y de la fila outbox después de una llamada exitosa se confirma en la misma transacción de base.
- Los recordatorios usan la preferencia del calendario/usuario. La aplicación no agrega textos personalizados.

### 9.3 Outbox y reintentos

La operación de agenda no debe fallar porque Google falle. La escritura del turno y el encolado ocurren en la misma transacción de base; la llamada a Google ocurre después, en el worker.

Reglas operativas:

1. El worker corre en contexto `sistema`. Puede iterar tenants activos y trabajar tenant por tenant; no necesita saltarse RLS de forma global. Selecciona filas `pendiente` vencidas cuyo lease esté libre (`reclamada_hasta` nulo o vencido) y las reclama en una transacción corta. No mantiene locks de base abiertos durante la llamada externa.
2. Al reclamar guarda una ventana `reclamada_hasta` suficiente para el timeout y lee el estado actual del turno. Si el worker muere, el lease vence y otra corrida puede retomar la fila.
3. Desencripta el token solo en memoria y por el menor tiempo posible.
4. Timeout inicial de llamada: 5 segundos.
5. Si crea un evento nuevo, reutiliza el `google_event_id` opaco ya guardado en la fila outbox para que el reintento sea idempotente.
6. Después de la llamada abre otra transacción y recarga turno y fila. Si `turno_actualizado_en` cambió durante la llamada, no marca la versión vieja como sincronizada: limpia el lease y deja la fila pendiente para reevaluar el estado final. Si no cambió, confirma `turnos.google_event_id` y el estado de la fila en la misma transacción. La confirmación de la fila debe ser una actualización condicionada a que `turno_actualizado_en` siga igual al valor leído; si no afecta filas, se descarta esa confirmación y se reevalúa.
7. Reintento inicial: 1 minuto, backoff exponencial con tope de 15 minutos y máximo 6 intentos. Estos valores son el default técnico propuesto y pueden ajustarse sin cambiar el contrato.
8. `429` o errores de cuota respetan `Retry-After` si viene.
9. Errores 5xx y timeout reintentan.
10. `404` al actualizar un turno vigente significa que el evento desapareció: se recrea. `404` al borrar es éxito idempotente y también permite limpiar el id guardado.
11. `invalid_grant`, revocación o scopes insuficientes no reintentan: la conexión pasa a `requiere_reconexion` y las pendientes quedan canceladas. Como ese material ya no sirve para la sincronización, se aplica la misma limpieza de una desconexión: revocación best effort si el token pudiera seguir vigente y eliminación del ciphertext al confirmar, al detectar que ya era inválido o al agotar el reintento acotado.
12. Un timeout o indisponibilidad del KMS/secret manager es un error interno transitorio y sigue el mismo backoff sin llamar a Calendar. Un fallo de autenticación AEAD/AAD o una KEK incorrecta es incidente de seguridad/configuración: no se relaja la verificación y la conexión queda `requiere_reconexion` si no hay forma operativa de recuperarla.
13. Llegado el tope, la fila queda `fallida` con `ultimo_error_codigo` acotado. No se guarda el cuerpo crudo del error de Google si puede contener datos innecesarios.

Objetivo propuesto: con Google saludable, el 95 % de los cambios se refleja en menos de 2 minutos. La indisponibilidad de Google no reduce la disponibilidad de reserva ni de la agenda interna.

### 9.4 Calendario eliminado o modificado por el usuario

El calendario secundario pertenece al usuario, pero mientras la conexión esté activa se considera administrado por la aplicación. Si `calendars.get` confirma que el calendario guardado ya no existe, el worker puede crear uno nuevo una vez, actualizar `google_calendar_id`, descartar los ids de eventos del calendario anterior para turnos futuros/vigentes y encolar una reconstrucción. No se leen otros calendarios para buscarlo. Si el usuario cambia el nombre, color o recordatorios del calendario, la aplicación no los sobrescribe: solo administra los eventos espejo. Para dejar de sincronizar, el camino correcto es desconectar desde la plataforma, no borrar el calendario.

## 10. Permisos, RLS y auditoría

Permiso de API: `integracion.conectar`, alcance propio del profesional. El mismo permiso cubre iniciar, consultar estado, reconectar y desconectar. No se agrega acceso para presidencia, secretaría, tesorería ni administración.

Políticas previstas:

- `conexiones_calendario`: lectura y escritura del profesional propio o del contexto `sistema`; ningún otro rol.
- `oauth_inicios_calendario`: inserción del profesional propio al iniciar; lectura/marcado solo por `sistema` durante callback y limpieza.
- `conexiones_calendario_secretos`: `SELECT` solo del contexto `sistema`, que es quien sincroniza o completa OAuth. El profesional propio puede insertar, actualizar o borrar solo dentro de flujos autorizados de conexión/desconexión, pero nunca leer ciphertext. Así la desconexión conserva al actor correcto sin convertir los secretos en legibles.
- `sincronizaciones_calendario`: operación del contexto `sistema`. El profesional ve el resultado agregado en el estado de conexión, no las filas internas.

Auditoría mínima:

- inicio de conexión;
- éxito o error genérico del callback;
- desconexión;
- paso a `requiere_reconexion`;
- fallo definitivo de sincronización.

La lista blanca de campos auditables puede incluir proveedor, estado, id interno de conexión, recurso y código de error. Nunca incluye token, ciphertext, `state`, `code`, verifier, email de Google, payload del evento ni datos del paciente.

## 11. Endpoints previstos

| Método | Ruta                                    | Acceso               | Resultado principal            |
| ------ | --------------------------------------- | -------------------- | ------------------------------ |
| GET    | `/v1/agenda/calendario/conexion`        | profesional propio   | `200 ConexionCalendario`       |
| POST   | `/v1/agenda/calendario/conexion`        | profesional propio   | `200 InicioConexionCalendario` |
| DELETE | `/v1/agenda/calendario/conexion`        | profesional propio   | `204`, idempotente             |
| GET    | `/v1/agenda/calendario/google/callback` | público desde Google | `302` al frontend configurado  |

DTOs:

```text
ConexionCalendario:
  estado: sin_conexion | conectada | requiere_reconexion
  cuentaEmail: string | null
  conectadaEn: date-time | null
  ultimoErrorCodigo: string | null

InicioConexionCalendario:
  urlAutorizacion: uri
  expiraEn: date-time
```

`desconectada` se expone como `sin_conexion`; el historial interno no se devuelve. En `InicioConexionCalendario`, `expiraEn` es el vencimiento del `state`/inicio OAuth, no de la conexión.

Errores de API:

- `409 INTEGRACION_YA_CONECTADA` al iniciar cuando ya hay una conexión activa;
- `403` genérico si falta el permiso o el vínculo profesional propio;
- `429` por throttler.

El callback no devuelve Problem Details al navegador porque termina en redirect. Los detalles quedan solo en código de error interno/auditado. No se acepta un `returnUrl` arbitrario.

## 12. Privacidad y obligaciones

La existencia de un turno con un profesional de salud es información confidencial. Aunque el evento no nombre al paciente, el calendario sigue representando actividad profesional de salud. Por eso:

- la integración es opt-in por profesional;
- el texto de conexión debe explicar qué se crea, qué se sincroniza y que Google recibe solo horarios con el título `Turno`;
- Google actúa como encargado/tercero según el contrato y la configuración de la plataforma;
- la transferencia y residencia de datos de Google quedan dentro del análisis legal general de proveedores y de PA-0.3;
- la minimización del evento no es opcional: cualquier dato de paciente en título, descripción, ubicación o asistentes es un defecto de seguridad;
- los logs de aplicación no incluyen URLs completas de OAuth porque pueden contener `code` o `state`.

## 13. Monitoreo y operación

Métricas mínimas, sin contenido sensible:

- conexiones activas y en `requiere_reconexion` por tenant;
- sincronizaciones pendientes, vencidas y fallidas;
- duración y resultado de llamadas a Google por clase de error;
- edad máxima de pendientes;
- cantidad de inicios OAuth vencidos o inválidos;
- revocaciones pendientes, agotadas o confirmadas.

Alertas propuestas:

- aumento anormal de `invalid_grant`;
- pendientes más viejas que 15 minutos con Google saludable;
- tope de reintentos alcanzado repetidamente;
- fallos de descifrado o de KMS;
- revocación pendiente por más de una hora o agotada sin confirmación de Google.

Un fallo de descifrado se monitorea como incidente de seguridad/configuración. No se reintenta descifrar con valores derivados de datos personales ni se desactiva la verificación de AAD para recuperar disponibilidad.

## 14. Tests requeridos

- Unit:
  - firma y verificación de state expirado/reusado;
  - generación PKCE S256;
  - cifrado/descifrado AES-GCM con AAD correcto;
  - fallo al cambiar tenant, usuario, conexión, proveedor o tipo de secreto en AAD;
  - rotación de versión de clave;
  - access token solo en memoria y reemplazo de refresh token con control de `version_secreto`;
  - payload exacto del evento.
- Integración:
  - inicio OAuth persiste solo hash de state y verifier cifrado;
  - callback mockeado crea conexión y calendario sin guardar secretos en claro;
  - callback sin `refresh_token` no activa la conexión;
  - desconexión revoca, limpia secretos y cancela pendientes;
  - reconexión no sobrescribe secretos viejos y los deja solo para revocación;
  - fallo transitorio de revocación queda retenido solo para reintento, nunca para sincronizar, y se elimina al confirmarse o agotarse;
  - un nuevo inicio OAuth invalida los inicios anteriores no usados del mismo profesional;
  - sincronización crea/actualiza/borra con cliente Google mockeado;
  - fallo de Google no hace fallar crear/reprogramar/cancelar turno;
  - `invalid_grant` produce `requiere_reconexion` y limpieza/revocación best effort del secreto inutilizable;
  - cambio del turno durante sincronización deja pendiente la última versión;
  - lease vencido permite retomar una sincronización después de un crash del worker;
  - timeout de KMS se reintenta sin llamar a Calendar y fallo AEAD no se bypassa;
  - calendario de aplicación eliminado se recrea sin leer otros calendarios;
  - reconexión limpia eventos de turnos cancelados mientras estaba desconectada.
- RLS/autorización:
  - profesional A no ve ni opera la conexión de profesional B;
  - roles administrativos no acceden;
  - contexto público no lee tablas internas;
  - profesional no lee `conexiones_calendario_secretos`.
- E2E/contrato:
  - GET/POST/DELETE de conexión según DTO;
  - redirect final sin datos sensibles en query;
  - callback e inicio OAuth responden con `Cache-Control: no-store`, y callback además con `Referrer-Policy: no-referrer`;
  - `INTEGRACION_YA_CONECTADA`.
- Seguridad:
  - logs y auditoría no contienen token, `id_token`, ciphertext, `code`, `state`, verifier ni email;
  - open redirect rechazado;
  - replay de callback rechazado;
  - payload no contiene nombre, documento, teléfono, motivo ni datos clínicos.

## 15. Pendientes operativos

- PA-2.10: proveedor de KMS/secret manager para la KEK y custodia de secretos OAuth en producción.
- Confirmar en Google Cloud Console la clasificación vigente del scope y si la aplicación pública requiere verificación antes del lanzamiento.
- Definir las URLs finales de callback y retorno por entorno cuando exista dominio/hosting.
- Implementar la limpieza de inicios OAuth vencidos junto con el worker/cron de la etapa 2.
