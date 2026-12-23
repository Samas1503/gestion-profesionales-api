# ADR 0014 — Borrado lógico en tablas de negocio

- Estado: aceptada como invariante de negocio; implementación parcial al 2026-12-23
- Fecha: 2026-12-09

## Contexto

El responsable pidió que «eliminar» nunca pierda datos: las operaciones de baja de negocio tienen que ser reversibles, auditadas y compatibles con PGlite, Postgres y Neon. La auditoría es append-only por definición y la historia clínica futura será inalterable por la Ley 26.529.

La fundación original otorgaba `DELETE` físico a `app_user` en algunas tablas y las etapas tienen reglas distintas: los legajos no se borran, los contenidos y formaciones sí tienen baja restaurable, y varias tablas técnicas no representan recursos restaurables. Además, las claves únicas de negocio no pueden impedir una recarga legítima después de una baja lógica.

## Decisión

- El borrado operativo de una entidad de negocio que pueda eliminarse es lógico, no físico: `eliminado_en`, `eliminado_por` y `motivo_eliminacion` dejan traza reversible sin ocultar la auditoría.
- Las filas eliminadas quedan ocultas por defecto en base y aplicación. La visibilidad para borrar/restaurar se habilita solo desde el servidor, dentro de una transacción y después de la autorización.
- El borrado físico queda fuera de la API para las tablas cubiertas. Cualquier purga legal o técnica es operación aparte, documentada y autorizada.
- La restauración no es destructiva: puede fallar con `409` si una clave vigente, una dependencia o una ocupación nueva entra en conflicto.
- Entidades append-only o legalmente inalterables no se borran: se corrigen con eventos/anulaciones posteriores.
- Los catálogos y proyecciones estrictamente técnicos pueden tener ciclo propio si no representan un recurso restaurable de negocio; esa excepción tiene que ser explícita en el modelo y en la migración.

## Implementación vigente al 2026-12-23

La implementación usa nombres distintos de los del diseño inicial:

- Helper de migración: `app.habilitar_borrado_logico(regclass)` (no `agregar_borrado_logico`). Agrega las tres columnas, crea la política restrictiva `<tabla>_vigentes` y revoca `DELETE` a `app_user` en la tabla procesada.
- Lectura de eliminados: `app.ver_eliminados()` devuelve verdadero cuando `app.ver_eliminados = 'on'`. El driver lo fija con `set_config(..., true)` cuando el service abre la transacción con `verEliminados: true`.
- Helpers TypeScript: `borrarLogico`/`restaurar` en `src/database/borrado-logico.ts`, con lista blanca cerrada de tablas. Hoy esa lista no cubre todas las tablas que físicamente tienen columnas; agregar una operación exige ampliarla de forma deliberada.
- Endpoints implementados de baja/restauración lógica: contenidos y formaciones. También hay baja lógica de sugerencias y retiro lógico de membresías/roles. No todo recurso con `DELETE` usa el mismo helper ni todo recurso con columnas expone restauración.

Cobertura física real por `app.habilitar_borrado_logico`:

- Control plane: `tenants`, catálogos de roles/permisos, `usuarios`, `usuario_institucion`, `membresias`, `roles_plataforma`.
- Tenant: `profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales`, `contenidos`, `pacientes`, `turnos`, `conexiones_calendario`, `sincronizaciones_calendario`, `solicitudes_matriculacion`, `solicitud_matriculacion_documentos` y `sugerencias`.

Excepciones y desviaciones verificadas:

- `auditoria`, `auditoria_plataforma` e historiales append-only no llevan borrado.
- `archivos`, `horarios`, `bloqueos`, `ocupaciones_agenda`, `notificaciones`, `acciones_turno`, `otp_paciente`, `conversaciones_chatbot`, `webhook_eventos`, `idempotencia`, índices de ruteo, secretos y outbox no llevan las tres columnas o no son recursos restaurables.
- La API reemplaza horarios con `DELETE` físico + inserción en la misma transacción y borra bloqueos físicamente. Los triggers de agenda también hacen `DELETE` físico de `ocupaciones_agenda`. Es una desviación de la invariante original, registrada como deuda; no debe extenderse a nuevas entidades de negocio.
- `ocupaciones_agenda` no tiene estado `vigente` ni borrado lógico: es una proyección reconstruida por triggers y una restricción de exclusión anti-solape.
- La política de vigentes es restrictiva para `SELECT`; los servicios además filtran explícitamente y abren `verEliminados` para las operaciones de baja/restauración. No asumir restauración genérica sin service, permiso y tests.

## Consecuencias

- Las operaciones nuevas de baja de negocio deben usar la convención y agregar migración, permiso, auditoría y tests. No copiar el atajo físico de agenda.
- Las restricciones únicas reutilizables deben ser parciales o estar diseñadas para coexistir con filas eliminadas; tokens, idempotencia y claves técnicas conservan unicidad total.
- `ON DELETE CASCADE` físico no es un mecanismo de negocio para entidades restaurables; las dependencias se resuelven con reglas explícitas o `409`.
- El frontend puede ofrecer «eliminar» y «restaurar» solo cuando el contrato del recurso lo implementa. El público nunca ve filas eliminadas.
- Las diferencias entre la invariante y la cobertura actual quedan como deuda documentada, no como licencia para nuevos borrados físicos.

## Alternativas descartadas

- Borrado físico con respaldo externo: no permite restauración operativa y complica custodia de datos sensibles.
- Filtrar solo en repositorios TypeScript: un endpoint olvidado o una función SQL podría exponer eliminados; por eso se suma RLS restrictiva.
- Mover filas a tablas espejo de eliminados: duplica schema, rompe FKs y hace difícil restaurar relaciones.
- Cascada física de Postgres: pierde los hijos y no registra una decisión de dominio por recurso.
