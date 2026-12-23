# ADR 0003 — Supabase Auth y JWT

- Estado: reemplazada como camino productivo por [ADR 0028](0028-autenticacion-propia-con-identificador-y-contrasena.md); conservada como contexto histórico y posible alternativa federada
- Fecha: 2026-12-08

## Contexto

El ingreso es con cuenta y contraseña para las personas autorizadas. Supabase Auth ya emite la sesión. Esta API no tiene por qué guardar contraseñas.

En Supabase, `user_metadata` lo puede editar el propio usuario y aparece en el JWT. No sirve para decidir roles ni tenant.

## Decisión

- El frontend inicia sesión con Supabase Auth.
- Esta API valida el JWT (secreto de JWT o JWKS del proyecto). El guard todavía no está implementado: ningún módulo de negocio está protegido y todos responden 501.
- El tenant y el rol salen de la tabla `membresias`, no del `user_metadata`. Si se copia un dato de autorización al JWT, va en `app_metadata`, que solo escribe el servidor, y se acepta que el claim puede estar viejo hasta que el token se renueve.
- `membresias.user_id` corresponde a `auth.users.id`. No hay clave foránea para que la migración corra también en Postgres sin el schema `auth`.
- El público (padrón, verificación del QR, contenidos publicados) no necesita sesión. El tenant de esas rutas sale del slug, resuelto en el servidor.

## Consecuencias

- Hasta que el guard valide el JWT y fije el tenant, esta API no se despliega como servicio público. El health check es la única ruta con comportamiento real.
- Borrar un usuario en Auth no invalida solo los access token ya emitidos. Cuando haya datos sensibles en juego, la expiración del JWT tiene que ser corta y las operaciones sensibles tienen que seguir mirando la sesión.
- Una persona puede tener más de un rol en el mismo tenant (hay una fila por rol). Si el Colegio define que no, se agrega una restricción. Está anotado como pregunta abierta.
