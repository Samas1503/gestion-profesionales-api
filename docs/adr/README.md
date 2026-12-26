# Decisiones de arquitectura

Registro de decisiones que ya están tomadas para este backend. Lo que sigue abierto está en [preguntas abiertas](../preguntas-abiertas.md), no acá.

| ADR                                                | Decisión                                                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [0001](0001-nestjs-como-framework.md)              | NestJS como framework HTTP                                                                      |
| [0002](0002-multitenant-y-rls.md)                  | Un schema compartido, `tenant_id` y RLS (reemplazada en parte por 0020)                         |
| [0003](0003-supabase-auth-y-jwt.md)                | Supabase Auth y JWT, sin `user_metadata` para autorizar (camino operativo reemplazado por 0028) |
| [0004](0004-api-versionada-en-v1.md)               | Contrato bajo `/v1`                                                                             |
| [0005](0005-proveedores-de-notificacion.md)        | WhatsApp y email detrás de una interfaz                                                         |
| [0006](0006-turnos-sin-superposicion.md)           | Una ocupación por hueco, con restricción de exclusión                                           |
| [0007](0007-arquitectura-mvc-en-capas.md)          | MVC en capas por módulo                                                                         |
| [0008](0008-neon-como-base-postgres.md)            | Neon como base Postgres de negocio                                                              |
| [0009](0009-swagger-y-scalar-sincronizados.md)     | Swagger y Scalar sincronizados con el contrato                                                  |
| [0010](0010-codificacion-cie10-para-afecciones.md) | CIE-10 como codificación de las afecciones podológicas                                          |
| [0011](0011-tiempo-real-con-sse.md)                | Tiempo real con SSE y sondeo del servidor                                                       |
| [0012](0012-drivers-de-base-y-de-autenticacion.md) | Drivers de base (`DB_DRIVER`) y auth (`AUTH_DRIVER`; valores actualizados por 0028)             |

Formato: contexto, decisión, consecuencias. Una decisión nueva se agrega como el siguiente número. No se reescribe una ADR aceptada: si cambia, se marca como reemplazada y se escribe otra.

### Decisiones del 2026-12-09

La 0012 (drivers de base y de auth) la agrega `feat/fase-1`.

| ADR                                                                 | Decisión                                                                      |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [0013](0013-auditoria-global.md)                                    | Auditoría global de toda acción, append-only (ubicación actualizada por 0020) |
| [0014](0014-borrado-logico.md)                                      | Borrado lógico en todas las tablas, sin DELETE físico                         |
| [0015](0015-usuarios-roles-permisos.md)                             | Usuarios, roles por tenant, permisos `recurso.accion`                         |
| [0016](0016-codigo-interno-de-afecciones.md)                        | Código interno de afecciones del Colegio, complementario del CIE-10           |
| [0017](0017-driver-neon-con-pg-y-sin-driver-supabase.md)            | Driver Neon con `pg`; sin driver Supabase de base                             |
| [0018](0018-postgres-18-en-neon-administrado-por-vercel.md)         | Postgres 18 en el recurso Neon administrado por Vercel                        |
| [0019](0019-google-calendar-por-profesional-y-cifrado-de-tokens.md) | Google Calendar por profesional, OAuth y cifrado envelope de tokens           |

### Decisión del 2026-12-10

| ADR                                                                | Decisión                                                              |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [0020](0020-schema-por-institucion-con-control-plane-en-public.md) | Schema por institución, control plane en `public` y data plane tenant |
| [0021](0021-nombres-legibles-de-schemas-tenant.md)                 | Schemas tenant legibles `tenant_<slug_seguro>_<uuid12>`               |

### Decisiones del 2026-12-14 (reunión del 13/12 con el Colegio)

| ADR                                                               | Decisión                                                                                        |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [0022](0022-especialidades-diferidas-en-perfiles.md)              | Especialidades diferidas en los perfiles: al inicio todos ejercen podología general             |
| [0023](0023-cuenta-de-google-por-matriculado.md)                  | Cada matriculado tiene un usuario automático con ingreso por cuenta de Google                   |
| [0024](0024-quejas-y-sugerencias-solo-directivos.md)              | Quejas y sugerencias visibles solo para directivos                                              |
| [0025](0025-dictado-por-voz-con-ia-propia-post-etapa-6.md)        | Dictado por voz de la historia clínica con IA propia de cada profesional, después de la etapa 6 |
| [0026](0026-tipos-de-turno-configurables-por-profesional.md)      | Tipos de turno y duraciones configurables por profesional                                       |
| [0027](0027-dominio-propio-requerido-para-credenciales-reales.md) | Las credenciales con datos reales se generan recién con el dominio propio del Colegio           |

### Decisiones implementadas después del lanzamiento inicial

| ADR                                                                     | Decisión                                                                                                             |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [0028](0028-autenticacion-propia-con-identificador-y-contrasena.md)     | Autenticación productiva propia con username/DNI/correo y contraseña argon2id; reemplaza el camino operativo de 0003 |
| [0029](0029-almacenamiento-privado-en-cloudflare-r2.md)                 | Archivos detrás de driver interno, disco local solo fuera de producción y bucket privado Cloudflare R2               |
| [0030](0030-ciclo-de-estados-y-politica-de-cancelacion-de-turnos.md)    | Ciclo canónico de seis estados de turno y marco parametrizable de cancelación; implementación pendiente              |
| [0031](0031-validacion-manual-de-pacientes-y-migracion-desde-geblix.md) | Validación manual del profesional propio y migración completa desde Geblix; implementación/operación pendientes      |
| [0032](0032-localidad-publica-y-declaracion-jurada-de-atencion.md)      | Localidad pública minimizada y declaración jurada interna de consultorio/s o tratamientos a domicilio                |
