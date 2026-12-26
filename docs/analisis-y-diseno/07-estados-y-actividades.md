# 07 — Estados y actividades

Estado: **verificado contra la implementación al 2026-12-23**.
Este documento separa los ciclos que existen en código y migraciones de los que siguen siendo diseño futuro. No inventa transiciones: si el sistema no las fuerza, se dice explícitamente.

## 1. Convenciones de lectura

- `eliminado_en`, `eliminado_por` y `motivo_eliminacion` implementan borrado lógico. Son una dimensión orthogonal de vigencia, no un estado de negocio.
- «Terminal» significa que la aplicación rechaza toda transición posterior. Si solo no hay un camino implementado para salir, se indica como tal.
- Los estados con sufijo temporal (`expira_en`, `usado_en`, `programada_para`) no siempre forman un enum. Se documentan como ciclo operativo cuando conviene.
- La hora/estado calculado de un hueco no se persiste como estado del turno: «libre» significa ausencia de ocupación en `ocupaciones_agenda`.

## 2. Ciclo implementado: provisión del tenant

Estados persistidos en `public.tenants.estado_provisionamiento`: `provisionando`, `activo`, `error_provisionamiento`, `suspendido`.

```mermaid
stateDiagram-v2
  [*] --> provisionando: alta administrativa
  provisionando --> activo: provisión completa
  provisionando --> error_provisionamiento: falla en provisión inicial
  error_provisionamiento --> activo: reintento exitoso
  error_provisionamiento --> error_provisionamiento: reintento fallido
  activo --> error_provisionamiento: no ocurre (falla de fan-out no saca de servicio)
  activo --> suspendido: decisión operativa manual/control plane
  error_provisionamiento --> suspendido: decisión operativa manual/control plane
  suspendido --> activo: reactivación manual/control plane (no implementada como endpoint)
```

Reglas reales:

1. El schema se deriva como `tenant_<slug_seguro>_<uuid12>` y queda registrado en `public.tenants.schema_nombre`. No viene del cliente.
2. `provisionarTenant` es idempotente: crea lo que falte y aplica solo migraciones pendientes.
3. Una provisión exitosa marca `activo` salvo que el tenant esté `suspendido`.
4. Una falla marca `error_provisionamiento` solo si el tenant estaba en provisión inicial o ya tenía ese error. Un tenant `activo` no sale de servicio porque una migración tenant nueva falle; la migración queda pendiente y el CLI reporta error.
5. El fan-out de migraciones incluye tenants `activo` y `suspendido` para que no queden estructuralmente viejos, pero nunca reactiva un suspendido.
6. Solo `activo` resuelve `search_path` de runtime. `suspendido`, `error_provisionamiento` o schema ausente bloquean el uso con la misma ruta de error de infraestructura; los endpoints públicos que deben ser uniformes convierten ese caso según su contrato.

## 3. Ciclo implementado: usuario global y pertenencia

Hay dos dimensiones:

- `public.usuarios.estado`: `pendiente`, `activo`, `suspendido`;
- `public.usuario_institucion.estado_validacion`: `pendiente`, `validado`, `rechazado`.

Pertenencia por institución (`usuario_institucion.estado_validacion`):

```mermaid
stateDiagram-v2
  [*] --> pendiente: registro autenticado sin membresía
  pendiente --> validado: validación institucional
  pendiente --> rechazado: validación institucional
  rechazado --> validado: nueva resolución de validación (no hay terminalidad forzada)
  validado --> rechazado: nueva resolución de validación (no hay terminalidad forzada)
```

Identidad global (`usuarios.estado`), dimensión independiente de la anterior:

```mermaid
stateDiagram-v2
  [*] --> pendiente: alta de identidad
  pendiente --> activo: app.activar_usuario_validado (exige pertenencia validada)
  activo --> suspendido: decisión de plataforma
  suspendido --> activo: solo operación de plataforma (la validación tenant no reactiva)
```

Reglas reales:

- El registro autenticado crea/usa la identidad global y deja la pertenencia en `pendiente`.
- Validar inserta una fila histórica en `validaciones_registro_usuario`, actualiza la pertenencia y, si el resultado es `validado`, llama a `app.activar_usuario_validado`.
- Esa función solo hace `pendiente → activo` en la identidad global y nunca reactiva un `suspendido`.
- El service no impide una nueva resolución posterior sobre una pertenencia ya validada o rechazada. Por eso no hay que documentar `rechazado` como terminal.
- Las membresías de roles tienen borrado lógico. La asignación prohíbe autoasignación y prohíbe otorgar/quitar un rol de nivel igual o superior al nivel máximo del actor.

## 4. Ciclo implementado: habilitación del legajo profesional

Estados posibles en `profesionales.estado_habilitacion`: `pendiente`, `habilitado`, `no_habilitado`.

```mermaid
stateDiagram-v2
  [*] --> pendiente: creación de legajo o aprobación de matriculación
  pendiente --> habilitado: edición institucional autorizada
  pendiente --> no_habilitado: edición institucional autorizada
  habilitado --> no_habilitado: edición institucional autorizada
  no_habilitado --> habilitado: edición institucional autorizada
  habilitado --> pendiente: técnicamente posible por edición
  no_habilitado --> pendiente: técnicamente posible por edición
```

No hay una máquina de transiciones más estricta en el service: el CHECK admite los tres valores y la edición autorizada puede cambiar entre ellos. El cambio queda auditado como `profesional.cambiar_habilitacion` cuando el valor efectivamente cambia.

Efectos del estado:

- solo `habilitado` aparece en padrón, perfiles y profesionales con agenda pública;
- al llegar o actualizar un legajo `habilitado`, el sistema asegura una precarga de cuenta pendiente;
- el estado no sustituye la documentación obligatoria: emitir credencial exige documentación aprobada.

## 5. Ciclo implementado: documento del legajo

Estados persistidos: `presentado`, `aprobado`, `observado`, `rechazado`. El antiguo `faltante` ya no se persiste: se deriva por ausencia de documento aprobado para un tipo obligatorio.

```mermaid
stateDiagram-v2
  [*] --> presentado: presentación inicial
  presentado --> aprobado: revisión
  presentado --> observado: revisión con motivo
  presentado --> rechazado: revisión con motivo
  aprobado --> observado: revisión posterior con motivo
  aprobado --> rechazado: revisión posterior con motivo
  observado --> presentado: re-presentación con archivo distinto
  presentado --> presentado: re-presentación con archivo distinto
  rechazado --> [*]: terminal en la aplicación
```

Reglas exactas:

- Presentar crea la fila en `presentado`.
- El profesional solo presenta o re-presenta documentos de su propio legajo y no puede escribir estados de revisión.
- Re-presentar exige `archivoId` distinto y solo se permite desde `presentado` u `observado`; vuelve a `presentado` y limpia motivo/fecha de revisión.
- Revisar exige estado actual `presentado` o `aprobado`. `aprobar` desde `aprobado` es idempotente; observar/rechazar exigen motivo de 2 a 500 caracteres.
- Pasar un respaldo a `observado` o `rechazado` invalida las formaciones que lo usaban, dejándolas en `pendiente`.
- La unicidad activa impide más de una fila no eliminada en `presentado`, `aprobado` u `observado` para el mismo profesional/tipo/año.

## 6. Ciclo implementado: validación de formación

Tipos actuales: `especializacion`, `diploma`, `curso`, `otro`. Estados de validación: `pendiente`, `validada`.

```mermaid
stateDiagram-v2
  [*] --> pendiente: crear o actualizar formación
  pendiente --> validada: validación institucional con documento respaldo aprobado
  validada --> pendiente: revocación manual con motivo o respaldo observado/rechazado
  pendiente --> pendiente: revocar una pendiente (idempotente auditado)
```

Reglas exactas:

- Validar exige `documentoId` y que ese documento del mismo profesional esté `aprobado`; de lo contrario responde `RESPALDO_NO_APROBADO`.
- Validar una formación ya validada es idempotente y queda auditado.
- Revocar exige motivo. Si ya estaba pendiente no cambia el valor, pero registra la acción.
- Solo la formación `validada` aparece en el detalle público del perfil.
- Las horas solo pueden informarse en tipo `curso`.

## 7. Ciclo implementado: credencial de verificación

No hay columna `estado`. El estado se deriva de `revocada_en` y del borrado lógico:

```mermaid
stateDiagram-v2
  [*] --> vigente: emisión
  vigente --> revocada: revocación explícita o nueva emisión
  revocada --> [*]: historial no se reactiva
```

Reglas reales:

- El token son 32 bytes aleatorios en base64url, 43 caracteres. Nunca deriva de matrícula ni documento.
- En `public.ruteo_credenciales` solo se guarda SHA-256 del token; el token claro queda dentro del schema tenant.
- Emitir exige que no falten documentos obligatorios aprobados. Si existe una credencial vigente, la revoca en la misma transacción y actualiza el índice de ruteo.
- Hay como máximo una vigente por profesional mediante índice parcial.
- Verificación pública devuelve solo nombre completo, matrícula, habilitado y nombre del tenant.
- Token con formato inválido, inexistente, revocado, tenant suspendido o tenant sin schema activo responden el mismo 404 uniforme.

## 8. Ciclo implementado: contenido del portal

`contenidos.publicado` es booleano, no un enum. La eliminación lógica es orthogonal.

```mermaid
stateDiagram-v2
  [*] --> borrador: crear sin publicar (publicado=false)
  [*] --> publicado: crear publicado (publicado=true)
  borrador --> publicado: contenido.publicar
  publicado --> borrador: contenido.despublicar
```

Reglas reales:

- Tipos: `autoridad`, `legislacion`, `curso`, `evento`.
- `abiertoOtrasProvincias` solo puede ser verdadero en cursos y eventos.
- El listado/detalle público muestra solo publicados no eliminados; no publicado, inexistente o eliminado producen el mismo 404.
- La portada pública se sirve por la API solo para curso/evento publicado y no eliminado.

## 9. Ciclo implementado: turno

Estados persistidos en la implementación vigente: `nuevo`, `reservado`, `confirmado`, `cancelado`. Orígenes: `web`, `whatsapp`, `admin`.

**Nota 2026-12-26:** esta sección describe el ciclo físico actual, no el objetivo. La decisión nueva elimina `nuevo` del modelo objetivo y define `reservado`, `confirmado`, `realizado`, `vencido`, `modificado` y `cancelado`; la migración está pendiente y la matriz propuesta está en la spec de etapa 2 §17.3. Por eso el diagrama siguiente sigue usando `nuevo` mientras documenta el runtime implementado.

```mermaid
stateDiagram-v2
  [*] --> nuevo: reserva web, chatbot o alta interna
  nuevo --> confirmado: confirmar
  nuevo --> cancelado: cancelar antes del inicio
  nuevo --> nuevo: reprogramar a hueco válido
  confirmado --> cancelado: cancelar antes del inicio
  confirmado --> nuevo: reprogramar a hueco válido
  reservado --> confirmado: aceptado por compatibilidad SQL
  reservado --> cancelado: aceptado por compatibilidad SQL
  reservado --> nuevo: aceptado por compatibilidad SQL
  cancelado --> [*]: terminal
```

Precisión importante: `reservado` existe en el CHECK y las funciones lo aceptan por compatibilidad, pero **el camino implementado de `reservar_turno` inserta siempre `nuevo`**. Ningún service actual asigna `reservado`. «Libre» no es un estado persistido.

Reglas de transición:

- `confirmar_turno` admite origen `nuevo` o `reservado` y pasa a `confirmado`.
- `cancelar_turno` admite `nuevo`, `reservado` o `confirmado`, exige inicio futuro y cancela las notificaciones pendientes del turno.
- `reprogramar_turno` admite los mismos tres estados, exige hueco exacto y ventana vigente, vuelve a `nuevo`, cancela recordatorios pendientes y crea los nuevos si corresponden.
- La ocupación se materializa en `ocupaciones_agenda` mediante triggers y una exclusión `tstzrange(..., '[)')`; una carrera por el mismo hueco produce conflicto.
- Cancelar o eliminar lógicamente un turno libera la ocupación. Cambiar horarios no reescribe turnos existentes.

## 10. Ciclo implementado: notificación

Estados persistidos: `pendiente`, `enviada`, `fallida`, `cancelada`. Canales admitidos por SQL: `whatsapp`, `email`; el envío real implementado es WhatsApp/Meta o simulado, no hay provider de email.

```mermaid
stateDiagram-v2
  [*] --> pendiente: programar recordatorio, OTP o chatbot
  pendiente --> enviada: provider acepta el envío
  pendiente --> pendiente: error reintentable reprogramada 5 min, 30 min o 2 h
  pendiente --> fallida: error definitivo, datos incompletos, turno no vigente o reintentos agotados
  pendiente --> cancelada: turno cancelado o reprogramado
  enviada --> [*]
  fallida --> [*]
  cancelada --> [*]
```

Reglas reales:

- El worker procesa tenants activos en contexto `sistema`, hasta 50 notificaciones por tenant y corrida.
- El envío externo queda fuera de la transacción. Antes de enviar un recordatorio se persisten los hashes de los tokens de acción; después `resolver_envio_notificacion` confirma solo si la fila sigue `pendiente`.
- Los reintentos son hasta 3 fallos con esperas de 5 minutos, 30 minutos y 2 horas. Error definitivo o intentos agotados deja `fallida` con código acotado, sin cuerpo del proveedor ni datos personales.
- No hay `SELECT ... FOR UPDATE SKIP LOCKED` como claim en notificaciones: la condición `estado='pendiente'` de la resolución evita pisar una cancelación/resultado, pero dos schedulers simultáneos no son una arquitectura deseada.

## 11. Ciclo implementado: conexión Google Calendar

Estados internos: `conectada`, `requiere_reconexion`, `desconectada`. El DTO expone `sin_conexion` cuando no hay vigente y nunca expone `desconectada`.

```mermaid
stateDiagram-v2
  [*] --> sin_conexion: estado inicial expuesto
  sin_conexion --> conectada: OAuth completado
  conectada --> requiere_reconexion: invalid_grant, acceso definitivo, secreto ausente o error de cifrado
  requiere_reconexion --> conectada: nuevo OAuth completado
  conectada --> desconectada: desconexión del profesional o baja del legajo/membresía
  requiere_reconexion --> desconectada: desconexión o baja del legajo/membresía
  desconectada --> sin_conexion: historial interno no expuesto
```

Reglas reales:

- Hay como máximo una conexión vigente (`conectada` o `requiere_reconexion`) por profesional.
- El inicio OAuth vence a los 10 minutos, usa PKCE, guarda solo hash del `state`, invalida inicios anteriores y se marca usado antes del intercambio para impedir replay.
- Al completar una conexión nueva, las anteriores quedan `desconectada` para revocación y se encola la sincronización inicial en la misma transacción.
- `requiere_reconexion` cancela las pendientes del outbox. El secreto no se borra ahí: queda para revocación best effort.
- `desconectada` limpia `cuenta_google_id` y `email_cuenta`; no borra el calendario ni los eventos ya copiados.

## 12. Ciclo implementado: sincronización de calendario

Estados persistidos: `pendiente`, `enviada`, `fallida`, `cancelada`. `enviada` significa que la fila fue evaluada/confirmada; no necesariamente que se creó un evento nuevo, porque un turno pasado sin espejo puede confirmarse sin crear nada.

```mermaid
stateDiagram-v2
  [*] --> pendiente: trigger del turno o sincronización inicial
  pendiente --> enviada: acción espejo confirmada o nada más que hacer
  pendiente --> pendiente: error reintentable backoff hasta 15 min
  pendiente --> fallida: error definitivo o reintentos agotados
  pendiente --> cancelada: desconexión o requiere_reconexion
  enviada --> [*]
  fallida --> [*]
  cancelada --> [*]
```

Reglas reales:

- No hay columna `operacion`: la fila significa «re-evaluar este turno». El worker decide crear, actualizar, borrar o no hacer nada según el estado actual.
- Hay como máximo una pendiente por turno.
- El worker reclama con lease de 60 segundos, llama a Google fuera de transacción y confirma condicionado a `turno_actualizado_en`. Si el turno cambió durante la llamada, la fila queda pendiente para re-evaluar.
- El payload espejo contiene solamente título genérico, inicio/fin y zona; no copia nombre del paciente, documento, teléfono ni notas.
- 404 al borrar es éxito idempotente. 404 al actualizar recrea con el mismo id. Un insert con conflicto se reconcilia pisando el contenido con el estado de la base.
- Reintentos: inicial 1 minuto, backoff exponencial con tope 15 minutos y máximo 6 intentos, respetando `Retry-After` cuando el proveedor lo informa.

## 13. Ciclo implementado: OTP y tokens de acción del paciente

### OTP del portal

No hay enum persistido; el ciclo se deriva de `usado_en`, `expira_en` e `intentos`.

```mermaid
stateDiagram-v2
  [*] --> vigente: crear OTP 6 dígitos, 10 minutos
  vigente --> consumido: validación correcta o reemplazo por OTP nuevo o intentos agotados
  vigente --> vencido: pasan 10 minutos
  consumido --> [*]
  vencido --> [*]
```

Reglas reales:

- Se guarda SHA-256 del código, nunca el código.
- Máximo 5 intentos. Al agotarlos el código queda consumido.
- Crear un OTP nuevo invalida los anteriores del mismo documento.
- `POST .../otp` responde 202 uniforme aunque el documento no exista o no tenga teléfono. Si hay teléfono, se encola el envío por WhatsApp.
- Validar emite un token de portal HMAC de 30 minutos ligado a tenant/documento.

### Token de acción de turno

```mermaid
stateDiagram-v2
  [*] --> vigente: crear en recordatorio 32 bytes base64url
  vigente --> consumido: primera ejecución válida
  vigente --> vencido: llega el inicio del turno
  consumido --> consulta_idempotente: reabrir devuelve estado actual sin reaplicar
  vencido --> [*]
  consulta_idempotente --> [*]
```

Reglas reales:

- Se persiste solo SHA-256 del token.
- El enlace autoriza una acción puntual sin sesión; por eso el consumo es atómico.
- Confirmar consume antes de aplicar; si la aplicación ya no era necesaria, se responde el estado actual.
- Reprogramar primero valida el hueco y solo entonces consume; si el hueco no sirve, el enlace sigue vivo.
- Token inexistente, vencido o de turno eliminado responde 404 uniforme.

## 14. Ciclo implementado: solicitud de matriculación

Estados: `nueva`, `observada`, `aprobada`, `rechazada`.

```mermaid
stateDiagram-v2
  [*] --> nueva: registro público
  nueva --> observada: resolución con motivo
  nueva --> aprobada: resolución con matrícula
  nueva --> rechazada: resolución con motivo
  observada --> aprobada: resolución con matrícula
  observada --> rechazada: resolución con motivo
  aprobada --> [*]: terminal
  rechazada --> [*]: terminal
```

Reglas reales:

- La solicitud pública registra datos mínimos y una lista de documentos declarados (tipo/detalle), no archivos binarios.
- Aprobar exige matrícula; observar o rechazar exigen motivo. La matrícula no se acepta fuera de una aprobación.
- `aprobada` y `rechazada` son terminales en el service (`SOLICITUD_YA_RESUELTA`).
- Una solicitud `observada` no puede volver a `observada` (`ESTADO_INVALIDO`).
- Aprobar crea el legajo profesional con habilitación `pendiente`, datos personales básicos y precarga de cuenta dentro de la misma transacción; después se marca la solicitud con el `profesional_id` creado.

## 15. Ciclo implementado: queja/sugerencia

Tipos: `queja`, `sugerencia`. Estados: `nueva`, `en_revision`, `respondida`, `cerrada`.

```mermaid
stateDiagram-v2
  [*] --> nueva: profesional autenticado
  nueva --> en_revision: gestión
  nueva --> cerrada: cierre sin respuesta
  en_revision --> respondida: respuesta registrada
  en_revision --> cerrada: cierre
  respondida --> cerrada: cierre
  cerrada --> [*]: terminal
```

Reglas exactas:

- Crear exige profesional vinculado y guarda el autor.
- Solo presidencia y sistema leen/gestionan por RLS; no es un buzón público.
- Pasar a `respondida` exige respuesta nueva o preexistente. Cerrar no exige respuesta.
- `cerrada` es terminal; cualquier cambio posterior da `ESTADO_INVALIDO`.
- La visibilidad del autor depende de configuración del tenant, no del estado.

## 16. Ciclo implementado: precarga de cuenta profesional

Estados: `pendiente`, `vinculada`, `bloqueada`.

```mermaid
stateDiagram-v2
  [*] --> pendiente: legajo habilitado con o sin email válido capturado
  pendiente --> vinculada: identidad Google verificada completa sin conflictos
  pendiente --> bloqueada: conflicto técnico
  vinculada --> [*]
  bloqueada --> [*]: requiere revisión institucional no hay desbloqueo implementado
```

`ya_vinculada` es un resultado de repetición idempotente, no un estado persistido adicional.

Motivos de bloqueo escritos por la función: `email_ambiguo`, `legajo_inexistente`, `legajo_ya_vinculado`, `usuario_en_otro_legajo`, `conflicto_identidad`, `pertenencia_rechazada`, `pertenencia_eliminada`. `sin_precarga_unica` es un motivo de resultado cuando no hay una única pendiente, no un bloqueo de fila en el camino normal.

La vinculación exige identidad externa Google con email verificado. Toda denegación externa es uniforme; el motivo técnico queda solo en auditoría. Si todo valida, la función:

1. crea o activa la identidad global sin reactivar suspendidos;
2. valida la pertenencia del tenant;
3. asegura membresía `profesional`;
4. enlaza `profesionales.user_id`;
5. marca la precarga como `vinculada` en la misma composición transaccional.

## 17. Actividad implementada: reserva pública de turno

```mermaid
sequenceDiagram
  participant C as Paciente público
  participant API as API / TurnosService
  participant DB as Schema tenant
  participant OUT as notificaciones

  C->>API: POST /v1/publico/{slug}/turnos Idempotency-Key
  API->>DB: abrir transacción tenant
  API->>DB: validar profesional habilitado con agenda
  API->>DB: validar ventana hoy..hoy+15 y hueco exacto
  API->>DB: verificar tope por documento y solape actual
  API->>DB: reservar_turno(...)
  DB->>DB: upsert mínimo paciente insert turno estado nuevo insert recordatorios futuros
  API->>DB: auditar turno.crear
  API-->>C: 201 {turnoId,inicio,fin,estado:nuevo}
  OUT-->>API: worker posterior envía recordatorios
```

La exclusión de `ocupaciones_agenda` decide la carrera final. `Idempotency-Key` evita repetir la misma operación HTTP, pero no reemplaza la restricción de solape ni el tope de turnos.

## 18. Actividad implementada: procesamiento de notificaciones

```mermaid
sequenceDiagram
  participant W as Worker/cron
  participant DB as Schema tenant
  participant P as Provider WhatsApp
  participant G as Paciente

  W->>DB: tenants activos y notificaciones vencidas
  loop cada notificación pendiente
    W->>DB: preparar tokens de acción si es recordatorio
    W->>P: enviar texto/botones
    alt éxito
      W->>DB: marcar enviada si sigue pendiente
    else error reintentable
      W->>DB: reprogramar 5 min/30 min/2 h
    else error definitivo o sin reintentos
      W->>DB: marcar fallida con código acotado
    end
  end
  P-->>G: mensaje, si el provider real está configurado
```

En serverless `W` es una invocación externa a `POST /v1/interno/worker-tick`; en proceso persistente puede ser el intervalo interno. No hay garantía de ejecución exactamente una vez; el diseño usa condición de estado, idempotencia del proveedor cuando existe y códigos acotados.

## 19. Actividad implementada: sincronización Google Calendar

```mermaid
sequenceDiagram
  participant DB as Schema tenant
  participant W as CalendarioWorker
  participant G as Google Calendar

  DB->>DB: trigger encola/refresh pendiente por turno
  W->>DB: reclamar pendientes con lease
  W->>DB: descifrar refresh token con AAD
  W->>G: renovar access token
  alt acceso definitivo
    W->>DB: conexión = requiere_reconexion pendientes canceladas
  else acceso renovado
    W->>G: verificar calendario de aplicación
    alt calendario borrado
      W->>G: crear calendario nuevo
      W->>DB: descartar ids futuros y reencolar
    end
    loop filas reclamadas
      W->>G: crear/actualizar/borrar evento espejo mínimo
      W->>DB: confirmar condicionado a turno_actualizado_en
    end
  end
```

La base manda: si el turno cambió durante la llamada, la confirmación no pisa el nuevo estado y la fila queda para otra evaluación.

## 20. Actividad implementada: SSE de disponibilidad

El stream no usa `LISTEN/NOTIFY` ni infraestructura realtime externa. Cada conexión:

1. valida tenant y profesional con agenda;
2. toma un snapshot inicial sin emitir;
3. sondea disponibilidad aproximadamente cada 5 segundos (`PORTAL_SSE_SONDA_MS`);
4. emite solo `{ profesionalId, fecha }` cuando cambia el conjunto de huecos de una fecha;
5. envía latido como comentario aproximadamente cada 30 segundos (`PORTAL_SSE_LATIDO_MS`);
6. limpia ambos timers al desconectarse.

En serverless la conexión puede cortar por duración máxima de la función; la reconexión es parte del modelo, no una falla inesperada.

## 21. Módulos futuros sin ciclo implementado

Historia clínica y gestión económica siguen sin tablas de negocio ni comportamiento implementado: sus módulos actuales son stubs protegidos o denegación por defecto. No deben copiarse aquí diagramas de esos dominios como si fueran estado real. Cuando se implementen, este documento tiene que incorporar sus estados con la misma regla: primero código/migraciones, después diagrama.
