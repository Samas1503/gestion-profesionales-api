# ADR 0015 — Usuarios, roles y permisos

- Estado: aceptada. La permanencia de roles/asignaciones en control plane queda confirmada por [ADR 0020](0020-schema-por-institucion-con-control-plane-en-public.md). Con ADR 0020 implementada (2026-12-10): la auditoría operativa va a `<schema>.auditoria` (no existe `public.auditoria`), el estado de validación vigente vive en `public.usuario_institucion` con el historial en la tabla tenant, y `profesional_id` se resuelve en una consulta separada dentro del schema tenant; ver las notas de implementación de ADR 0020
- Fecha: 2026-12-09

> **Nota de implementación vigente 2026-12-23.** El modelo físico final difiere de varias figuras originales de esta ADR: existe `public.usuario_institucion` para pertenencia/validación y `public.membresias` conserva una fila por rol; no existen `usuario_rol` ni `designaciones_personal`. `public.usuarios` usa UUID interno y, con [ADR 0028](0028-autenticacion-propia-con-identificador-y-contrasena.md), sí guarda hash argon2id y columnas de acceso propio. La matriz editable es `src/modules/permisos/matriz.ts` y se sincroniza a `permisos`/`rol_permiso`; los documentos de roles se generan o explican esa fuente, no al revés. La autorización en tres capas, la denegación por ausencia/`a_definir`, el no autoescalamiento y la separación de plataforma sí continúan vigentes.

## Contexto

Hoy `membresias` mezcla tres cosas en una fila: la pertenencia de una persona a un tenant, el estado de su cuenta y su rol (`presidencia`, `secretaria`, `tesoreria`, `profesional`, `paciente`). La autorización futura necesita: usuarios validados por la institución antes de operar, una misma persona en varios tenants, varios roles por persona y tenant, un rol de plataforma sin tenant (`administrador_plataforma`, ya planificado en la etapa 6), permisos finos `recurso.accion` cargados como datos y aplicados en tres capas (guard, RLS, filtrado de campos), y garantía de no escalamiento (nadie se asigna roles a sí mismo ni asigna un rol fuera de su conjunto asignable).

2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.

## Decisión original (parcialmente reemplazada en lo físico)

- **Identidad:** tabla `usuarios` con `id uuid` igual al `sub` del proveedor externo (Supabase Auth o el driver `dev`), `proveedor` y `estado`. Sin contraseñas ni hashes propios: la autenticación sigue siendo de Supabase Auth ([ADR 0003](0003-supabase-auth-y-jwt.md)). Borrado lógico.
- **Membresía:** se reutiliza `membresias` como `usuario_institucion` (una fila por usuario × tenant) en lugar de crear una tabla nueva. Se le agregan `estado_validacion` (`pendiente`, `validada`, `rechazada`, `suspendida`), `validada_por` y `validada_en`, y su restricción única pasa de `(tenant_id, user_id, rol)` a `(tenant_id, user_id)` (parcial, solo filas no eliminadas). Un usuario puede pertenecer a varios tenants.
- **Separación membresía / roles.** Los roles pasan a `usuario_rol (tenant_id, membresia_id, rol_codigo)`. `membresias.rol` queda **deprecada** y se retira en una migración posterior, una vez migrados los datos.
  - Por qué no extender `membresias.rol` como está: la fila única por rol obligaría a repetir la membresía completa (incluido el estado de validación) por cada rol; validar o suspender a una persona exigiría tocar N filas consistentemente y el conjunto de filas dejaría de tener un solo lugar donde mirar «¿esta persona está validada en este tenant?». Membresía (identidad y estado) y rol (autorización) cambian por motivos distintos: la validación la decide la institución una vez; los roles se asignan y retiran muchas veces, por actores distintos.
  - Costo aceptado: una migración de datos que copia cada fila actual a `usuario_rol` antes de retirar la columna, y el período de transición en que el guard lee ambos.
- **Catálogos:** `roles` (código, nombre, ámbito `tenant` o `plataforma`) y `permisos` (código con el formato de `auditoria.accion`, `^[a-z_]+\.[a-z_]+$`). La relación `rol_permiso (rol_codigo, permiso_codigo, alcance)` con alcance `total` o `propio`. La ausencia de fila es denegación; **«A definir» de la matriz se carga como ausencia** (deny by default).
- **Plataforma:** `roles_plataforma` sin `tenant_id`, leída por la función `app.es_administrador_plataforma()` SECURITY DEFINER en el schema `app`, como ya planifica la etapa 6. No va en `membresias` ni en `usuario_rol` porque no pertenece a ninguna institución.
- **Vínculos de propiedad:** `profesionales.user_id` (legajo propio) y `pacientes.user_id` (vínculo usuario ↔ paciente dentro del tenant: columna nullable con única parcial, no tabla aparte, porque la reserva con DNI crea pacientes sin cuenta y dentro de un tenant una persona es a lo sumo un paciente). `designaciones_personal` registra la designación de personal administrativo por `administrador_institucion`.
- **Validación:** `validaciones_registro_usuario`, historial append-only de decisiones (`validada`/`rechazada`) con quién, con qué rol, cuándo y motivo.
- **Tres capas de aplicación:**
  1. Guard/decorador NestJS `@RequierePermiso('recurso.accion')` por endpoint, deny by default: una ruta sin decorador (y sin `@Publico()`) falla el test de arquitectura.
  2. RLS: aislamiento por tenant más alcance «Propio». En la implementación se usa `app.tiene_rol` junto con `app.current_user_id`/`app.current_profesional_id`; no existen `app.tiene_permiso` ni `app.usuario_actual` en SQL, y la matriz de permisos se evalúa en el guard TypeScript.
  3. Filtrado de campos en el mapper: DNI y datos personales solo para roles autorizados; ningún dato clínico para los roles administrativos (presidencia, secretaria, tesoreria, administrador_institucion).
- **No escalamiento:** nadie se asigna roles a sí mismo. Conjuntos asignables: `administrador_plataforma` → `administrador_institucion`; `administrador_institucion` → presidencia, secretaria, tesoreria, profesional, paciente y designaciones de personal; `secretaria` → valida registros y asigna solo profesional y paciente. Fuera del conjunto: `403 ROL_NO_ASIGNABLE`.
- Todo auditado en `public.auditoria` (y `auditoria_plataforma` para el ámbito plataforma) y con borrado lógico, salvo las tablas append-only.

## Estado implementado al 2026-12-23

La decisión conceptual de separar identidad, pertenencia/validación, roles y permisos sigue vigente, pero el diseño físico elegido al implementar fue distinto en varios nombres:

- `public.usuario_institucion` es la pertenencia/validación; `public.membresias` no fue reutilizada como esa fila única, sino como asignación de un rol por fila.
- No existe `usuario_rol`: la resolución es `usuario_institucion` → `membresias` → `rol_permiso`.
- No existe `designaciones_personal`; la trazabilidad de una designación queda en `membresias.otorgado_por` y auditoría.
- No existe `pacientes.user_id`: el portal del paciente implementado usa documento + OTP/enlaces firmados.
- `public.usuarios` guarda credenciales propias hasheadas desde ADR 0028 y su `id` ya no se define exclusivamente como `sub` externo.
- La matriz editable es `src/modules/permisos/matriz.ts`; el documento generado es una vista derivada.
- El no escalamiento se implementa por niveles del catálogo y por prohibición de autoasignación, no por una tabla fija de conjuntos asignables.

## Consecuencias

- La resolución implementada de permisos efectivos de un usuario en un tenant pasa por `usuario_institucion` validada → `membresias` vigentes → `rol_permiso`; `GET /v1/auth/me` la devuelve resuelta para el tenant actual y el frontend construye sus guardias con eso (ADR 0005 del frontend).
- La matriz de `docs/roles-y-permisos.md` es la fuente del seed de `rol_permiso`; en la implementación el documento publicado (`docs/seguridad/matriz-roles-permisos.md`) se genera desde el seed, con un test que verifica que no divergen, y no al revés.
- Cambiar un permiso no requiere desplegar código de autorización: es un dato. Agregar un permiso nuevo sí requiere desplegar el endpoint que lo declara.
- El alcance «Propio» del profesional solo es evaluable cuando existe `profesionales.user_id`; sin vínculo, el guard devuelve `403` antes de llegar a la base (`PROFESIONAL_NO_VINCULADO`). Para pacientes no hay vínculo persistente `pacientes.user_id`: la autorización del portal se resuelve por OTP/acción firmada.
- La deuda de transición de `membresias.rol` quedó superada: la columna sigue siendo el rol de cada asignación y no existe un segundo camino `usuario_rol`.
- `administrador_plataforma` no opera el negocio de ningún tenant (legajos, agenda, historias, finanzas): sus permisos son de plataforma. Si en el futuro se define un acceso de soporte, es una decisión nueva con su propio registro.
