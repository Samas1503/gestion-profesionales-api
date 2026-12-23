# Anexo de etapa 0 — Usuarios, roles y permisos

Fecha original: 2026-12-09. Estado revisado contra implementación: **2026-12-23**. Complementa la [spec de etapa 0](etapa-0-fundacion-arquitectura.md), [ADR 0015](../adr/0015-usuarios-roles-permisos.md) y [ADR 0028](../adr/0028-autenticacion-propia-con-identificador-y-contrasena.md).

Este anexo describe el modelo implementado. El diseño histórico con `usuario_rol`, `designaciones_personal`, `pacientes.user_id` y proveedor externo obligatorio no se implementó con esos nombres; las referencias viejas no deben usarse como inventario.

## 1. Actores y roles

Roles de tenant implementados, con nivel usado para no escalamiento:

| Rol                         | Nivel | Uso real                                                                                      |
| --------------------------- | ----- | --------------------------------------------------------------------------------------------- |
| `presidencia`               | 100   | Máxima autoridad del tenant; lectura amplia, auditoría, revisión/gobierno según matriz.       |
| `administrador_institucion` | 90    | Administración de usuarios, roles/personal, panel, estadísticas y credenciales según matriz.  |
| `secretaria`                | 80    | Operación diaria de legajos, documentos, validación de usuarios y solicitudes.                |
| `tesoreria`                 | 70    | Lectura acotada de legajos/documentos; funciones económicas son etapa 5 no implementada.      |
| `profesional`               | 20    | Legajo propio, documentos propios, agenda/turnos propios, integración Calendar y sugerencias. |
| `paciente`                  | 10    | Rol existente en el catálogo/matriz, sin alta ni cuenta persistente implementada por API.     |

`administrador_plataforma` es rol de plataforma con nivel 1000 y vive en `public.roles_plataforma`, sin endpoints de negocio de tenants ni alta de tenants implementada. El rol `comision` no existe.

## 2. Modelo físico vigente

### Identidad y acceso

`public.usuarios` guarda la identidad global:

- `id uuid` interno;
- `auth_proveedor` (`dev`, `supabase`, `propio`);
- `username`, `dni`, `email`, `nombre_visible`;
- `password_hash` argon2id, `password_actualizada_en`, `debe_ofrecer_cambio`, `intentos_fallidos`, `bloqueado_hasta`;
- `estado` (`pendiente`, `activo`, `suspendido`), `es_prueba`, timestamps y borrado lógico.

La autenticación productiva es `propio`: username, DNI o correo + contraseña, JWT HS256 de 8 horas. `dev` es solo desarrollo/test y `supabase` es stub histórico. No se autoriza por `user_metadata` ni por claims de rol.

### Pertenencia y validación

`public.usuario_institucion` es la pertenencia usuario × tenant:

- clave primaria `(tenant_id, user_id)`;
- `estado_validacion`: `pendiente`, `validado`, `rechazado`;
- `validado_por`, `validado_en`, `designado_por`;
- timestamps y borrado lógico.

El historial append-only está en `<schema tenant>.validaciones_registro_usuario` con resultado, quién validó, rol validador, motivo y fecha. Validar activa al usuario global solo por función/control plane; una suspensión global no se reactiva por una validación común.

### Roles y permisos

`public.membresias` guarda **una fila por rol asignado**:

- `tenant_id`, `user_id`, `rol`, `otorgado_por`;
- FK compuesta a `usuario_institucion`;
- unicidad parcial `(tenant_id, user_id, rol)` solo para filas vigentes;
- borrado lógico al retirar un rol.

`public.roles`, `public.permisos` y `public.rol_permiso` son datos de autorización. La fuente editable es `src/modules/permisos/matriz.ts`; `npm run db:migrate` la sincroniza y `npm run docs:matriz` regenera la documentación derivada. `rol_permiso.alcance` admite `si`, `propio`, `a_definir`. Ausencia, `no` efectivo o `a_definir` deniegan.

## 3. Autorización en capas

1. **Guard/decorador:** todo handler tiene `@Publico`, `@SoloAutenticado` o `@RequierePermiso`. El guard resuelve sesión y permisos efectivos; `@Roles` queda solo compatibilidad.
2. **RLS/contexto:** las migraciones aplican aislamiento por tenant y políticas restrictivas con `app.tiene_rol`, `app.current_profesional_id`, `app.current_user_id` y contexto `sistema`. No existe `app.tiene_permiso` en SQL: RLS es defensa en profundidad, no una copia completa de la matriz.
3. **Mapper/filtrado:** los DTOs públicos e internos minimizan campos. Datos personales, clínicos futuros, secretos e identificadores internos no salen por defecto.

La revocación de rol es inmediata porque las membresías no se cachean como autorización durable. El token JWT sigue válido hasta vencer, pero en cada request la membresía/validación/estado se vuelven a resolver.

## 4. Registro, validación y administración implementados

### Registro de usuario

`POST /v1/usuarios/registro` es `@SoloAutenticado`, no público anónimo. Sirve para que una identidad autenticada sin membresía quede pendiente en un tenant. Body: `tenantSlug`, `nombreVisible`, `email` opcional. Respuesta: `userId` y `estadoValidacion: pendiente`. No es el alta principal de producción: las cuentas iniciales se provisionan/importan operativamente.

### Listado y validación

- `GET /v1/usuarios` con `usuario.leer`, filtro opcional por `estadoValidacion`.
- `POST /v1/usuarios/{userId}/validar` con `usuario.validar`; body `resultado: validado|rechazado` y `motivo` opcional.
- La validación inserta historial append-only en el tenant, actualiza la pertenencia y, si corresponde, activa al usuario.

### Roles y personal

- `POST /v1/usuarios/{userId}/roles` con `usuario.asignar_rol` asigna un rol tenant existente.
- `DELETE /v1/usuarios/{userId}/roles/{rol}` con el mismo permiso retira lógicamente el rol; `motivo` opcional.
- `POST /v1/personal` con `personal.designar` designa personal `secretaria` o `tesoreria`: crea/actualiza la pertenencia como designada, activa al usuario y asigna el rol en una transacción auditada.

Reglas de no escalamiento implementadas:

- nadie se asigna ni se quita roles a sí mismo;
- nadie puede asignar/quitar un rol cuyo nivel sea igual o superior a su nivel máximo;
- el rol debe existir y ser de ámbito tenant;
- conflictos de rol vigente responden `409` y referencias inválidas `422`/error de dominio según contrato.

## 5. Vínculo profesional y paciente

- `profesionales.user_id` vincula el legajo propio dentro del tenant. Un usuario con rol `profesional` sin legajo vinculado recibe `403 PROFESIONAL_NO_VINCULADO` en endpoints de alcance propio.
- No existe `pacientes.user_id`. El portal del paciente se autoriza por documento + OTP o por acciones firmadas de turno; no hay cuenta persistente de paciente implementada.

## 6. Cuenta automática y Google (implementación parcial)

Existe la base de ADR 0023:

- tabla tenant `precargas_cuenta_profesional` con `pendiente`, `vinculada`, `bloqueada`;
- generación de precarga al crear/aprobar legajos o importar matriculados cuando hay email usable;
- función transaccional `completar_vinculacion_google`;
- endpoint `POST /v1/auth/vincular-google` (`@SoloAutenticado`, body `tenantSlug`).

La vinculación exige que la identidad autenticada tenga proveedor externo `google`, email verificado y exactamente una precarga pendiente para ese email normalizado. Entonces, en una transacción, crea/reconcilia usuario y pertenencia validada, asigna `profesional`, vincula el legajo y marca la precarga.

**Límite vigente:** el driver productivo `propio` no transporta `sub` ni email verificado de Google, por lo que esta ruta no es una vía operativa de ingreso en producción actual. La federación de Google es complementaria futura; la vía real hoy es identificador + contraseña.

## 7. Auditoría y minimización

Las operaciones de validación, asignación/retiro de roles, designación de personal y vinculación se auditan con acción, recurso, actor, roles, request/IP y motivo técnico permitido. No se registran contraseñas, hashes, tokens, códigos OTP, secretos ni datos personales innecesarios.

Los listados de usuarios minimizan email según rol en el mapper. La existencia de tenants/usuarios no debe filtrarse por respuestas públicas: errores de identidad, vinculación y tenant inexistente son uniformes donde corresponde.

## 8. Deudas y diferencias frente al diseño original

1. No existen `usuario_rol` ni `designaciones_personal`; no reintroducirlos salvo decisión nueva.
2. No existe `pacientes.user_id`; el portal actual es documental/OTP.
3. La RLS no implementa el catálogo de permisos completo, solo aislamiento/roles/alcance como defensa en profundidad.
4. `administrador_plataforma` y `roles_plataforma` son base física sin flujo completo de plataforma.
5. La federación Google está parcialmente implementada pero no operativa con el driver productivo actual.
6. Los comentarios de algunas migraciones conservan frases de la línea anterior («sin contraseñas», `sub` externo); la verdad normativa actual es esta documentación más las migraciones posteriores de acceso propio.
