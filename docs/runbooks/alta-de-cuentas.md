# Runbook: alta de cuentas de usuario

Cómo dar de alta a una persona en una institución: crear su identidad en el proveedor de autenticación y registrarla en el tenant con su validación y sus roles. Sin secretos en ningún paso: las cadenas de conexión y tokens se toman del entorno de quien opera y nunca se copian a un archivo del repositorio ni a un ticket.

Conceptos: la identidad (login) vive en el proveedor de auth; `usuarios` es global (sin tenant); `usuario_institucion` ata al usuario con la institución y su validación (`pendiente`, `validado`, `rechazado`); `membresias` guarda los roles de tenant. Solo los usuarios validados operan de verdad: un `pendiente` no cuenta como activo.

## Camino A: por la API (preferido)

Todo por HTTP con una sesión de un rol autorizado de la institución (secretaría o administrador de la institución validan; presidencia o administrador de la institución asignan roles).

1. **Crear la identidad en el proveedor de auth.** Con `AUTH_DRIVER=supabase`, crear el usuario en Supabase Auth (invitación por email); el `sub` del JWT es el `id` de `usuarios`. Con `AUTH_DRIVER=dev` no hay paso previo: la clave dev ya existe o la crea el seed.
2. **La persona se registra** llamando con su propia sesión:

   ```
   POST /v1/usuarios/registro
   Authorization: Bearer <token de la persona>
   content-type: application/json

   { "tenantSlug": "<slug del tenant>", "nombreVisible": "<nombre visible>" }
   ```

   El tenant destino viaja en el cuerpo; la ruta no usa `X-Tenant-Slug` (se ignora si se envía). Esto crea su fila en `usuarios` (estado `pendiente`) y la ata a la institución en `usuario_institucion` con `estado_validacion = pendiente`.

3. **Validar o rechazar el registro** (rol con permiso `usuario.validar`: secretaría o administrador de la institución):

   ```
   POST /v1/usuarios/{userId}/validar
   { "resultado": "validado" }   # o "rechazado" con motivo
   ```

   Validar pasa el usuario a `activo` y deja el asiento en `validaciones_registro_usuario`.

4. **Asignar roles de tenant** (rol con permiso `usuario.asignar_rol`: presidencia o administrador de la institución):

   ```
   POST /v1/usuarios/{userId}/roles
   { "rol": "secretaria" }
   ```

   Quitar un rol: `DELETE /v1/usuarios/{userId}/roles/{rol}` con un motivo. La designación de personal administrativo por el administrador de la institución usa `POST /v1/personal` (ver matriz de permisos).

5. Verificar: `GET /v1/usuarios` lista el tenant con el estado de validación; la persona entra y `GET /v1/auth/me` muestra sus roles.

## Camino B: por SQL directo (contingencia)

Cuando la API no alcanza (carga inicial, incidente). Correr con la **URL directa (unpooled)** y un rol con privilegios de administración, no con `app_user` ni por el pooler. En local con PGlite se puede usar el mismo CLI de migraciones como referencia de acceso; en Neon/Supabase, `psql` con la cadena directa.

1. Crear la identidad en el proveedor de auth (igual que el camino A) y anotar el `sub` (uuid).
2. Insertar en una sola transacción:

   ```sql
   BEGIN;
   -- identidad global (sin contraseñas: el login es del proveedor)
   INSERT INTO public.usuarios (id, auth_proveedor, email, nombre_visible, estado)
   VALUES ('<uuid-del-sub>', 'supabase', '<email opcional>', '<nombre visible>', 'pendiente');

   -- pertenencia a la institución
   INSERT INTO public.usuario_institucion (tenant_id, user_id, estado_validacion)
   VALUES ('<uuid-del-tenant>', '<uuid-del-sub>', 'pendiente');

   -- roles de tenant (uno por fila)
   INSERT INTO public.membresias (tenant_id, user_id, rol)
   VALUES ('<uuid-del-tenant>', '<uuid-del-sub>', '<rol>');
   COMMIT;
   ```

3. La validación también se puede hacer por SQL si la persona que opera es quien valida: actualizar `usuario_institucion` a `estado_validacion = 'validado'`, `validado_por` y `validado_en`, pasar `usuarios.estado` de `pendiente` a `activo` (nunca reactivar un `suspendido` por plataforma: esa es una decisión de administración de plataforma, no de contingencia) y asentar la fila en `validaciones_registro_usuario`, que vive en el schema del tenant (`tenant_<slug_seguro>_<uuid12>.validaciones_registro_usuario`, ADR 0020/0021), no en `public`. Preferir siempre el camino de la API, que audita solo.

## Notas

- Nunca insertar con `service_role` ni otorgar nada a `anon`/`authenticated`.
- No registrar contraseñas: esta base no guarda ninguna.
- Todo alta queda en la auditoría del tenant cuando se hace por la API; si se hace por SQL, registrar el motivo en el ticket interno.
- Los datos personales mínimos: `email` es opcional y `nombre_visible` es lo único obligatorio. No cargar documentos ni teléfonos acá.
