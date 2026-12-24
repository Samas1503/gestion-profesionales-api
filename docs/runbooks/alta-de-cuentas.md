# Runbook: alta de cuentas de usuario

Cómo crear y habilitar cuentas en una institución sin exponer credenciales. Estado actualizado al 2026-12-23: la autenticación productiva es `AUTH_DRIVER=propio` ([ADR 0028](../adr/0028-autenticacion-propia-con-identificador-y-contrasena.md)); no se crean usuarios en Supabase Auth para operar producción.

## Modelo vigente

- La identidad vive en `public.usuarios`: `username`, DNI y correo opcionales, `password_hash` argon2id, estado, bloqueo e indicador de primer ingreso. La contraseña nunca se guarda en texto plano.
- `public.usuario_institucion` ata al usuario con la institución y su validación (`pendiente`, `validado`, `rechazado`).
- `public.membresias` guarda los roles de tenant. Solo usuarios validados y activos operan con normalidad.
- El legajo del profesional vive en el schema tenant y se vincula por `profesionales.user_id`.
- `POST /v1/auth/ingreso` es la entrada productiva. `POST /v1/auth/dev/sesion` es solo desarrollo/tests.
- No hay recuperación interactiva de contraseña ni reseteo administrativo por API implementados. La regeneración operativa se hace con el importador CLI y entrega controlada de la nueva contraseña inicial.

## Reglas de manejo de credenciales

1. Las contraseñas iniciales se generan con aleatoriedad criptográfica y se escriben **solo** en el archivo indicado por `--salida`.
2. Ese archivo queda con permisos `600`, fuera del repositorio o en `data-local/` (ignorada). Nunca se commitea, se adjunta a un ticket ni se copia a documentación.
3. La consola del importador muestra conteos, filas y causas técnicas; no nombres, DNI, usernames ni contraseñas.
4. Entregar las credenciales por un canal acordado y con separación de custodia. Después de la entrega, eliminar o archivar el archivo según la política operativa del responsable.
5. Los CLI usan `DATABASE_URL_UNPOOLED` y el rol owner/migración. No uses `app_user` para importar ni la URL directa para runtime. No imprimas cadenas de conexión.

## Camino A: importador CLI (preferido para carga inicial y contingencia)

El comando compila antes de ejecutar:

```bash
npm run importar:usuarios -- --ayuda
```

El tenant destino tiene que existir y estar provisionado (`estado_provisionamiento = activo`). Si hace falta, primero corre el camino normal `npm run db:migrate` con el entorno correcto.

### A.1 Comisión directiva con acceso y legajo

CSV con encabezado:

```text
dni,apellido,nombres,titulo,matricula,cargo,domicilio,telefono
```

Ejecución:

```bash
npm run importar:usuarios -- \
  --tenant <slug-del-tenant> \
  --csv data-local/comision.csv \
  --salida data-local/credenciales-iniciales.csv
```

Qué hace:

- crea el usuario con `auth_proveedor = 'propio'`, estado `activo` y `debe_ofrecer_cambio = true`;
- genera username único a partir de nombres/apellido y una contraseña inicial aleatoria;
- marca la pertenencia como validada y asigna rol según `cargo`;
- crea o actualiza el legajo por matrícula dentro del tenant y lo vincula al usuario;
- es idempotente por DNI/matrícula: re-correr actualiza sin regenerar contraseñas salvo `--regenerar`.

Mapeo de cargos: presidencia, secretaría y tesorería van a sus roles homónimos. Vicepresidencia, tribunal, revisión de cuentas, vocales y otros cargos van como `profesional`; el cargo institucional queda en el legajo, no como permiso nuevo.

### A.2 Administrador de la institución

```bash
npm run importar:usuarios -- \
  --tenant <slug-del-tenant> \
  --admin \
  --correo <correo-operativo-opcional> \
  --salida data-local/credenciales-iniciales.csv
```

Crea o actualiza el usuario `admin` con rol `administrador_institucion`. No tiene DNI ni legajo. Con `--regenerar` genera una contraseña nueva y vuelve a exigir la resolución del primer ingreso.

### A.3 Padrón de legajos sin cuenta de acceso

CSV con encabezado:

```text
titulo,apellido,nombres,matricula,domicilio,telefono
```

```bash
npm run importar:usuarios -- \
  --tenant <slug-del-tenant> \
  --padron data-local/padron.csv
```

Solo crea/actualiza legajos. No crea usuarios ni credenciales.

### A.4 Cuentas de asociados para legajos ya cargados

```bash
npm run importar:usuarios -- \
  --tenant <slug-del-tenant> \
  --asociados data-local/padron.csv \
  --salida data-local/credenciales-iniciales.csv
```

Para cada matrícula con legajo existente y sin usuario vinculado crea una cuenta con rol `profesional` y la vincula. Si el legajo ya tiene usuario, omite la fila. Este modo no acepta `--regenerar`, justamente para no pisar cuentas existentes.

Limitación vigente: estas cuentas nacen con DNI `null`; la autoedición del profesional (`PATCH /v1/profesionales/yo`) **no** permite editar DNI. Hoy el DNI solo lo puede completar un operador con permiso institucional sobre el legajo o una nueva conciliación/importación. No prometer autocompletado propio hasta que exista ese endpoint.

### A.5 Cuentas ficticias de demostración

```bash
npm run importar:usuarios -- \
  --tenant <slug-del-tenant> \
  --pruebas \
  --salida data-local/credenciales-pruebas.csv
```

Crea cuentas evidentemente ficticias marcadas con `es_prueba`, excluidas de padrón público, métricas y exportaciones. No usar datos reales para demos.

### Regeneración de contraseña inicial

Para `--csv`, `--admin` o `--pruebas`, agregar `--regenerar`. El archivo de salida hace merge por username y conserva filas de corridas anteriores. Regenerar invalida operativamente la contraseña anterior porque reemplaza el hash y restablece el primer ingreso; no hay que hacerlo sin aviso al usuario afectado.

## Camino B: administración por API después de crear la identidad

La API no crea contraseñas ni usuarios propios desde el panel. Una vez que la cuenta existe, los roles autorizados sí administran validación y membresías.

1. La persona entra con `POST /v1/auth/ingreso` usando username, DNI o correo y su contraseña inicial.
2. Si la respuesta incluye `debeOfrecerCambio`, el frontend ofrece el primer ingreso:
   - `POST /v1/auth/cambiar-contrasena` con la contraseña actual y una nueva válida; o
   - `POST /v1/auth/mantener-contrasena-inicial` si decide mantenerla.
3. Un rol con `usuario.leer` revisa la lista: `GET /v1/usuarios`.
4. Un rol con `usuario.validar` valida o rechaza: `POST /v1/usuarios/{userId}/validar`.
5. Un rol con `usuario.asignar_rol` asigna o quita roles:
   - `POST /v1/usuarios/{userId}/roles`
   - `DELETE /v1/usuarios/{userId}/roles/{rol}`
6. La designación operativa de personal administrativo usa `POST /v1/personal` cuando corresponda.

Restricciones implementadas: nadie se asigna roles a sí mismo ni puede asignar un rol de nivel igual o superior al propio. Las operaciones quedan auditadas sin contraseñas ni valores sensibles.

## Sobre `POST /v1/usuarios/registro`

La ruta existe y está autenticada, pero **no es el camino principal de provisión productiva**. En el driver propio no se puede emitir un token de una cuenta que todavía no existe en `public.usuarios`, así que el alta inicial real la hace el importador. La ruta queda para el circuito dev/federado histórico y para compatibilidad del contrato: crea una solicitud pendiente si ya existe una identidad autenticada fuera de la membresía.

## Vinculación con Google

`POST /v1/auth/vincular-google` existe como materialización del diseño de ADR 0023, pero el driver productivo `propio` no emite claims de proveedor externo. Por tanto no es una vía de ingreso operativa en producción actual. La federación real de Google queda como alternativa futura, no como requisito para operar.

## Contingencia SQL

Evitar SQL manual para identidades. El hash argon2id lo calcula la aplicación y una escritura manual incorrecta puede dejar cuentas inaccesibles o inconsistentes. Si hay que intervenir una base, limitarse a inspección o a correcciones acordadas por el responsable, con la URL directa, ticket operativo y verificación posterior. Para altas/regeneraciones usar el importador; para validación/roles usar la API.

## Verificación posterior

Sin exponer secretos ni datos personales:

1. `GET /health` y `/health/ready` responden correctamente en el entorno.
2. La persona puede ingresar con `POST /v1/auth/ingreso`.
3. `GET /v1/auth/me` muestra tenant, roles y profesional vinculado esperados.
4. Si corresponde, `GET /v1/profesionales/yo` muestra el legajo propio.
5. El archivo de salida sigue fuera del repo, con permisos restringidos, y no aparece en `git status` ni en logs.
