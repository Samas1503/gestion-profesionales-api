# Anexo de etapa 0 — Usuarios, roles y permisos

Fecha: 2026-12-09. Complementa la [spec de etapa 0](etapa-0-fundacion-arquitectura.md) y no la reemplaza. La matriz completa de permisos está en [docs/roles-y-permisos.md](../roles-y-permisos.md); la decisión de modelo, en el [ADR 0015](../adr/0015-usuarios-roles-permisos.md).

**2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.**

**2026-12-10 — Nota de arquitectura.** ADR 0020 confirmó que catálogos y asignaciones de roles quedan en `public` como control plane, y ya está implementado. En la implementación: el estado de validación vigente vive en `public.usuario_institucion` (lo mínimo para resolver acceso) y el historial en `validaciones_registro_usuario` del schema tenant; `profesional_id` se resuelve en una consulta separada dentro del schema tenant (no en `membresias_de_usuario`); y la auditoría operativa va a `<schema>.auditoria`, no a `public.auditoria`. Las referencias de este anexo a tablas de negocio en `public` se interpretan corregidas por esa separación.

## Actualización 2026-12-14 — Usuario automático por matriculado con cuenta de Google

Fuente: [reunión con el Colegio del 2026-12-13](../referencias/reunion-2026-12-13.md). Decisión registrada en [ADR 0023](../adr/0023-cuenta-de-google-por-matriculado.md). Esta sección amplía RT-0.1 y el circuito de usuarios para los legajos; no reemplaza el resto del anexo ni habilita implementación por sí sola.

### Alcance de la decisión

- Cuando el circuito vigente de la etapa 1 aprueba el alta de un matriculado —o valida su legajo, según la operación que esa etapa defina como aprobación— el sistema genera automáticamente la cuenta profesional vinculada al legajo. El matriculado no completa un registro manual y el personal no crea una contraseña.
- El ingreso es con cuenta de Google mediante OAuth/OIDC. En la arquitectura vigente, Google es un proveedor federado del proveedor externo de identidad: Supabase Auth sigue siendo el emisor de la sesión que consume la API ([ADR 0003](../adr/0003-supabase-auth-y-jwt.md)), detrás del `AuthDriver` ([ADR 0012](../adr/0012-drivers-de-base-y-de-autenticacion.md)). La API no maneja contraseñas propias ni credenciales de Google.
- La automatización alcanza solo al usuario del matriculado. El alta de usuarios del personal administrativo sigue como estaba: designación y validación institucional según las reglas de este anexo, sin generación automática por legajo.
- No se agregan permisos ni cambia la tabla de roles. El usuario generado recibe el rol de tenant `profesional`; sus accesos siguen saliendo de la matriz `recurso.accion` ya catalogada.

### Disparador y cuenta automática

1. El disparador es la primera transición del legajo al estado de aprobación/validación que la etapa 1 fije como habilitante para usar el sistema. Si esa etapa cambia el circuito, el punto exacto se implementa allí, pero la invariante de esta sección no cambia: la generación ocurre una sola vez por legajo y como consecuencia de la decisión institucional, nunca por autoregistro.
2. En esa misma transacción de negocio el sistema deja una **precarga de cuenta automática** asociada al tenant, al legajo y al email de ingreso declarado en el legajo. Es una proyección lógica de la cuenta: todavía no permite entrar porque el identificador estable del proveedor externo (`sub`) solo se conoce cuando la persona completa el primer ingreso con Google.
3. Como `public.usuarios.id` tiene que coincidir con el `sub` del proveedor externo (RN-0.R1), la fila de `public.usuarios` se materializa en el primer ingreso válido. Hasta ese momento no hay sesión, membresía usable ni acceso de negocio. Esta materialización diferida no es un registro manual: la persona no elige tenant, rol ni legajo.
4. La precarga queda pendiente hasta el primer ingreso, queda vinculada al completarse o queda bloqueada si hay conflicto de identidad. Una precarga bloqueada no se reutiliza ni se corrige por el propio usuario: la revisa el personal autorizado, porque el dato de contacto forma parte del legajo.
5. Si el email del legajo falta, no es válido o no corresponde a una cuenta de Google verificada, la precarga no puede completarse. La corrección del email se hace por el circuito autorizado de edición del legajo y queda auditada.

### Vinculación de la cuenta de Google

La vinculación se hace en el **primer ingreso** con la cuenta de Google cuyo email verificado coincida con el email declarado en el legajo. Un aviso por email puede enviarse como notificación o invitación operativa, pero no aporta una prueba adicional ni reemplaza esta regla.

1. La persona elige «Ingresar con Google» en el frontend. El flujo OAuth/OIDC lo ejecuta el proveedor externo de identidad; la API sigue validando el JWT emitido por ese proveedor con las reglas ya definidas.
2. En el primer ingreso, el backend toma del token/identidad externa el `sub`, el email y la señal de email verificado. Exige que la identidad provenga de Google y que el email esté verificado. No acepta un email enviado por el cliente ni un `user_id` elegido por el cliente.
3. La comparación usa el email normalizado con una regla técnica única: recorte de espacios y minúsculas. No se aplican normalizaciones propias de un proveedor puntual —por ejemplo quitar puntos o alias— porque dependerían del dominio de correo y no son parte del dato declarado.
4. Tiene que existir exactamente una precarga pendiente del tenant con ese email. Si hay cero, más de una, o la precarga apunta a un legajo ya vinculado a otro usuario, no se vincula nada y el caso queda bloqueado para revisión. La respuesta no revela datos del legajo.
5. Con una sola coincidencia, el backend completa en una sola transacción:
   - crea o reutiliza `public.usuarios` con `id = sub` del proveedor externo;
   - crea o reconcilia la pertenencia usuario-institución como validada, porque la validación institucional ya ocurrió al aprobar el legajo;
   - asigna el rol `profesional` en ese tenant, evitando duplicados si la persona ya tenía una membresía pendiente o validada;
   - vincula `profesionales.user_id` del legajo con ese usuario;
   - marca la precarga como vinculada;
   - registra auditoría en la misma transacción.
6. Si la persona ya se había registrado manualmente y quedó pendiente con la misma cuenta externa, el proceso automático reconcilia ese registro en vez de crear otro: la validación hereda la aprobación del legajo y la trazabilidad conserva tanto la validación anterior como la vinculación automática.
7. Si el usuario externo ya está vinculado a otro legajo del mismo tenant, si el email aparece en varios legajos candidatos o si la cuenta externa no coincide con la precarga, la operación falla cerrada. El desbloqueo es una revisión institucional auditada, no una edición libre del vínculo.
8. La materialización es una operación de escritura del primer ingreso. No debe implementarse como efecto colateral de un `GET`; la ruta o hook exacto se documenta en OpenAPI cuando se implemente.

Secuencia lógica:

```mermaid
sequenceDiagram
  participant M as Matriculado
  participant F as Frontend
  participant P as Google/Supabase Auth
  participant API as API
  participant DB as Postgres

  Note over API,DB: La etapa 1 aprueba el legajo:<br/>precarga automática pendiente
  M->>F: Ingresar con Google
  F->>P: OAuth/OIDC
  P-->>F: sesión del proveedor externo
  F->>API: primer ingreso con Bearer
  API->>DB: busca precarga por email verificado normalizado
  alt exactamente una precarga pendiente
    API->>DB: usuario + pertenencia validada + rol profesional + vínculo legajo + auditoría
    DB-->>API: confirmada en una transacción
    API-->>M: sesión con rol profesional
  else sin coincidencia, ambigua o en conflicto
    API->>DB: marca/bloqueo auditado según corresponda
    API-->>M: no se habilita acceso de negocio
  end
```

### Invariantes posteriores a la vinculación

- Después de vinculada, la identidad estable es el `sub` externo y el vínculo `profesionales.user_id`; el email del legajo fue solo la prueba inicial. Cambiar el email del legajo no cambia automáticamente la cuenta vinculada ni habilita otra cuenta.
- Un mismo usuario externo puede tener membresías en varios tenants, como ya permite el modelo. Lo que no puede tener es dos legajos del mismo tenant vinculados a la vez.
- La aprobación del legajo sustituye la validación manual de registro **solo** para esta cuenta automática de profesional. El registro manual de otras personas y la validación por secretaría o `administrador_institucion` siguen iguales.
- Suspender la membresía, retirar el rol o deshabilitar el legajo siguiendo los circuitos existentes no elimina la precarga histórica ni el rastro de auditoría. Una rehabilitación no crea una segunda cuenta si el vínculo anterior sigue vigente.
- La cuenta automática no recibe permisos extra ni acceso al legajo completo por fuera de la matriz. En particular, los datos personales y documentales se filtran por las mismas reglas de rol y alcance Propio.

### Auditoría y preguntas abiertas

La generación y la vinculación se auditan en la misma transacción que el cambio que las produce. Las acciones previstas son `usuario.generar_automatico` al aprobarse el legajo y `usuario.vincular_google` al completarse el primer ingreso; el detalle se limita a identificadores técnicos, resultado y motivo de bloqueo. Nunca registra tokens, códigos OAuth, contraseñas ni datos clínicos. Si se registra email, se aplica la misma minimización que al resto de la auditoría y no se copia en logs.

- **PA-0.16** Matriculados sin cuenta de Google: definir si tendrán una vía alternativa de ingreso o si el Colegio decide que la cuenta de Google es requisito para usar el sistema. Hasta resolverla, no se implementa una vía alternativa ni se inventan excepciones manuales.

## 1. Objetivo

Fundación completa de usuarios y roles: identidad sin contraseñas propias, membresía validada por la institución, roles por tenant y uno de plataforma, permisos `recurso.accion` cargados como datos y aplicados en tres capas (guard, RLS, filtrado de campos), con garantía de no escalamiento y todo auditado. Las etapas 1–6 **solo reciben filas de permisos y relaciones** en el seed de `rol_permiso`; este anexo no habilita su funcionalidad.

## 2. Requisito transversal ampliado

**RT-0.1 (ampliado).** Solo personas autorizadas acceden. Ampliado: la autorización se define por permisos `recurso.accion` asignados a roles y cargados como datos (`rol_permiso`); se aplica en tres capas (decorador por endpoint, RLS por tenant y alcance Propio, filtrado de campos en el mapper); toda cuenta de usuario requiere validación de la institución para operar; nadie se asigna roles a sí mismo ni asigna roles fuera de su conjunto asignable.

## 3. Reglas de negocio

- **RN-0.R1** La tabla `usuarios` guarda identidad solamente: `id` es el `sub` (UUID) del proveedor externo (Supabase Auth o el driver `dev`), `proveedor` y `estado`. Nunca contraseñas ni hashes propios. Borrado lógico.
- **RN-0.R2** `membresias` es la membresía usuario × tenant (`usuario_institucion`). Una fila por usuario y tenant, con `estado_validacion` (`pendiente`, `validada`, `rechazada`, `suspendida`), `validada_por` y `validada_en`. Un usuario puede tener membresías en varios tenants. Solo una membresía `validada` habilita endpoints de negocio; `pendiente` permite solo `/v1/auth/me` (que informa el estado); `rechazada` y `suspendida` no habilitan nada.
- **RN-0.R3** Los roles viven en `usuario_rol (tenant_id, membresia_id, rol_codigo)`. `membresias.rol` queda deprecada (solo la lee la migración de transición) y se retira en una migración posterior. Los códigos válidos de tenant son `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente`.
- **RN-0.R4** `administrador_plataforma` no es rol de tenant: vive en `roles_plataforma` (sin `tenant_id`) y se consulta con `app.es_administrador_plataforma()` SECURITY DEFINER en el schema `app` (`search_path = ''`, `REVOKE` de PUBLIC/anon/authenticated, `GRANT EXECUTE` solo a `app_user`), como planifica la etapa 6.
- **RN-0.R5** Los permisos son datos: catálogo `permisos` con código `^[a-z_]+\.[a-z_]+$` (el formato de `auditoria.accion`) y `rol_permiso (rol_codigo, permiso_codigo, alcance)` con alcance `total` o `propio`. La ausencia de fila es denegación. Las celdas «A definir» de la matriz **no se cargan**: denegadas por defecto.
- **RN-0.R6** Vínculos de propiedad: `profesionales.user_id` vincula el legajo propio (un usuario sin esa fila y con rol profesional recibe `403 PROFESIONAL_NO_VINCULADO` en los endpoints Propio); `pacientes.user_id` vincula al paciente dentro del tenant (columna nullable, no tabla aparte, porque la reserva pública crea pacientes sin cuenta y dentro de un tenant una persona es a lo sumo un paciente).
- **RN-0.R7** `validaciones_registro_usuario` es append-only: cada decisión de validación o rechazo es una fila nueva con quién decidió, con qué rol, cuándo y el motivo. Nunca se actualiza ni se borra.
- **RN-0.R8** Toda tabla de este anexo lleva `eliminado_en`, `eliminado_por` y `motivo_eliminacion` (convención del ADR 0014) salvo `validaciones_registro_usuario` y las de auditoría, que son append-only. Toda operación queda en `public.auditoria` (o `auditoria_plataforma` si es de plataforma) en la misma transacción.
- **RN-0.R9** No escalamiento. Nadie se asigna ni se retira roles a sí mismo. Conjuntos asignables: `administrador_plataforma` → `administrador_institucion`; `administrador_institucion` → `presidencia`, `secretaria`, `tesoreria`, `profesional`, `paciente` y designaciones de personal; `secretaria` → `profesional` y `paciente`. Fuera del conjunto: `403 ROL_NO_ASIGNABLE`. El retiro de un rol surte efecto inmediato (no se cachean membresías, RN-0.8 de la spec principal).
- **RN-0.R10** La designación de personal administrativo es la asignación de un rol de personal (`secretaria`, `tesoreria`, u otro rol administrativo del tenant) hecha por `administrador_institucion`, registrada en `designaciones_personal` y auditada con quién, a quién (identificador, sin datos personales), qué rol y cuándo. No requiere solicitud de alta ni aprobación de plataforma (spec etapa 6, sección 2.8). Las cuentas de personal no cuentan como socios activos.
- **RN-0.R11** Tres capas, todas obligatorias: (1) `@RequierePermiso('recurso.accion')` en cada handler — una ruta sin decorador ni `@Publico()` falla el test de arquitectura; (2) RLS por tenant y alcance Propio con `app.tiene_permiso` / `app.usuario_actual`; (3) filtrado de campos en el mapper: DNI y datos personales solo para roles autorizados, ningún dato clínico para roles administrativos.
- **RN-0.R12** El registro de usuario es público y acotado: rate limit del grupo `auth` (RN-0.22). El alta no valida nada por sí sola: la membresía nace `pendiente` y el usuario no accede a negocio hasta la validación. Excepción acotada de la actualización 2026-12-14: la cuenta automática de un matriculado nace validada porque la validación institucional fue la aprobación del legajo; ver la sección fechada al inicio de este anexo.

## 4. Modelo de datos (SQL de referencia)

Referencia para la migración; no es el SQL final.

```sql
-- Identidad externa, sin contraseñas
create table usuarios (
  id uuid primary key,              -- = sub del proveedor externo
  proveedor text not null,          -- 'supabase' | 'dev'
  estado text not null default 'activo' check (estado in ('activo', 'inactivo')),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text
);

-- membresias existente, extendida como usuario_institucion
alter table membresias
  add column estado_validacion text not null default 'pendiente'
    check (estado_validacion in ('pendiente', 'validada', 'rechazada', 'suspendida')),
  add column validada_por uuid,
  add column validada_en timestamptz;
-- membresias.rol queda deprecada; la única pasa a (tenant_id, user_id)
-- parcial WHERE eliminado_en IS NULL, retirando UNIQUE(tenant_id, user_id, rol)

create table roles (
  codigo text primary key,
  nombre text not null,
  ambito text not null check (ambito in ('tenant', 'plataforma'))
);

create table permisos (
  codigo text primary key check (codigo ~ '^[a-z_]+\.[a-z_]+$'),
  descripcion text not null
);

create table rol_permiso (
  rol_codigo text not null references roles(codigo),
  permiso_codigo text not null references permisos(codigo),
  alcance text not null check (alcance in ('total', 'propio')),
  primary key (rol_codigo, permiso_codigo)
);

create table usuario_rol (
  tenant_id uuid not null references tenants(id),
  membresia_id uuid not null,
  rol_codigo text not null references roles(codigo),
  asignado_por uuid,
  asignado_en timestamptz not null default now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  primary key (tenant_id, membresia_id, rol_codigo),
  foreign key (tenant_id, membresia_id) references membresias(tenant_id, id)
);

-- roles_plataforma según spec etapa 6 (sin tenant_id)
create table roles_plataforma (
  user_id uuid not null,
  rol text not null check (rol = 'administrador_plataforma'),
  asignado_por uuid,
  asignado_en timestamptz not null default now(),
  revocado_en timestamptz
);

-- vínculos de propiedad
alter table profesionales add column user_id uuid;  -- única parcial por tenant
alter table pacientes add column user_id uuid;      -- única parcial por tenant, nullable

create table designaciones_personal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id),
  membresia_id uuid not null,
  rol_codigo text not null references roles(codigo),
  designado_por uuid not null,
  designado_en timestamptz not null default now(),
  revocado_en timestamptz,
  revocado_por uuid,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  foreign key (tenant_id, membresia_id) references membresias(tenant_id, id)
);

-- append-only: sin UPDATE ni DELETE para app_user
create table validaciones_registro_usuario (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id),
  membresia_id uuid not null,
  decision text not null check (decision in ('validada', 'rechazada')),
  validado_por_user_id uuid not null,
  validado_por_rol text not null check (validado_por_rol in ('administrador_institucion', 'secretaria')),
  motivo text,
  creado_en timestamptz not null default now(),
  foreign key (tenant_id, membresia_id) references membresias(tenant_id, id)
);
```

Funciones del schema `app` (SECURITY DEFINER, `search_path = ''`, solo `app_user`): `app.usuario_actual()` (el `sub` del contexto), `app.tiene_permiso(permiso text)` (verdadero si algún rol vigente del usuario en el tenant actual tiene el permiso, o si `app.es_administrador_plataforma()` aplica para permisos de plataforma), `app.es_administrador_plataforma()` (ya planificada en etapa 6).

## 5. Diagrama ER

```mermaid
erDiagram
  TENANTS ||--o{ MEMBRESIAS : "tiene"
  USUARIOS ||--o{ MEMBRESIAS : "pertenece"
  MEMBRESIAS ||--o{ USUARIO_ROL : "tiene roles"
  ROLES ||--o{ USUARIO_ROL : "se asigna en"
  ROLES ||--o{ ROL_PERMISO : "concede"
  PERMISOS ||--o{ ROL_PERMISO : "se concede en"
  USUARIOS ||--o{ ROLES_PLATAFORMA : "rol de plataforma"
  USUARIOS ||--o| PROFESIONALES : "legajo propio (user_id)"
  USUARIOS ||--o| PACIENTES : "paciente propio (user_id)"
  MEMBRESIAS ||--o{ VALIDACIONES_REGISTRO_USUARIO : "historial append-only"
  MEMBRESIAS ||--o{ DESIGNACIONES_PERSONAL : "designación de personal"

  USUARIOS {
    uuid id PK "sub del proveedor externo"
    text proveedor "supabase | dev"
    text estado "activo | inactivo"
  }
  MEMBRESIAS {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    text rol "DEPRECADA, se retira en migración posterior"
    text estado_validacion "pendiente | validada | rechazada | suspendida"
    uuid validada_por
    timestamptz validada_en
  }
  USUARIO_ROL {
    uuid tenant_id PK,FK
    uuid membresia_id PK,FK
    text rol_codigo PK,FK
    uuid asignado_por
  }
  ROLES {
    text codigo PK
    text ambito "tenant | plataforma"
  }
  PERMISOS {
    text codigo PK "recurso.accion"
  }
  ROL_PERMISO {
    text rol_codigo PK,FK
    text permiso_codigo PK,FK
    text alcance "total | propio"
  }
```

## 6. Diagramas de secuencia

### GET /v1/auth/me

```mermaid
sequenceDiagram
  participant C as Cliente
  participant G as Guard JWT
  participant S as Servicio auth
  participant DB as Postgres (app_user)

  C->>G: GET /v1/auth/me (Bearer, X-Tenant-Slug opcional)
  G->>G: valida JWT (JWKS, RN-0.7)
  G->>DB: membresias_de_usuario(sub)
  DB-->>G: membresías + roles + profesional_id
  Note over G: slug sin membresía → 403 SIN_PERMISO<br/>varios tenants sin header → 400 TENANT_REQUERIDO
  G->>S: contexto (tenant, usuario, roles)
  S->>DB: permisos efectivos (usuario_rol ⨝ rol_permiso)
  DB-->>S: permisos con alcance
  S-->>C: 200 { usuario, tenant, membresia(estado), roles, permisos }
```

### Validación de registro

```mermaid
sequenceDiagram
  participant U as Usuario nuevo
  participant API as API
  participant S as Secretaría o adm. institución
  participant DB as Postgres (app_user)

  U->>API: POST /v1/usuarios/registro
  API->>DB: usuarios + membresia pendiente (misma transacción)
  API-->>U: 201 (estado pendiente, sin acceso a negocio)
  S->>API: POST /v1/usuarios/{id}/validacion { decision, motivo }
  API->>API: @RequierePermiso('usuario.validar')
  API->>DB: actualiza membresia + inserta validaciones_registro_usuario + auditoria (una transacción)
  DB-->>API: ok
  API-->>S: 200 { estado_validacion }
  Note over U,DB: la validación habilita negocio en el próximo request:<br/>no se cachean membresías
```

## 7. Endpoints

Todos bajo versión `'1'`, errores en RFC 9457 problem+json (RN-0.18). Salvo el registro, todos exigen Bearer y membresía `validada` en el tenant.

### POST /v1/usuarios/registro — `@Publico()`

Por qué acción y no colección: es un comando público acotado (rate limit `auth`) con efectos distintos de la gestión interna de usuarios; separarlo deja claro en el guard y en la auditoría que es la única escritura sin sesión.

Body: `{ proveedor: 'supabase' | 'dev', datos_minimos }` — los datos personales mínimos se definen en implementación; nunca documento ni datos clínicos.
Respuesta 201: `{ id, estado_validacion: 'pendiente' }`.
Errores: `400 VALIDACION` (body inválido), `409 USUARIO_YA_REGISTRADO`, `429` por rate limit.

Justificación del flujo completo: el usuario ya existe en el proveedor externo (se registró en Auth por el frontend); este endpoint crea la fila local `usuarios` y la membresía `pendiente` en el tenant resuelto por slug.

### POST /v1/usuarios/{id}/validacion — `@RequierePermiso('usuario.validar')`

Roles: `secretaria`, `administrador_institucion` (nadie más valida, spec etapa 6).
Body: `{ decision: 'validada' | 'rechazada', motivo? }`.
Respuesta 200: `{ id, estado_validacion }`.
Errores: `401 NO_AUTENTICADO`, `403 SIN_PERMISO`, `404` uniforme (no revela si el usuario existe en otro tenant), `409 VALIDACION_YA_RESUELTA` si la membresía no está pendiente, `422 REFERENCIA_INVALIDA`.

### POST /v1/usuarios/{id}/roles — `@RequierePermiso('rol.asignar')`

Body: `{ rol: '<codigo>' }`. Respuesta 201. Errores: `403 SIN_PERMISO`, `403 ROL_NO_ASIGNABLE` (fuera del conjunto asignable o sobre uno mismo), `404`, `409 ROL_YA_ASIGNADO`.

### DELETE /v1/usuarios/{id}/roles/{rol} — `@RequierePermiso('rol.retirar')`

Respuesta 204. Mismos errores; retirar es borrado lógico (RN-0.R8) con efecto inmediato.

### GET /v1/auth/me — `@RequierePermiso('sesion.leer')`

Respuesta 200: `{ usuario: { id }, tenant: { id, slug, nombre }, membresia: { estado_validacion }, roles: [...], permisos: [{ codigo, alcance }], profesional_id?, paciente_id? }`. Con membresía `pendiente` responde con roles y permisos vacíos y el estado, para que el frontend muestre «cuenta en validación». Es la única fuente de sesión del frontend (ADR 0005 del frontend).

### GET /v1/usuarios — `@RequierePermiso('usuario.leer')`

Lista de usuarios del tenant con estado de validación y roles, paginada. Sin DNI ni datos personales salvo para los roles autorizados por el filtrado de campos.

### POST /v1/designaciones — `@RequierePermiso('designacion.crear')`

Body: `{ usuario_id, rol }` (rol de personal administrativo del tenant). Solo `administrador_institucion`. Respuesta 201. Errores: `403 ROL_NO_ASIGNABLE` si el rol no es de personal, `404`, `409`.

### DELETE /v1/designaciones/{id} — `@RequierePermiso('designacion.retirar')`

Respuesta 204. Registra `revocado_en` / `revocado_por` y audita.

## 8. Las tres capas

1. **Guard/decorador.** `@RequierePermiso('recurso.accion')` por endpoint, deny by default. El guard resuelve JWT → membresía validada → permisos efectivos del tenant; una ruta sin decorador ni `@Publico()` falla el test de arquitectura (igual que hoy RN-0.6 con `@Roles`, que este decorador reemplaza). Las denegaciones 401/403 se auditan (anexo de auditoría).
2. **RLS.** Políticas por tenant (`tenant_id = app.current_tenant_id()`) más alcance Propio: `app.tiene_permiso('recurso.accion')` evalúa el permiso y, cuando el alcance seedeado es `propio`, la política exige además el vínculo (`profesionales.user_id = app.usuario_actual()` o `pacientes.user_id`). Un bug de la API que olvide el filtro igual no cruza tenant ni ajeno.
3. **Filtrado de campos en el mapper.** DNI y datos personales solo salen para roles autorizados por el permiso del endpoint; **ningún dato clínico** (historia, ficha, notas) llega a presidencia, secretaria, tesoreria ni administrador_institucion en ningún endpoint; las respuestas públicas no incluyen DNI ni contacto.

## 9. No escalamiento

Tabla de asignación (RN-0.R9) verificada en el servicio **y** en tests:

| Quién asigna                | Puede asignar/retirar                                                               |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `administrador_plataforma`  | `administrador_institucion`                                                         |
| `administrador_institucion` | `presidencia`, `secretaria`, `tesoreria`, `profesional`, `paciente` + designaciones |
| `secretaria`                | `profesional`, `paciente`                                                           |

Todo intento fuera del conjunto o sobre uno mismo: `403 ROL_NO_ASIGNABLE`, auditado como denegación. Quién asigna el propio `administrador_plataforma` queda **A definir** hasta aprobar la etapa 6 (PA-0.R1).

## 10. Tests

- **e2e dirigido por la matriz:** un test genera los casos endpoint × rol desde la matriz de `docs/roles-y-permisos.md` y verifica permitido / `401` (sin token o membresía no validada) / `403` (sin permiso). Las celdas «A definir» se verifican como denegadas.
- **Test de arquitectura:** toda ruta registrada tiene `@RequierePermiso` o `@Publico()`; el código de permiso citado existe en el catálogo seedeado.
- **Test de divergencia:** el seed de `rol_permiso` y la matriz documentada no divergen; el documento generado `docs/seguridad/matriz-roles-permisos.md` es byte a byte el del seed.
- **RLS entre tenants:** con `app_user`, un usuario del tenant A no lee ni escribe usuarios, roles, membresías ni designaciones del tenant B, aunque la API omita el `WHERE`.
- **RLS Propio:** un profesional no lee el legajo completo ni la documentación de otro profesional con alcance Propio.
- **No escalamiento:** secretaria no puede asignar `presidencia` (403 ROL_NO_ASIGNABLE); nadie puede asignarse un rol a sí mismo; administrador_institucion no puede asignar `administrador_institucion` ni nada de plataforma.
- **Validación:** un usuario pendiente recibe 200 en `/me` con permisos vacíos y 403 en cualquier endpoint de negocio; validado, accede según sus roles; la revocación de rol es inmediata.

## 11. Seeds (ficticios)

Un usuario por rol en cada uno de los 2 tenants `colegio-podologos-jujuy` y `colegio-demo-b`, más un `administrador_plataforma` sin tenant y un usuario con membresía `pendiente` para probar la validación. Nombres ficticios («Ana Ejemplo», «Bruno Ejemplo», «Carla Ejemplo», «Diego Ejemplo», «Elena Ejemplo», «Fabián Ejemplo», «Gabriela Ejemplo»), emails `@ejemplo.invalid`, documentos `00000000`. Ningún dato real. El seed de `rol_permiso` carga todas las filas **Sí** y **Propio** de la matriz de las etapas 0–6 (las de etapas futuras solo como datos, sin funcionalidad).

## 12. Riesgos

| Riesgo                                                                  | Mitigación                                                                                                  |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Matriz con celdas «A definir» que bloquean operación real               | Se cargan denegadas y se listan en preguntas abiertas; resolverlas es solo agregar filas al seed            |
| Divergencia entre documento y seed                                      | Documento generado desde el seed con test de no divergencia                                                 |
| Transición de `membresias.rol` a `usuario_rol` con datos inconsistentes | Migración única que copia y verifica conteos antes de deprecar; retiro de la columna en migración posterior |
| Escalamiento por error en el conjunto asignable                         | Tabla en código + tests dedicados; denegaciones auditadas                                                   |
| SECURITY DEFINER mal escrito amplía acceso                              | Funciones en schema `app`, `search_path = ''`, `REVOKE` de PUBLIC, solo `app_user`                          |
| El registro público se usa para enumerar o crear cuentas masivas        | Rate limit `auth`, respuesta uniforme, auditoría de intentos                                                |

## 13. Preguntas abiertas

- **PA-0.R1** Quién asigna o revoca `administrador_plataforma` y por qué vía (la spec de etapa 6 lo deja para la aprobación de la etapa).
- **PA-0.R2** ¿`administrador_institucion` accede a legajos, documentación, contenidos y finanzas (celdas «A definir» de las etapas 1, 3 y 5) o su alcance es solo la administración de usuarios y roles?
- **PA-0.R3** ¿Presidencia accede a la agenda y a la gestión económica (PA-2.8 y la matriz de etapa 5 lo dejan abiertos)?
- **PA-0.R4** ¿Secretaria y tesorería leen la auditoría del tenant o solo presidencia?
- **PA-0.R5** ¿Qué datos mínimos pide el registro de usuario (nombre, email, teléfono)? Definir sin documento ni datos clínicos.
- **PA-0.R6** ¿Una misma persona puede tener roles que se contradigan en el mismo tenant (por ejemplo `profesional` y `secretaria`)? La base lo permite; si no se quiere, es una restricción nueva.

## 14. Tareas

- **T-0.R1** Migración: `usuarios`, extensión de `membresias`, `roles`, `permisos`, `rol_permiso`, `usuario_rol`, `roles_plataforma`, `designaciones_personal`, `validaciones_registro_usuario`, columnas `user_id` en `profesionales` y `pacientes`, con RLS, índices únicos parciales y `GRANT` según convención.
- **T-0.R2** Migración de datos: copiar `membresias.rol` a `usuario_rol` con verificación de conteos; deprecar la columna.
- **T-0.R3** Funciones `app.usuario_actual()`, `app.tiene_permiso(text)`, `app.es_administrador_plataforma()` con hardening SECURITY DEFINER.
- **T-0.R4** Seed del catálogo de permisos y de `rol_permiso` desde la matriz (etapas 0–6), más seeds ficticios de usuarios en los 2 tenants.
- **T-0.R5** Guard `@RequierePermiso` + resolución de permisos efectivos + test de arquitectura de rutas declaradas.
- **T-0.R6** Módulo de usuarios: registro, validación, asignación/retiro de roles con conjuntos asignables, `/v1/auth/me` ampliado, designaciones. Endpoints en OpenAPI en el mismo cambio.
- **T-0.R7** Políticas RLS de alcance Propio para profesional y paciente.
- **T-0.R8** Filtrado de campos en mappers (DNI, datos personales, datos clínicos) con tests de respuesta por rol.
- **T-0.R9** Tests e2e dirigidos por la matriz, tests de RLS entre tenants y Propio, tests de no escalamiento.
- **T-0.R10** Generador de `docs/seguridad/matriz-roles-permisos.md` desde el seed + test de no divergencia.
- **T-0.R11** Migración posterior que retira `membresias.rol` una vez verificado el camino nuevo.
