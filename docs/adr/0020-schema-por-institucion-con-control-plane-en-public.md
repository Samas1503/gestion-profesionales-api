# ADR 0020 — Schema por institución con control plane en `public`

> Actualización del 2026-12-10: el punto 11 sobre nombres `tenant_<uuidhex>` quedó reemplazado por [ADR 0021](0021-nombres-legibles-de-schemas-tenant.md). La convención vigente es `tenant_<slug_seguro>_<uuid12>`; el resto de esta ADR sigue vigente.

- Estado: aceptada e implementada el 2026-12-10 en la rama `dev` (ver «Notas de implementación»)
- Fecha: 2026-12-10

## Contexto

[ADR 0002](0002-multitenant-y-rls.md) adoptó una base compartida con todas las tablas de negocio en `public`, aisladas por `tenant_id` y RLS. El responsable pidió evaluar una distribución distinta: un schema por institución, auditorías separadas y en `public` solo información global. PA-0.12 quedó cerrada el 2026-12-10 con estas respuestas:

- el aislamiento requerido es **lógico**, no físico ni PITR independiente;
- los roles globales quedan en `public`;
- cada usuario de la aplicación debe tener acceso efectivo solo a la institución a la que pertenece; solo un administrador de plataforma puede operar entre instituciones;
- las instituciones esperadas son pequeñas: normalmente hasta unos 50 asociados, aunque alguna puede escalar; como mínimo pueden tener 1 o 2;
- exportaciones, bajas, retención y respaldos pueden tener políticas distintas por institución.

No hay producción ni datos reales todavía, por lo que el cambio puede hacerse antes de una migración online compleja. La evaluación completa está en [análisis 08](../analisis-y-diseno/08-schema-por-institucion.md). Neon no recomienda schema-per-user como patrón general de SaaS porque no da aislamiento físico ni restauración independiente; igualmente se adopta porque el requisito explícito es separación lógica fuerte de datos y auditorías, no aislamiento físico.

## Decisión

1. Se adopta **schema por institución** dentro de una misma base Postgres/Neon. Esta decisión reemplaza la parte de ADR 0002 que ubicaba las tablas de negocio compartidas en `public`.
2. La arquitectura queda dividida en control plane y data plane:
   - `public`: control plane, identidad, catálogos globales, autorización, auditoría de plataforma, índices de ruteo y facturación de plataforma;
   - `app`: helpers, funciones internas y registro de migraciones;
   - `tenant_<uuidhex>`: datos operativos y auditoría de cada institución.
3. `public` conserva como control plane:
   - `tenants`, incluido `schema_nombre` y estado de provisión;
   - `usuarios` e `usuario_institucion`, con el estado mínimo necesario para resolver acceso;
   - catálogos `roles`, `permisos`, `rol_permiso` y las asignaciones de roles por tenant. La nomenclatura física final es `public.membresias` con una fila por rol; `usuario_rol` no existe;
   - `roles_plataforma`;
   - catálogos globales de negocio, por ejemplo CIE-10;
   - `auditoria_plataforma` y los índices opacos de ruteo para tokens públicos que no llevan tenant en la URL.
4. La excepción anterior es deliberada: las asignaciones de roles quedan en `public` porque pertenecen al control plane de autorización. No se mueven dentro del schema tenant. El historial detallado de validaciones y la configuración operativa específica sí pertenecen al tenant cuando no sean necesarios para resolver acceso.
5. Cada schema tenant contiene solo los packs de tablas implementados/habilitados: núcleo, legajos, portal, agenda, integraciones, historia clínica y finanzas operativas. No se crean por adelantado tablas muertas de etapas futuras.
6. Las tablas tenant conservan `tenant_id` como invariante y defensa en profundidad, con FK compuestas, RLS y un CHECK fijo del UUID del tenant generado por el template. El schema no reemplaza RLS.
7. “Cada usuario solo accede a su schema” significa aislamiento efectivo a nivel aplicación: el usuario solo puede operar en un tenant si tiene membresía validada, el servidor resuelve el schema desde esa membresía y la transacción fija tenant/schema/roles. **No** se crea un login de Postgres por usuario final ni se depende de permisos individuales de base para cada persona.
8. El runtime sigue usando un único rol `app_user`. Como ese rol necesita ejecutar en todos los schemas, el schema por sí solo no es una frontera de privilegios de base. La defensa real sigue siendo la combinación de resolución de membresía, contexto transaccional, RLS, permisos, grants sin `CREATE` y tests de aislamiento.
9. En el plano de base, el único actor que puede administrar todos los schemas es el rol owner/migración, usado para provisión, migraciones y operación; nunca es rol runtime. En el plano de aplicación, el “superusuario” se mapea a `administrador_plataforma`: es el único rol que puede operar cross-tenant, y solo dentro de las funciones de plataforma que se definan; no obtiene acceso automático al negocio clínico u operativo de un tenant.
10. La auditoría se divide:
    - `<tenant>.auditoria` para acciones y requests resueltos a esa institución;
    - `public.auditoria_plataforma` para eventos sin tenant, cross-tenant, autenticación inicial, tenant inexistente y administración de plataforma.
      Esto actualiza parcialmente ADR 0013: la cobertura global, append-only, minimización y trazabilidad siguen vigentes, pero ya no hay una única tabla física de auditoría para todos los tenants.
11. Los schemas se llaman `tenant_<uuidhex>`, no por slug. El cliente nunca envía un schema. El servidor resuelve slug o token opaco a `tenant_id + schema_nombre` y fija `search_path` solo dentro de la transacción.
12. La verificación de credenciales y el callback OAuth que no tienen tenant en la ruta usan índices globales mínimos por hash: `hash(token/state) → tenant_id`. Esos índices no guardan secretos ni payloads.
13. Las políticas de exportación, baja, retención y respaldo son configurables por institución en el schema tenant/control plane según corresponda. Para cumplirlas no alcanza el PITR de Neon, que es por branch y común a todos: hace falta un mecanismo de exportación lógica por schema, con calendario, custodia, cifrado y retención propios. La custodia y retención exactas siguen bajo PA-0.4.
14. La implementación debe hacerse antes de producción y antes de cargar datos reales, siguiendo las fases del análisis 08: infraestructura de schemas, template/auditoría, refactor, corte y endurecimiento operativo.

## Consecuencias

- ADR 0002 queda reemplazada como decisión de ubicación física de datos de negocio. Sus principios de `tenant_id`, FK compuestas, RLS y prohibición de `service_role` se conservan.
- ADR 0013 queda parcialmente actualizada: la auditoría sigue siendo global en cobertura, pero se separa físicamente entre tenants y plataforma. La etapa 6 no debe asumir una única `public.auditoria` compartida.
- ADR 0015 sigue vigente para usuarios, roles y permisos; las asignaciones de roles permanecen en control plane por decisión expresa. La resolución de `profesional_id` debe adaptarse porque `profesionales` será tabla tenant.
- No hay cambio inmediato de código, migraciones ni contrato. Mientras no se implementen las fases, la arquitectura vigente en código sigue siendo la compartida actual y los documentos deben distinguir estado actual de destino. (Nota temporal: esta consecuencia describe el momento de la decisión; las fases 1 a 4 se implementaron el mismo 2026-12-10 —ver «Notas de implementación» más abajo— y el contrato efectivamente no cambió.)
- El runtime no cumple el aislamiento por permisos individuales de Postgres; lo cumple por autorización de aplicación más RLS. Si en el futuro se exige aislamiento de privilegios de base por usuario/institución, esta decisión no alcanza y habría que evaluar database/project-per-tenant.
- El volumen chico por institución reduce el beneficio de schemas para performance; la motivación es organización, separación y ciclo de vida. El riesgo de escala depende principalmente de la cantidad de instituciones y del fan-out de migraciones. Si se superan centenares de instituciones activas o el fan-out se vuelve costoso, debe reevaluarse project-per-tenant.
- La provisión de tenants requiere un control plane privilegiado: `app_user` nunca crea schemas.
- Las migraciones tenant son fan-out por schema y requieren versionado por tenant, canary, detección de drift y recuperación de fallas parciales.
- Los backups por institución requieren exportador lógico propio. Eliminar un schema tampoco borra inmediatamente sus datos de backups, snapshots o WAL retenidos.
- Los documentos de etapas 0, 2 y 6 que asuman una única tabla compartida de auditoría o tablas de negocio en `public` deberán ajustarse al implementar la migración; esta ADR manda sobre esas partes.

## Alternativas descartadas

- Mantener todas las tablas de negocio en `public` con RLS: suficiente para seguridad y más simple, pero no cumple el requisito explícito de separar las tablas y auditorías de cada institución en estructuras propias.
- Project/database-per-tenant: da aislamiento físico, PITR y compute independientes, pero excede el nivel de aislamiento pedido y agrega catálogo de conexiones, credenciales, pools y migraciones federadas. Puede reevaluarse si cambia el requisito.
- Rol login de Postgres por usuario final o por institución: acercaría el aislamiento a permisos de base, pero exige credenciales/pools por tenant o usuario y gran parte de la complejidad de database-per-tenant sin sus ventajas. Además Postgres no conoce usuarios finales de la aplicación.

## Notas de implementación (2026-12-10)

La decisión se implementó el mismo día en la rama `dev`, antes de la demo de la fase 1 y sin datos reales. Lo verificado no cambia la decisión; estas notas registran cómo quedó concretada:

1. **Líneas de migración.** La línea activa es `db/migrations/global/*.sql` (control plane, registro en `app.migraciones_globales`) y `db/migrations/tenant/*.sql` (templates por tenant con placeholders `{{schema}}`/`{{tenant_id}}`, registro en `app.migraciones_tenant`). La línea anterior de `supabase/migrations/` quedó como referencia legacy histórica y no se aplica más. `src/cli/migrar.ts` (`npm run db:migrate`) aplica las globales, sincroniza la matriz de permisos, provisiona los tenants pendientes y hace el fan-out de migraciones tenant en activos y suspendidos sin reactivar a los suspendidos; `scripts/apply-migrations.sh` es el camino equivalente por psql para CI/operación y `scripts/db-smoke.sh` verifica aislamiento A/B, CHECK/RLS, padrón, credencial y ruteo. CI corre ambas verificaciones en Postgres 16 y 18.
2. **Control plane real.** `public` quedó con `tenants` (con `schema_nombre` y `estado_provisionamiento`), `usuarios`, `usuario_institucion`, `membresias`, `roles`/`permisos`/`rol_permiso`, `roles_plataforma`, `auditoria_plataforma` y `ruteo_credenciales`. Los catálogos clínicos globales (CIE-10) no existen todavía porque la etapa 4 no se implementa en este entregable.
3. **Configuración fuera de `public`.** `public.tenants.configuracion` no se crea ni se escribe en la línea nueva: la configuración operativa vive en `<schema>.configuracion(datos)`. La migración de cuarentena respalda la columna legacy en `legacy_pre_adr0020.tenants_configuracion_respaldo` y luego la quita de `public.tenants`.
4. **Data plane real.** Los templates implementados al 2026-12-23 son los packs núcleo (`configuracion`, `auditoria`, `idempotencia`, `validaciones_registro_usuario`), legajos (`profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales`), portal (`contenidos`), archivos, agenda/notificaciones/portal del paciente, integración de calendario y tablas de solicitudes/sugerencias/precargas. No existen packs de historia clínica ni finanzas: esas etapas no están implementadas y el análisis 08 prohibía crear tablas muertas por adelantado.
5. **Resolución de contexto.** Los drivers PGlite/Neon resuelven `tenant_id` → `public.tenants.schema_nombre` dentro de la transacción, exigen `estado_provisionamiento = 'activo'`, ejecutan `SET LOCAL ROLE app_user` y fijan `search_path` transaccional `<schema>,app,public`; sin tenant queda `app,public`. Un tenant sin schema activo produce `ErrorTenantSinSchema`, traducido a HTTP 503. `app.tenant_id_por_slug` y `app.membresias_de_usuario` solo resuelven tenants activos.
6. **Funciones activas.** Las funciones públicas de tenant (`padron_publico`, `perfiles_publicos`, `perfil_publico`, `formaciones_publicas`, `contenidos_publicos`, `contenido_publico`, `verificar_credencial`) se generan dentro de cada schema tenant por el template, no en `app`. `app.membresias_de_usuario` devuelve tenant/slug/nombre/schema/rol **sin `profesional_id`**: como `profesionales` es tabla tenant, el guard lo resuelve en una consulta separada dentro del schema por `user_id`, habilitada por una política bootstrap.
7. **Auditoría separada.** La auditoría operativa vive en `<schema>.auditoria` y se escribe llamando a `registrar_auditoria` sin calificar: con tenant resuelve la función del schema tenant; sin tenant resuelve `app.registrar_auditoria`, que escribe en `public.auditoria_plataforma`. No existe `public.auditoria` en la línea nueva.
8. **Políticas `*_definidor` y rol operativo.** Las funciones `SECURITY DEFINER` llevan políticas `*_definidor` para no depender implícitamente de privilegios del owner al leer tablas forzadas por RLS. Esto no convierte a cualquier rol en migrador: provisión, seed, importación y fan-out son operaciones administrativas que deben correr con el rol owner/migración de la branch, con ownership/bypass suficiente para escribir control plane y schemas tenant. Ese rol nunca es runtime; `app_user` sigue sin esos privilegios.
9. **Tests de arquitectura.** `test/architecture/adr-0020-schemas.spec.ts` prohíbe en `src/` las referencias `public.<tabla tenant>` y `public.auditoria`, para que ningún camino nuevo vuelva a depender del schema compartido.
10. **Sin copia de datos legacy.** Las tablas de la línea compartida anterior **no se copian** a los schemas tenant: no hay migración de datos entre líneas. En el corte de 2026-12-10 no existía producción ni datos reales y la operación correcta en desarrollo fue descartar la base vieja, reprovisionar y sembrar datos ficticios. **Actualización 2026-12-23:** esa reprovisión ya no es una operación aplicable a producción, porque `main` contiene datos reales. Cualquier rescate histórico o cambio destructivo futuro exige plan de copia, verificación y aprobación operativa.
11. **Sin cambios de contrato.** La implementación no agregó ni modificó endpoints, DTOs ni `docs/openapi/v1.yaml`: el ruteo por schema es interno del servidor y el índice `public.ruteo_credenciales` sostiene la verificación de QR sin tenant en la URL, como prevé el punto 12 de la decisión.
12. **Endurecimiento posterior a auditoría.** Una migración tenant fallida ya no cambia el estado de un tenant activo ni suspendido: el CLI sale en error y el archivo pendiente se reintenta después; solo una provisión inicial/reintento queda en `error_provisionamiento`. Además `public.usuarios.estado` quedó sin `UPDATE` directo para `app_user`: la validación institucional usa `app.activar_usuario_validado`, que solo permite `pendiente → activo` en el tenant actual y nunca reactiva un `suspendido` global. La verificación pública de credenciales responde el mismo 404 uniforme aunque el tenant esté suspendido, para no revelar que el token existe.
13. **Neon verificado.** La branch cloud `dev` fue reprovisionada con la línea de schemas, incluida la migración de cuarentena legacy y la de endurecimiento de usuarios. En ese corte no se tocó `main`. **Actualización 2026-12-23:** `main` ya existe como producción inicial con datos reales y `dev` sigue reservada a datos ficticios; las migraciones se aplican manualmente y de forma gobernada en cada branch.
14. **Pendiente operativo.** Quedan fuera de esta implementación el exportador lógico por tenant con custodia/retención (PA-0.4), los runbooks de provisión/suspensión/reactivación/restauración, el monitoreo de drift entre schemas, el alta operativa real de tenants y una solución completa para la carrera de idempotencia concurrente. La matriz de permisos se sincroniza por `npm run db:migrate`; el camino psql es smoke de infraestructura, no bootstrap completo de la API.
