# ADR 0028 — Autenticación propia con identificador y contraseña

- Estado: aceptada e implementada; reemplaza como camino productivo a ADR 0003
- Fecha de decisión operativa: 2026-12-14; documentada como ADR el 2026-12-23

## Contexto

La línea original preveía Supabase Auth como emisor externo de la sesión ([ADR 0003](0003-supabase-auth-y-jwt.md)) y dejó `AUTH_DRIVER` intercambiable ([ADR 0012](0012-drivers-de-base-y-de-autenticacion.md)). Al preparar el primer uso real aparecieron requisitos concretos que ese camino no cubría sin trabajo adicional: cuentas iniciales importadas desde el padrón/comisión, ingreso simple por username, DNI o correo, contraseñas iniciales entregadas de forma operativa y una primera producción sin depender de la configuración externa de Supabase.

El responsable ordenó implementar ingreso con identificador y contraseña propia. El resultado quedó integrado en `dev` y desplegado en producción inicial: `POST /v1/auth/ingreso`, `POST /v1/auth/cambiar-contrasena`, `POST /v1/auth/mantener-contrasena-inicial`, importador de usuarios iniciales y driver `AUTH_DRIVER=propio`.

## Decisión

- El camino productivo vigente es `AUTH_DRIVER=propio`. La API firma y verifica localmente JWT HS256 de 8 horas con `AUTH_JWT_SECRET`.
- El ingreso público es `POST /v1/auth/ingreso` con `identificador` y `contrasena`. El backend autodetecta username, DNI o correo normalizado y responde 401 uniforme ante identificador inexistente, contraseña incorrecta, cuenta bloqueada o usuario no activo.
- Las credenciales viven en `public.usuarios` como hash argon2id calculado en la aplicación. Nunca se persiste la contraseña en texto plano ni se devuelve el hash en consultas de negocio; las lecturas de acceso pasan por funciones `SECURITY DEFINER` acotadas del control plane.
- Las contraseñas iniciales las genera el importador con aleatoriedad criptográfica: 8 caracteres, al menos una letra, un número y un carácter especial del conjunto permitido, sin caracteres ambiguos ni caracteres problemáticos para el CSV operativo. Solo se escriben en el archivo de salida protegido del importador; nunca en consola, logs, auditoría ni repositorio.
- El usuario autenticado puede cambiar su contraseña verificando la actual. La nueva exige mínimo 8 caracteres, letra, número y carácter especial, y no puede ser igual al DNI. También puede resolver la pantalla de primer ingreso eligiendo mantener la inicial; esa decisión queda registrada en `debe_ofrecer_cambio`.
- El contador de fallos bloquea la cuenta por 15 minutos al quinto intento fallido consecutivo. Un ingreso correcto limpia contador y bloqueo. La verificación usa un hash dummy generado en runtime cuando el identificador no existe para igualar el costo temporal.
- `AUTH_DRIVER=dev` sigue existiendo solo para desarrollo/tests y está prohibido en producción. `AUTH_DRIVER=supabase` queda como stub/alternativa histórica no operativa; retomarlo exige actualizar esta decisión y especificar de nuevo JWKS, ciclo de vida de cuentas y convivencia.
- ADR 0023 no queda cancelada como posibilidad futura: el ingreso con Google puede convivir como vía complementaria sobre la misma fila de usuario, pero ya no es la vía principal implementada ni una dependencia para operar el sistema.

## Consecuencias

- La API sí custodia un secret de firma y hashes de contraseña. La rotación de `AUTH_JWT_SECRET` invalida las sesiones emitidas y debe planificarse; la rotación de contraseñas pasa por el flujo de usuario o por regeneración operativa auditada.
- El logout es semántico/auditado, no revocación criptográfica del token: al ser JWT sin estado, un access token sigue siendo válido hasta expirar. La ventana elegida es de 8 horas.
- La base de control plane contiene DNI, username, email y hash de acceso. Eso aumenta la importancia de RLS, funciones acotadas, backups cifrados, minimización en logs/auditoría y control operativo de la URL directa.
- El registro público autenticado deja de ser el mecanismo principal del primer tenant: las cuentas iniciales se provisionan con el importador y después se validan/administran institucionalmente.
- `public.usuarios.id` ya no depende conceptualmente de un `sub` externo para las cuentas propias. La implementación usa UUIDs internos compatibles con la misma tabla de usuarios y con la futura vinculación federada.
- Cualquier proveedor externo futuro tiene que integrarse como driver o vinculación sin reintroducir autorización por claims editables ni duplicar identidades.

## Alternativas descartadas

- **Esperar a configurar Supabase Auth para producción:** agregaba una dependencia externa y de provisionamiento sin resolver por sí solo la importación de cuentas iniciales ni el ingreso por DNI/username pedido.
- **Usar solo Google para todos los matriculados:** deja fuera a quienes no tengan cuenta de Google (PA-0.16) y mezcla una decisión de identidad personal con la operación institucional.
- **Guardar contraseñas con hash SQL o texto plano transitorio:** rompe minimización y dificulta verificar parámetros de hashing en la aplicación.
- **Refresh tokens o sesiones revocables en servidor en esta primera implementación:** agregan estado y operación no requeridos para el primer uso real; pueden evaluarse como endurecimiento futuro junto con rotación/revocación centralizada.
