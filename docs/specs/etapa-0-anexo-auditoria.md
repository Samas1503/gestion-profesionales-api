# Anexo de etapa 0 — Auditoría global

Fecha original: 2026-12-09. Estado revisado contra implementación: **2026-12-23**. Complementa [ADR 0013](../adr/0013-auditoria-global.md) y la separación física de [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md).

Este anexo describe la auditoría implementada. El diseño inicial de una única `public.auditoria` quedó reemplazado: esa tabla no existe en la línea vigente.

## 1. Objetivo vigente

Toda acción relevante del sistema deja evidencia consultable: quién actuó, con qué roles, qué acción ejecutó, sobre qué recurso, cuándo, desde qué IP/request y con qué resultado. La auditoría no debe contener secretos, tokens, contraseñas, contenido clínico ni datos personales innecesarios.

Hay dos líneas físicas:

- **Tenant:** `<schema tenant>.auditoria` para requests y eventos de dominio resueltos a una institución.
- **Plataforma:** `public.auditoria_plataforma` para eventos sin tenant, slug no resuelto, autenticación inicial sin membresía y superficie cross-tenant.

La escritura se hace llamando a `registrar_auditoria` sin calificar. Con `search_path` de tenant resuelve la función del schema tenant; sin tenant resuelve `app.registrar_auditoria` y escribe en plataforma.

## 2. Cobertura implementada

### Requests HTTP

`AuditoriaSolicitudMiddleware` registra una fila cuando termina la respuesta (`finish`), incluidas rutas rechazadas por autenticación, permisos, throttler, validación o rutas inexistentes.

Exclusiones implementadas:

- `OPTIONS`;
- `/health*`;
- `/docs*` y `/reference*`;
- handlers marcados con `@SinAuditoria(...)`.

La fila de request corre en una transacción aparte. Si la operación de negocio hace rollback o la respuesta falla, la evidencia HTTP igual puede quedar; si la escritura de auditoría misma falla, se loguea el error técnico sin datos personales y no cambia la respuesta al cliente.

### Eventos de dominio

`AuditoriaService.registrar` escribe el evento en la misma transacción de la mutación de negocio. Si la operación hace rollback, el evento de dominio también se revierte: no queda una acción afirmando un cambio que no ocurrió.

El diff se calcula con lista blanca por recurso (`campos-auditables.ts`):

- solo campos auditables llevan valor antes/después;
- el resto queda enmascarado;
- contraseñas, hashes, tokens, secretos, respaldos binarios y datos clínicos no deben entrar como valores.

## 3. Acción, recurso y resultado

La acción usa el formato `recurso.verbo` (`^[a-z_]+\.[a-z_]+$`).

Prioridad para la fila de request:

1. evento explícito de autenticación marcado en contexto (`auth.login`, `auth.login_fallido`, `auth.logout`, cambio/mantenimiento de contraseña);
2. `@AccionAuditoria('recurso.accion')` del handler;
3. `auth.token_invalido` para 401 y `auth.acceso_denegado` para 403 sin marca más específica;
4. derivación por plantilla de ruta y método.

La plantilla de ruta se guarda sin query string ni cuerpo. Cuando no hay ruta se registra `(sin ruta)`. El recurso se deriva de la ruta o lo define el evento de dominio.

`resultado` admite:

- `exito`: status < 400;
- `denegado`: 401, 403 o 429;
- `fallido`: otro 4xx;
- `error`: 5xx.

`ocurrido_en` se guarda como `timestamptz` en UTC. La API lo serializa en ISO 8601; la presentación local es responsabilidad del cliente.

## 4. Columnas implementadas

Las dos líneas comparten la forma conceptual:

- `id`, `tenant_id`, `actor_user_id`, `actor_roles`;
- `accion`, `recurso_tipo`, `recurso_id`, `request_id`;
- `detalle jsonb` y `diff jsonb`;
- `origen` (`solicitud` o `dominio`);
- `metodo`, `ruta`, `status`, `resultado`;
- `ip inet`, `user_agent` truncado;
- `hash_anterior`, `hash`, `ocurrido_en`.

En la tabla tenant `tenant_id` es obligatorio. En plataforma puede ser nulo cuando el evento no pertenece a una institución resoluble.

## 5. Append-only y cadena de hash

Las tablas no se actualizan ni borran en operación normal. Los permisos y triggers de la migración impiden `UPDATE`, `DELETE` y `TRUNCATE` al rol runtime.

La cadena está implementada y **activa por defecto**:

- variable real: `AUDITORIA_CADENA_HASH` (default `true`; solo el valor `false` la desactiva);
- la función SQL toma un lock advisory transaccional por tenant antes de leer el último hash;
- `hash = sha256(hash_anterior || campos canónicos de la fila)`;
- la cadena es separada por línea/tenant y detecta alteración o reordenamiento local, no reemplaza backups ni controles de acceso.

Costo aceptado: serializa inserciones auditadas por tenant mientras está activa. La verificación de cadena es un procedimiento operativo aparte, no un endpoint público.

## 6. Lectura autorizada

`GET /v1/auditoria` exige `auditoria.leer` y lee solo la auditoría del tenant de la sesión. Filtros implementados:

- `desde`, `hasta` ISO 8601;
- `userId`;
- `accion` exacta;
- `recursoTipo`, `recursoId`;
- `resultado`;
- `ip`;
- paginación por cursor.

La propia lectura queda auditada como request. No hay endpoint implementado para leer `auditoria_plataforma` cross-tenant: esa administración pertenece a plataforma/operación futura.

## 7. IP y user agent

La IP sale de `req.ip` después de aplicar `TRUST_PROXY` validado. La API no usa `X-Real-IP`, `CF-Connecting-IP` ni una entrada arbitraria de `X-Forwarded-For` como identidad del cliente.

`user_agent` se trunca a 300 caracteres. No se guardan headers completos, cookies, tokens ni query strings.

## 8. Retención y purga

La variable real es `AUDITORIA_RETENCION_DIAS`:

- default: `3650`;
- el arranque falla si no es un entero mayor o igual a `3650`.

No existe override por tenant implementado ni purga dentro de la aplicación. La retención/purga legal es un procedimiento operativo futuro con rol owner/migración, runbook, aprobación y verificación. Mientras tanto las filas se conservan.

## 9. Límites y deudas declaradas

1. La cobertura depende del pipeline Nest: una escritura SQL manual o un CLI que no use el servicio debe registrar explícitamente su auditoría operativa.
2. La fila de request y la de dominio tienen atomicidad distinta por diseño: la request puede existir aunque el cambio haya fallado; el evento de dominio no.
3. La cadena de hash es evidencia de manipulación, no un mecanismo de recuperación ni una firma legal.
4. La lectura de plataforma y la depuración de filas sin tenant son operativas/manuales todavía.
5. No hay verificación automática continua de la cadena ni runbook de purga.
6. La minimización depende de mantener la lista blanca cuando se agregan recursos; un campo nuevo no auditado debe quedar enmascarado, no copiarse.
