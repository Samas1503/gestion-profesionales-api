# ADR 0013 — Auditoría global de toda acción

- Estado: parcialmente actualizada por [ADR 0020](0020-schema-por-institucion-con-control-plane-en-public.md) en la ubicación de las tablas de auditoría; la cobertura global y las reglas append-only siguen vigentes
- Fecha: 2026-12-09

## Contexto

Requisito del responsable del 2026-12-09: **toda acción realizada en el sistema queda auditada**, registrando la acción, el usuario, cuándo (con zona horaria) y la dirección IP. La tabla `public.auditoria` de la migración `20261209120000_plataforma_auth_auditoria.sql` cubre solo operaciones sensibles de negocio invocadas explícitamente, no guarda IP ni resultado, y depende de que cada endpoint «se acuerde» de registrar. Las denegaciones 401/403 y los eventos de autenticación quedaban fuera. La spec de la etapa 6 planificaba una tabla aparte `auditoria_plataforma` con la misma estructura más `alcance`.

## Decisión

- Se **extiende** `public.auditoria` con una migración nueva (`20261210120000_auditoria_global.sql`), sin editar migraciones existentes, con columnas: `ip inet`, `user_agent` (truncado), `metodo`, `ruta` (plantilla de ruta, no URL cruda), `resultado` (`exito`, `denegado`, `error`), `status`, `diff` jsonb antes/después con campos sensibles enmascarados, `hash` y `hash_anterior` bytea (cadena de evidencia opcional, activada por configuración) y `alcance` (`tenant` o `plataforma`).
- `tenant_id` pasa a ser **nullable**, solo para filas de `alcance = 'plataforma'` y para acciones de autenticación o rutas públicas sin tenant resoluble (por ejemplo, login fallido sin membresía, verificación pública de credencial). Un CHECK impide `tenant_id` nulo con `alcance = 'tenant'`. Con esto la etapa 6 usa la misma tabla y no crea `auditoria_plataforma`: se extiende, no se duplica.
- La cobertura es por defecto, nunca opt-in: un **interceptor global de NestJS** registra cada request —incluidas 401/403 y errores— en una **transacción aparte** que no se pierde con el rollback de la operación. Además, un `AuditoriaService` explícito registra los **eventos de dominio con diff en la misma transacción** del cambio (atomicidad de HU-0.10).
- Append-only por permisos de base y por trigger: `REVOKE UPDATE, DELETE, TRUNCATE` a `app_user`, `GRANT` solo de `SELECT, INSERT`, y un trigger que rechaza cualquier UPDATE/DELETE. Nunca hay borrado lógico en esta tabla.
- La IP sale solo de `req.ip` con `TRUST_PROXY` según RN-0.23: `X-Forwarded-For` únicamente desde proxy confiable; nunca `X-Real-IP`, `X-Vercel-Forwarded-For`, `CF-Connecting-IP` ni la primera entrada de la lista.
- `ocurrido_en` se guarda en UTC (`timestamptz`) y se presenta en `America/Argentina/Jujuy`.
- La retención es configurable (`AUDITORIA_RETENCION_DIAS` global con override por tenant) y la purga la ejecuta **solo** un procedimiento aparte con el rol propietario de la base, documentado en runbook, jamás desde la aplicación ni desde `app_user`.
- La lectura es `GET /v1/auditoria` con el permiso `auditoria.leer` (presidencia y `administrador_institucion` del propio tenant; `administrador_plataforma` entre tenants recién con la etapa 6), paginada por cursor `Pagina<T>`, y **la propia lectura se audita**.
- `detalle` y `diff` nunca guardan datos personales, clínicos, secretos ni tokens: solo referencias (ids), nombres de campos y valores de lista blanca, con enmascarado obligatorio de lo demás.

## Consecuencias

- RT-0.5 de la etapa 0 queda reformulado y ampliado en [el anexo de auditoría](../specs/etapa-0-anexo-auditoria.md), que reemplaza la redacción anterior.
- La spec de etapa 6 tiene que ajustarse: no se crea `auditoria_plataforma`; sus eventos van a `auditoria` con `alcance = 'plataforma'` (pedido al integrador).
- Cada request agrega al menos una escritura en la transacción del interceptor. El volumen crece con el tráfico: la retención y la purga documentada son parte de la operación, no opcionales.
- El interceptor escribe con una conexión y transacción propias, así que una fila de request puede quedar aunque la operación falle (es lo deseado), pero puede no existir la fila de dominio (que sí se pierde con el rollback). Los tests e2e distinguen ambos casos.
- La cadena de hashes es opcional y costosa en concurrencia (serializa inserciones por tenant); se activa por `AUDITORIA_HASH_CHAIN=true` y por defecto queda desactivada.
- Las filas sin tenant no las lee nadie por RLS de tenant; su lectura queda reservada a la etapa 6 (administrador de plataforma). Mientras tanto, solo se consultan por SQL operativo con el rol propietario.

## Alternativas descartadas

- Tabla aparte `auditoria_plataforma` (diseño original de etapa 6): duplica estructura, índices, políticas y código de escritura; el `alcance` en una sola tabla cubre el mismo caso.
- Log de aplicación como auditoría: los logs no son append-only, no tienen RLS ni consulta por el tenant y rotan.
- Auditoría solo a nivel repositorio (triggers de base): no captura denegaciones 401/403 ni el resultado HTTP, y no distingue la ruta; se adopta el nivel servicio para diffs, con triggers solo como refuerzo anti-borrado.
- Registrar también las lecturas comunes de negocio con diff de contenido: volumen injustificado y riesgo de filtrar datos; se audita la lectura como evento (quién, qué recurso, cuándo) sin copiar el contenido, salvo las lecturas sensibles ya previstas.
