# Etapa 0 — Anexo: auditoría global

Estado: implementación inicial en local; cobertura de endpoints futuros sigue siendo obligatoria.
Fecha: 2026-12-09. Detalle operativo en [../CEREBRO.md](../CEREBRO.md).

Referencias: [etapa 0](etapa-0-fundacion-arquitectura.md), [ADR 0013](../adr/0013-auditoria-global.md), [roles y permisos](../roles-y-permisos.md), [etapa 6](etapa-6-comision-por-uso.md), [plan de la rama](plan-specs-etapas.md).

Este anexo **reemplaza y amplía RT-0.5** de la spec de etapa 0, y la lectura de auditoría que la etapa 0 dejaba en PA-0.5.

**2026-12-10 — Nota de arquitectura.** ADR 0020 adoptó auditorías separadas por schema tenant más `auditoria_plataforma` en control plane, y ya está implementado: la auditoría operativa vive en `<schema>.auditoria` de cada institución (escrita por la función `registrar_auditoria` del propio schema) y los eventos sin tenant o de plataforma en `public.auditoria_plataforma` vía `app.registrar_auditoria`. Este anexo describe el diseño inicial compartido en `public.auditoria`: la cobertura global, append-only, minimización, retención y lectura auditada siguen vigentes como requisito, pero la ubicación física y el SQL de referencia de este anexo quedaron reemplazados; no crear ni usar `public.auditoria`.

## 1. Objetivo

Que **toda acción** realizada en el sistema quede registrada: la **acción** (`recurso.accion`), el **usuario** (actor y roles), **cuándo** (timestamp con zona, guardado en UTC y mostrado en `America/Argentina/Jujuy`) y la **dirección IP**. Cobertura por defecto: un endpoint nuevo queda auditado sin que su autor haga nada; salir de la auditoría exige un opt-out explícito y justificado (RN-0.A6).

## 2. RT-0.5 reformulado

> **RT-0.5 Auditoría global de toda acción.** Toda request y todo evento de dominio quedan auditados con acción, usuario, cuándo (UTC, presentado en `America/Argentina/Jujuy`) e IP. Incluye escrituras, lecturas sensibles, denegaciones 401/403, errores y eventos de autenticación. La tabla es append-only, sin datos personales ni clínicos en el detalle, con diffs enmascarados y retención configurable. La lectura de la auditoría está restringida por permiso y se audita a sí misma.

## 3. Reglas de negocio

- **RN-0.A1 Cobertura por interceptor.** Un interceptor global de NestJS registra cada request HTTP: método, plantilla de ruta, status, resultado, actor si se resolvió, IP, user agent, request id y tenant. Registra también 401, 403, 429, 4xx y 5xx. Escribe en una **transacción aparte** de la operación: la fila de request sobrevive al rollback del negocio.
- **RN-0.A2 Eventos de dominio por servicio.** `AuditoriaService.registrar(trx, evento)` escribe el evento de negocio (acción, recurso, diff enmascarado) **en la misma transacción** del cambio, como pide HU-0.10. Si la operación hace rollback, su evento de dominio no existe; la fila de request del interceptor queda con `resultado = 'error'`.
- **RN-0.A3 Eventos de autenticación.** Se auditan `sesion.login` (éxito y fallo), `sesion.logout`, `sesion.login_dev` (driver dev), `sesion.cambio_tenant` y toda denegación de acceso (`auth.denegado`). El login fallido sin tenant resoluble usa `tenant_id` nulo y `alcance = 'plataforma'`.
- **RN-0.A4 Acciones con formato.** `accion` cumple `^[a-z_]+\.[a-z_]+$` (recurso.verbo). Es el mismo formato del catálogo de permisos (decisión compartida 2 del plan de la rama).
- **RN-0.A5 Sin datos personales ni clínicos.** `detalle` y `diff` contienen solo referencias (ids, matrícula institucional si aplica), nombres de campos y valores de la lista blanca de cada etapa. Los campos sensibles se enmascaran (sección 7). Nunca se guardan contraseñas, tokens, secretos, cuerpos de request ni query strings.
- **RN-0.A6 Opt-out justificado.** Las únicas rutas excluidas del interceptor son `GET /health` y `GET /health/ready` (ruido de sondeo sin actor ni negocio). Cualquier otra exclusión se declara con `@SinAuditoria()` junto a un comentario con la justificación y se verifica en el test de arquitectura.
- **RN-0.A7 IP no falsificable.** La IP es `req.ip` de Express con `trust proxy` según RN-0.23. Se persiste como `inet`; el logging usa la misma IP. Nunca se leen encabezados alternativos ni la primera entrada de `X-Forwarded-For`.
- **RN-0.A8 User agent truncado.** `user_agent` se trunca a 300 caracteres. No se guardan otros encabezados.
- **RN-0.A9 Ruta plantilla.** `ruta` es la plantilla del router (`/v1/profesionales/:id`), nunca la URL cruda con ids ni query, para no filtrar documentos ni permitir cardinalidad alta en los índices.
- **RN-0.A10 Append-only.** `app_user` tiene solo `SELECT, INSERT`. `REVOKE UPDATE, DELETE, TRUNCATE`. Un trigger `auditoria_inmutable` rechaza UPDATE y DELETE. La tabla no tiene `eliminado_en` ni borrado lógico: la convención de borrado lógico no aplica a `auditoria` (decisión compartida 6).
- **RN-0.A11 Hora y zona.** `ocurrido_en` es `timestamptz` en UTC. Toda presentación al usuario convierte a `America/Argentina/Jujuy` (zona del primer tenant; si el tenant define otra, se usa la suya).
- **RN-0.A12 Filas sin tenant.** `tenant_id` es nullable solo cuando `alcance = 'plataforma'` o la acción es de autenticación/ruta pública sin tenant resoluble. Un CHECK impide `alcance = 'tenant'` con `tenant_id` nulo. Estas filas no las lee ningún rol de tenant: la lectura entre tenants es de `administrador_plataforma` cuando llegue la etapa 6.
- **RN-0.A13 Alcance.** `alcance` vale `tenant` (evento de una institución) o `plataforma` (evento sin tenant o de la plataforma). Con esta columna la etapa 6 usa la misma tabla y **no** crea `auditoria_plataforma` (extender, no duplicar).
- **RN-0.A14 Retención.** `AUDITORIA_RETENCION_DIAS` fija la retención global (valor inicial propuesto: 730 días; valor definitivo en PA-0.A2). Un tenant puede tener override en `tenants.configuracion` (`auditoria_retencion_dias`), nunca menor que el mínimo legal por definir en PA-0.A3. La aplicación **nunca** borra: la purga corre por un procedimiento SQL aparte, ejecutado manualmente o por cron de infraestructura con el rol propietario, documentado en runbook.
- **RN-0.A15 Lectura auditada y por permiso.** `GET /v1/auditoria` exige el permiso `auditoria.leer` (presidencia y `administrador_institucion` del tenant). Cada consulta —lista o exportación— genera a su vez una fila con acción `auditoria.leer`, sin copiar en `detalle` los filtros que contengan datos personales (se registran solo los nombres de los filtros usados).
- **RN-0.A16 Cadena de hashes opcional.** Con `AUDITORIA_HASH_CHAIN=true`, cada fila lleva `hash = sha256(hash_anterior ‖ campos canónicos)` dentro de su tenant. Es evidencia de manipulación, no requisito de arranque: por defecto está desactivada porque serializa inserciones por tenant. Cuando está activa, la verificación es un procedimiento aparte.
- **RN-0.A17 Compatibilidad.** La migración es SQL plano que corre en Postgres 16/18 vanilla, PGlite y Neon: sin extensiones nuevas (`sha256` y `gen_random_uuid` salen de `pgcrypto`, ya admitida).
- **RN-0.A18 Correlación.** `request_id` vincula la fila del interceptor, las filas de dominio y el `X-Request-Id` que ve el cliente y el frontend. El frontend envía o propaga `X-Request-Id` (UUID v4; si falta o es inválido, el servidor genera uno).
- **RN-0.A19 Fallo de la auditoría.** Si el insert del interceptor falla, la request **falla cerrado** (500) en escrituras y solo se loguea en lecturas públicas de bajo riesgo (decisión documentada: perder la traza de una escritura es inaceptable; bloquear el padrón público por la auditoría también). La métrica de fallos de auditoría se monitorea.

## 4. Modelo de datos

Migración nueva: `supabase/migrations/20261210120000_auditoria_global.sql` (el timestamp final lo genera la herramienta al implementar). **No se edita** `20261209120000_plataforma_auth_auditoria.sql`. SQL de referencia:

```sql
-- Ampliación de auditoría global. Corre en Postgres 16/18, PGlite y Neon.
ALTER TABLE public.auditoria
  ADD COLUMN alcance text NOT NULL DEFAULT 'tenant'
    CHECK (alcance IN ('tenant', 'plataforma')),
  ADD COLUMN ip inet,
  ADD COLUMN user_agent text,
  ADD COLUMN metodo text,
  ADD COLUMN ruta text,
  ADD COLUMN resultado text
    CHECK (resultado IN ('exito', 'denegado', 'error')),
  ADD COLUMN status smallint,
  ADD COLUMN diff jsonb,
  ADD COLUMN hash bytea,
  ADD COLUMN hash_anterior bytea;

-- tenant_id pasa a ser nullable solo para filas sin tenant.
ALTER TABLE public.auditoria ALTER COLUMN tenant_id DROP NOT NULL;
ALTER TABLE public.auditoria
  ADD CONSTRAINT auditoria_tenant_alcance_chk
    CHECK (tenant_id IS NOT NULL OR alcance = 'plataforma');

-- user_agent truncado por si el interceptor falla en truncar.
ALTER TABLE public.auditoria
  ADD CONSTRAINT auditoria_user_agent_largo_chk
    CHECK (user_agent IS NULL OR length(user_agent) <= 300);

-- Índices de consulta (todos con tenant primero, salvo el de IP).
-- (tenant_id, ocurrido_en DESC) ya existe: auditoria_ocurrido. Igual que
-- (tenant_id, recurso_tipo, recurso_id): auditoria_recurso. No se duplican.
CREATE INDEX auditoria_tenant_actor_fecha_idx
  ON public.auditoria (tenant_id, actor_user_id, ocurrido_en DESC);
CREATE INDEX auditoria_tenant_accion_fecha_idx
  ON public.auditoria (tenant_id, accion, ocurrido_en DESC);
CREATE INDEX auditoria_tenant_ip_fecha_idx
  ON public.auditoria (tenant_id, ip, ocurrido_en DESC);

-- Append-only: permisos y trigger.
REVOKE UPDATE, DELETE, TRUNCATE ON public.auditoria FROM app_user;
GRANT SELECT, INSERT ON public.auditoria TO app_user;

CREATE OR REPLACE FUNCTION app.auditoria_inmutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'auditoria es append-only';
END;
$$;

CREATE TRIGGER auditoria_no_update
  BEFORE UPDATE OR DELETE ON public.auditoria
  FOR EACH ROW EXECUTE FUNCTION app.auditoria_inmutable();
```

Notas:

- La RLS de `auditoria` ya existente (tenant por `app.current_tenant_id()`) no cambia; la política de SELECT se amplía de «solo presidencia» a «permiso `auditoria.leer`», según la matriz del anexo de usuarios y permisos. Las filas con `tenant_id` nulo no coinciden con ningún tenant y quedan invisibles para la aplicación.
- INSERT con `WITH CHECK` admite filas del tenant del contexto o filas de plataforma insertadas por contextos sin tenant (`runSinTenant`): la política exacta se fija en la implementación y la cubren los tests RLS.
- `hash` y `hash_anterior` quedan nulos mientras `AUDITORIA_HASH_CHAIN` no esté activa.
- El procedimiento de purga (`app.purgar_auditoria()` o script SQL operativo) se documenta en el runbook y lo ejecuta el rol propietario, nunca `app_user`.

## 5. Catálogo de acciones `recurso.accion`

Etapa 0 (plataforma y auth):

| Acción                 | Origen      | Cuándo                                           |
| ---------------------- | ----------- | ------------------------------------------------ |
| `sesion.login`         | dominio     | login exitoso o fallido (resultado lo distingue) |
| `sesion.logout`        | dominio     | cierre de sesión                                 |
| `sesion.login_dev`     | dominio     | sesión del driver dev                            |
| `sesion.cambio_tenant` | dominio     | selección/cambio de tenant                       |
| `sesion.leer`          | interceptor | `GET /v1/auth/me`                                |
| `auth.denegado`        | interceptor | 401/403 en cualquier ruta                        |
| `tenant.leer`          | interceptor | `GET /v1/tenants/actual`                         |
| `auditoria.leer`       | interceptor | consulta a `GET /v1/auditoria`                   |
| `request.recibida`     | interceptor | fila de request de cualquier otra ruta           |

Etapa 1 (legajos y credencial): `profesional.crear`, `profesional.actualizar`, `profesional.leer` (lectura sensible de legajo), `documento.presentar`, `documento.revisar`, `credencial.emitir`, `credencial.revocar`, `credencial.verificar` (ruta pública).

Etapa 3 (portal y contenidos): `contenido.crear`, `contenido.actualizar`, `contenido.publicar`, `contenido.eliminar` (baja lógica), `contenido.leer` en rutas administrativas.

Prefijos previstos (el catálogo fino lo define cada spec): etapa 2 `turno.*`, `agenda.*`, `notificacion.*`; etapa 4 `historia.*`, `ficha.*`, `plantilla.*` (todas lecturas sensibles auditadas); etapa 5 `movimiento.*`, `cuota.*` (valores solo según la lista blanca ya declarada en RN-0.21: `estado` y `monto` de `cuotas`).

Etapa 6 (planificada, no implementable): eventos de plataforma con `alcance = 'plataforma'` en esta misma tabla.

## 6. Endpoint `GET /v1/auditoria`

- operationId previsto: `listAuditoria`.
- Permiso: `auditoria.leer` (presidencia, administrador_institucion). Throttler `global`. Solo dentro de tenant.
- Filtros por query (todos opcionales): `usuarioId`, `accion`, `recursoTipo`, `recursoId`, `desde`, `hasta` (ISO 8601, interpretados en la zona del tenant), `ip`, `resultado`, `limite`, `cursor`.
- Respuesta `200 Pagina<EntradaAuditoria>`: `datos` + `siguienteCursor` (cursor opaco firmado, RN-0.27).
- La propia consulta genera una fila `auditoria.leer`.
- Errores: `401 NO_AUTENTICADO`, `403 SIN_PERMISO`, `400 SOLICITUD_INVALIDA` (rango de fechas inválido, cursor alterado), `429`.

Ejemplo de respuesta ficticia:

```json
{
  "datos": [
    {
      "id": "3f6a2e10-0000-4000-8000-000000000001",
      "ocurridoEn": "2026-12-09T14:32:05-03:00",
      "accion": "profesional.actualizar",
      "actor": {
        "userId": "7b1c0000-0000-4000-8000-0000000000aa",
        "roles": ["secretaria"]
      },
      "recurso": { "tipo": "profesional", "id": "9d2e0000-0000-4000-8000-0000000000bb" },
      "resultado": "exito",
      "status": 200,
      "metodo": "PATCH",
      "ruta": "/v1/profesionales/:id",
      "ip": "203.0.113.10",
      "userAgent": "Mozilla/5.0 (ejemplo de documentación)",
      "requestId": "51aa0000-0000-4000-8000-0000000000cc",
      "detalle": { "campos": ["telefono", "domicilio_consulta"] },
      "diff": {
        "telefono": { "antes": "***", "despues": "***" },
        "estado": { "antes": "pendiente", "despues": "habilitado" }
      }
    },
    {
      "id": "3f6a2e10-0000-4000-8000-000000000002",
      "ocurridoEn": "2026-12-09T14:30:11-03:00",
      "accion": "sesion.login",
      "actor": { "userId": null, "roles": [] },
      "recurso": { "tipo": "sesion", "id": null },
      "resultado": "denegado",
      "status": 401,
      "metodo": "POST",
      "ruta": "/v1/auth/login",
      "ip": "203.0.113.10",
      "userAgent": "Mozilla/5.0 (ejemplo de documentación)",
      "requestId": "51aa0000-0000-4000-8000-0000000000dd",
      "detalle": {},
      "diff": null
    }
  ],
  "siguienteCursor": "eyJjbGF2ZSI6ImVqZW1wbG8ifQ.ejemplo-firma"
}
```

`ocurridoEn` se serializa con offset `-03:00` (America/Argentina/Jujuy). El ejemplo usa datos ficticios: Ana Ejemplo sería la titular de la sesión, matrícula MP-0000, DNI 00000000, correo persona@ejemplo.invalid; ninguno de esos valores aparece jamás en `detalle` ni en `diff`.

## 7. Enmascarado

Campos siempre enmascarados (regla: en `diff` y en `detalle`, el valor se reemplaza por `"***"`; solo queda el nombre del campo):

- DNI y cualquier documento de identidad.
- Nombre, apellido, teléfono, email, domicilio y todo dato personal.
- Todo dato clínico: notas, diagnósticos, respuestas de historia clínica, marcas de ficha.
- Secretos, tokens, contraseñas, claves de idempotencia, cookies y encabezados de autorización.
- Cuerpos de request y query strings completos.

Implementación: lista de campos sensibles por módulo más una lista global; el enmascarado corre en `AuditoriaService` antes de persistir, y un test de unidad recorre las listas para detectar campos de negocio nuevos no clasificados (deny by default: un campo no clasificado se enmascara). Lista blanca de valores permitidos en claro: la declarada por cada etapa (hoy `estado` y `monto` de `cuotas`, etapa 5) y valores técnicos no identificatorios (ids, slugs, estados, plantillas de ruta).

## 8. Seguridad y privacidad

| Amenaza                                         | Mitigación concreta                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| Escritura sin traza por rollback                | interceptor en transacción aparte (RN-0.A1)                                 |
| Edición o borrado de la evidencia               | REVOKE + trigger + FORCE RLS (RN-0.A10); cadena de hash opcional (RN-0.A16) |
| Datos personales en auditoría                   | enmascarado deny by default y lista blanca (sección 7)                      |
| Spoofing de IP                                  | `req.ip` con `TRUST_PROXY` (RN-0.A7, RN-0.23)                               |
| Lectura de auditoría por roles no autorizados   | permiso `auditoria.leer` y RLS por tenant (RN-0.A15)                        |
| Cardinalidad alta o fuga por URL                | plantilla de ruta, nunca URL cruda (RN-0.A9)                                |
| Crecimiento sin control de la tabla             | retención y purga por procedimiento aparte (RN-0.A14)                       |
| Auditoría como vector de denegación de servicio | fallo cerrado solo en escrituras, métrica de fallos (RN-0.A19)              |

Marco legal: mismo encuadre de Ley 25.326 de la etapa 0 (minimización, art. 4; seguridad y confidencialidad, arts. 9 y 10). La auditoría es en sí misma una base de datos personales (identifica usuarios por id e IP): se registra ante AAIP junto con las demás (PA-0.8) y su retención queda en PA-0.A2/PA-0.A3.

## 9. Tests

- **e2e de cobertura**: un test recorre la tabla de rutas registradas en Nest y verifica que **cada endpoint produce una fila de auditoría**, incluidos los casos 401 (sin token), 403 (sin permiso), 429 y las rutas públicas; las únicas exclusiones admitidas son las de RN-0.A6.
- **e2e de auth**: login exitoso, login fallido con y sin tenant resoluble (`tenant_id` nulo, `alcance = 'plataforma'`), logout, sesión dev y cambio de tenant generan su fila.
- **atomicidad (HU-0.10)**: una operación de dominio exitosa confirma operación y evento en la misma transacción; una operación con rollback deja solo la fila del interceptor con `resultado = 'error'`.
- **append-only (RLS/SQL)**: UPDATE, DELETE y TRUNCATE como `app_user` fallan por permiso y, si se fuerza el permiso con el rol propietario en test, fallan por el trigger; SELECT respeta RLS por tenant y las filas sin tenant son invisibles.
- **enmascarado**: una operación que cambia datos personales produce `diff` con `"***"` y jamás contiene DNI 00000000 ni valores semilla de prueba; el test de listas detecta campos no clasificados.
- **IP**: con `TRUST_PROXY=1` y `X-Forwarded-For` rotado en la primera entrada, la fila registra la IP correcta del cliente (`req.ip`); con `TRUST_PROXY=0`, registra la IP del socket.
- **endpoint de lectura**: filtros por usuario, acción, recurso, rango de fechas, IP y resultado; paginación por cursor estable; `auditoria.leer` queda auditada; un rol sin permiso recibe 403 y esa denegación también genera fila.
- **cadena de hash**: con la cadena activada, la alteración manual de una fila (con rol propietario en test) rompe la verificación; con la cadena desactivada, `hash` es nulo.

## 10. Diagramas

Secuencia de una request:

```mermaid
sequenceDiagram
  participant C as Cliente
  participant API as API NestJS
  participant I as AuditoriaInterceptor
  participant S as Servicio de negocio
  participant AU as AuditoriaService
  participant DB as Postgres

  C->>API: request con X-Request-Id
  API->>I: pasa por guards y controller
  I->>S: invoca el caso de uso
  S->>DB: BEGIN (transacción de negocio)
  S->>AU: registrar(trx, evento de dominio, diff enmascarado)
  AU->>DB: INSERT auditoria (misma transacción)
  S->>DB: COMMIT o ROLLBACK
  I->>DB: INSERT auditoria de request (transacción aparte:<br/>método, ruta plantilla, status, resultado, ip, user_agent)
  I-->>C: respuesta con X-Request-Id
```

Modelo:

```mermaid
erDiagram
  TENANTS ||--o{ AUDITORIA : "eventos del tenant (tenant_id nullable en plataforma)"
  AUDITORIA {
    uuid id PK
    uuid tenant_id FK "nullable solo si alcance es plataforma"
    text alcance "tenant o plataforma"
    uuid actor_user_id
    text[] actor_roles
    text accion "recurso.accion"
    text recurso_tipo
    uuid recurso_id
    uuid request_id
    jsonb detalle "referencias, sin datos personales"
    jsonb diff "antes/después enmascarado"
    inet ip
    text user_agent "truncado a 300"
    text metodo
    text ruta "plantilla de ruta"
    text resultado "exito, denegado, error"
    smallint status
    bytea hash "cadena opcional"
    bytea hash_anterior "cadena opcional"
    timestamptz ocurrido_en "UTC"
  }
```

## 11. Riesgos

| Riesgo                                                           | Mitigación                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Volumen de escrituras duplica el tráfico de base                 | retención con purga documentada; índices acotados; medición en PA-0.A4 |
| El insert del interceptor agrega latencia a cada request         | insert en una sola round-trip al finalizar; p95 medido en PA-0.A4      |
| Campos sensibles nuevos sin clasificar                           | enmascarado deny by default y test de listas                           |
| Cadena de hash serializa inserciones y degrada concurrencia      | desactivada por defecto; activación por configuración                  |
| Filas sin tenant ilegibles hasta la etapa 6                      | aceptado: consulta operativa con rol propietario mientras tanto        |
| Auditoría como canal de exfiltración si un rol con permiso abusa | la propia lectura se audita (`auditoria.leer`)                         |

## 12. Preguntas abiertas

- PA-0.A1: ¿quién más lee la auditoría del tenant? Hoy `auditoria.leer` lo tienen presidencia y administrador_institucion; ¿secretaria y tesorería? Deriva a la matriz del anexo de usuarios y permisos.
- PA-0.A2: valor definitivo de `AUDITORIA_RETENCION_DIAS` (propuesta inicial: 730 días).
- PA-0.A3: retención mínima legal o contractual que ningún tenant pueda reducir.
- PA-0.A4: medición de costo (latencia p95 y volumen) del insert por request antes de producción.
- PA-0.A5: ¿se activa la cadena de hashes en producción desde el inicio o solo ante requerimiento?
- PA-0.A6: ¿el detalle de `auditoria.leer` registra los filtros usados (sin valores personales) o solo los nombres de filtro? Propuesta: solo nombres.
- PA-0.A7: exportación de auditoría (CSV/JSON) para la institución: ¿dentro de la etapa 0 o diferida?

## 13. Tareas

| Tarea   | Trabajo                                                                      | Terminado cuando                                                                                         |
| ------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| T-0.A1  | Migración `…_auditoria_global.sql` con columnas, CHECKs, índices y trigger   | Aplica en Postgres 16/18, PGlite y Neon; UPDATE/DELETE/TRUNCATE como `app_user` fallan                   |
| T-0.A2  | `AuditoriaService` con enmascarado deny by default y lista blanca            | Test de unidad: campo no clasificado sale enmascarado; DNI/token nunca persisten                         |
| T-0.A3  | Interceptor global de auditoría en transacción aparte                        | e2e: cada endpoint produce una fila, incluidos 401/403/429 y rutas públicas                              |
| T-0.A4  | Captura de IP vía `req.ip` y truncado de user agent                          | e2e de IP con `TRUST_PROXY` 0 y 1; user agent largo queda en 300 caracteres                              |
| T-0.A5  | Eventos de auth (login, login fallido, logout, sesión dev, cambio de tenant) | e2e de auth con y sin tenant resoluble                                                                   |
| T-0.A6  | `GET /v1/auditoria` con filtros y cursor, permiso `auditoria.leer`           | e2e de filtros y paginación; la lectura genera fila `auditoria.leer`; 403 auditado                       |
| T-0.A7  | Configuración `AUDITORIA_RETENCION_DIAS` y `AUDITORIA_HASH_CHAIN`            | Arranque valida valores; documentados en `.env.example` sin valores reales                               |
| T-0.A8  | Cadena de hash opcional y verificador                                        | Test: alteración de una fila rompe la verificación; desactivada, `hash` nulo                             |
| T-0.A9  | Procedimiento de purga y runbook                                             | Script SQL documentado, ejecutable solo con rol propietario; la app no expone borrado                    |
| T-0.A10 | Ampliar política RLS de SELECT al permiso `auditoria.leer`                   | Tests RLS: presidencia y administrador_institucion leen su tenant; otros no; filas sin tenant invisibles |
| T-0.A11 | Actualizar `docs/openapi/v1.yaml` y `docs/modelo-de-datos.md`                | Contrato con `listAuditoria` y `Pagina<EntradaAuditoria>`; test de contrato pasa                         |
| T-0.A12 | Test de cobertura de rutas en CI                                             | El test falla si un endpoint nuevo no produce fila ni declara `@SinAuditoria()` justificado              |
