# ADR 0014 — Borrado lógico en todas las tablas de negocio

- Estado: aceptada
- Fecha: 2026-12-09

## Contexto

El responsable pidió que «eliminar» nunca pierda datos: toda tabla de la base necesita borrado lógico, restauración autorizada, auditoría y compatibilidad con PGlite, Postgres 16 y Neon. La única excepción es `public.auditoria`, append-only por definición.

La fundación ya otorga `DELETE` a `app_user` en algunas tablas y las etapas tienen reglas distintas: los legajos no se borran (RN-1.3), los contenidos sí tienen `DELETE` auditado, los bloqueos tienen `DELETE`, y la historia clínica es inalterable por la Ley 26.529. Además, las claves únicas actuales impedirían volver a cargar una matrícula, documento o código después de un borrado lógico.

La defensa tiene que vivir en la base y en el repositorio de la API. Un filtro manual por endpoint sería fácil de olvidar; un borrado físico en cascada rompería la trazabilidad.

## Decisión

- Toda tabla de `public` salvo `auditoria` lleva `eliminado_en timestamptz NULL`, `eliminado_por uuid NULL` y `motivo_eliminacion text NULL`, con un CHECK de coherencia: `eliminado_en` y `eliminado_por` son ambos nulos o ambos no nulos.
- Una migración agrega el helper SQL `app.agregar_borrado_logico(tabla regclass)`. Las migraciones lo ejecutan tabla por tabla para crear columnas, CHECK, políticas y revocaciones con una sola convención. La aplicación usa además un repositorio base que filtra `eliminado_en IS NULL` por defecto.
- La visibilidad tiene defensa en profundidad: política RLS `RESTRICTIVE` para `SELECT` y `UPDATE` con `eliminado_en IS NULL OR app.incluir_eliminados()`. `app.incluir_eliminados()` lee `current_setting('app.incluir_eliminados', true)`, activado con `set_config(..., true)` por el servidor solo dentro de la transacción y después de verificar `<recurso>.restaurar` o `eliminados.ver`.
- Se revoca `DELETE` y `TRUNCATE` a `app_user` en todas las tablas. No existe borrado físico desde la API. La purga legal o por retención es un procedimiento futuro, documentado, ejecutado fuera de la aplicación y solo por administradores autorizados.
- Todo `DELETE` HTTP existente o futuro significa borrado lógico y responde `204`. La restauración usa `POST /v1/<recurso>/{id}/restaurar`. Los listados y detalles autenticados pueden aceptar `incluirEliminados=true` solo para roles autorizados; sin permiso responden `403`.
- Las restricciones únicas de negocio reutilizables se convierten en índices únicos parciales `WHERE eliminado_en IS NULL`. Las claves primarias, claves técnicas de referencia, tokens de seguridad e idempotencia conservan unicidad total.
- La conciliación por dominio queda fijada en [el anexo de borrado lógico](../specs/etapa-0-anexo-borrado-logico.md): los legajos no tienen `DELETE` (RN-1.3 sigue vigente), los contenidos y bloqueos se borran lógicamente, y los registros clínicos append-only tienen las columnas por consistencia pero un trigger rechaza marcarlas.
- Toda eliminación y restauración se audita en `public.auditoria` como `<recurso>.eliminar` o `<recurso>.restaurar`, con actor, roles, timestamp, IP, request y motivo operativo en `detalle`, sin contenido clínico ni datos personales innecesarios.

## Consecuencias

- La migración inicial no se edita. Una migración nueva agrega columnas y políticas a las tablas existentes; cada migración posterior ejecuta el helper al crear una tabla.
- Los `ON DELETE CASCADE` físicos dejan de ser el mecanismo de negocio. Las dependencias se resuelven con soft-cascade explícita o con `409 ELIMINACION_BLOQUEADA`.
- `ocupaciones_agenda` es una proyección de turnos y bloqueos: sus filas se conservan y se invalidan con un estado propio de proyección (`vigente`), porque la invalidez puede originarla el sistema y no siempre hay un usuario para `eliminado_por`. La exclusión contra superposición ignora filas no vigentes o eliminadas. Los triggers que hoy usan `DELETE` físico tienen que cambiar antes de revocar ese privilegio.
- La restauración puede fallar por una clave única recreada, por dependencias eliminadas o por un hueco de agenda ocupado; es un `409` explícito, no una operación automática destructiva.
- El requisito convive con append-only: entradas, fichas, afecciones y evoluciones clínicas no se borran ni lógicamente; se corrigen por entradas o eventos de anulación. Lo mismo se mantiene para movimientos económicos hasta cerrar su forma de corrección.
- El frontend puede ofrecer «eliminar» con confirmación y «restaurar» solo a roles autorizados. El público nunca ve filas eliminadas.
- Las pruebas de RLS y de contrato tienen que cubrir tanto el filtro por defecto como la activación transaccional de `incluirEliminados`. Un endpoint que active el setting sin autorización sería una vulnerabilidad.

## Alternativas descartadas

- Borrado físico con respaldo externo: no permite restauración operativa y complica custodia de datos sensibles.
- Filtrar solo en repositorios TypeScript: un endpoint olvidado o una función SQL podría exponer eliminados; por eso se suma RLS restrictiva.
- Mover filas a tablas espejo de eliminados: duplica schema, rompe FKs y hace difícil restaurar relaciones.
- Cascada física de Postgres: pierde los hijos y no registra una decisión de dominio por recurso.
