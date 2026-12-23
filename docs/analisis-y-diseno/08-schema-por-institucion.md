# 08 — Schema por institución

Estado: **decisión aceptada por [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md) e implementada el 2026-12-10** (ver «15. Notas de implementación»).\
Fecha: 2026-12-10.

Este documento analiza y detalla la distribución de un schema de base por cada institución registrada, manteniendo en `public` solo control plane y datos genuinamente globales, y evitando que se mezclen auditorías y datos específicos de instituciones. [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md) adoptó esta arquitectura: reemplaza la ubicación compartida de [ADR 0002](../adr/0002-multitenant-y-rls.md), actualiza parcialmente [ADR 0013](../adr/0013-auditoria-global.md) y confirma la permanencia de roles/asignaciones en control plane según [ADR 0015](../adr/0015-usuarios-roles-permisos.md). Las secciones 2 a 14 describen el análisis y el plan redactados antes de implementar; el estado real posterior está en la sección 15 y en las notas de implementación de la ADR.

## 1. Alcance del análisis

El objetivo del responsable es:

- una institución registrada = un schema propio;
- tablas mínimas y necesarias por institución;
- auditorías de una institución separadas en estructuras propias, sin mezclarse con las de otras;
- datos específicos de la institución separados;
- datos realmente globales en `public`.

Esto es una decisión arquitectónica mayor. No es renombrar tablas ni moverlas con `ALTER TABLE ... SET SCHEMA`: cambia autenticación, auditoría, resolución de tenant, migraciones, workers, backups, seeds, tests, funciones públicas y la provisión de nuevas instituciones.

## 2. Estado previo verificado antes de ADR 0020

La arquitectura de partida venía de ADR 0002:

- una sola base y schema `public` compartido;
- `tenant_id` en tablas de negocio;
- FK compuestas `(tenant_id, id)`;
- RLS habilitada y forzada;
- contexto por transacción con `app.current_tenant_id`;
- runtime como `app_user`, sin `service_role`.

Verificado contra migraciones y código al 2026-12-10, inmediatamente antes del corte:

1. Hay 29 tablas en `public`. Unas 21 son de negocio/auditoría/idempotencia de tenant; el resto es control de plataforma, identidad o catálogos.
2. `public.auditoria` mezcla hoy eventos de todos los tenants y admite `tenant_id` nulo para eventos de plataforma o sin tenant. Esto contradice el nuevo requisito de auditorías separadas.
3. Los repositorios SQL tienen referencias explícitas a `public.profesionales`, `public.documentos`, `public.contenidos`, etc. No basta cambiar `search_path`.
4. Varias funciones `SECURITY DEFINER` consultan tablas de negocio en `public`: padrón, perfiles, contenidos, verificación de credencial, membresías y auditoría.
5. `app.membresias_de_usuario` devuelve roles y además resuelve `profesional_id` leyendo `public.profesionales`. Si `profesionales` sale de `public`, ese flujo queda roto.
6. La verificación pública de credencial es `GET /v1/verificacion/{token}`, sin tenant en la ruta. Si `credenciales` se mueve a schemas, el token necesita un índice global de ruteo o un cambio de contrato.
7. El callback de Google Calendar tampoco tiene tenant en la ruta. Si los inicios OAuth se guardan en schemas, el `state` necesita el mismo tratamiento: índice global sin secretos que apunte al tenant.
8. Los workers del sistema no pueden hacer un único SQL global por tabla de negocio. Deben iterar tenants activos y abrir contexto por tenant.
9. Neon usa PgBouncer en modo transacción para el endpoint pooled. El estado de sesión no es portable entre transacciones; cualquier `search_path` dinámico tiene que ser transaccional. Las migraciones y dumps siguen yendo por conexión directa.
10. Neon restaura branches/bases completas. Un schema por tenant **no** da point-in-time recovery independiente ni aislamiento físico de cómputo/almacenamiento.
11. PGlite admite schemas y `search_path` transaccional; se verificó con una prueba local descartable.
12. La documentación de Neon reconoce schema-per-user como arquitectura posible, pero en general no la recomienda para SaaS salvo que el equipo ya la conozca, porque agrega riesgo operativo y no aprovecha PITR independiente. Su recomendación para aislamiento fuerte es project-per-tenant.

Referencias externas consultadas el 2026-12-10:

- [PostgreSQL — schemas y `search_path`](https://www.postgresql.org/docs/current/ddl-schemas.html)
- [PostgreSQL — `SET` y `SET LOCAL`](https://www.postgresql.org/docs/current/sql-set.html)
- [Neon — connection pooling](https://neon.com/docs/connect/connection-pooling)
- [Neon — multitenancy](https://neon.com/docs/guides/multitenancy)
- [Neon — instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore)

## 3. Evaluación objetiva

### 3.1 Qué problema resuelve y cuál no

Un schema es un namespace, no una frontera de seguridad: como el runtime seguiría usando un único rol `app_user` para todas las instituciones, `search_path` sería un mecanismo de ruteo y la autorización real seguiría dependiendo de RLS, permisos y contexto. Schema-por-institución sí mejora:

- separación lógica clara de tablas de cada institución;
- auditorías separadas por tenant;
- exportación lógica por schema con `pg_dump --schema`;
- borrado/archivado operativo por tenant, con cautela;
- detección de errores de mezcla de datos;
- límites claros para datos clínicos, agenda, legajos e integraciones.

Tampoco se propone un rol de conexión distinto por institución. Eso convertiría el schema en una frontera de privilegios más real, pero exigiría credenciales, pools y rotación por tenant: gran parte de la complejidad de database-per-tenant sin todas sus ventajas. La propuesta usa un solo `app_user` y trata el schema como ruteo/organización, con RLS como defensa.

No resuelve por sí solo:

- aislamiento físico: todos comparten disco, WAL, compute y fallas del mismo servicio;
- PITR independiente: Neon restaura la branch completa;
- aislamiento de performance/noisy neighbor;
- residencia regional por institución;
- cifrado por tenant;
- aislamiento de archivos en object storage ni de datos ya copiados a proveedores externos; esos recursos necesitan prefijos, credenciales y reglas propias;
- borrado definitivo inmediato: aunque se elimine un schema, backups, snapshots y WAL conservan datos hasta vencer su retención;
- separación de privilegios por rol de base: el mismo `app_user` sigue viendo todos los schemas si tiene `USAGE`;
- alta dinámica simple: crear schema exige privilegios elevados y fan-out de migraciones;
- seguridad sin RLS: `app_user` seguirá teniendo acceso potencial a todos los schemas.

### 3.2 Comparación de alternativas

| Alternativa                                | Aislamiento                               | Costo operativo                                                                    | Cuándo conviene                                                            |
| ------------------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Schema compartido actual + `tenant_id`/RLS | Lógico por fila                           | Bajo                                                                               | MVP y pocas instituciones; seguridad ya fuerte si RLS está bien verificada |
| Schema por institución                     | Lógico por schema, sin aislamiento físico | Alto: migraciones fan-out, `search_path`, provisión, funciones, tests              | Si la separación lógica/auditoría/exportación es un requisito explícito    |
| Base/proyecto Neon por institución         | Fuerte, con PITR y compute independientes | Muy alto: catálogo de conexiones, secretos/pools por tenant, migraciones federadas | Si se exige aislamiento físico, regional o restauración independiente      |

Conclusión de la evaluación: **schema-por-institución no era necesario solo para seguridad**, porque el modelo compartido ya aísla con RLS. Se adopta igualmente por decisión del responsable porque el requisito real es separación lógica fuerte de datos, auditorías y ciclo de vida por institución. El aislamiento queda explícitamente limitado a lo lógico: si en el futuro se exige aislamiento físico/regulatorio/PITR por institución, schema-per-tenant no alcanza y habrá que evaluar project-per-tenant. La integración actual de Neon administrada por Vercel ya mostró restricciones operativas para crear proyectos desde la CLI; esa alternativa exigiría además verificar permisos y automatización antes de considerarla viable.

## 4. Arquitectura objetivo propuesta

```mermaid
flowchart TD
  APP["API NestJS"] --> CP["Schema public control plane"]
  APP --> TA["tenant_&lt;uuid-a&gt; datos institución A"]
  APP --> TB["tenant_&lt;uuid-b&gt; datos institución B"]
  OPS["Worker/CLI de control plane"] --> CP
  OPS --> TA
  OPS --> TB
  INT["Schema app funciones internas y registro de migraciones"] -.-> CP

  subgraph PUBLIC["public: control plane y datos globales"]
    CP
  end

  subgraph DB["Una base Postgres/Neon"]
    PUBLIC
    TA
    TB
    INT
  end
```

### 4.1 Schemas

- `public`: control plane, identidad, catálogos globales, facturación de plataforma y auditoría de plataforma.
- `app`: funciones internas, helpers, registro de migraciones y objetos operativos. No expone datos de negocio.
- `tenant_<slug_seguro>_<uuid12>`: un schema por institución. `slug_seguro` es el slug del alta con `-` convertido en `_`; `uuid12` son los últimos 12 hex del UUID interno.

Ejemplo ficticio: `tenant_colegio_demo_b_000000000002`. Es inmutable, legible, único y cabe en el límite de 63 bytes porque el slug queda limitado a 43 bytes. El cliente nunca determina ese identificador: se deriva del control plane y `public.tenants` guarda `schema_nombre` como fuente autoritativa. Ver [ADR 0021](../adr/0021-nombres-legibles-de-schemas-tenant.md).

### 4.2 Regla de acceso

El cliente nunca envía schema. El servidor resuelve:

```text
slug o token opaco → tenant_id + schema_nombre → contexto transaccional
```

En una transacción de tenant:

```sql
BEGIN;
SET LOCAL ROLE app_user;
SELECT set_config('app.current_tenant_id', $1, true);
SELECT set_config('app.current_tenant_schema', $2, true);
SELECT set_config('search_path', format('%I,app,public', $2), true);
```

Reglas:

- `search_path` se fija solo dentro de la transacción y con el schema resuelto del registro interno;
- el formato se valida con una allowlist/regex y se serializa con `format('%I')` o `quote_ident`;
- `app_user` no tiene `CREATE` en schemas de tenant ni en `public`;
- las tablas globales se referencian como `public.<tabla>`;
- las funciones internas como `app.<función>`;
- las tablas de tenant pueden ir sin calificar porque el schema activo es el primero del `search_path`;
- las tablas legacy de negocio no deben quedar en `public` después del corte, para evitar fallback accidental;
- tests deben cubrir secuencias A/B/A sobre la misma conexión pooled para probar que no hay fuga de `search_path`.

### 4.3 Objetos de schema y referencias cruzadas

- Los enums/tipos usados solo por tablas tenant, como el futuro estado de turno, se crean dentro del template tenant para que el schema sea autocontenido. Los catálogos de datos compartidos no se duplican.
- Los triggers/helpers genéricos pueden quedar en `app`; los triggers que leen o escriben tablas tenant se generan en el template tenant o se escriben para resolver `TG_TABLE_SCHEMA` de forma segura.
- Las extensiones (`pgcrypto`, `btree_gist`) quedan globales.
- Una tabla tenant puede referenciar control plane (`public.tenants`, `public.usuarios`) o catálogos públicos. Una tabla de control plane no debe tener FK hacia tablas tenant: los índices de ruteo referencian solo `public.tenants`.
- Las consultas de negocio no deben hacer joins cross-tenant. Las escrituras que necesitan control plane y tenant —por ejemplo, credencial + índice de ruteo— pueden compartir una transacción porque siguen estando en la misma base.

## 5. Distribución propuesta

### 5.1 `public`: control plane y datos globales

| Objeto propuesto                                                      | Destino        | Motivo                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenants`                                                             | `public`       | Registro global: `id`, `slug`, `nombre`, `tipo`, `zona_horaria`, `schema_nombre`, estado de provisión, timestamps/baja lógica. Es necesario antes de elegir schema.                                                                     |
| `usuarios`                                                            | `public`       | Identidad global; una persona puede pertenecer a varias instituciones. Con ADR 0028 sí guarda hash argon2id y estado de acceso propio. El email/nombre visible son control plane mínimo, no datos del legajo.                           |
| `usuario_institucion`                                                 | `public`       | Mínimo control plane: usuario × tenant y estado de validación vigente. Es necesario para saber a qué tenants puede entrar un usuario. El historial queda en el tenant.                                                                  |
| asignaciones de roles (`membresias`)                                  | `public`       | Decisión del responsable: la autorización por institución queda en control plane. El acceso efectivo se restringe por pertenencia validada (`usuario_institucion`), contexto y RLS. `usuario_rol` no existe en la implementación final. |
| `roles`, `permisos`, `rol_permiso`                                    | `public`       | Catálogos globales de autorización.                                                                                                                                                                                                     |
| `roles_plataforma`                                                    | `public`       | Rol sin tenant.                                                                                                                                                                                                                         |
| `catalogo_versiones`, `catalogo_codigos`, `catalogo_zonas`, etc.      | `public`       | Catálogos de referencia compartidos, por ejemplo CIE-10. No son datos de una institución.                                                                                                                                               |
| `auditoria_plataforma`                                                | `public`       | Solo eventos sin tenant, cross-tenant, autenticación inicial o administración de plataforma. No mezcla auditorías de negocio de instituciones.                                                                                          |
| índices globales de ruteo opaco                                       | `public`       | Solo hashes/ids opacos y `tenant_id`: credenciales QR, `state` OAuth u otros tokens públicos que no llevan tenant en la URL. Nunca secretos ni payloads.                                                                                |
| contratos/facturas/pagos de plataforma (etapa 6)                      | `public`       | Son datos de la relación comercial plataforma-institución, no datos operativos de la institución. Deben minimizar referencias personales y usar ids/conteos.                                                                            |
| configuración de plataforma, feature flags globales, provisionamiento | `public`/`app` | Control plane.                                                                                                                                                                                                                          |

`tenants.configuracion` actual debería dividirse: lo necesario para resolver/operar el tenant queda en `public.tenants`; preferencias específicas como URL base de credencial, recordatorios, retención y política de exportación/backup van al schema tenant en una tabla de configuración. Los metadatos mínimos de custodia/programación que necesite el orquestador pueden repetirse en control plane sin contener datos de negocio.

### 5.2 Excepción deliberada de control plane

`usuario_institucion` y las asignaciones de roles mezclan filas de distintas instituciones, pero no son datos de negocio: forman el índice global de acceso/autorización que permite encontrar el schema correcto y construir la sesión. El responsable decidió mantenerlas en `public`.

Reglas de esta excepción:

- `public.usuario_institucion` conserva solamente el estado mínimo necesario para routing/acceso;
- los catálogos y asignaciones de roles quedan en `public` como control plane;
- `validaciones_registro_usuario` queda en el schema tenant como historial específico de la institución, salvo el estado vigente mínimo que ya está en control plane;
- una membresía válida es condición necesaria pero no suficiente: sin rol/permiso aplicable no hay acceso;
- `administrador_plataforma` puede operar cross-tenant solo en funciones de plataforma. No obtiene por defecto acceso clínico u operativo al negocio de una institución;
- no se crean logins de Postgres por usuario final. El aislamiento efectivo se implementa con membresía validada, selección de tenant, contexto transaccional, RLS y permisos. El rol owner/migración administra schemas solo para operación, nunca como runtime.

Esta decisión simplifica el guard respecto de la variante estricta: los roles siguen saliendo del control plane, pero la resolución de `profesional_id` debe adaptarse porque `profesionales` será una tabla tenant.

### 5.3 Schemas tenant: packs mínimos por módulo

No conviene crear de entrada todas las tablas futuras. El schema inicial contiene el núcleo y los módulos implementados; las etapas futuras se agregan como packs de migración fan-out. “Mínimas y necesarias” significa sin control plane ni tablas muertas, no necesariamente un schema distinto por tipo de institución.

| Pack tenant      | Tablas                                                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Núcleo tenant    | `configuracion`, `auditoria`, `idempotencia`, `validaciones_registro_usuario`                                                                                                                                                                    |
| Legajos/etapa 1  | `profesionales`, `profesionales_datos_personales`, `formaciones`, `tipos_documento`, `documentos`, `credenciales`                                                                                                                                |
| Portal/etapa 3   | `contenidos`                                                                                                                                                                                                                                     |
| Agenda/etapa 2   | `pacientes`, `horarios`, `bloqueos`, `turnos`, `ocupaciones_agenda`, `acciones_turno`, `notificaciones`, `webhook_eventos`, `conexiones_calendario`, `conexiones_calendario_secretos`, `oauth_inicios_calendario`, `sincronizaciones_calendario` |
| Historia/etapa 4 | `historias_clinicas`, `entradas_historia`, `fichas_graficas`, `afecciones_eventos`                                                                                                                                                               |
| Finanzas/etapa 5 | `movimientos`, `cuotas`                                                                                                                                                                                                                          |

Observaciones:

- `pacientes` pertenece al pack de agenda porque la reserva pública lo crea; historia clínica lo reutiliza.
- Las integraciones y sus ciphertext quedan en el tenant. Los índices públicos de ruteo no contienen secretos.
- `idempotencia` va al tenant porque la respuesta cacheada puede contener datos del tenant.
- `webhook_eventos` va al tenant porque los eventos se reciben por rutas con `{tenantSlug}`.
- Los catálogos clínicos quedan fuera; las afecciones del tenant los referencian.
- Las tablas de etapas no implementadas no deberían existir en el schema hasta que su pack se habilite en el producto.

### 5.4 `tenant_id` dentro del schema tenant

Se recomienda conservar `tenant_id` aunque parezca redundante, al menos de forma permanente durante la primera versión de esta arquitectura:

1. RLS sigue siendo defensa en profundidad si `search_path` apunta al schema equivocado.
2. Las FK compuestas `(tenant_id, id)` siguen impidiendo referencias cruzadas.
3. Cada tabla tenant puede tener un CHECK generado con el UUID fijo del tenant, por ejemplo `tenant_id = '<uuid-del-tenant>'`, para impedir escribir filas de A en el schema de B.
4. Facilita auditoría, exportación y comparación con el modelo actual.

Eliminar `tenant_id` dentro de schemas sería una simplificación posterior y exigiría rehacer PK/FK/políticas. No se recomienda en la migración inicial.

## 6. Auditoría separada

El diseño actual de ADR 0013 no cumple el nuevo requisito porque usa una única `public.auditoria`. La propuesta es:

- `<tenant>.auditoria`: todos los eventos de negocio y requests resueltos a esa institución;
- `public.auditoria_plataforma`: login inicial sin tenant, token inválido, rutas inexistentes, administración de plataforma, eventos cross-tenant y tenantSlug inexistente;
- no reutilizar el nombre `public.auditoria` para plataforma: la tabla legacy debería renombrarse durante el corte para impedir fallback accidental.

Reglas:

- una request autenticada con tenant se audita en ese tenant;
- una ruta pública con `{tenantSlug}` resuelto se audita en ese tenant, aunque no haya sesión;
- un intento de acceder a un tenant sin membresía válida se audita como plataforma/denegado, no en el tenant ajeno;
- la lectura de auditoría se audita en el mismo tenant;
- la cadena de hash queda naturalmente separada por tenant;
- la purga por retención itera schemas con el rol operativo autorizado; nunca la hace `app_user`;
- la escritura puede pasar inicialmente por una función controlada `app.registrar_auditoria` que busca el schema en el registro interno, nunca por input del cliente. Si se prefiere máxima simplicidad estática, puede generarse una función de auditoría por tenant.

Esto reemplaza parcialmente ADR 0013 y reabre la forma de la etapa 6, que ya hablaba de `auditoria_plataforma`.

## 7. Cambios de acceso y flujos sensibles

### 7.1 Autenticación y contexto

Flujo propuesto:

1. Verificar token.
2. Consultar control plane (`public.usuario_institucion`, roles y `public.tenants`) para obtener tenants válidos, roles y `schema_nombre`.
3. Elegir tenant por `X-Tenant-Slug` o por única membresía.
4. Abrir una consulta corta en el schema tenant para resolver el `profesional_id` asociado al usuario, cuando exista.
5. Construir la sesión de request.
6. Los casos de uso abren transacciones ya con tenant/schema/roles/profesional.

`app.membresias_de_usuario` ya no debe unir `public.profesionales`.

### 7.2 Rutas públicas por slug

Para `/v1/publico/{tenantSlug}/...`:

1. resolver slug en control plane;
2. abrir transacción con ese schema y tenant;
3. usar funciones o políticas del tenant.

Hoy esas rutas resuelven datos dentro de funciones globales `app.*` que apuntan a `public.*`. Esas funciones deben convertirse en funciones estáticas del template tenant o reemplazarse por consultas autorizadas dentro del contexto tenant.

### 7.3 Verificación de credencial

Como el contrato actual usa `/v1/verificacion/{token}` sin tenant:

1. emitir credencial en el tenant y en la misma transacción escribir `hash(token) → tenant_id` en un índice público;
2. al verificar, resolver el índice con una función mínima;
3. abrir el schema del tenant y consultar la credencial;
4. revocar o borrar la credencial elimina/inhabilita la entrada del índice en la misma transacción.

No conviene buscar el token iterando todos los schemas ni incluir secretos en el índice. La clave primaria del índice también preserva la unicidad global del token, algo que las tablas separadas ya no pueden garantizar por sí solas. Con este índice no hace falta cambiar el contrato del QR; la alternativa de incluir tenant en la URL sería un cambio incompatible con credenciales ya emitidas.

### 7.4 OAuth de Google Calendar

Misma regla para `/v1/agenda/calendario/google/callback`:

- `state_hash → tenant_id` en un índice público sin verifier ni tokens;
- verifier y material sensible quedan cifrados en el tenant;
- el callback resuelve tenant y recién ahí consume el inicio;
- el índice se borra al usar/vencer el inicio.

Esto debe incorporarse al anexo de Calendar si la arquitectura se adopta antes de implementar etapa 2.

### 7.5 Workers

Los workers no escanean “todas las notificaciones” con una sola query. Iteran:

```text
tenants activos → por cada tenant: contexto sistema + schema propio → lote acotado
```

Esto aplica a notificaciones, sincronización Calendar, purga de idempotencia, revocaciones y purgas de retención. Evita SQL dinámico cross-tenant y mantiene los leases por tenant.

## 8. Provisión de una nueva institución

No se debe permitir que `app_user` cree schemas. Provisión asíncrona de control plane:

1. Alta administrativa crea `public.tenants` con estado `provisionando`, UUID y `schema_nombre` generado.
2. Un worker/CLI de control plane, con rol de migración y conexión directa, toma el trabajo.
3. Crea el schema, aplica el template base y los packs habilitados, crea grants, RLS, funciones, constraints y `tenant_id` fijo.
4. Registra versiones aplicadas en `app.migraciones_tenant`.
5. Ejecuta smoke checks de estructura y permisos.
6. Marca el tenant `activo`.
7. Si falla, lo marca `error_provisionamiento` y deja el schema incompleto en cuarentena para inspección o limpieza operativa.

Reglas:

- el slug queda reservado desde el alta;
- el tenant no se puede usar hasta `activo`;
- no se borra automáticamente un schema con datos;
- suspender un tenant bloquea resolución/login pero conserva schema y auditoría;
- la eliminación física solo puede ser un runbook posterior a exportación/retención legal.

### 8.1 Exportación, backup y retención por institución

El responsable decidió que exportaciones, bajas, retención y respaldos pueden variar por institución. Esto no lo puede cumplir el PITR de Neon, porque restaura la branch completa con una sola ventana/retención. El diseño operativo necesita:

- política por tenant: frecuencia, retención, custodia, cifrado y destino de exportaciones;
- exportaciones lógicas por schema, por ejemplo `pg_dump --schema=<schema>` desde conexión directa;
- metadatos de control plane para programación y estado del último export, sin datos de negocio;
- artefactos cifrados y ubicación/custodia decididas fuera del repositorio, porque pueden contener datos personales;
- export complementario de las filas globales necesarias para reconstruir identidad, membresías, roles y catálogos referenciados;
- pruebas de restauración por tenant en una base descartable;
- política explícita de baja: suspender, exportar, archivar o destruir solo después de la retención legal/contractual.

El PITR de Neon sigue siendo respaldo operativo de toda la plataforma, no el mecanismo que implementa políticas diferenciadas por institución.

## 9. Migraciones dinámicas

La migración actual es lineal y guarda `app.migraciones_aplicadas`. El modelo objetivo necesita dos pistas:

- migraciones globales: se aplican una vez a `public`/`app`;
- migraciones tenant: templates aplicados a cada schema.

Registro propuesto:

```text
app.migraciones_globales(nombre, aplicada_en)
app.migraciones_tenant(tenant_id, schema_nombre, nombre, aplicada_en, estado, error_codigo)
```

Reglas de fan-out:

1. primero migración global compatible;
2. canary en un tenant;
3. fan-out por lotes;
4. código compatible con versiones viejas/nuevas durante la ventana;
5. migraciones destructivas solo cuando todos los tenants activos alcanzan la versión mínima;
6. tenant nuevo recibe el template final completo;
7. test de drift compara objetos/columnas/índices/políticas entre tenants;
8. migraciones que no pueden correr en transacción (`CREATE INDEX CONCURRENTLY`) necesitan modo especial por conexión directa.

Los templates tenant no deben hardcodear `public` ni nombres de tenant. Se renderizan con un placeholder validado o se ejecutan con `search_path` controlado por el migrador. Las funciones tenant deben quedar estáticas y con nombres calificados internamente.

## 10. Plan por fases

### Fase 0 — Decisión y congelamiento

- Confirmar que el objetivo es separación lógica y no aislamiento físico/PITR independiente.
- Confirmar la frontera de control plane, especialmente roles.
- Crear ADR nuevo que reemplace/confirme ADR 0002 y ajuste ADR 0013/0015.
- No escribir código hasta cerrar esos puntos.

Sale cuando existe decisión explícita: adoptar schema-per-tenant, quedarse con ADR 0002 o evaluar project-per-tenant.

### Fase 1 — Infraestructura de schemas

- Agregar `schema_nombre`/estado de provisión a `tenants`.
- Implementar resolución tenant → schema.
- Extender drivers Neon/PGlite para `search_path` transaccional.
- Separar migraciones globales y tenant.
- Implementar provisioning CLI/worker y registro de versiones.
- Probar PGlite, Postgres 16/18 y Neon pooled/direct.

Sale cuando dos tenants ficticios conviven con schemas provisionados por la herramienta y las pruebas A/B/A no muestran fuga de contexto.

### Fase 2 — Template tenant y auditoría

- Definir packs núcleo/legajos/portal con las tablas realmente implementadas.
- Generar constraints, RLS, grants y funciones tenant.
- Crear `auditoria` tenant y `auditoria_plataforma`.
- Crear índices de ruteo opaco para credenciales.
- Adaptar escritura/lectura de auditoría.

Sale cuando un tenant nuevo queda operativo sin tablas legacy y las auditorías de dos tenants quedan separadas en tests.

### Fase 3 — Refactor de aplicación

- Quitar `public.` de consultas a tablas tenant.
- Garantizar `public.` explícito en tablas globales.
- Rediseñar guard/autenticación y resolución de `profesional_id`.
- Adaptar rutas públicas a resolución previa de tenant.
- Adaptar workers, seed, importador y CLI.
- Actualizar tests de arquitectura para prohibir referencias cruzadas incorrectas.

Sale cuando la suite completa y los tests de RLS/permisos pasan sin usar tablas de negocio en `public`.

### Fase 4 — Corte de datos existentes

En aquel corte no había producción ni datos reales, por lo que lo preferible fue reconstruir entornos dev/test en vez de mantener una migración online compleja. Si hoy existieran datos reales —y de hecho producción ya existe para otros fines— cualquier rescate/corte nuevo exigiría:

1. congelar escrituras;
2. provisionar schemas;
3. copiar en orden de dependencias conservando ids;
4. verificar conteos, checksums, FK, RLS y muestras de auditoría;
5. cambiar tráfico;
6. renombrar tablas legacy de negocio en `public` como respaldo de rollback;
7. recién después de una ventana aprobada, eliminar el legacy.

No ejecutar el borrado legacy sin aprobación explícita. Sale cuando no quedan tablas de negocio activas en `public` y hay evidencia de conteos/RLS/contrato verificados.

### Fase 5 — Endurecimiento operativo

- Runbooks de provisión, suspensión, exportación, restauración y purga.
- Monitoreo de drift, migraciones fallidas y tenants en error.
- Benchmark de fan-out y consultas pooled A/B/A.
- Ejercicio de exportación por tenant y restauración en ambiente aislado.
- Revisión de límites de Neon y costo operativo.

Sale cuando existe evidencia operativa de provisión, migración fan-out, exportación y restauración descartable antes de producción.

## 11. Riesgos principales

| Riesgo                                 | Impacto                                                                | Mitigación                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Fuga de `search_path` en pool          | Leer/escribir schema equivocado                                        | Solo settings transaccionales, tests A/B/A, `tenant_id` + CHECK fijo + RLS          |
| Search_path hijacking                  | Ejecutar objetos maliciosos                                            | `app_user` sin `CREATE`, schema validado internamente, funciones calificadas        |
| Drift entre schemas                    | Comportamiento distinto por tenant                                     | Registro por tenant, canary, diff estructural en CI/operación                       |
| Migraciones fan-out lentas/fallidas    | Despliegues parciales                                                  | Versionado, compatibilidad temporal, reintentos, cuarentena                         |
| Provisión exige privilegios altos      | Escalamiento si se expone al runtime                                   | Worker/CLI separado, nunca `CREATE SCHEMA` desde `app_user`                         |
| Funciones `SECURITY DEFINER` dinámicas | SQL injection o bypass amplio                                          | Evitar SQL dinámico; si es indispensable, schema solo del registro y `format('%I')` |
| Auditoría mal ruteada                  | Mezcla que el diseño intenta evitar                                    | Reglas de ruteo y tests por sesión/slug/plataforma                                  |
| Tokens públicos sin tenant             | Imposibilidad de ubicar schema                                         | Índices globales mínimos por hash                                                   |
| Falsa sensación de backup por tenant   | Restaurar un tenant sobrescribe o afecta todos                         | Documentar que Neon PITR es por branch; export lógico separado                      |
| Cardinalidad de schemas/objetos        | Catálogo grande y migraciones costosas                                 | Válido para decenas/pocas centenas; evaluar project-per-tenant si escala más        |
| Export incompleto                      | El schema no incluye usuarios/catalogos globales                       | Exportador que agregue filas control plane necesarias y catálogos referenciados     |
| Recursos externos fuera del schema     | Documentos/archivos o eventos de terceros quedan fuera del aislamiento | Prefijo/bucket por tenant, revocación externa y runbooks propios                    |

## 12. Verificación obligatoria antes de adoptarlo en producción

- Test e2e de aislamiento: tenant A no ve filas de B aunque se fuerce contexto/schema incorrecto.
- Test de `search_path` transaccional en PGlite y Postgres/Neon pooled.
- Test de ausencia de estado de sesión después de commit/rollback.
- Test de drift estructural entre dos tenants.
- Test de provisión completa de un tenant nuevo.
- Test de migración fan-out: tenants nuevos y viejos convergen.
- Test de auditoría: acciones de A no aparecen en B; eventos sin tenant van a plataforma.
- Test de QR y OAuth con índice de ruteo, sin secretos en `public`.
- Suite completa existente y tests RLS/permisos en verde.
- Prueba de exportación por schema y restauración en base descartable.

## 13. Decisiones cerradas y límites pendientes

PA-0.12 quedó cerrada el 2026-12-10:

1. **Nivel de aislamiento:** lógico. No se exige aislamiento físico ni PITR independiente.
2. **Roles:** catálogos y asignaciones quedan en `public` como control plane.
3. **Acceso:** cada usuario de aplicación solo accede efectivamente a instituciones donde tenga membresía validada; el rol `administrador_plataforma` puede operar cross-tenant en funciones de plataforma. No se crean logins de Postgres por usuario final.
4. **Tamaño esperado:** instituciones chicas, normalmente hasta unos 50 asociados y como mínimo 1 o 2. El volumen por tenant no es el principal riesgo; sí lo es la cantidad total de instituciones y el costo de fan-out.
5. **Momento:** adoptar ahora como arquitectura destino y completar la implementación antes de producción/datos reales.
6. **Backups/exportación/baja:** configurables por institución, mediante exportaciones lógicas por schema y políticas propias. El PITR de Neon queda como respaldo global de plataforma.
7. **Template:** único por producto, compuesto por packs según módulos implementados/habilitados; no variantes arbitrarias por institución.
8. **`tenant_id`:** se conserva en tablas tenant con CHECK fijo por schema como defensa en profundidad.
9. **Nombre físico:** `tenant_<slug_seguro>_<uuid12>` según ADR 0021. El proyecto Neon por institución queda como evaluación PA-0.13 si aparece una exigencia real de restauración/PITR independiente, residencia regional o custodia contractual separada.

Siguen pendientes fuera de PA-0.12: custodia/retención exacta de respaldos (PA-0.4), la evaluación de project-per-institution antes de producción (PA-0.13), quién administra altas de tenants en producción, ubicación del almacén de exports y los runbooks de restauración.

## 14. Recomendación operativa

La decisión ya está tomada en ADR 0020. No conviene implementarla como refactor parcial ni dejar tablas de negocio duplicadas en `public`. El próximo trabajo de implementación debe seguir las fases de este documento, empezando por infraestructura de control plane/data plane y terminando antes de cargar datos reales.

## 15. Notas de implementación (2026-12-10)

La implementación se completó el mismo día en la rama `dev`, antes de la demo y sin datos reales. Esta sección registra qué quedó efectivamente construido respecto del plan; el detalle adicional está en las notas de implementación de [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md).

Respecto de las fases de la sección 10:

- **Fase 1 (infraestructura) — hecha.** `tenants` tiene `schema_nombre` y `estado_provisionamiento`; los drivers PGlite/Neon resuelven el schema dentro de la transacción, exigen tenant `activo` y fijan `search_path` transaccional `<schema>,app,public` con `SET LOCAL ROLE app_user`; las migraciones se separaron en `db/migrations/global/` y `db/migrations/tenant/` con registro en `app.migraciones_globales` y `app.migraciones_tenant`; la provisión la hace el CLI (`npm run db:migrate`, también `db:seed` para sus tenants) o `scripts/apply-migrations.sh`, nunca `app_user`. Verificado en PGlite y Postgres 16/18.
- **Fase 2 (template y auditoría) — hecha para los módulos implementados.** Los packs núcleo, legajos y portal existen como templates; `auditoria` vive en cada schema tenant y `auditoria_plataforma` en `public`; el índice opaco de credenciales es `public.ruteo_credenciales`. Al 2026-12-10 los packs de agenda, historia y finanzas no existían, coherente con la regla de no crear tablas muertas; el pack de agenda se agregó después y el estado actual está en la sección 15.1.
- **Fase 3 (refactor) — hecha.** Los repositorios referencian tablas tenant sin calificar y control plane como `public.*`/`app.*`; `app.membresias_de_usuario` ya no une `profesionales` y el guard resuelve `profesional_id` en una consulta tenant separada por `user_id`; seed, importador y workers/CLI quedaron adaptados; un test de arquitectura prohíbe `public.<tabla tenant>` y `public.auditoria` en `src/`. No hubo cambios de endpoints ni de contrato OpenAPI.
- **Fase 4 (corte) — resuelta por reprovisión.** Como en ese momento no había producción ni datos reales, no se hizo copia de datos: las migraciones legacy de `supabase/migrations/` no se trasladan a los schemas tenant. La operación aplicada en dev fue reprovisionar y sembrar datos ficticios. La branch cloud `dev` de Neon ya fue reprovisionada con la línea de schemas y la cuarentena legacy; quedan los runbooks operativos para repetir el procedimiento de forma gobernada.
- **Fase 5 (endurecimiento) — pendiente.** Faltan el exportador lógico por tenant con custodia/retención (PA-0.4), los runbooks de provisión/suspensión/restauración, el monitoreo de drift, el benchmark de fan-out y el alta operativa real de tenants.

Actualización de nombres: la primera implementación usó transitoriamente `tenant_<uuidhex>`; ADR 0021 la reemplazó por `tenant_<slug_seguro>_<uuid12>`. La migración global `20261210120500` renombra schemas existentes y la migración tenant `20261210124000` reescribe funciones tenant-local, porque `ALTER SCHEMA ... RENAME TO` no actualiza las referencias dentro de sus cuerpos. El camino quedó probado en PGlite y en Postgres 16 sobre una base preparada primero con la convención vieja.

Dos diferencias de implementación respecto de lo que el análisis imaginaba, ambas dentro de los márgenes de la ADR:

1. **Configuración.** `public.tenants.configuracion` no se conserva ni siquiera en mínima parte en la línea nueva: toda la configuración operativa está en `<schema>.configuracion(datos)`. La migración de cuarentena respalda la columna legacy en `legacy_pre_adr0020.tenants_configuracion_respaldo` y luego la quita de `public.tenants`; no queda una columna operativa ni inerte en control plane.
2. **Políticas `*_definidor` y rol operativo.** Las tablas accedidas por funciones definidoras tienen políticas `*_definidor` que habilitan al owner de la función sin abrir nada a `app_user`. Esto aplica tanto a las tablas tenant como a las de control plane leídas por `membresias_de_usuario`, `registrar_auditoria` o el ruteo opaco. Separado de eso, provisión, seed, importación y migraciones son operaciones administrativas: deben correr con el rol owner/migración de la branch, con ownership/bypass suficiente; ese rol nunca es runtime.

## 15.1 Actualización al 2026-12-23: packs reales del schema tenant

Desde las notas de 2026-12-10 el schema tenant creció con los módulos implementados. Inventario verificado contra `db/migrations/tenant/` al 2026-12-23:

| Pack                                   | Tablas reales en el schema tenant                                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Núcleo                                 | `configuracion`, `auditoria`, `idempotencia`                                                                                                                                   |
| Legajos                                | `profesionales`, `profesionales_datos_personales`, `tipos_documento`, `documentos`, `formaciones`, `credenciales`, `validaciones_registro_usuario` (historial de validaciones) |
| Portal institucional                   | `contenidos`, `sugerencias`, `solicitudes_matriculacion`, `solicitud_matriculacion_documentos`, `precargas_cuenta_profesional`                                                 |
| Archivos                               | `archivos`                                                                                                                                                                     |
| Agenda (implementada desde 2026-12-11) | `pacientes`, `horarios`, `bloqueos`, `turnos`, `ocupaciones_agenda`, `acciones_turno`, `notificaciones`, `webhook_eventos`, `otp_paciente`, `conversaciones_chatbot`           |
| Integración calendario                 | `conexiones_calendario`, `conexiones_calendario_secretos`, `oauth_inicios_calendario`, `sincronizaciones_calendario`                                                           |

Los packs de historia clínica y gestión económica siguen sin existir, coherente con la regla de no crear tablas muertas.

Novedades del control plane desde 2026-12-10:

- `public.ruteo_oauth_calendario`: índice opaco `state_hash → tenant_id` para el callback OAuth de Google Calendar sin tenant en la ruta (migración `20261213110000`), exactamente el mecanismo previsto en la sección 6 del análisis.
- Autenticación propia (migración `20261214120000_acceso_por_identificador`): `public.usuarios` suma `username`, `dni`, `password_hash` (argon2id), `debe_ofrecer_cambio`, `intentos_fallidos`, `bloqueado_hasta`; las funciones de acceso son `SECURITY DEFINER` en `app` con `REVOKE` de `PUBLIC` y `GRANT` solo a `app_user`. El hash nunca sale de control plane.
- `app.listar_tenants_activos` permite al worker iterar tenants activos sin tabla de negocio en `public`.

La regla arquitectónica no cambió: ninguna tabla operativa de negocio existe en `public` y el test de arquitectura lo sigue prohibiendo. Lo que sí se movió al tenant, como estaba previsto, es todo dato operativo; lo que quedó en `public` es identidad de acceso y control de plataforma, no datos de negocio.

Drift conocido que este documento no corrige:

- El exportador lógico por tenant, los runbooks de provisión/suspensión/restauración, el monitoreo de drift y el benchmark de fan-out siguen pendientes (fase 5).
- La restauración point-in-time sigue siendo por branch completa de Neon; exportar un tenant es una operación lógica separada que todavía no está construida.
