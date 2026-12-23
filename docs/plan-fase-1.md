# Plan de la fase 1 del backend

> **Estado del documento al 2026-12-23: histórico.** Este fue el plan de coordinación de la demo de diciembre. Sus fechas ya pasaron y varias decisiones operativas quedaron superadas: la etapa 2 sí se implementó después, existe producción inicial en Vercel/Neon, la autenticación productiva es `propio` ([ADR 0028](adr/0028-autenticacion-propia-con-identificador-y-contrasena.md)) y el almacenamiento productivo es Cloudflare R2 detrás del driver interno ([ADR 0029](adr/0029-almacenamiento-privado-en-cloudflare-r2.md)). No usarlo como estado actual ni como orden vigente. Para eso ver [CEREBRO.md](CEREBRO.md), [roadmap.md](roadmap.md), los backlogs y las notas de implementación de cada spec.

Fase 1 = [etapa 0](specs/etapa-0-fundacion-arquitectura.md) + [etapa 1](specs/etapa-1-legajos-y-credencial.md), con el recorte de la orden de trabajo: base de datos PGlite en local y en tests y autenticación de desarrollo. Actualización del 2026-12-09: el driver Neon ya está implementado con `pg` y Supabase quedó retirado como base de datos; Supabase sigue solo como camino pendiente de Auth. Rama `feat/fase-1`. Este documento no contiene datos personales, montos ni secretos.

**2026-12-10 — Nota de arquitectura.** Las rutas de archivos de migración y el SQL de este plan (`supabase/migrations/…`, `CREATE TABLE public.…`) son el registro de cómo se ejecutaron los work items en la línea legacy compartida. Esa implementación quedó reemplazada en lo físico por [ADR 0020](adr/0020-schema-por-institucion-con-control-plane-en-public.md), ya implementada: las migraciones activas son `db/migrations/global/` y `db/migrations/tenant/`, y las tablas operativas viven en el schema `tenant_<slug_seguro>_<uuid12>` de cada institución. No usar este plan como guía de ubicación física; el detalle vigente está en las notas de implementación de la ADR.

## 0. Replanificación: entregable de la reunión (prioridad máxima)

Orden histórica del responsable del 2026-12-09, ya cumplida/superada: para la reunión había que tener implementadas en `feat/fase-1` las **etapas 0, 1 (con la adenda de campos del legajo) y 3**. La **etapa 2 no se implementaba** en ese entregable: quedaba para después. Nota actual: esa etapa ya fue implementada posteriormente. Etapas 4 a 6, tampoco. Esta sección manda sobre las oleadas de §7 y §7 bis; las filas de work items de esas secciones siguen valiendo en lo que esta no cambie.

**Fechas (confirmadas por el responsable el 2026-12-09).** La reunión es el **domingo 13/12/2026 a las 22:00** (hora de Jujuy). La demo de punta a punta funciona el **sábado 12/12 por la tarde o la noche**. **Congelamiento de funcionalidades: domingo 13/12 a las 18:00**; después, solo arreglos. El día extra es colchón, no alcance.

**Prioridad (de mayor a menor):** (1) la base: usuarios, roles y permisos con la matriz aplicada, auditoría global, borrado lógico y PGlite con migraciones y seed ficticio; (2) etapa 1 con la adenda; (3) etapa 3. Las specs de historia clínica salen de esta sesión: las toma la sesión `devin-specs` en los worktrees de `docs/specs-etapas`. Commit y push al menos una vez por hora de trabajo.

### Decisiones nuevas

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D24 | `administrador_institucion` se suma al enum `Rol` y al `CHECK` de `membresias` (migración de WI-C) y tiene su usuario dev `administrador-institucion` (`20000000-0000-4000-8000-000000000010`). En las etapas 0, 1 y 3 solo accede a `/v1/auth/me` y `/v1/tenants/actual`; todo lo demás es 403 por deny by default. Sus funciones de la etapa 6 no se implementan. |
| D25 | `@Roles(...)` y `@Publico()` publican la extensión `x-roles` en la operación de Swagger (lista de roles, o `["publico"]`). La matriz de `docs/matriz-endpoints-roles.md` y el test de la matriz salen de la misma tabla (WI-R).                                                                                                                                     |
| D26 | Oleadas **rodantes**: cuando se integra un work item, se lanza el siguiente cuyas dependencias estén cumplidas, sin esperar a que cierre la oleada. Nunca más de 6 `swe-impl` a la vez.                                                                                                                                                                             |
| D27 | La adenda deja de ser una base B-1 aparte: su migración la escribe WI-C en la oleada 1 junto con la de la etapa 1 y la de la etapa 3, y WI-D implementa el legajo ya ampliado (sin WI-M). Así el frontend recibe el `ProfesionalDetalle` definitivo en la primera entrega.                                                                                          |
| D28 | El trabajo de specs de la historia clínica (etapa 4) sigue en el worktree de `docs/specs-etapas`, con como mucho un subagente, y solo cuando haya un lugar libre sin frenar este entregable.                                                                                                                                                                        |

### Work items replanificados

| ID   | Cambio respecto de §7 / §7 bis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Archivos que posee (exclusiva)                                                                                                             | Depende de             | Criterios nuevos                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WI-C | Escribe **tres** migraciones: `20261209120100_etapa1_legajos_roles.sql` (incluye `administrador_institucion` en el `CHECK` y el rol `sistema` en las políticas de escritura, D22), `20261209120200_legajo_datos_personales_y_formacion.sql` (SQL de §7 bis) y `20261209120300_etapa3_portal.sql` (etapa 3 §6: constraints y políticas `RESTRICTIVE` de `contenidos`). Seed: también datos personales, formación y contenidos ficticios (autoridades, legislación, cursos y eventos publicados y no publicados, con «Instituto Ejemplo»). RLS: más la matriz de la adenda y de `contenidos`. | `supabase/migrations/20261209120100_*`, `…120200_*`, `…120300_*`, `supabase/seed.sql`, `src/cli/seed.ts`, `src/cli/seed/**`, `test/rls/**` | B-0                    | Lo de §7 y WI-L; `contenidos` no publicado invisible sin rol; escritura de `contenidos` solo presidencia, secretaría y `sistema`; `abierto_otras_provincias` en `autoridad` → `23514`; `inicio > fin` → `23514`. |
| WI-D | Absorbe WI-M: legajo ampliado de §7 bis (campos nuevos, `datosPersonales` por rol con auditoría de lectura, `formacion` embebida, `LegajoPropio` ampliado).                                                                                                                                                                                                                                                                                                                                                                                                                                 | `src/modules/profesionales/**`, `test/e2e/profesionales/**`                                                                                | B-0                    | Lo de WI-D y WI-M; e2e de acceso permitido y denegado (401/403) de los 9 actores en cada endpoint del módulo.                                                                                                    |
| WI-Q | **Nuevo, etapa 3 contenidos**: `GET/POST /v1/contenidos`, `GET/PATCH/DELETE /v1/contenidos/{contenidoId}` (presidencia, secretaría), `GET /v1/publico/{tenantSlug}/contenidos` y `…/{contenidoId}` (público, throttler `publico`, `Cache-Control: public, max-age=300`). Filtros `tipo`, `publicado`, `abiertoOtrasProvincias`, `vigentes` (RN-3.4), Markdown sin HTML crudo (RN-3.5), auditoría RN-3.8. HU-3.3 a HU-3.7.                                                                                                                                                                   | `src/modules/contenidos/**`, `test/e2e/contenidos/**`                                                                                      | B-0                    | HU-3.3 a HU-3.7 en e2e; `<script`, `<iframe` o `javascript:` → 400; no publicado e inexistente → mismo 404; despublicar lo saca del público; 9 actores × endpoint.                                               |
| WI-P | Amplía: **padrón público** de la etapa 3 (`GET /v1/publico/{tenantSlug}/padron`, `q`, `matricula` exacta, cursor, `max-age=60`, `PadronItem` **sin `id`**, HU-3.1 y HU-3.2) más el perfil público de §7 bis. Módulo `portal-publico`.                                                                                                                                                                                                                                                                                                                                                       | `src/modules/portal-publico/**`, `test/e2e/portal-publico/**`                                                                              | WI-C                   | HU-3.1 y HU-3.2; ninguna respuesta pública contiene `dni`, `fechaNacimiento`, `telefono`, `email`, `domicilio`, `lugarAtencion`, `datos` ni `userId`; el padrón no tiene `id`.                                   |
| WI-R | **Nuevo, matriz de roles**: `docs/matriz-endpoints-roles.md` (cada endpoint de las etapas 0, 1 y 3 × presidencia, secretaría, tesorería, administrador_institucion, profesional, paciente, administrador_plataforma, público y sin token) y un e2e de tabla que la recorre entera: 401 sin token en rutas autenticadas, 403 en denegadas, acceso en permitidas y aislamiento entre tenants con `secretaria-b`. El test falla si la tabla del documento y la del test no coinciden.                                                                                                          | `docs/matriz-endpoints-roles.md`, `test/e2e/matriz-roles/**`                                                                               | WI-B, D, E, F, P, Q, N | La matriz completa pasa; el test detecta un endpoint nuevo sin fila en el documento.                                                                                                                             |
| WI-K | Suma: `docs/roles-y-permisos.md` enlaza la matriz; README con la demo de punta a punta (seed, usuarios dev, frontend en 3000).                                                                                                                                                                                                                                                                                                                                                                                                                                                              | los de §7 más `docs/roles-y-permisos.md`                                                                                                   | Oleada 2               | Un responsable sigue el README y llega a la demo.                                                                                                                                                                |

Sin cambios: WI-A, WI-B (suma `administrador_institucion` a `roles.ts`), WI-E, WI-F, WI-G, WI-I, WI-N y WI-H. WI-L y WI-M desaparecen (absorbidos por WI-C y WI-D) y B-1 queda vacía.

### Oleadas (reemplaza las anteriores; ver §0 bis)

1. **Oleada base (6):** WI-S borrado lógico, WI-T auditoría global, WI-U usuarios, roles y permisos, WI-A pipeline HTTP, WI-B auth dev y tenant, WI-C migraciones de negocio y seed.
2. **Oleada etapa 1 (6, rodante):** WI-D legajos, WI-F credencial, WI-E documentos, WI-N formación, WI-P padrón y perfil público, WI-Q contenidos.
3. **Oleada de cierre:** WI-R matriz e2e, WI-I capas, WI-G importador, WI-H contrato, WI-K documentación.

### Camino crítico (demo el sábado 12/12 por la tarde o la noche)

| Cuándo               | Hito                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mié 9 (noche)        | B-0 commiteada y pusheada. Contratos de §0 bis en el código (stubs de módulos, `verEliminados`). Lanzar la oleada base.                                                                           |
| Jue 10               | Integrar en orden **WI-S → WI-U → WI-T → WI-B → WI-C → WI-A**. Base completa y pusheada al final del día. Lanzar la oleada de etapa 1 a medida que se liberan lugares, empezando por WI-D y WI-Q. |
| Vie 11               | Integrar WI-D, WI-Q, WI-F, WI-P, WI-E y WI-N. Lanzar WI-R, WI-I y WI-G.                                                                                                                           |
| Sáb 12 (mañana)      | Integrar WI-R, WI-I y WI-G. Lanzar e integrar WI-H y WI-K. Suite completa en verde.                                                                                                               |
| Sáb 12 (tarde/noche) | **Demo de punta a punta con el frontend.** PR en borrador.                                                                                                                                        |
| Dom 13 (hasta 18:00) | Colchón: arreglos. **18:00 congelamiento de funcionalidades.** 22:00 reunión.                                                                                                                     |

Si algo se atrasa, se recorta en este orden: WI-G (importador), WI-N (alta de formación), WI-E (alta de documentos). Nunca se recortan la base, RBAC, RLS, auditoría ni los tests de permisos.

## 0 bis. Base: borrado lógico, auditoría global y usuarios, roles y permisos

Órdenes del responsable del 2026-12-09. Las specs de etapa 0 y los ADR de estos tres temas los redacta la sesión `devin-specs` a partir de esta sección.

### Borrado lógico (WI-S)

- **Columnas en toda tabla de negocio:** `eliminado_en timestamptz NULL`, `eliminado_por uuid NULL` y `motivo_eliminacion text NULL CHECK (char_length(motivo_eliminacion) <= 300)`.
- **Helper de migraciones:** `app.habilitar_borrado_logico(p_tabla regclass)`. Agrega esas columnas si faltan, crea la política `RESTRICTIVE FOR SELECT` `<tabla>_vigentes` con `USING (eliminado_en IS NULL OR (SELECT app.ver_eliminados()))` y hace `REVOKE DELETE ... FROM app_user`. Las migraciones de WI-C y WI-U lo llaman para cada tabla nueva.
- **`app.ver_eliminados()`:** es `current_setting('app.ver_eliminados', true) = 'on'`.
  - Spike en PGlite: un `UPDATE ... SET eliminado_en = now()` falla con «new row violates row-level security policy» si la política de vigentes no lo admite, haya o no `RETURNING`.
  - Por eso borrar y restaurar corren con `verEliminados: true`.
  - `SettingsTransaccion` suma `verEliminados: boolean`, y el driver lo fija en el mismo `set_config` local.
- **Migración `20261209120020_borrado_logico.sql`:**
  - Aplica el helper a todas las tablas existentes: `tenants`, `membresias`, `profesionales`, `tipos_documento`, `documentos`, `credenciales`, `contenidos`, `pacientes` y las de las etapas 2, 4 y 5.
  - Pasa las únicas de negocio a índices únicos parciales `WHERE eliminado_en IS NULL`: `profesionales_matricula_vigente`, `tipos_documento_codigo_vigente`, `pacientes_documento_vigente`, `membresias_rol_vigente` y `tenants_slug_vigente`.
  - Las `UNIQUE (tenant_id, id)` que sostienen FK compuestas **no se tocan**.
  - Reemplaza con `CREATE OR REPLACE` las funciones `SECURITY DEFINER` existentes (`tenant_id_por_slug`, `verificar_credencial`, `membresias_de_usuario`) para que excluyan eliminados, porque saltean RLS.
  - Las tablas de la etapa 2 reciben las columnas pero conservan su `DELETE` (lo usan los triggers de `ocupaciones_agenda`), con `TODO(etapa-2)`.
- **Excepciones justificadas:**
  - `auditoria`: append-only, nunca se borra, ni lógica ni físicamente.
  - `idempotencia`: caché técnica con vencimiento que purga un proceso de mantenimiento.
  - `app.migraciones_aplicadas`.
- **Helper TS `src/database/borrado-logico.ts`:**
  - `borrarLogico(trx, { tabla, id, motivo })` hace `SELECT ... FOR UPDATE` del vigente, devuelve 404 si no existe, después el `UPDATE` sin `RETURNING`, y deja el diff en auditoría.
  - `restaurar(trx, { tabla, id })`.
  - La tabla sale de una lista blanca cerrada, nunca de la entrada del usuario.
- **Cascada:** bloqueo por defecto. Borrar un padre con hijos vigentes devuelve `409 TIENE_DEPENDENCIAS`. En el alcance actual solo se borran hojas: `contenidos` (DELETE de la etapa 3 = borrado lógico, RN-3.7) y `formaciones`.
  - `profesionales` tiene las columnas pero **no tiene endpoint DELETE** (RN-1.3: quien deja de ejercer pasa a `no_habilitado`).
  - `credenciales` se revoca, no se borra.
- **Endpoints:** `POST /v1/contenidos/{id}/restaurar` y `POST /v1/profesionales/{pid}/formacion/{fid}/restaurar` (presidencia y secretaría). `incluirEliminados=true` en los listados de administración solo para presidencia, secretaría y `administrador_institucion`; otro rol que lo pida recibe 403.
- **Errores nuevos:** `TIENE_DEPENDENCIAS` (409) y `NO_ESTA_ELIMINADO` (409).
- **Tests:**
  - borrar oculta la fila;
  - restaurar la devuelve;
  - `DELETE` físico como `app_user` da `42501`;
  - recrear la matrícula o el código de una fila borrada funciona;
  - auditoría de borrado y restauración con IP.

### Auditoría global (WI-T)

- **Se extiende `public.auditoria`, sin tabla nueva.** Migración `20261209120030_auditoria_global.sql`:
  - `tenant_id` pasa a admitir null, para eventos sin tenant: token inválido, ruta inexistente, verificación QR.
  - Columnas nuevas:
    - `origen` (`solicitud`, `dominio`);
    - `actor_roles` (ya existe);
    - `metodo`, `ruta` (plantilla de la ruta, nunca la URL cruda, así no se registran tokens);
    - `status` smallint;
    - `resultado` (`exito`, `denegado` para 401/403/429, `fallido` para otros 4xx, `error` para 5xx);
    - `ip inet`, `user_agent` (máximo 300 caracteres);
    - `diff jsonb`;
    - `hash_anterior` y `hash`.
  - `REVOKE UPDATE, DELETE` explícito.
  - Índices por `(tenant_id, ocurrido_en desc)`, `(tenant_id, actor_user_id, ocurrido_en desc)`, `(tenant_id, accion)`, `(tenant_id, recurso_tipo, recurso_id)` y `(ip)`.
- **Inserción solo por `app.registrar_auditoria(p jsonb)`**, `SECURITY DEFINER`:
  - Toma `tenant_id`, actor y roles de los settings de la transacción, nunca del parámetro.
  - Encadena `hash = sha256(hash_anterior || fila canónica)` por tenant, con `pg_advisory_xact_lock` del tenant.
  - Se activa con `AUDITORIA_CADENA_HASH` (default `true`).
  - `ocurrido_en` es `timestamptz` y la API lo devuelve en ISO 8601 con offset.
- **Capa 1, fila de solicitud.**
  - El middleware global de `AuditoriaModule` registra **toda** request al terminar la respuesta (`res.on('finish')`), incluidas las rechazadas por guards (401/403), throttler (429), validación y rutas inexistentes.
  - `accion`: la del handler (`@AccionAuditoria('credencial.emitir')`) o una derivada de la plantilla: recurso del controller + verbo (`GET` lista o detalle → `listar`/`consultar`, `POST` → `crear`, `PATCH` → `actualizar`, `DELETE` → `eliminar`).
  - Opt-out solo con `@SinAuditoria(motivo)` y una lista cerrada: `/health*`, `/docs*`, `/reference*` y preflight `OPTIONS`.
  - IP = `req.ip` según `TRUST_PROXY` (RN-0.23). Si la escritura de la fila falla, se loguea el error sin datos personales y no cambia la respuesta.
- **Capa 2, fila de dominio.**
  - `AuditoriaService.registrar(trx, { accion, recursoTipo, recursoId, antes?, despues? })` va en la misma transacción que la escritura.
  - El diff guarda valores solo de los campos de la **lista blanca por recurso** (`src/modules/auditoria/campos-auditables.ts`); cualquier otro campo modificado figura como `"«enmascarado»"`.
  - Nunca guarda valores de DNI, datos personales, `datos`, tokens, notas clínicas ni cuerpos.
- **Eventos de autenticación:**
  - `auth.login` y `auth.login_fallido` en `POST /v1/auth/dev/sesion`;
  - `auth.logout` en `POST /v1/auth/cerrar-sesion` (nuevo, solo audita, porque el token dev no tiene estado);
  - `auth.token_invalido` para 401 y `auth.acceso_denegado` para 403, en la fila de solicitud.
  - El refresh no existe con el driver dev: queda para `supabase`.
- **Lectura:** `GET /v1/auditoria` con filtros `desde`, `hasta`, `userId`, `accion`, `recursoTipo`, `recursoId`, `resultado`, `ip` y cursor.
  - Permiso `auditoria.leer`: presidencia y `administrador_institucion`. La fila de solicitud de esa lectura queda auditada también.
- **Retención:** `AUDITORIA_RETENCION_DIAS` (default 3650; menos de 3650 no arranca). La aplicación nunca purga: la purga legal es un runbook futuro, solo de administración.
- `auditoria_plataforma` (etapa 6) no se implementa; su spec se alinea con estas columnas (tarea de `devin-specs`).
- **Tests:** un e2e de tabla verifica que cada endpoint genere su fila de solicitud con acción, usuario, `ocurrido_en` con zona, IP y `requestId`, incluidos los 401, 403 y 429 y los eventos de autenticación. Además: `UPDATE` y `DELETE` sobre `auditoria` dan `42501`, la cadena de hash detecta una fila alterada, y el diff enmascara.

### Usuarios, roles y permisos (WI-U)

- **Roles finales:** `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional` y `paciente` (de tenant); `administrador_plataforma` (de plataforma, sin tenant); y público sin autenticar. `comision` se eliminó el 2026-12-09 (migración `20261209120010_roles_finales.sql`).
- **Migración `20261209120040_usuarios_roles_permisos.sql`** (todas las tablas con `app.habilitar_borrado_logico`, salvo las de historial append-only):
  - `usuarios`: `id` (= `sub` del proveedor), `auth_proveedor` (`dev`, `supabase`), `email` (opcional, dato personal), `nombre_visible`, `estado` (`pendiente`, `activo`, `suspendido`), fechas. Sin contraseñas: la autenticación es externa.
  - `roles`: catálogo con `codigo`, `nombre`, `ambito` (`tenant`, `plataforma`) y `nivel`. Niveles: presidencia 100, `administrador_institucion` 90, secretaría 80, tesorería 70, profesional 20, paciente 10. `membresias.rol` suma FK a `roles(codigo)`.
  - `usuario_institucion (tenant_id, user_id)`: pertenencia del usuario al tenant, con `estado_validacion` (`pendiente`, `validado`, `rechazado`), `validado_por`, `validado_en` y `designado_por`.
  - **`membresias` queda como `usuario_rol` por tenant** y suma `otorgado_por` y una FK compuesta a `usuario_institucion`. Se separa la membresía de los roles porque la validación y la designación son de la persona en la institución, no de cada rol.
  - `roles_plataforma (user_id, rol)` sin tenant, con lectura solo por `app.es_administrador_plataforma(uuid)` `SECURITY DEFINER`. No se usa en ningún endpoint de este entregable.
  - `permisos (codigo 'recurso.accion', etapa, descripcion)` y `rol_permiso (rol, permiso, alcance)`, con `alcance` en `si`, `propio` o `a_definir`. Sin fila = No; `a_definir` = denegar.
  - `pacientes.user_id uuid NULL`: vínculo usuario ↔ paciente. El vínculo usuario ↔ profesional es `profesionales.user_id`.
  - `validaciones_registro_usuario`: historial append-only con `resultado`, `validado_por`, `validado_por_rol` y `motivo`.
  - `app.membresias_de_usuario` exige `usuario_institucion.estado_validacion = 'validado'` y usuario `activo`.
- **Matriz como datos.** Fuente única: `src/modules/permisos/matriz.ts`, con cada tabla y acción de las etapas 0 a 6 × los 7 roles + público, y Sí, Propio, No o A definir.
  - El paso `sincronizarPermisos` del runner de migraciones la vuelca a `permisos` y `rol_permiso`, de forma idempotente.
  - `npm run docs:matriz` genera `docs/seguridad/matriz-roles-permisos.md` con su ER Mermaid, y un test falla si el documento no coincide.
  - Las celdas salen de `docs/roles-y-permisos.md` y de las specs. Las que no estén resueltas van como `a_definir`, y el integrador las revisa antes de integrar.
- **Tres capas de aplicación:**
  1. `@RequierePermiso('recurso.accion')` en cada handler. El guard de roles pasa a ser guard de permisos: deny by default, carga `rol_permiso` al arrancar, pone `alcance` en la sesión y publica `x-permiso` y `x-roles` en Swagger. Los módulos usan `@RequierePermiso`, no `@Roles`.
  2. RLS por tenant y `propio`.
  3. Filtrado de campos en los mappers: DNI y datos personales solo a roles autorizados, y nunca datos clínicos a roles administrativos.
- **Endpoints (etapas 0, 1 y 3):**

  | Ruta                                       | Permiso               | Roles por defecto                                                  |
  | ------------------------------------------ | --------------------- | ------------------------------------------------------------------ |
  | `GET /v1/auth/me`                          | sesión (todas)        | cualquier membresía validada                                       |
  | `POST /v1/usuarios/registro`               | público + auth        | usuario autenticado sin membresía en el tenant (queda `pendiente`) |
  | `GET /v1/usuarios`                         | `usuario.leer`        | secretaría, `administrador_institucion`                            |
  | `POST /v1/usuarios/{userId}/validar`       | `usuario.validar`     | secretaría, `administrador_institucion`                            |
  | `POST /v1/usuarios/{userId}/roles`         | `usuario.asignar_rol` | `administrador_institucion`, presidencia                           |
  | `DELETE /v1/usuarios/{userId}/roles/{rol}` | `usuario.asignar_rol` | ídem (borrado lógico de la membresía)                              |
  | `POST /v1/personal`                        | `personal.designar`   | `administrador_institucion`                                        |
  - `/me` devuelve `userId`, `tenant`, `roles`, `permisos: [{ codigo, alcance }]` y `profesionalId`.
  - **No escalamiento:** nadie asigna un rol de `nivel` mayor o igual al suyo máximo, ni a sí mismo. La designación de personal solo admite `secretaria` y `tesoreria`.

- **Seed (WI-C):** un usuario ficticio por rol en los dos tenants. Los de demo-b tienen claves con sufijo `-b`, y también hay un `pendiente-validacion` y un `administrador-plataforma`, todos con UUID fijos en `usuarios-dev.ts`.
- **Tests:** matriz e2e (WI-R) endpoint × rol; RLS entre tenants y propio; no escalamiento; usuario no validado → 403.

### Work items de la oleada base

| ID   | Objetivo                      | Archivos/carpetas que posee (exclusiva)                                                                                                                                                                                                                    | Depende de                         | Criterios                                                                                         |
| ---- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| WI-S | Borrado lógico                | `supabase/migrations/20261209120020_borrado_logico.sql`, `src/database/borrado-logico.ts`, `test/borrado-logico/**`                                                                                                                                        | B-0                                | tests de «Borrado lógico»                                                                         |
| WI-T | Auditoría global              | `supabase/migrations/20261209120030_auditoria_global.sql`, `src/modules/auditoria/**`, `test/auditoria/**`                                                                                                                                                 | B-0 (WI-S para el diff de borrado) | tests de «Auditoría global»                                                                       |
| WI-U | Usuarios, roles y permisos    | `supabase/migrations/20261209120040_usuarios_roles_permisos.sql`, `src/modules/permisos/**`, `src/modules/usuarios/**`, `src/common/guards/roles.guard.ts`, `src/common/decorators/requiere-permiso.decorator.ts`, `docs/seguridad/**`, `test/permisos/**` | B-0                                | tests de «Usuarios, roles y permisos»                                                             |
| WI-A | Pipeline HTTP                 | como en §7, **sin** `src/app.module.ts`                                                                                                                                                                                                                    | B-0                                | como en §7                                                                                        |
| WI-B | Auth dev y tenant             | `src/modules/auth/**`, `src/modules/tenants/**`, `src/common/guards/autenticacion.guard.ts`, `test/e2e/auth/**`                                                                                                                                            | B-0                                | como en §7 + `/me` con permisos (usa `PermisosService.permisosDe(roles)` de WI-U) + `auth.logout` |
| WI-C | Migraciones de negocio y seed | como en §0, con `app.habilitar_borrado_logico` en cada tabla nueva y el seed de usuarios de WI-U                                                                                                                                                           | B-0                                | como en §0                                                                                        |

`src/app.module.ts`, `src/database/{db-driver,transaction-runner}.ts` y `src/modules/auth/drivers/usuarios-dev.ts` quedan en manos del integrador. Antes de lanzar, el integrador deja los stubs vacíos de `PermisosModule`, `UsuariosModule`, `PortalPublicoModule` y `FormacionModule` importados en `AppModule`, además de `verEliminados` en `SettingsTransaccion`. Así ningún work item necesita tocar `AppModule`. Cada módulo registra su propio middleware o interceptor en su clase de módulo.

## 1. Decisiones

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                                            | Motivo                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Acceso a datos detrás de `DbDriver` (token `DB_DRIVER`), elegido por `DB_DRIVER=pglite\|neon`. `pglite` cubre desarrollo/tests; `neon` está implementado con `pg` para runtime y migraciones. `supabase` no es un driver de base válido. ADR 0012 y actualización ADR 0017.                                                                                                         | Orden de trabajo §2. Los repositories no importan PGlite ni `pg`.                                                                                                                                 |
| D2  | **Sin Kysely por ahora**: los repositories escriben SQL parametrizado (`$1`, `$2`) sobre `Trx.query`. Confirmado para Neon en ADR 0017.                                                                                                                                                                                                                                             | Kysely sobre PGlite exige un dialecto de terceros. SQL plano es portable entre PGlite y Neon y suma cero dependencias. Se puede sumar Kysely encima de `Trx` más adelante sin tocar los services. |
| D3  | La migración inicial `20261208120000_init_multitenant.sql` **no se edita**. Corre tal cual en PGlite 0.6.1 con las extensiones `pgcrypto` y `btree_gist` (verificado con un spike). Crear `anon` y `authenticated` con `CREATE ROLE` es SQL plano y no depende de Supabase; no hay `auth.uid()` en el camino común.                                                                 | Orden §2: no editar lo aprobado salvo imprescindible. No lo es.                                                                                                                                   |
| D4  | Dos migraciones nuevas: `20261209120000_plataforma_auth_auditoria.sql` (etapa 0, §6) y `20261209120100_etapa1_legajos_roles.sql` (etapa 1, §6). Runner propio en TypeScript, agnóstico del driver, con tabla `app.migraciones_aplicadas (nombre text PK, aplicada_en timestamptz)`; cada archivo en su transacción.                                                                 | Orden §2. Reemplaza a `psql` para PGlite; `scripts/apply-migrations.sh` sigue para Postgres de CI.                                                                                                |
| D5  | PGlite abre como superusuario. El driver PGlite ejecuta `SET LOCAL ROLE app_user` al iniciar cada transacción de negocio, así RLS aplica igual que en Neon. Al arrancar, la API verifica que el rol efectivo no tenga `rolsuper` ni `rolbypassrls` (RN-0.13) y no arranca si los tiene; en Neon esa verificación usa `session_user` antes del `SET LOCAL ROLE`.                     | Spike: `SET LOCAL ROLE` + `set_config(..., true)` funcionan y no sobreviven al `COMMIT`.                                                                                                          |
| D6  | Autenticación detrás de `AuthDriver` (token `AUTH_DRIVER`), elegido por `AUTH_DRIVER=dev\|supabase`. `dev`: token HS256 firmado con `DEV_AUTH_SECRET` (≥ 32 caracteres) con `node:crypto`, `sub` = UUID de un usuario ficticio, vence a las 8 h; el driver **no arranca con `NODE_ENV=production`**. `supabase`: stub que lanza error; queda descripto (JWKS, ES256/RS256, RN-0.7). | Orden §1 "Autenticación en local". Sin `jose` hasta implementar Supabase.                                                                                                                         |
| D7  | `POST /v1/auth/dev/sesion` `{ usuario }` → `{ accessToken, expiraEn }`, `@Publico()`, throttler `auth`. Solo se registra con `AUTH_DRIVER=dev`. Va en el YAML con `x-solo-desarrollo: true`.                                                                                                                                                                                        | El frontend necesita poder iniciar sesión en local.                                                                                                                                               |
| D8  | El tenant activo sale de `app.membresias_de_usuario(sub)`; `X-Tenant-Slug` es solo selector (RN-0.8). El contexto de request vive en AsyncLocalStorage, abierto por un middleware y completado por el guard.                                                                                                                                                                        | RN-0.8, RN-0.9.                                                                                                                                                                                   |
| D9  | `ProfesionalDetalle` suma `userId` (uuid o null) y `credencial` (`{ id, emitidaEn }` o null; null también si el rol no puede ver credenciales por RLS, p. ej. tesorería). Nunca el token. Se anota en el YAML y en la etapa 1.                                                                                                                                                      | Orden §1: el detalle completo del legajo incluye vínculo de usuario y credencial.                                                                                                                 |
| D10 | `urlVerificacionBase` admite `http://localhost:<puerto>/…` solo si `NODE_ENV !== 'production'`; en producción, https obligatorio (RN-1.9).                                                                                                                                                                                                                                          | El seed apunta al frontend local en `http://localhost:3000/verificar`.                                                                                                                            |
| D11 | Importador: acepta rutas **fuera del repo** o dentro de `data-local/` (ignorada por git y verificada con `git check-ignore`). Cualquier otra ruta dentro del repo se rechaza con código de salida distinto de 0.                                                                                                                                                                    | Orden §2 y §4, RN-1.12. Es lo más conservador que admite la orden.                                                                                                                                |
| D12 | Módulos fuera de alcance (turnos, notificaciones, contenidos, historia clínica, finanzas) no se tocan: sin `@Roles` caen en deny by default (403) antes del 501. Nada de la etapa 6.                                                                                                                                                                                                | RN-0.6. No adelantar etapas.                                                                                                                                                                      |
| D13 | Puerto del backend: `3001` (el frontend usa `3000`). `CORS_ORIGINS=http://localhost:3000` en `.env.example`.                                                                                                                                                                                                                                                                        | Orden §3.                                                                                                                                                                                         |
| D14 | Seed: dos tenants ficticios, `colegio-podologos-jujuy` (demo) y `colegio-demo-b` (para probar aislamiento). Solo nombres tipo «Ana Ejemplo», matrículas `MP-0001`…, DNI `00000000`, teléfonos `+540000000000`, emails `@ejemplo.invalid`. AGENT.md («el seed solo tiene un tenant `dev`») se actualiza.                                                                             | Orden §1 "Seed".                                                                                                                                                                                  |

Dependencias nuevas (versiones publicadas hace más de 7 días, licencias MIT o Apache-2.0): `@electric-sql/pglite@0.6.1`, `class-validator@0.15.1`, `class-transformer@0.5.1`, `@nestjs/swagger@11.4.8` (la 12 exige Nest 12), `@scalar/nestjs-api-reference@1.2.45`, `@nestjs/throttler@6.8.0`, `helmet@8.3.0`, `pg@8.23.1`.

## 2. Diferencias con las specs por PGlite y el recorte

- **Una sola conexión.** PGlite serializa las transacciones; no hay pool ni `DB_POOL_MAX`. El test de "setting que no sobrevive al `COMMIT` en conexión reutilizada" se hace sobre esa única conexión, que es el peor caso.
- **Roles.** PGlite soporta `CREATE ROLE`, `SET LOCAL ROLE`, RLS, `FORCE ROW LEVEL SECURITY`, políticas `RESTRICTIVE` y `SECURITY DEFINER` (verificado). No hay login ni clave: el rol `app_user` se asume con `SET LOCAL ROLE`, no por conexión. En Neon la conexión ya será `app_user`.
- **Errores dentro de la transacción.** Un error de Postgres aborta la transacción (`25P02` al `COMMIT`); el driver hace `ROLLBACK` y relanza el error original normalizado. Los services no pueden "atrapar y seguir" dentro de la misma transacción.
- **`statement_timeout` por transacción**: no aplica en PGlite; el driver Neon lo fija en 5 segundos dentro de cada transacción (RN-0.32).
- **TLS, `sslmode` y `channel_binding`** (RN-0.12) no aplican a PGlite; el validador los exige solo para `neon`.
- **Throttling en memoria** (una sola instancia local). El almacenamiento compartido para Vercel sigue en PA-0.2.
- **CI.** El job `migration` corre con Postgres 16 y 18 (`apply-migrations.sh` y `db-smoke.sh` aplican también las migraciones nuevas). El aislamiento se prueba además con Jest sobre PGlite.

## 3. Contratos compartidos (los crea la base B-0)

Los work items de las oleadas usan estas firmas tal cual. Cambiarlas es un pedido al integrador.

```ts
// src/database/db-driver.ts
export const DB_DRIVER = Symbol('DB_DRIVER');
export interface Trx {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface DbDriver {
  readonly nombre: 'pglite' | 'neon';
  iniciar(): Promise<void>;
  /** Transacción de negocio: rol app_user + settings locales. */
  transaccion<T>(settings: SettingsTransaccion, fn: (trx: Trx) => Promise<T>): Promise<T>;
  /** Solo migraciones, seed y runbooks: rol administrador, sin RLS. */
  ejecutarComoAdministrador(sql: string): Promise<void>;
  cerrar(): Promise<void>;
}
export type SettingsTransaccion = {
  tenantId: string | null;
  userId: string | null;
  roles: readonly string[]; // se une con ','
  profesionalId: string | null;
};
// src/database/errores-base-de-datos.ts
export class ErrorDeBaseDeDatos extends Error { codigo: string; restriccion?: string }
export function traducirViolacion(error: unknown, mapa: Record<string, CodigoError>): never;
// relanza ErrorDeDominio(mapa[restriccion]) si coincide; si no, relanza el original.

// src/database/transaction-runner.ts (Injectable)
runEnTenant<T>(fn: (trx: Trx) => Promise<T>): Promise<T>;   // usa la sesión del contexto; sin sesión lanza
runSinTenant<T>(fn: (trx: Trx) => Promise<T>): Promise<T>;  // verificación y resolución de membresías
runSistema<T>(tenantId: string, fn: (trx: Trx) => Promise<T>): Promise<T>; // roles = ['sistema']; importador

// src/common/contexto/contexto-request.ts
export type Sesion = {
  userId: string;
  tenant: { id: string; slug: string; nombre: string };
  roles: Rol[];
  profesionalId: string | null;
};
export type ContextoRequest = { requestId: string; sesion?: Sesion };
export const contextoRequest: {
  run<T>(ctx: ContextoRequest, fn: () => T): T;
  obtener(): ContextoRequest | undefined;
  requerirSesion(): Sesion; // lanza ErrorDeDominio('NO_AUTENTICADO')
};

// src/common/errors/
export type CodigoError = keyof typeof CATALOGO_ERRORES; // todos los códigos de etapa 0 §8 y etapa 1 §8
export class ErrorDeDominio extends Error { constructor(codigo: CodigoError, detalle?: string) }
// CATALOGO_ERRORES[codigo] = { status, titulo }

// src/common/decorators/
@Publico()  @Roles(...roles: Rol[])  @SesionActual()  @Idempotente({ requerida: boolean })
@Limite('global' | 'auth' | 'verificacion' | 'publico') // aplica uno y saltea los demás
@ApiRespuestasProblema(...status: number[])            // referencia el schema Problema

// src/common/pagination/
export type Pagina<T> = { datos: T[]; siguienteCursor: string | null };
export class PaginacionQueryDto { limite?: number /* 1..100, default 50 */; cursor?: string }
@Injectable() CursorService { codificar(k: string, id: string): string; decodificar(c: string): { k: string; id: string } }
// HMAC-SHA256 con CURSOR_SECRET; cursor alterado → ErrorDeDominio('SOLICITUD_INVALIDA')

// src/modules/auditoria/auditoria.service.ts (módulo global)
registrar(trx: Trx, e: { accion: string; recursoTipo: string; recursoId: string | null; detalle?: Record<string, unknown> }): Promise<void>;
// actor, roles, tenant y requestId salen del contexto. detalle: solo nombres de campos y conteos (RN-0.21).

// src/modules/auth/drivers/auth-driver.ts
export const AUTH_DRIVER = Symbol('AUTH_DRIVER');
export interface AuthDriver { readonly nombre: 'dev' | 'supabase'; verificar(token: string): Promise<{ userId: string }>; }
// src/modules/auth/drivers/usuarios-dev.ts: USUARIOS_DEV (claves y UUID fijos, ver §5)
```

Convenciones para todos los módulos:

- Carpetas `controllers/`, `services/`, `repositories/`, `dto/`, `entities/`, `mappers/` dentro de `src/modules/<modulo>/` (RN-0.1). El módulo exporta solo su service.
- Controller: solo HTTP, `@Roles` o `@Publico` en cada handler, `@ApiOperation({ operationId })` con el operationId de la spec, `@ApiOkResponse`/`@ApiCreatedResponse` con el DTO de respuesta, `@ApiRespuestasProblema(...)`. Nunca importa repositories ni `src/database/`.
- Service: abre la transacción con `TransactionRunner`, llama repositories y `AuditoriaService` en la misma `trx`, lanza `ErrorDeDominio`.
- Repository: SQL parametrizado, `tenant_id` en el `WHERE` además de RLS, devuelve entities; traduce violaciones con `traducirViolacion`.
- Nombres de restricciones: `profesionales_tenant_id_matricula_key` → `MATRICULA_DUPLICADA`; `tipos_documento_tenant_id_codigo_key` → `CODIGO_DUPLICADO`; `documentos_presentado_unico` → `DOCUMENTO_DUPLICADO`; FK (`23503`) → `REFERENCIA_INVALIDA`.
- Regla de faltantes (RN-1.4), igual en `profesionales` y `documentos`: un tipo `obligatorio` es faltante para un legajo si no existe documento `presentado` de ese tipo (del `anio` pedido, o de cualquier año si no se filtra), o si existe una fila `faltante` explícita de ese tipo (y año, si se filtra) sin presentado que la cubra.
- Datos de tests y seed: solo ficticios (§5). Nada de montos.

## 4. Base secuencial B-0 (antes de las oleadas, un commit y push)

1. `npm install --save-exact` de las 7 dependencias de §1, en una sola operación.
2. `.gitignore`: `.data/`, `data-local/`, `importaciones/`, `*.csv`, `*.xlsx`, `*.xls` (T-0.2).
3. `.env.example` con todas las variables de §6, sin valores secretos.
4. Estructura y contratos de §3, implementados lo suficiente para que una ruta autenticada funcione de punta a punta:
   - `src/config/` con la interfaz `Configuracion` y un validador básico (las reglas de producción las completa WI-A).
   - `src/database/`: `db-driver.ts`, `errores-base-de-datos.ts`, `drivers/pglite.driver.ts` y `drivers/neon.driver.ts` (reales), `database.module.ts` (global, fábrica por `DB_DRIVER`, verificación de rol al iniciar), `transaction-runner.ts`, `migraciones/runner.ts` y `src/cli/migrar.ts`.
   - Migración `20261209120000_plataforma_auth_auditoria.sql` (etapa 0 §6: `current_user_id`, `current_roles`, `tiene_rol`, `membresias_de_usuario`, `auditoria`, `idempotencia`).
   - `src/common/contexto/` (reemplaza `src/common/tenant/`), `src/common/errors/`, `src/common/decorators/`, `src/common/pagination/`, `src/common/comun.module.ts` (global, exporta `CursorService`), middleware de contexto con `requestId`.
   - `src/modules/auditoria/` (módulo global, service y repository).
   - `src/modules/auth/drivers/` (interfaz, driver `dev` real, stub `supabase`, `usuarios-dev.ts`), y guards `src/common/guards/autenticacion.guard.ts` y `roles.guard.ts` funcionales (token → `userId` → membresías → tenant → contexto; roles por metadata; deny by default).
   - Filtro problem+json básico en `src/common/filters/problem-details.filter.ts` y `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`).
   - `src/docs/documentacion.ts` con `configurarDocumentacion(app, config)` vacío (lo implementa WI-H).
   - `src/app.module.ts` con el orden de guards `APP_GUARD`: limitador → autenticación → roles; `app.setup.ts` que llama a todo lo anterior.
   - Scripts npm: `typecheck`, `db:migrate`, `db:seed`, `importar`, `test:e2e` (si conviene), manteniendo los actuales.
   - Helpers de test en `test/helpers/`: `crearBaseDePrueba()` (PGlite en memoria migrado), `crearAppDePrueba()` (Nest + `configureApp` sobre esa base), `tokenDev(clave)`, `insertarTenantFicticio()`.
5. `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` en verde.

## 5. Usuarios y datos ficticios

UUID fijos para que seed, tests y frontend coincidan. Tenant demo `colegio-podologos-jujuy` = `10000000-0000-4000-8000-000000000001`; tenant `colegio-demo-b` = `10000000-0000-4000-8000-000000000002`.

| Clave dev                     | `userId`                               | Membresías / uso                           |
| ----------------------------- | -------------------------------------- | ------------------------------------------ |
| `presidencia`                 | `20000000-0000-4000-8000-000000000001` | presidencia en demo                        |
| `secretaria`                  | `20000000-0000-4000-8000-000000000002` | secretaria en demo                         |
| `tesoreria`                   | `20000000-0000-4000-8000-000000000003` | tesoreria en demo                          |
| `profesional`                 | `20000000-0000-4000-8000-000000000005` | profesional en demo, vinculado a `MP-0001` |
| `profesional-sin-legajo`      | `20000000-0000-4000-8000-000000000006` | profesional en demo, sin legajo            |
| `paciente`                    | `20000000-0000-4000-8000-000000000007` | paciente en demo                           |
| `multi-tenant`                | `20000000-0000-4000-8000-000000000008` | secretaria en demo y secretaria en demo-b  |
| `secretaria-b`                | `20000000-0000-4000-8000-000000000009` | secretaria en demo-b                       |
| `administrador-institucion`   | `20000000-0000-4000-8000-000000000010` | administrador_institucion en demo          |
| `presidencia-b`               | `20000000-0000-4000-8000-000000000011` | presidencia en demo-b                      |
| `tesoreria-b`                 | `20000000-0000-4000-8000-000000000012` | tesoreria en demo-b                        |
| `administrador-institucion-b` | `20000000-0000-4000-8000-000000000013` | administrador_institucion en demo-b        |
| `profesional-b`               | `20000000-0000-4000-8000-000000000014` | profesional en demo-b                      |
| `paciente-b`                  | `20000000-0000-4000-8000-000000000015` | paciente en demo-b                         |
| `pendiente-validacion`        | `20000000-0000-4000-8000-000000000016` | usuario pendiente de validación            |
| `administrador-plataforma`    | `20000000-0000-4000-8000-000000000017` | rol de plataforma, sin tenant              |

La clave `comision` ya no existe porque ese rol se eliminó el 2026-12-09. La lista viva está en `src/modules/auth/drivers/usuarios-dev.ts`.

## 6. Variables de entorno

`NODE_ENV`, `PORT` (3001), `LOG_LEVEL`, `DB_DRIVER` (pglite), `PGLITE_DATA_DIR` (`.data/pglite`; `memory://` en tests), `DATABASE_URL` y `DATABASE_URL_UNPOOLED` (vacías; solo `neon`; la directa es solo de CLI/operación), `AUTH_DRIVER` (dev), `DEV_AUTH_SECRET` (vacía; se genera localmente), `SUPABASE_URL` (vacía; solo `AUTH_DRIVER=supabase`), `CORS_ORIGINS` (`http://localhost:3000`), `TRUST_PROXY` (0), `BODY_LIMIT` (`100kb`), `DB_POOL_MAX` (10), `CURSOR_SECRET` (vacía; en desarrollo se genera al arrancar, en producción obligatoria ≥ 32 bytes), `API_DOCS_ENABLED`, `API_DOCS_USER`, `API_DOCS_PASSWORD`, `THROTTLE_GLOBAL_POR_MINUTO` (120), `THROTTLE_AUTH_POR_MINUTO` (30), `THROTTLE_PUBLICO_POR_MINUTO` (60), `THROTTLE_VERIFICACION_POR_MINUTO` (20), `THROTTLE_VERIFICACION_POR_DIA` (300). Se eliminan `SUPABASE_ANON_KEY` y `SUPABASE_JWT_SECRET` (RN-0.16) y `DATABASE_MIGRATION_URL` queda como alias de `DATABASE_URL_UNPOOLED` en los scripts de CI (RN-0.11). Variables de etapas posteriores (WhatsApp, email, Calendar) se mantienen comentadas como `TODO(etapa-2)`.

## 7. Work items y propiedad exclusiva de archivos

Cada work item edita solo lo que posee. Lo que no figura en ninguna fila es del integrador. Los tests de cada item van dentro de sus carpetas. Si un item necesita cambiar algo ajeno, lo pide en su informe.

### Oleada 1 (6 en paralelo, después de B-0)

| ID   | Objetivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Archivos/carpetas que posee (propiedad exclusiva)                                                                                                                                                                             | Specs a leer                                                           | Depende de | Criterios de aceptación/tests                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| WI-A | Pipeline HTTP y plataforma: helmet (RN-0.36), CORS exacto (RN-0.24, RN-0.37), límite de body y 415 (RN-0.25), `TRUST_PROXY` (RN-0.23), `X-Request-Id`, log JSON enmascarado (RN-0.20), throttlers con nombre y 429 con `Retry-After` (RN-0.22), interceptor de idempotencia (RN-0.26), validación de configuración con reglas de producción, mapeo completo de errores (RN-0.18, RN-0.19), `/health` y `/health/ready` (RN-0.28). T-0.1, T-0.7 a T-0.9, T-0.13, T-0.14. | `src/app.setup.ts`, `src/main.ts`, `src/app.module.ts`, `src/config/**`, `src/common/filters/**`, `src/common/interceptors/**`, `src/common/limites/**`, `src/common/middleware/**`, `src/health/**`, `test/e2e/fundacion/**` | etapa 0 §5, §7, §8, §9, §11; ADR 0007                                  | B-0        | Config inválida no arranca y el mensaje no muestra valores; CORS rechaza origen ajeno y `*`; body > límite → 413 problem+json; 415 con otro content-type; rotar `X-Forwarded-For`/`X-Real-IP` no evita el 429 (HU-0.14); log de una request con nombre y token en la ruta no contiene ninguno; misma `Idempotency-Key` devuelve la misma respuesta y cuerpo distinto → 409; `/health/ready` 200 y 503 con driver caído; cada código del catálogo cubierto por test del filtro. |
| WI-B | Autenticación y tenant: resolución de membresías y selección por `X-Tenant-Slug` (RN-0.8), `TENANT_REQUERIDO`, `SIN_PERMISO` uniforme, `GET /v1/auth/me`, `GET /v1/tenants/actual`, `POST /v1/auth/dev/sesion` (D7), driver `dev` endurecido (rechazo en producción, firma, vencimiento, `sub` UUID), stub `supabase` documentado. T-0.10 (parcial: stub), T-0.11, T-0.12.                                                                                              | `src/modules/auth/**`, `src/modules/tenants/**`, `src/common/guards/**`, `test/e2e/auth/**`                                                                                                                                   | etapa 0 §5 (RN-0.6 a RN-0.9), §7; ADR 0003; `docs/roles-y-permisos.md` | B-0        | HU-0.2 y HU-0.3; token alterado, vencido, sin `sub` UUID o de otro secreto → 401; `multi-tenant` sin selector → 400 `TENANT_REQUERIDO`, con slug ajeno → 403; handler sin `@Roles`/`@Publico` → 403; driver dev con `NODE_ENV=production` no arranca; `/v1/auth/dev/sesion` no existe con `AUTH_DRIVER=supabase`.                                                                                                                                                              |
| WI-C | Migración de etapa 1 y RLS: índices únicos parciales, políticas `RESTRICTIVE` por rol, `app.padron_publico`, `DROP VIEW public.padron_publico` (etapa 1 §6). Tests de RLS rol × tabla × operación sobre PGlite. Seed de desarrollo ficticio (D14, §5). T-1.1, T-0.19 (parcial).                                                                                                                                                                                         | `supabase/migrations/20261209120100_etapa1_legajos_roles.sql`, `supabase/seed.sql`, `src/cli/seed.ts`, `src/cli/seed/**`, `test/rls/**`                                                                                       | etapa 1 §5, §6, §9; etapa 0 §6; `docs/roles-y-permisos.md`             | B-0        | Tenant A no ve ni escribe filas de B; `paciente` no ve legajos; `tesoreria` lee legajos y documentos, no credenciales, no escribe legajos; profesional ve solo su legajo, sus documentos y su credencial; segunda credencial vigente → `23505`; presentado repetido → `23505`; `padron_publico` devuelve solo dos columnas; seed idempotente con unos 30 legajos en estados variados, tipos, documentos presentados y faltantes y credenciales.                                |
| WI-D | Módulo profesionales: `GET/POST /v1/profesionales`, `GET/PATCH /v1/profesionales/{profesionalId}`, `GET /v1/profesionales/yo`; filtros `q` y `estadoHabilitacion`, cursor `nombreCompleto,id`, `ProfesionalDetalle` con D9, `LegajoPropio`, validación de `datos` (RN-1.11), auditoría (RN-1.14). T-1.2, T-1.14 (legajo).                                                                                                                                               | `src/modules/profesionales/**`, `test/e2e/profesionales/**`                                                                                                                                                                   | etapa 1 §4 (HU-1.1 a 1.3, 1.14), §5, §7, §8                            | B-0        | HU-1.1, HU-1.2, HU-1.3, HU-1.14 en e2e; matrícula repetida → 409 `MATRICULA_DUPLICADA`; `yo` nunca se interpreta como id; id de otro tenant → 404 uniforme; `datos` con objeto anidado, 51 claves o > 16 kB → 400; tests unitarios del service y de repository sobre PGlite; fila de auditoría sin valores personales.                                                                                                                                                         |
| WI-E | Módulo documentos: tipos de documento (`GET/POST /v1/tipos-documento`, `PATCH /v1/tipos-documento/{tipoDocumentoId}`), documentos (`GET/POST /v1/documentos`, `PATCH /v1/documentos/{documentoId}`) y `GET /v1/documentos/faltantes`. Regla RN-1.4, auditoría. T-1.3 a T-1.5.                                                                                                                                                                                           | `src/modules/documentos/**`, `test/e2e/documentos/**`                                                                                                                                                                         | etapa 1 §4 (HU-1.4 a 1.6), §5, §7, §8                                  | B-0        | HU-1.4 a HU-1.6; código repetido → 409 `CODIGO_DUPLICADO`; presentado repetido → 409 `DOCUMENTO_DUPLICADO`; profesional o tipo de otro tenant → 422 `REFERENCIA_INVALIDA`; tabla de casos obligatorio/faltante/año de RN-1.4 en unitarios; `anio` fuera de rango → 400.                                                                                                                                                                                                        |
| WI-F | Módulo credenciales: emitir (revoca la vigente en la misma transacción, `Idempotency-Key`), consultar, revocar, `GET /v1/profesionales/yo/credencial`, `GET /v1/verificacion/{token}` público con throttler `verificacion`, headers de RN-1.8 y 404 uniforme. Token RN-1.6, URL RN-1.9 con D10. T-1.6, T-1.7, T-1.14 (credencial).                                                                                                                                      | `src/modules/credenciales/**`, `test/e2e/credenciales/**`                                                                                                                                                                     | etapa 1 §4 (HU-1.7 a 1.9, 1.13, 1.15), §5, §7, §8, §9                  | B-0        | HU-1.7, 1.8, 1.9, 1.13, 1.15; token de 43 caracteres base64url; formato inválido no consulta la base; inválido, desconocido y revocado → mismo 404 con cuerpo idéntico; `CredencialDetalle` con claves exactas; sin `urlVerificacionBase` → 422 `CONFIGURACION_INCOMPLETA`; reintento con la misma clave no crea otra credencial; `tesoreria` → 403 en emisión.                                                                                                                |

### Oleada 2 original (reemplazada por §7 bis: WI-G e WI-I quedan en la oleada 2; WI-H y WI-K pasan a la 3)

| ID   | Objetivo                                                                                                                                                                                                                                                                                                                                                       | Archivos/carpetas que posee (propiedad exclusiva)                                                                                                                                                     | Specs a leer                                                    | Depende de | Criterios de aceptación/tests                                                                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WI-G | Importador CLI conciliado: modo simulación (reporte fuera del repo, sin escribir) y modo aplicación con archivo de resoluciones; contradicciones de matrícula, habilitación y documentación; `datos._origen.<campo>`; corre con `runSistema`; auditoría `legajo.importar` con conteos; rechazo de rutas (D11); sin datos personales en logs. T-1.9, T-1.10.    | `src/cli/importar.ts`, `src/cli/importador/**`, `test/importador/**` (CSV ficticios)                                                                                                                  | etapa 1 HU-1.10, HU-1.11, RN-1.12; `docs/migracion-de-datos.md` | Oleada 1   | HU-1.10 y HU-1.11; ruta dentro del repo fuera de `data-local/` → salida ≠ 0; resoluciones incompletas → salida ≠ 0 y conteos sin cambio; salida de consola sin nombres ni matrículas de los fixtures.                                                   |
| WI-H | Swagger en `/docs` y `/docs/openapi.json`, Scalar en `/reference` desde el mismo documento, deshabilitado o con basic auth en producción (RN-0.29); `docs/openapi/v1.yaml` actualizado a lo implementado (etapa 0 §7 y etapa 1 §7, `Problema`, `Pagina`, `x-implementado: false` en lo pendiente, D7, D9); test de contrato (RN-0.30). T-0.16, T-0.17, T-1.11. | `src/docs/**`, `docs/openapi/v1.yaml`, `test/contract/**`                                                                                                                                             | etapa 0 §7, RN-0.29, RN-0.30; etapa 1 §7; ADR 0009              | Oleada 1   | `/docs` y `/reference` responden en desarrollo; producción sin flag → 404 y con flag sin credenciales → 401; test de contrato compara rutas, métodos, operationIds, status y propiedades/required de los schemas de cada operación implementada y pasa. |
| WI-I | Arquitectura: reglas ESLint `no-restricted-imports` por capa (RN-0.2 a RN-0.4) y test de dependencias que recorre `src/modules/**`; prohíbe `set_config(..., false)` y `Scope.REQUEST` en `src/`. T-0.18.                                                                                                                                                      | `eslint.config.mjs`, `test/architecture/**`                                                                                                                                                           | etapa 0 RN-0.1 a RN-0.5, RN-0.9; ADR 0007                       | Oleada 1   | Un import prohibido de ejemplo (fixture en `test/architecture/fixtures/`) hace fallar el test y la regla; el código actual pasa.                                                                                                                        |
| WI-K | Documentación: ADR 0012 (drivers de base y de auth), README (local, con el frontend, puertos, CORS, `NEXT_PUBLIC_API_BASE_URL`), `docs/contrato-api.md`, `docs/arquitectura.md`, `docs/modelo-de-datos.md`, `docs/AGENT.md`, `docs/preguntas-abiertas.md` (esquema de `datos` lo define el Colegio), runbook de cuentas (T-1.8). T-0.25, T-1.8.                | `README.md`, `docs/adr/0012-*.md`, `docs/adr/README.md`, `docs/contrato-api.md`, `docs/arquitectura.md`, `docs/modelo-de-datos.md`, `docs/AGENT.md`, `docs/preguntas-abiertas.md`, `docs/runbooks/**` | este plan; etapa 0 §5, §12; etapa 1 HU-1.12, RN-1.13            | Oleada 1   | Seguir el README desde cero levanta la API con seed y Swagger; sin secretos, montos ni datos personales; `npx prettier --check` pasa.                                                                                                                   |

Del integrador, fuera de toda fila: `package.json`, `package-lock.json`, `.gitignore`, `.env.example`, `jest.config.js`, `tsconfig*.json`, `nest-cli.json`, `.github/**`, `scripts/**`, `test/helpers/**`, `src/database/**`, `src/common/contexto/**`, `src/common/errors/**`, `src/common/decorators/**`, `src/common/pagination/**`, `src/common/comun.module.ts`, `src/modules/auditoria/**`, `docs/plan-fase-1.md`, `docs/CEREBRO.md`, `docs/specs/**`, migración `20261209120000_plataforma_auth_auditoria.sql`.

## 7 bis. Campos del legajo (adenda)

Adenda del responsable: hay que modelar desde ya los datos personales, la matrícula y la formación, porque el padrón oficial cierra los campos al día siguiente. Todo lo que sigue está pensado para cambiar sin migraciones destructivas: columnas opcionales, una sola tabla de formación con `tipo` y la capa de mapeo del importador. Pregunta abierta nueva: **campos definitivos del legajo pendientes del padrón oficial**.

### Decisiones

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D15 | **Datos personales en una tabla 1:1 aparte**, `profesionales_datos_personales` (DNI, fecha de nacimiento, teléfono, email, domicilio). RLS es por fila, no por columna: con tabla aparte, tesorería y los contextos públicos no pueden leer esos datos ni aunque una consulta del servidor se equivoque. Los datos públicos o institucionales quedan en `profesionales`.                                       |
| D16 | `nombre_completo` sigue siendo el nombre canónico y obligatorio (padrón, verificación, orden). Se suman `nombre` y `apellido` opcionales en `profesionales`, sin derivar uno del otro en la base. Si el alta trae los dos y no trae `nombreCompleto`, el service lo arma como `"<nombre> <apellido>"`.                                                                                                         |
| D17 | **Formación en una sola tabla `formaciones`** con `tipo` (`curso`, `titulo`, `certificacion`), `titulo`, `institucion`, `fecha`, `anio`, `horas` (solo `curso`), `detalle` y un `documento_id` opcional. La FK compuesta `(tenant_id, profesional_id, documento_id)` hace que el respaldo sea siempre un documento **del mismo profesional**. No se crea un catálogo de cursos compartido hasta ver el padrón. |
| D18 | `tieneRespaldo` = hay `documento_id` **y** ese documento está `presentado`. La insignia del frontend se apoya en esto y no promete más: un documento presentado no es una verificación con la institución emisora.                                                                                                                                                                                             |
| D19 | El perfil público solo existe para legajos `habilitado`; los demás devuelven el mismo 404 que un id inexistente. Pregunta abierta: mostrar o no a los no habilitados. `lugarAtencion` **no** va al perfil público hasta que el Colegio lo confirme, porque puede ser un domicilio particular.                                                                                                                  |
| D20 | El público lee por funciones `SECURITY DEFINER` que devuelven solo columnas públicas (`app.perfiles_publicos`, `app.perfil_publico`, `app.formaciones_publicas`), igual que el padrón de la etapa 1. Nunca se consulta `profesionales` ni `profesionales_datos_personales` directo sin sesión.                                                                                                                 |
| D21 | `datosPersonales` se incluye en `ProfesionalDetalle` solo para presidencia y secretaría, y en `LegajoPropio` para el propio profesional. Para tesorería la clave **no aparece**. El filtro se hace en el mapper del servidor y RLS lo respalda. Cada respuesta que incluye datos personales escribe `datos_personales.leer` en `auditoria` en la misma transacción, sin valores.                               |
| D22 | El importador escribe con `runSistema`. Las políticas de escritura de las tablas de la etapa 1 y de esta adenda admiten el rol de contexto `sistema` (que nunca sale de membresías, RN-0.9). WI-C lo incluye desde la oleada 1.                                                                                                                                                                                |
| D23 | Sin carga de archivos: `fotoUrl` es una URL https (o `http://localhost` fuera de producción) o null. `CredencialDetalle.fotoUrl` pasa a leer `profesionales.foto_url` (cambio de una línea del integrador al cerrar la oleada 2; PA-1.7).                                                                                                                                                                      |

### Migración `20261209120200_legajo_datos_personales_y_formacion.sql` (base B-1)

```sql
ALTER TABLE public.profesionales
  ADD COLUMN nombre text CHECK (char_length(nombre) BETWEEN 1 AND 100),
  ADD COLUMN apellido text CHECK (char_length(apellido) BETWEEN 1 AND 100),
  ADD COLUMN fecha_alta_matricula date,
  ADD COLUMN foto_url text CHECK (char_length(foto_url) <= 500),
  ADD COLUMN especialidades text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(especialidades) <= 20),
  ADD COLUMN lugar_atencion text CHECK (char_length(lugar_atencion) <= 300);

ALTER TABLE public.documentos
  ADD CONSTRAINT documentos_tenant_profesional_id_key UNIQUE (tenant_id, profesional_id, id);

CREATE TABLE public.profesionales_datos_personales (
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  dni text CHECK (char_length(dni) <= 20),
  fecha_nacimiento date,
  telefono text CHECK (char_length(telefono) <= 30),
  email text CHECK (char_length(email) <= 254),
  domicilio text CHECK (char_length(domicilio) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, profesional_id),
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales (tenant_id, id)
);

CREATE TABLE public.formaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('curso', 'titulo', 'certificacion')),
  titulo text NOT NULL CHECK (char_length(titulo) BETWEEN 2 AND 200),
  institucion text NOT NULL CHECK (char_length(institucion) BETWEEN 2 AND 200),
  fecha date,
  anio smallint CHECK (anio BETWEEN 1950 AND 2100),
  horas integer CHECK (horas BETWEEN 1 AND 10000),
  detalle text CHECK (char_length(detalle) <= 1000),
  documento_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  CHECK (tipo = 'curso' OR horas IS NULL),
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id, documento_id)
    REFERENCES public.documentos (tenant_id, profesional_id, id)
);
```

Más: índices `(tenant_id, profesional_id)` en `formaciones` y `(tenant_id, profesional_id, documento_id)`; triggers `app.set_updated_at`; `ENABLE` y `FORCE ROW LEVEL SECURITY`; política de aislamiento por tenant en las dos tablas; políticas `RESTRICTIVE`:

- `profesionales_datos_personales`: SELECT para presidencia, secretaría, `sistema` y el profesional con `profesional_id = app.current_profesional_id()`; INSERT/UPDATE para presidencia, secretaría y `sistema`. Sin DELETE.
- `formaciones`: SELECT para presidencia, secretaría, tesorería, `sistema` y el propio profesional; INSERT/UPDATE/DELETE para presidencia, secretaría y `sistema`.
- `GRANT SELECT, INSERT, UPDATE` sobre `profesionales_datos_personales` y `GRANT SELECT, INSERT, UPDATE, DELETE` sobre `formaciones` a `app_user`; nada a `anon` ni `authenticated`.
- Funciones `SECURITY DEFINER`, `search_path = ''`, solo `EXECUTE` a `app_user`:
  - `app.perfiles_publicos(p_tenant_id uuid, p_q text, p_limite int, p_despues_nombre text, p_despues_id uuid)` → `id, nombre_completo, matricula, estado_habilitacion, foto_url, especialidades`, solo `habilitado`, `q` como prefijo sin distinguir mayúsculas de nombre o matrícula, orden `nombre_completo, id`, `p_limite` acotado a 1–101.
  - `app.perfil_publico(p_tenant_id uuid, p_profesional_id uuid)`: mismas columnas, solo `habilitado`.
  - `app.formaciones_publicas(p_tenant_id uuid, p_profesional_id uuid)` → `tipo, titulo, institucion, fecha, anio, horas, detalle, tiene_respaldo`, solo si el profesional está `habilitado`, orden `coalesce(fecha, make_date(anio, 1, 1)) desc nulls last`.

### Contrato (se publica en `docs/openapi/v1.yaml` antes de implementarlo)

- `ProfesionalDetalle` suma `nombre`, `apellido`, `fechaAltaMatricula`, `fotoUrl`, `especialidades`, `lugarAtencion`, `formacion: Formacion[]` y `datosPersonales?: DatosPersonales` (D21).
- `ProfesionalAlta` y `ProfesionalCambios` suman esos campos y `datosPersonales?: DatosPersonalesCambios`.
- `LegajoPropio` suma los campos públicos, `lugarAtencion`, `formacion` y `datosPersonales`.
- `DatosPersonales`: `dni`, `fechaNacimiento`, `telefono`, `email`, `domicilio`, todos string o null. El DNI se valida contra `^\d{1,2}\.?\d{3}\.?\d{3}$`.
- `Formacion`: `id`, `tipo`, `titulo`, `institucion`, `fecha`, `anio`, `horas`, `detalle`, `documentoId`, `tieneRespaldo`.
- Rutas autenticadas:

  | Método | Ruta                                                        | Roles                   | Respuesta       |
  | ------ | ----------------------------------------------------------- | ----------------------- | --------------- |
  | POST   | `/v1/profesionales/{profesionalId}/formacion`               | presidencia, secretaria | 201 `Formacion` |
  | PATCH  | `/v1/profesionales/{profesionalId}/formacion/{formacionId}` | presidencia, secretaria | 200 `Formacion` |
  | DELETE | `/v1/profesionales/{profesionalId}/formacion/{formacionId}` | presidencia, secretaria | 204             |

  Errores: 400, 403, 404 uniforme y 422 `REFERENCIA_INVALIDA` si el documento no es de ese profesional.

- Rutas públicas, desde el servidor de Next, `@Publico`, throttler `publico`, `Cache-Control: public, max-age=60`:
  - `GET /v1/publico/{tenantSlug}/profesionales?q&limite&cursor` → `Pagina<PerfilPublicoResumen>` con `id, nombreCompleto, matricula, estadoHabilitacion, fotoUrl, especialidades`.
  - `GET /v1/publico/{tenantSlug}/profesionales/{profesionalId}` → `PerfilPublico` = resumen + `formacion: FormacionPublica[]` (sin `id` ni `documentoId`, con `tieneRespaldo`).
  - Slug desconocido o legajo no habilitado: 404 uniforme.
- La verificación del QR no cambia: cuatro campos (RN-1.7).
- Auditoría: `datos_personales.leer`, `datos_personales.editar` (detalle `{ campos: [...] }`), `formacion.crear`, `formacion.editar` y `formacion.eliminar`.

### Work items de la adenda

Base secuencial **B-1** (integrador, entre la oleada 1 y la 2): la migración de arriba; los tipos de las filas nuevas en `src/database/`; el registro de los módulos nuevos en `src/app.module.ts`. El contrato de la adenda en `docs/openapi/v1.yaml` se publica ya, para que el frontend lo lea antes de armar las vistas.

**Oleada 2, reorganizada (6 en paralelo):**

| ID   | Objetivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Archivos/carpetas que posee (propiedad exclusiva)                               | Specs a leer                                | Depende de | Criterios de aceptación/tests                                                                                                                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WI-L | RLS de la adenda y seed ampliado: matriz rol × tabla × operación para `profesionales_datos_personales` y `formaciones`; las funciones DEFINER nunca devuelven DNI, nacimiento ni contacto; seed con datos personales ficticios (DNI `00.000.001`…, `+540000000000`, `@ejemplo.invalid`, «Calle Ejemplo 123») y formación variada (institución «Instituto Ejemplo», con y sin respaldo).                                                                                  | `test/rls/adenda/**`, `src/cli/seed.ts`, `src/cli/seed/**`, `supabase/seed.sql` | este §7 bis; etapa 1 §6                     | B-1        | Tesorería (hasta cerrar PA-1.11), paciente y público no leen `profesionales_datos_personales`; el profesional lee solo la suya; respaldo de otro profesional → `23503`; `horas` en un `titulo` → `23514`; el seed sigue idempotente.                                                                  |
| WI-M | Profesionales ampliado: campos nuevos en alta, edición y detalle; `datosPersonales` con mapper por rol (D21) y auditoría de lectura y edición; `LegajoPropio` ampliado; `formacion` embebida en detalle y legajo propio (lectura por su propio repository).                                                                                                                                                                                                              | `src/modules/profesionales/**`, `test/e2e/profesionales/**`                     | este §7 bis; etapa 1 HU-1.1 a 1.3 y 1.14    | B-1        | Test por cada rol: el JSON de tesorería no contiene `datosPersonales` ni las claves `dni`, `fechaNacimiento`, `telefono`, `email`, `domicilio` en ningún nivel; presidencia y secretaría sí; cada lectura con datos personales deja una fila `datos_personales.leer` sin valores; DNI inválido → 400. |
| WI-N | Módulo formación: POST, PATCH y DELETE de la tabla de arriba, con validación (horas solo en curso, `anio` 1950 al año actual más 1, una de `fecha` o `anio` opcional) y respaldo del mismo profesional.                                                                                                                                                                                                                                                                  | `src/modules/formacion/**`, `test/e2e/formacion/**`                             | este §7 bis                                 | B-1        | Alta, edición y baja con auditoría; tesorería → 403; documento de otro profesional o tenant → 422 `REFERENCIA_INVALIDA`; formación de otro tenant → 404; `tieneRespaldo` solo con documento presentado.                                                                                               |
| WI-P | Perfil público: listado y detalle bajo `/v1/publico/{tenantSlug}/profesionales`, `PerfilPublicoDto` con mapeo explícito de lista blanca, cursor, throttler `publico`, `Cache-Control`.                                                                                                                                                                                                                                                                                   | `src/modules/perfil-publico/**`, `test/e2e/perfil-publico/**`                   | este §7 bis; etapa 0 RN-0.37                | B-1        | Para cada rol y sin sesión, el JSON no contiene `dni`, `fechaNacimiento`, `telefono`, `email`, `domicilio`, `lugarAtencion`, `datos` ni `userId`; no habilitado y slug desconocido → mismo 404; `q` y paginación funcionan; formación ordenada y con `tieneRespaldo`.                                 |
| WI-G | Importador (sin cambios de objetivo) **más capa de mapeo**: `src/cli/importador/mapeo/` con un mapeo declarativo «encabezado de columna → campo del modelo» (incluye `nombre`, `apellido`, `datosPersonales.*`, `fechaAltaMatricula`, `especialidades` separadas por `;`), cargado desde un JSON indicado por `--mapeo`, con un ejemplo ficticio. Lo que no está mapeado va a `datos`. Formación: el tipo de fila queda listo, sin mapeo definitivo, con `TODO(padron)`. | `src/cli/importar.ts`, `src/cli/importador/**`, `test/importador/**`            | etapa 1 HU-1.10, 1.11, RN-1.12; este §7 bis | B-1        | Lo de la oleada 2 original, más: cambiar un encabezado solo requiere editar el JSON de mapeo; columna no mapeada → `datos`; un mapeo que apunta a un campo inexistente se rechaza antes de leer el CSV.                                                                                               |
| WI-I | Arquitectura (sin cambios).                                                                                                                                                                                                                                                                                                                                                                                                                                              | `eslint.config.mjs`, `test/architecture/**`                                     | como arriba                                 | Oleada 1   | Como arriba; incluye los módulos nuevos.                                                                                                                                                                                                                                                              |

**Oleada 3 (2 en paralelo):** WI-H (Swagger, Scalar, YAML y test de contrato, incluida la adenda) y WI-K (documentación, ahora también `docs/modelo-de-datos.md` con las tablas de la adenda y la pregunta abierta del padrón). Sus filas de §7 quedan iguales y pasan de la oleada 2 a la 3.

## 8. Integración

Prioridad de integración de la oleada 1 (el frontend la necesita para leer datos reales cuanto antes): **WI-B → WI-C → WI-D**, después WI-A, WI-E y WI-F. Las seis corren en paralelo; solo cambia el orden en que se revisan, commitean y pushean.

Contrato acordado con el frontend, que no cambia sin avisar: `POST /v1/auth/dev/sesion` con `{ usuario }` (clave de §5) → `200 { accessToken, expiraEn }`; header `Authorization: Bearer <accessToken>`; `X-Tenant-Slug: colegio-podologos-jujuy`; API en el puerto 3001 con CORS para `http://localhost:3000`; `ProfesionalDetalle` con `userId` y `credencial` (D9).

Por cada work item terminado: leer el diff completo, revisar que no toque archivos ajenos, correr `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`, revisar `git diff --cached` y `git status`, commit convencional del item y `git push`. Al final: CI equivalente en local, `docs/CEREBRO.md`, PR en borrador.

## 9. Fuera de alcance

Etapas 2 a 6, carga de archivos, alta de cuentas por la API (RN-1.13), Supabase Auth por JWKS, promoción gobernada a `main`/producción y recursos cloud productivos, almacenamiento compartido del throttler y worker. El driver Neon y la branch cloud `dev` ya existen para desarrollo sin datos reales.
