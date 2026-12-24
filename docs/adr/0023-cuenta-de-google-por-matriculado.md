# ADR 0023 — Cuenta de Google por matriculado

- Estado: aceptada y parcialmente implementada como circuito de precarga/vinculación; no operativa como ingreso productivo mientras el driver activo sea `propio`

> **Lectura vigente 2026-12-23:** la base ya contiene `precargas_cuenta_profesional`, la función transaccional `completar_vinculacion_google` y `POST /v1/auth/vincular-google`; la aprobación de matriculación/habilitación puede dejar precargas. Sin embargo, el driver `propio` no transporta `sub`/email verificado de Google, así que la ruta no es una vía real de ingreso en producción actual. ADR 0028 cambió además el supuesto de «sin contraseñas propias»: las cuentas productivas usan identificador + contraseña argon2id y Google queda como federación complementaria futura si se decide retomarla.

- Fecha: 2026-12-14

## Contexto

En la [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md) el Colegio pidió: «cada matriculado tiene un usuario generado automáticamente, con ingreso por cuenta de Google». Hoy el registro es manual y la validación institucional habilita la cuenta después. El modelo de identidad ya decidido tiene dos restricciones que esta decisión no puede romper:

- la API no guarda contraseñas ni valida identidades por sí misma; `public.usuarios.id` es el `sub` del proveedor externo ([ADR 0003](0003-supabase-auth-y-jwt.md), [ADR 0015](0015-usuarios-roles-permisos.md));
- Supabase Auth está detrás del `AuthDriver` ([ADR 0012](0012-drivers-de-base-y-de-autenticacion.md)); no es arquitectura vigente que la API valide directamente JWT de Google.

Además, `profesionales.user_id` ya es el vínculo entre legajo y usuario. La etapa 1 aprueba o valida el legajo por circuito institucional, pero hasta esta decisión no existía una regla que convierta esa aprobación en una cuenta profesional usable.

La frase de [ADR 0019](0019-google-calendar-por-profesional-y-cifrado-de-tokens.md) «Google no se usa como Auth de la plataforma» pertenecía al alcance de Google Calendar: allí se descartaba usar la conexión de Calendar como mecanismo de autenticación. Esta ADR decide expresamente Google como proveedor federado de ingreso, sin cambiar la integración de Calendar ni convertir a la API en validadora directa de Google.

## Decisión

- Cuando un legajo de matriculado alcanza el estado de aprobación/validación que la etapa 1 fije como habilitante, el sistema genera una **precarga de cuenta automática** en la misma transacción de negocio. La precarga se asocia al tenant, al legajo y al email de ingreso declarado en el legajo. Ocurre una sola vez por legajo y nunca por autoregistro.
- El ingreso del matriculado es con Google mediante OAuth/OIDC. En la implementación objetivo, Google se configura como proveedor federado de Supabase Auth; Supabase Auth sigue emitiendo la sesión que consume la API y el `AuthDriver` sigue siendo la frontera. La API no maneja contraseñas, códigos OAuth ni credenciales de Google. Por venir federada dentro de Supabase Auth, esta decisión no implica un proveedor nuevo en `public.usuarios` ni una migración por sí sola.
- Como el `sub` estable se conoce recién en el primer ingreso, la fila de `public.usuarios` se materializa en ese momento. La precarga pendiente no tiene sesión, membresía usable ni acceso de negocio.
- La vinculación se hace en el primer ingreso con una identidad de Google cuyo email verificado, normalizado con recorte de espacios y minúsculas, coincida exactamente con una única precarga pendiente del tenant. No se acepta email enviado por el cliente ni un identificador de usuario elegido por el cliente.
- Con exactamente una coincidencia, el backend completa en una sola transacción: crea o reutiliza `public.usuarios` con `id = sub`, crea o reconcilia la pertenencia usuario-institución como validada, asigna el rol de tenant `profesional`, vincula `profesionales.user_id`, marca la precarga como vinculada y registra auditoría. La materialización es una operación explícita de escritura del primer ingreso, no un efecto colateral de un `GET`; la ruta o hook exacto se documenta en OpenAPI al implementarse.
- La aprobación del legajo sustituye la validación manual del registro **solo** para esta cuenta automática de profesional. El registro manual de otras personas y la validación por secretaría o `administrador_institucion` no cambian.
- Si la persona ya tenía un registro manual pendiente con la misma cuenta externa, se reconcilia en vez de duplicarse. Si hay cero o varias precargas para el email, un legajo ya vinculado a otro usuario, un usuario externo ya vinculado a otro legajo del mismo tenant o cualquier conflicto de identidad, la operación falla cerrada y queda para revisión institucional auditada. No hay re-vinculación libre por email.
- Después de la vinculación, la identidad estable es el `sub` externo más `profesionales.user_id`. Cambiar el email del legajo no relanza la vinculación ni habilita otra cuenta. Suspender la membresía, retirar el rol o deshabilitar el legajo no borra la precarga histórica ni la auditoría; una rehabilitación no crea una segunda cuenta si el vínculo anterior sigue vigente.
- No se agregan roles ni permisos. La cuenta recibe el rol `profesional` y usa la matriz existente con alcance Propio. Las acciones de auditoría previstas, `usuario.generar_automatico` y `usuario.vincular_google`, no son permisos nuevos.
- Un aviso o invitación por email puede ser una notificación operativa, pero no aporta prueba adicional ni reemplaza la coincidencia con email verificado de Google.
- **PA-0.16** quedó reencuadrada por ADR 0028: los matriculados ya tienen una vía sin Google mediante identificador + contraseña propia. Lo que sigue abierto es si Google se implementa como federación complementaria o se descarta/pospone.

El detalle operativo queda en la [actualización 2026-12-14 del anexo de usuarios](../specs/etapa-0-anexo-usuarios-roles-permisos.md).

## Consecuencias

- La etapa 1 puede definir el punto exacto del circuito que dispara la precarga, pero no puede omitirla ni convertirla en autoregistro. Si el legajo no tiene email válido, la generación queda pendiente/bloqueada hasta una corrección autorizada.
- La implementación futura necesita modelo de precarga, endpoint o hook explícito de primer ingreso, transacción de materialización, conciliación de registros pendientes, auditoría y pruebas de conflictos. Esta ADR no crea migraciones ni endpoints ahora.
- La configuración de producción del proveedor externo debe habilitar Google y sus URLs de redirección finales. Esa configuración se coordina con el dominio propio del [ADR 0027](0027-dominio-propio-requerido-para-credenciales-reales.md) y el anexo de lanzamiento.
- La cuenta automática nace validada porque la aprobación institucional del legajo es la validación. Esto no debilita la validación manual del resto de los usuarios.
- El email del legajo se convierte en dato crítico de ingreso inicial. Su corrección queda dentro del circuito autorizado de legajo y auditada; no es un mecanismo permanente de recuperación ni de cambio de cuenta.
- Los conflictos de identidad requieren intervención institucional. Es una fricción aceptada a cambio de no permitir apropiación de cuentas por coincidencias ambiguas.
- PA-1.5 no se cierra: sigue abierta la administración general de cuentas/membresías. Esta ADR solo automatiza el caso del profesional matriculado.
- Si PA-0.16 define una vía alternativa para personas sin Google, será una decisión nueva o una actualización de esta ADR con su análisis de identidad y seguridad.

## Alternativas descartadas

- **Registro manual de cada matriculado:** era el estado anterior. No cumple el pedido de usuario generado automáticamente y traslada al personal una tarea repetitiva.
- **Invitación por email como prueba principal:** un enlace reenviable no prueba por sí solo la titularidad de la identidad federada y agrega expiración/revocación sin mejorar la invariante. Puede quedar como notificación, no como fundamento.
- **Vincular por matrícula o documento:** expone identificadores personales en el flujo de autenticación y no corresponde al modelo de identidad externa.
- **Validar Google directamente en la API:** rompe la frontera del `AuthDriver` y distribuye claves/configuración de identidad en la aplicación. Se descarta salvo una decisión arquitectónica nueva.
- **Crear `public.usuarios` antes de conocer `sub` con un UUID local:** viola RN-0.R1 y deja dos identidades para la misma persona. La precarga evita ese problema sin convertirse en cuenta usable.
