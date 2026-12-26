# Contrato de la API

Fuente de verdad: [openapi/v1.yaml](openapi/v1.yaml). El código genera un documento equivalente con los decoradores de Swagger y lo expone en `/docs` (Swagger UI), `/docs/openapi.json` y `/reference` (Scalar). Versión de URL: `/v1`. Decisión: [ADR 0004](adr/0004-api-versionada-en-v1.md) y [ADR 0009](adr/0009-swagger-y-scalar-sincronizados.md).

El frontend [colegio-podologos-jujuy-web](https://github.com/Samas1503/colegio-podologos-jujuy-web) es el primer cliente. La matriz de qué rol llama a qué endpoint está en [matriz-endpoints-roles.md](matriz-endpoints-roles.md), con un test que la hace cumplir.

## Cómo se llama

- Base local: `http://localhost:3001`.
- Sonda: `GET /health` → 200 con `status: "ok"` y `service: "gestion-profesionales-api"`.
- Negocio: prefijo `/v1`.
- Sesión: `Authorization: Bearer <jwt>`. En desarrollo local el token sale de `POST /v1/auth/dev/sesion` (ver README). En producción el token sale de `POST /v1/auth/ingreso` con `identificador` (username, DNI o correo) y `contrasena`; el driver `propio` firma un JWT HS256 con vencimiento de 8 horas. `AUTH_DRIVER=supabase` sigue siendo un stub.
- **`X-Tenant-Slug`**: header selector de tenant. Solo elige a cuál de los tenants del usuario se entra; el servidor verifica la membresía y devuelve 403 si el usuario no pertenece. No es una prueba de identidad. Se puede omitir cuando el usuario tiene un solo tenant.
- Rutas públicas de un tenant: `/v1/publico/{tenantSlug}/...` y `GET /v1/verificacion/{token}`. El slug público se resuelve en el servidor con `app.tenant_id_por_slug`.

Los nombres de JSON van en camelCase. Las columnas de Postgres van en snake_case. Los `operationId` están en inglés.

## Errores: problem+json

Los errores siguen RFC 9457 con `content-type: application/problem+json`: `type`, `title`, `status`, `detail` y el código de dominio (`codigo`) cuando corresponde. El filtro global convierte las excepciones de dominio, de validación y los errores inesperados a este formato.

| Código | Cuándo                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------- |
| 400    | Validación del cuerpo o de los parámetros                                                                            |
| 401    | Token ausente, inválido o vencido en una ruta autenticada (`NO_AUTENTICADO`)                                         |
| 403    | El rol no tiene el permiso (`SIN_PERMISO`) o pide `incluirEliminados` sin autorización                               |
| 404    | No existe en este tenant. No se dice si existe en otro                                                               |
| 409    | Conflicto de negocio: `TIENE_DEPENDENCIAS`, `NO_ESTA_ELIMINADO` o cuerpo de idempotencia distinto                    |
| 428    | Falta `Idempotency-Key` en una mutación que la exige: reserva pública de turnos o solicitud pública de matriculación |
| 429    | Límite de velocidad del throttler                                                                                    |

## Headers de plataforma

- **`Idempotency-Key`** (UUID) en las mutaciones que la declaren. Es **obligatoria** en `POST /v1/publico/{tenantSlug}/turnos` y en `POST /v1/publico/{tenantSlug}/solicitudes-matriculacion`; si falta, responden `428 IDEMPOTENCIA_REQUERIDA`. La emisión de credencial la admite como opcional: si se envía, la respuesta queda guardada 24 horas en `idempotencia`; repetir la misma clave en la misma ruta con el mismo cuerpo devuelve la respuesta original y el mismo key con cuerpo distinto da 409. La reserva pública usa el mismo mecanismo de replay/conflicto dentro del tenant resuelto por el slug.
- **`X-Request-Id`**: la API devuelve el id de la request en cada respuesta para correlacionar con logs y auditoría.

## Paginación: cursor

Los listados devuelven `Pagina`: `{ datos: [...], siguienteCursor: string | null }`. El cursor es opaco, firmado con HMAC (`CURSOR_SECRET`), y se pasa como query param `cursor` junto con `limite`. No hay paginación por offset en las rutas nuevas.

## Cache-Control de las rutas públicas

- Padrón y perfiles públicos (`/v1/publico/{tenantSlug}/padron`, `/profesionales/...`): `Cache-Control: public, max-age=60`.
- Contenidos públicos: `Cache-Control: public, max-age=300`.
- Las rutas de administración de contenidos, documentos, formación y credenciales declaran `no-store`; no es una cabecera global de todas las respuestas autenticadas.

## Borrado lógico y restaurar

El `DELETE` de contenidos y de formación es un borrado lógico (`eliminado_en`, `eliminado_por`, `motivo_eliminacion`), nunca físico: la RLS y el `REVOKE DELETE` a `app_user` lo garantizan. Restaurar: `POST .../restaurar`. El listado administrativo de contenidos admite `incluirEliminados=true` solo para presidencia, secretaría y administrador de la institución; cualquier otro rol que lo pida recibe 403. Errores específicos: `TIENE_DEPENDENCIAS` (409, padre con hijos vigentes) y `NO_ESTA_ELIMINADO` (409).

## Auditoría

Las requests de la API de negocio quedan registradas en la auditoría del schema tenant correspondiente (método, plantilla de la ruta — nunca la URL cruda —, status, resultado, IP, user agent); los eventos sin tenant van a `public.auditoria_plataforma`. Quedan excluidas `/health`, `/docs` y `/reference`. Además se registran los eventos de dominio con su diff, encadenados por hash. El cliente no tiene que hacer nada; sí le sirve saber que las acciones administrativas quedan asentadas con quién y cuándo.

## Qué no viaja

La verificación y el padrón no incluyen documento, teléfono, mail, domicilio, lugar de atención exacto ni el JSON del legajo, ni `userId`. El padrón público ni siquiera expone el `id` interno del profesional. Los datos personales del legajo (DNI, fecha de nacimiento, contacto) solo salen para los roles con permiso en la administración o para el profesional sobre su propio legajo; cuando la respuesta los incluye, la lectura se audita.

Decisión objetivo 2026-12-26 todavía no implementada en el contrato: padrón y perfil público agregarán `localidad: string | null` como dato minimizado. Esa decisión no habilita a exponer `lugarAtencion` completo, dirección exacta, domicilio, modalidad de atención a domicilio ni la declaración jurada interna.
