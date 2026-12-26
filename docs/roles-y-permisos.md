# Roles y permisos

Este documento explica el modelo conceptual. **No es la fuente ejecutable ni la tabla que hay que editar a mano.** La matriz real vive en `src/modules/permisos/matriz.ts`; [`docs/seguridad/matriz-roles-permisos.md`](seguridad/matriz-roles-permisos.md) se genera desde ella con `npm run docs:matriz` y [`docs/matriz-endpoints-roles.md`](matriz-endpoints-roles.md) se genera desde las rutas runtime. Si este texto difiere de esos artefactos, ganan la matriz TypeScript, el código y los documentos generados.

## Roles vigentes

| Rol                         | Ámbito     | Qué es en la implementación actual                                                                                                                                             |
| --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `presidencia`               | tenant     | Autoridad máxima de la institución; gestiona legajos/documentación/credenciales/contenidos, ve panel, auditoría, estadísticas y agendas en lectura                             |
| `secretaria`                | tenant     | Operación administrativa de legajos, documentación, credenciales, contenidos, solicitudes y validación de registros; lectura institucional de agendas                          |
| `tesoreria`                 | tenant     | Lectura operativa de legajos/documentos/tipos y estadísticas según matriz; gestión económica solo cuando se implemente la etapa 5                                              |
| `administrador_institucion` | tenant     | Administra usuarios, validaciones, roles y personal; lectura de credenciales, auditoría y estadísticas según matriz                                                            |
| `profesional`               | tenant     | Su legajo, datos personales propios, documentación propia, credencial propia, agenda, pacientes/turnos propios, integración de Calendar, archivos propios y quejas/sugerencias |
| `paciente`                  | tenant     | Rol lógico para acceso propio a turnos cuando exista una sesión/cuenta; el portal implementado hoy usa OTP sin cuenta persistente de paciente                                  |
| `administrador_plataforma`  | plataforma | Rol previsto para la etapa 6; existe como catálogo/base futura y no administra el negocio de los tenants                                                                       |
| público                     | —          | Sin autenticar: verificación, padrón/perfiles/contenidos publicados, reserva de turnos, portal OTP, solicitudes de matriculación y webhooks/callbacks técnicos                 |

Una misma persona puede tener más de un rol en un tenant y pertenecer a varios tenants. El público no tiene fila en tablas.

## Alcances y denegación

- **`si`**: acceso general dentro del tenant o del recurso público/plataforma, siempre sujeto a RLS y al endpoint concreto.
- **`propio`**: solo filas vinculadas al actor (`profesional_id` de la sesión, `user_id` propio o el vínculo definido por el recurso).
- **`no`**: denegado.
- **`a_definir`**: la decisión funcional sigue abierta. En la implementación equivale a denegado hasta que la matriz se actualice explícitamente.

La ausencia de fila en `rol_permiso` también es denegación. Ningún permiso se infiere por nombre de rol fuera de la matriz.

## Tres capas de autorización

1. **Guard HTTP.** Cada handler declara `@Publico()`, `@SoloAutenticado()` o `@RequierePermiso('recurso.accion')`. Sin declaración se deniega.
2. **Base/RLS.** Las tablas tenant tienen `tenant_id` con CHECK fijo y RLS habilitada/forzada; las funciones `SECURITY DEFINER` tienen políticas `*_definidor`. El rol runtime es `app_user`, sin bypass.
3. **Mapper/DTO.** Los datos personales, clínicos, internos, secretos y metadata operativa se recortan en la salida aunque el actor pueda leer la fila.

### Limitación conocida de alcance en colecciones

La metadata runtime usa `actoresConAcceso()` y no distingue `si` de `propio`. Por eso puede anunciar `profesional` en colecciones internas donde el service exige alcance general y termina respondiendo 403. Los casos actuales están documentados en el contrato y en el cerebro (por ejemplo colecciones de legajos, documentos y credenciales). Es deuda de metadata/generación, no un permiso real adicional.

## Permisos implementados por etapa

La lista exacta, descripciones y celdas por actor están en la matriz generada. Resumen orientativo:

### Etapa 0 — fundación

- Sesión y tenant actual: `sesion.leer`, `tenant.leer`.
- Usuarios y administración institucional: `usuario.leer`, `usuario.validar`, `usuario.asignar_rol`, `personal.designar`.
- Auditoría, eliminados y estadísticas: `auditoria.leer`, `eliminados.ver`, `estadistica.leer`.
- Archivos: `archivo.leer`, `archivo.crear`, con alcance propio para profesional donde corresponde.

### Etapa 1 — legajos y credencial

- Legajos y datos personales: `profesional.leer/crear/actualizar`, `datos_personales.leer`, `datos_personales.actualizar_propio`.
- Formación: `formacion.leer/crear/actualizar/eliminar/restaurar/validar`.
- Tipos y documentos: `tipo_documento.leer/crear/actualizar`, `documento.leer/crear/actualizar/presentar/revisar`.
- Operación: `panel.leer`, `profesional.exportar`.
- Credenciales y verificación: `credencial.leer/emitir/revocar`, `verificacion.consultar`, `padron.leer`.

Los permisos `*.eliminar/restaurar` que no tienen otorgamiento efectivo permanecen catalogados para completitud y deniegan por defecto.

### Etapa 2 — agenda

- Horarios y bloqueos propios: `horario.*`, `bloqueo.*`.
- Turnos: `turno.leer`, `turno.crear`, `turno.actualizar`.
- Pacientes y notificaciones: `paciente.leer/crear/actualizar`, `notificacion.leer`.
- Integración personal: `integracion.conectar`.

Presidencia y secretaría tienen lectura general de turnos, sin escritura. La reserva pública no exige cuenta, pero sí las validaciones, idempotencia y rate limit del endpoint.

### Etapa 3 — portal público

- Administración: `contenido.leer/crear/actualizar/eliminar/restaurar`.
- Lectura pública: `contenido_publico.leer`, `perfil_publico.leer`.
- Solicitudes de matriculación: `solicitud_matriculacion.registrar/leer/resolver`.
- Quejas y sugerencias: `sugerencia.registrar/leer/gestionar/restaurar`.

La publicación/despublicación es una actualización auditada del contenido, no un permiso separado en la matriz implementada.

### Etapas 4, 5 y 6

La matriz contiene permisos de diseño para economía y comisión por uso, pero esas etapas **no están implementadas**. Las rutas de finanzas son stubs denegados por defecto o no existen; los permisos no habilitan funcionalidad por sí solos. No implementar esas etapas sin orden explícita. La etapa 4 (historia clínica) está implementada en la rama `feat/etapa-4-historia-clinica` (PR abierta, sin mergear): su matriz quedó reconciliada con la spec (`historia.leer/escribir/exportar`, `consentimiento.*`, `plantilla_hc.*`, `catalogo_hc.ajustar`).

Cotejo 2026-12-26: la reconciliación anticipada en el cotejo 2026-12-24 quedó aplicada en la rama de la etapa 4 (`historia.escribir/exportar`, `consentimiento.*`, `plantilla_hc.*`, `catalogo_hc.ajustar` reemplazan a las filas preparatorias `historia.crear/actualizar` y `entrada_historia.*`; `afeccion_interna.*` queda para el anexo C, no implementado). En etapa 6 la matriz ya contiene `contrato_plataforma.*`, `factura_plataforma.*`, `solicitud_alta.*` y `reporte_uso.leer`; la spec vigente los reutiliza y solo marca la corrección de `solicitud_alta.leer` más la posible alta de `solicitud_alta.anular`.

### Etapas 7 a 10 — permisos conceptuales no incorporados

Las specs planificadas usan permisos conceptuales como `integracion_ia.conectar`, `dictado.usar`, `especialidad.gestionar` y `correo_institucional.leer/gestionar/configurar`. **No están incorporados a la matriz implementada ni habilitan ruta alguna.** Recién se agregan cuando la etapa correspondiente sea aprobada y se implemente, con endpoint × rol verificado. Mientras tanto, cualquier celda «A definir» en esas specs significa denegado por diseño.

## Identidad, membresía y tenant

- La autenticación productiva es la de [ADR 0028](adr/0028-autenticacion-propia-con-identificador-y-contrasena.md): username, DNI o correo + contraseña argon2id, JWT HS256.
- La autorización nunca sale de claims editables ni de metadata del token. El backend resuelve membresías validadas en control plane.
- `X-Tenant-Slug` solo selecciona una membresía autenticada; no prueba identidad ni pertenencia. Las rutas públicas llevan el slug en la ruta y el servidor resuelve el schema.
- Los roles se asignan por `membresias` dentro del tenant. `administrador_plataforma` se mantiene separado como rol de plataforma previsto.
- La vinculación `profesional_id` se resuelve dentro del schema tenant. Un usuario con rol profesional pero sin legajo vinculado recibe `403 PROFESIONAL_NO_VINCULADO` en rutas de alcance propio.

## Minimización transversal

- DNI, contacto, domicilio y datos personales solo salen cuando el permiso y el mapper lo permiten.
- Verificación pública y padrón no exponen documento, contacto, ids internos innecesarios ni JSON del legajo.
- Datos clínicos no existen en la implementación actual; cuando la etapa 4 se implemente, los roles administrativos no deben recibirlos por compartir endpoint.
- Auditoría y logs registran acciones, resultado e identificadores técnicos, nunca contraseñas, tokens, secretos, contenido de archivos ni valores personales/clínicos.

## Edición de la matriz

Para cambiar acceso real:

1. editar `src/modules/permisos/matriz.ts`;
2. sincronizar con `npm run db:migrate` en el entorno correspondiente;
3. regenerar documentos con `npm run docs:matriz` y el flujo de matriz endpoint × rol;
4. cubrir el cambio con tests de permisos, RLS y endpoint × rol;
5. documentar la decisión en cerebro/ADR si cambia el modelo y no solo una celda operativa.
