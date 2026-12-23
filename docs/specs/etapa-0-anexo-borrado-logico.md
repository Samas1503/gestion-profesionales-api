# Anexo de etapa 0 — Borrado lógico

Fecha original: 2026-12-09. Estado revisado contra implementación: **2026-12-23**. Complementa la [spec de etapa 0](etapa-0-fundacion-arquitectura.md) y [ADR 0014](../adr/0014-borrado-logico.md).

Este anexo ya no describe un diseño uniforme pendiente: separa lo implementado, las excepciones técnicas y las desviaciones que quedan como deuda. Para columnas exactas mandan `db/migrations/global/` y `db/migrations/tenant/`.

## 1. Objetivo vigente

Que una operación «eliminar» de negocio no destruya información reversible: la fila queda oculta por defecto, la baja y la restauración son auditadas, y la recarga de identificadores de negocio no queda bloqueada por una fila eliminada.

La invariante **no** significa que absolutamente toda tabla técnica tenga las mismas columnas ni que exista una API genérica de restauración. Auditoría e historiales son append-only; tokens, OTP, idempotencia, outbox, índices de ruteo y proyecciones tienen ciclo técnico propio.

## 2. Convención implementada

Las tablas procesadas con `app.habilitar_borrado_logico(regclass)` reciben:

- `eliminado_en timestamptz NULL`;
- `eliminado_por uuid NULL`;
- `motivo_eliminacion text NULL` con tope de longitud;
- política RLS restrictiva `<tabla>_vigentes` para `SELECT`, que oculta filas eliminadas salvo `app.ver_eliminados()`;
- `REVOKE DELETE` para `app_user` en esa tabla.

`app.ver_eliminados()` lee el setting transaccional `app.ver_eliminados`; vale solo cuando el driver lo fija en `'on'` con `set_config(..., true)`. No es una entrada del cliente ni sobrevive a la transacción.

Los helpers TypeScript de `src/database/borrado-logico.ts`:

- solo aceptan una lista blanca cerrada de tablas;
- marcan `eliminado_en/eliminado_por/motivo_eliminacion` con `UPDATE` parametrizado;
- restauran limpiando las tres columnas;
- deben ejecutarse en una transacción abierta con `verEliminados: true`;
- devuelven errores de dominio (`NO_ENCONTRADO`, `NO_ESTA_ELIMINADO`) sin exponer existencia cross-tenant.

El parámetro HTTP `incluirEliminados=true`, cuando un contrato lo acepta, no activa nada por sí solo: el service verifica autorización y recién entonces abre la transacción con `verEliminados`.

## 3. Cobertura física real

### Control plane

Tienen la convención: `tenants`, `roles`, `permisos`, `rol_permiso`, `usuarios`, `usuario_institucion`, `membresias` y `roles_plataforma`.

No todas exponen una operación HTTP de borrado. La operación implementada visible es el retiro de un rol de usuario, que marca la fila de `public.membresias`; reasignar el rol inserta una nueva fila vigente si no existe otra activa (la unicidad es parcial), sin un endpoint genérico de restauración.

### Schema tenant

Tienen la convención:

- legajo: `profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales`;
- portal: `contenidos`, `solicitudes_matriculacion`, `solicitud_matriculacion_documentos`, `sugerencias`;
- agenda/calendario: `pacientes`, `turnos`, `conexiones_calendario`, `sincronizaciones_calendario`.

Que una tabla tenga columnas no implica que exista endpoint de borrado/restauración. En particular, profesionales, documentos, credenciales, pacientes, turnos y solicitudes no tienen una API genérica de eliminación implementada.

## 4. Operaciones HTTP implementadas

| Recurso           | Baja                                                      | Restauración                                                      | Observaciones                                                                                         |
| ----------------- | --------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Contenidos        | `DELETE /v1/contenidos/{contenidoId}`                     | `POST /v1/contenidos/{contenidoId}/restaurar`                     | Borrado lógico auditado; listado administrativo admite `incluirEliminados` solo con autorización.     |
| Formación         | `DELETE /v1/profesionales/{profesionalId}/formacion/{id}` | `POST /v1/profesionales/{profesionalId}/formacion/{id}/restaurar` | Borrado lógico auditado por legajo.                                                                   |
| Sugerencias       | `DELETE /v1/sugerencias/{sugerenciaId}`                   | `POST /v1/sugerencias/{sugerenciaId}/restaurar`                   | Borrado/restauración con permisos específicos y minimización según rol.                               |
| Roles de usuario  | `DELETE /v1/usuarios/{userId}/roles/{rol}`                | no aplica como endpoint de restauración                           | Marca lógicamente la membresía retirada; la reasignación pasa por `POST /v1/usuarios/{userId}/roles`. |
| Bloqueos          | `DELETE /v1/agenda/bloqueos/{bloqueoId}`                  | no existe                                                         | **Desviación:** es borrado físico y libera la ocupación por trigger.                                  |
| Horarios          | `PUT /v1/agenda/horarios`                                 | no existe                                                         | **Desviación:** reemplaza la colección con `DELETE` físico de franjas previas e inserción de nuevas.  |
| Conexión Calendar | `DELETE /v1/integracion/calendario/conexion`              | reconexión por OAuth, no restauración de fila                     | Es desconexión de negocio/estado y revocación best-effort, no un borrado genérico.                    |

Los endpoints exactos y sus permisos mandan en `docs/openapi/v1.yaml` y en `src/modules/permisos/matriz.ts`.

## 5. Excepciones implementadas

No asumir `eliminado_en` en estas tablas sin mirar la migración:

- `archivos`: metadata de objetos físicos; no hay endpoint de eliminación de archivos ni ciclo restaurable implementado;
- `horarios` y `bloqueos`: ciclo físico actual, deuda frente a ADR 0014;
- `ocupaciones_agenda`: proyección anti-solape mantenida por triggers; no tiene `vigente` ni borrado lógico;
- `notificaciones`, `acciones_turno`, `otp_paciente`, `conversaciones_chatbot`, `webhook_eventos`, `idempotencia`: ciclo técnico, vencimiento, uso único o purga futura;
- `conexiones_calendario_secretos`, `oauth_inicios_calendario`, `sincronizaciones_calendario` en lo operativo: secretos/outbox no son recursos de restauración HTTP aunque algunas tablas tengan columnas por convención;
- `ruteo_credenciales`, `ruteo_oauth_calendario`: índices opacos de seguridad;
- `auditoria`, `auditoria_plataforma`, `validaciones_registro_usuario`: append-only.

## 6. Reglas para trabajo nuevo

1. Toda entidad nueva de negocio que admita baja reversible debe nacer con `app.habilitar_borrado_logico` salvo excepción técnica explícita en la migración.
2. No copiar el patrón físico de `horarios`/`bloqueos` a recursos nuevos. Es deuda registrada, no patrón.
3. Un `DELETE` HTTP nuevo de negocio debe ser lógico, auditado y autorizado; la restauración exige permiso específico y tests de RLS/contrato.
4. Las claves únicas reutilizables deben convivir con filas eliminadas (normalmente índice parcial) sin debilitar tokens, idempotencia ni claves técnicas.
5. Ninguna ruta pública acepta `incluirEliminados` ni devuelve eliminados.
6. Las funciones `SECURITY DEFINER` de lectura pública filtran explícitamente `eliminado_en IS NULL` cuando la tabla tiene borrado lógico.
7. La auditoría registra acción, recurso, actor, resultado, IP/request y motivo operativo permitido; no copia contenido clínico, secretos ni datos personales innecesarios.
8. Si se corrige la deuda de agenda, debe ser por migración y cambio de implementación aparte; este anexo solo documenta el estado.

## 7. Deudas verificadas

- La invariante original «todas las tablas» no se cumple de manera uniforme.
- `src/database/borrado-logico.ts` tiene una lista blanca más corta que la cobertura física y comentarios históricos sobre etapas; no es inventario completo.
- `horarios`, `bloqueos` y `ocupaciones_agenda` usan borrado físico por diseño implementado.
- Existen columnas de borrado en recursos sin operación de dominio que las use; no convertirlas en API sin análisis de dependencias.
- La purga/retención legal y la conciliación de objetos físicos de archivos siguen siendo operación pendiente.
