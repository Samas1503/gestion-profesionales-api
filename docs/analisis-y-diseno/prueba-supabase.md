# Prueba de compatibilidad: Supabase Free como base de datos

Fecha de la prueba: 2026-12-29. Rama `chore/prueba-supabase`, worktree dedicado. Proyecto de prueba desechable `colegio-podologos-prueba` (región sa-east-1, Postgres 17.12, plan Free). Todos los datos son ficticios (seed de desarrollo del propio repositorio). Producción sigue en Neon y no se tocó; tampoco se tocó el proyecto `portfolio` ni la branch de Neon.

**Esto es una prueba de compatibilidad, no una migración aprobada.** Nada de lo escrito acá habilita el cambio por sí solo: la decisión de migrar es del responsable.

## Veredicto

**Supabase Free es compatible con el backend, con matices documentados.** Las 14 migraciones globales y las 27 migraciones tenant aplicaron desde cero sin modificar una sola línea de SQL del repositorio, el seed ficticio provisionó dos tenants completos, el backend arrancó y operó contra el proyecto de prueba por ambos poolers (sesión 5432 y transacción 6543) con lecturas, escrituras, login y aislamiento correctos. No se necesitó ningún cambio de código para la prueba.

Condiciones necesarias (idénticas a las que Neon ya asume operativamente):

1. El rol de migración/operación debe poder atravesar la RLS administrativa (en esta prueba: `BYPASSRLS` sobre un rol custom de migración; en Supabase el rol nativo `postgres` ya lo tiene). Es el mismo requisito que `docs/AGENT.md` documenta para Neon.
2. TLS validado exige distribuir el certificado CA público de Supabase (`prod-ca-2021.crt`) y usar `sslmode=verify-full&sslrootcert=<ruta>` — soportado nativamente por node-pg vía URL, sin cambio de código.
3. `channel_binding=require` no está disponible en el pooler (ver abajo): choca con la validación de configuración productiva actual y requiere decisión del responsable.

## Resultado prueba por prueba

### 1. Migraciones desde cero (pooler sesión)

- 14/14 migraciones globales aplicadas en orden, en su forma **original** (sin editar), incluidas las de etapa 4 con semillas post-FORCE RLS. 27/27 migraciones tenant en cada uno de los dos schemas provisionados por fan-out. `sincronizarPermisos` completo (117 permisos, 269 asignaciones rol-permiso).
- Rol usado: `colegio_prueba_admin` (LOGIN, CREATEROLE, sin SUPERUSER, con CREATE en la base y schemas). Inicialmente se creó sin `BYPASSRLS` y el pipeline falló en dos puntos: las semillas post-FORCE de los catálogos de etapa 4 y el upsert del sync de permisos. Tras otorgarle `BYPASSRLS` (solo en este proyecto desechable, ejecutado por el responsable), todo aplicó sin cambios.
- **Verificación del modo estricto documentado:** el cerebro registra que en 2026-12-10 se verificó el modo estricto con owner CREATEROLE sin bypass, pero esa verificación cubrió migraciones DDL y funciones definer — el sync de permisos TypeScript nunca fue ejercitado en modo estricto (el camino psql `apply-migrations.sh` no lo incluye). El hueco queda registrado: bajo un owner estrictamente sin bypass, el sync de permisos no puede operar (el upsert `ON CONFLICT DO UPDATE` exige visibilidad de filas que las políticas actuales no otorgan al admin). No se corrigió porque la operación productiva asume bypass (AGENT.md línea "atravesar la RLS administrativa") y cerrar el hueco estricto es una decisión de arquitectura del responsable.
- Modo transacción (6543): la mecánica de migraciones es compatible (transacciones DDL multi-sentencia verificadas; las migraciones no usan estado de sesión — ni advisory locks ni SET de sesión, todo es transaccional por diseño). Se verificó la corrida idempotente completa por ambos modos con verify-full+CA. De todos modos se recomienda sesión para operación por simplicidad operativa.

### 2. Roles preexistentes y privilegios del owner no superuser

- `anon`/`authenticated` ya existen en Supabase: la creación condicional de las migraciones coexistió sin error. `app_user` fue creado por las migraciones y luego habilitado con LOGIN (atributos verificados: `rolsuper=false`, `rolbypassrls=false`, sin membresías).
- Un owner sin SUPERUSER pudo: crear roles simples (CREATEROLE), crear schemas, tablas, índices, triggers, funciones SECURITY DEFINER, aplicar FORCE ROW LEVEL SECURITY, crear políticas y otorgar grants. No se encontró ninguna operación DDL de las migraciones que exigiera superuser.
- FORCE RLS y políticas `*_definidor` funcionan igual que en Neon/Postgres vanilla.

### 3. Tenants ficticios y seed

- `npm run db:seed` equivalente aplicado: dos tenants ficticios activos (`colegio-podologos-jujuy` 30 legajos ficticios, `colegio-demo-b` 5), 16 usuarios dev ficticios, membresías, contenidos. Idempotente.

### 4. Rol de runtime

- `app_user` con LOGIN (contraseña generada en runtime, solo en el archivo privado 600 del responsable). La verificación endurecida del backend (`verificacion-rol.ts`) lo acepta: no superuser, no bypassrls, no miembro de `neon_superuser` (inexistente aquí). Ni `postgres` ni `service_role` sirven como runtime, como exige el diseño.

### 5. Aislamiento RLS bidireccional (todo por el login de runtime, nunca admin)

| #   | Caso                                                     | Resultado                                                         |
| --- | -------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | Secretaria ficticia con contexto correcto tenant A       | 30 legajos visibles (correcto)                                    |
| 2   | Lectura calificada al schema de B con contexto A         | 0 filas (RLS)                                                     |
| 3   | `search_path` manipulado a schema B con `tenant_id` de A | 0 filas (el `tenant_id` de las filas no coincide con el contexto) |
| 4   | Simétrico: lectura calificada a A con contexto B         | 0 filas                                                           |
| 5   | INSERT en schema B con contexto A                        | rechazado por RLS                                                 |
| 6   | Membresías de otros tenants en control plane             | 0 visibles                                                        |
| 7   | INSERT directo en `public.usuarios`                      | permission denied (sin grant de tabla siquiera)                   |

El schema es ruteo y el CHECK fijo de `tenant_id` + RLS es la frontera real: confirmado en Supabase igual que en Neon.

### 6. Pooler: fugas de estado y concurrencia

- **Modo sesión (5432):** sin fugas de estado entre clientes — Supavisor sanea la sesión al devolver la conexión (`application_name` y GUCs de sesión seteados por un cliente no llegan al siguiente).
- **Modo transacción (6543):** **los `SET` de sesión (no locales) SÍ fugan entre clientes** que comparten conexión de servidor — verificado con `set_config(..., false)` y `application_name` propagándose de un cliente a otro. El driver nunca usa estado de sesión (todo `set_config(..., true)` y `SET LOCAL`, verificado en `neon.driver.ts`), así que el backend no está expuesto; queda como riesgo documentado si algún día se introduce un `SET` de sesión.
- **Concurrencia real:** 12/12 flujos correctos en cada modo con clientes alternando tenants en ráfaga — conteos correctos (30/5), contexto coherente, sin contaminación. `SET LOCAL ROLE app_user` y los GUCs transaccionales funcionan en ambos modos.
- **Prepared statements:** los statements nombrados son reutilizables dentro de una misma conexión en ambos modos. En modo transacción no hay garantía de afinidad de conexión de servidor entre transacciones; el driver usa consultas sin nombre (extended protocol estándar de node-pg) y el backend operó sin errores, así que no hay incompatibilidad práctica.

### 7. Conectividad y TLS

| Variante                                                  | Resultado                                                                                                                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| node-pg `sslmode=require` sin CA                          | **falla**: node-pg trata `require`/`verify-ca` como alias de `verify-full` (aviso oficial de pg-connection-string) y la cadena es de CA privada de Supabase |
| `sslmode=disable`                                         | conecta sin cifrar — el servidor no enforcea TLS (candidato a endurecer en producción: "Enforce SSL on incoming connections")                               |
| `sslmode=verify-full&sslrootcert=<prod-ca-2021.crt>`      | **conecta con validación completa** en ambos poolers: TLSv1.3, AES-256-GCM (verificado en el socket del cliente)                                            |
| psql libpq `sslmode=require`                              | conecta (cifra sin validar — semántica libpq clásica)                                                                                                       |
| psql `verify-full` + rootcert                             | conecta validando                                                                                                                                           |
| `channel_binding=require` (psql)                          | **falla en ambos poolers** — Supavisor no ofrece SCRAM-PLUS                                                                                                 |
| `channel_binding=prefer` / node-pg `enableChannelBinding` | conecta (caída a SCRAM sin PLUS, sin error)                                                                                                                 |

El certificado CA es público (no es secreto): publicado por Supabase en `https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt` y también descargable del dashboard. La cadena observada: leaf `*.pooler.supabase.com` ← "Supabase Intermediate 2021 CA" ← "Supabase Root 2021 CA".

**Consecuencia para la configuración actual:** `validarUrlPostgres` exige `channel_binding=require` en producción, que el pooler no puede satisfacer. Opciones documentadas para el responsable (no implementadas): relajar la exigencia cuando el destino es Supabase documentando el porqué (el MITM que channel binding mitiga ya está cubierto por verify-full con CA pinned), o exigir conexión directa — inviable para Vercel por IPv6-only (ver abajo).

### 8. IPv4 y aptitud para Vercel

Desde el entorno de esta prueba el DNS está interceptado (ambos hosts resuelven a 198.18.x.x del rango de benchmarking vía proxy), así que la verificación directa es parcial. Según la documentación de Supabase: el host directo `db.<ref>.supabase.co` es IPv6-only en el plan Free y el pooler tiene IPv4 — por eso el pooler es el camino obligatorio desde Vercel (que no soporta IPv6 saliente en serverless). La URL directa además cerró conexiones en las pruebas preliminares del responsable. Recomendación: pooler sesión para operación/migración y pooler transacción para runtime serverless.

### 9. Extensiones

`pgcrypto` 1.3 ya existía en schema `extensions` y `btree_gist` 1.7 en `public` (instalada en el sondeo previo): `CREATE EXTENSION IF NOT EXISTS` de las migraciones las respetó sin conflicto ni duplicado. `uuid-ossp`, `pg_stat_statements`, `supabase_vault` vienen con la plataforma y no interfieren.

### 10. Exposición pública y Data API/PostgREST

- `/rest/v1/` sin apikey: 401 correcto ("No API key found"). No se dispuso de las claves anon/service del proyecto (no estaban en el material de la prueba), así que la verificación fuerte se hizo a nivel SQL.
- **Nivel SQL (evidencia fuerte):** `anon`, `authenticated` y `service_role` tienen **cero privilegios** sobre las 149 tablas del Colegio (public, app y ambos schemas tenant). Sin USAGE en `app` ni en schemas tenant.
- Funciones: 23 de 129 quedaron ejecutables por PUBLIC — son todas SECURITY INVOKER de triggers (guardas de inmutabilidad/transición), inalcanzables además por falta de USAGE en sus schemas y sin escalada de privilegio posible. Observación de higiene sin impacto: puede considerarse `REVOKE` explícito por defensa en profundidad, no es necesario.
- **HALLAZGO CRÍTICO para el plan productivo:** Supabase instala `pg_default_acl` para objetos creados por los roles `postgres`/`supabase_admin` que **auto-otorga TODOS los privilegios de tablas, funciones y secuencias a `anon`, `authenticated` y `service_role`**. En esta prueba no hubo exposición porque las migraciones corrieron con el rol custom `colegio_prueba_admin` (los default privileges no aplican a objetos de otros roles). **Si las migraciones productivas corrieran como `postgres` — el rol nativo con bypass — cada tabla creada quedaría expuesta a nivel de privilegios de tabla** (RLS seguiría limitando filas para anon/authenticated, pero `service_role` bypassa RLS y las políticas `*_definidor` `TO PUBLIC` admiten roles distintos de app_user). Requisito del plan: migrar siempre con un rol custom de migración o revocar/ajustar esos default privileges; verificarlo en el checklist post-migración.

### 11. Límites del plan Free (observados, sin pruebas de carga)

`max_connections=60` en el servidor (el pooler multiplexa), `shared_buffers` ~224 MB, `work_mem` ~2 MB. 19 conexiones de servidor en uso durante la prueba con el backend corriendo. El dimensionado real queda fuera de alcance; para la carga del Colegio la lectura inicial es suficiente, pero hay que medir con uso real antes de decidir. Pausa por inactividad: el plan Free de Supabase pausa proyectos tras una semana sin actividad — ver sección de operación.

### 12. Diferencias Postgres 18 (Neon) vs 17.12 (Supabase)

Ninguna diferencia de comportamiento afectó la prueba: migraciones, RLS, SECURITY DEFINER, triggers, advisory-free locking y tipos (`timestamptz`, `uuid`, `gen_random_uuid`) operan igual. CI ya cubre PG16/18 y esta prueba cubre 17.12 — la matriz queda completa. No se usa ninguna funcionalidad específica de versión.

### 13. Backend end-to-end contra Supabase

- Arranque correcto con `DB_DRIVER=neon` (es el driver pg genérico) apuntando al pooler, tanto en sesión como en transacción. Matriz de permisos cargada al inicio (269 filas).
- Smoke: `/health` 200; login dev ficticio con token; `/v1/auth/me` con tenant y permisos; listado de profesionales ficticios 200; escritura `PATCH /v1/profesionales/yo` 200; padrón público 200; verificación de credencial inexistente 404 uniforme; acceso al tenant B con token del tenant A: 403; 8/8 lecturas en ráfaga 200 por el pooler transacción.
- Suite completa del repositorio (PGlite, sin tocar Supabase): **106/106 suites y 2894/2894 tests en verde**, más `lint`, `typecheck`, `build` y `format:check` limpios. Sin cambios de código no había nada que romper; la corrida confirma que el árbol de la rama sigue íntegro.

## Cambios de código realizados

**Ninguno.** No fue necesario modificar ni una línea del repositorio para que todo lo anterior funcione. `sslrootcert` en la URL es soportado nativamente por pg-connection-string. Las migraciones aplicaron en su forma original. El reordenamiento de semillas y las políticas definer de escritura que se ensayaron en la primera iteración estricta se descartaron tras otorgar bypass al rol de migración (verificado innecesario) — el árbol quedó idéntico a `dev`.

## Decisiones que quedan para el responsable (no implementadas)

1. **`channel_binding=require` en producción:** el pooler no lo ofrece. Relajar la validación para destinos Supabase o mantenerla y aceptar que no hay camino productivo con validación estricta de canal. Con verify-full + CA pinned el riesgo residual es bajo.
2. **Hueco de modo estricto:** si alguna vez se quiere operar con owner sin bypass, el sync de permisos y las semillas post-FORCE necesitan trabajo (políticas definer de escritura + visibilidad select para el admin, o semillas pre-FORCE). Documentado, no decidido.
3. **Rol de migración productivo:** custom con BYPASSRLS (como esta prueba) vs `postgres` nativo — si es `postgres`, hay que neutralizar los `pg_default_acl` de Supabase o revocar los grants resultantes tabla por tabla.
4. **`.env.example` dice "Supabase no se usa como base de datos"** — si se adopta, actualizar esa línea y la matriz de decisión de plataforma.
5. Endurecimiento recomendado en el proyecto productivo: activar "Enforce SSL on incoming connections".

## Plan de migración productiva (borrador operativo)

Numerado para ejecutar con ventana de mantenimiento. Todos los secretos se manejan como hoy (archivo privado 600 + variables de Vercel, nunca en el repo).

1. **Preparación del proyecto Supabase:** crear proyecto en la región más cercana a los usuarios/Vercel; verificar Postgres 17; crear rol custom de migración con LOGIN+CREATEROLE+BYPASSRLS y CREATE en la base (o decidir usar `postgres` nativo y planificar la revocación de default privileges); crear/configurar `app_user` vía migraciones; activar enforcement de SSL; descargar `prod-ca-2021.crt` y distribuirlo como archivo en el deploy (es público, puede commitearse como asset) o variable de entorno con su contenido.
2. **Congelamiento de escrituras (ventana):** anunciar ventana; poner la API en solo lectura operativa o fuera de servicio.
3. **Copia de datos:** `pg_dump` desde Neon con el rol owner (por branch productiva) de: schemas `public` (control plane), `app` y todos los `tenant_*`, incluyendo **secuencias** (el dump las lleva) y datos. Excluir roles/objetos de plataforma Neon. Restaurar con el rol de migración en Supabase por el pooler sesión. Las migraciones ya aplicadas quedan registradas en `app.migraciones_*` — alternativa más limpia: aplicar migraciones desde cero en Supabase y copiar solo datos por tabla con verificación, lo que también re-sembraría catálogos idénticamente.
4. **Verificación de la copia (obligatoria antes de cambiar el tráfico):** conteos por tabla de cada schema comparados Neon vs Supabase; hash agregado (por ejemplo `md5` de concatenación ordenada de claves primarias por tabla) en tablas críticas (usuarios, profesionales, turnos, historias clínicas y sus anexos); comparación de valores de secuencias (`last_value` de numeradores de historia clínica y demás) ajustados al máximo real; smoke de la verificación de credencial pública contra datos reales ya copiados.
5. **Roles y permisos finales:** confirmar `app_user` LOGIN sin bypass ni superuser; confirmar cero privilegios de `anon`/`authenticated`/`service_role` sobre las tablas del sistema (query de verificación incluida en el runbook); revocar default privileges si se migró como `postgres`.
6. **Variables de Vercel (solo nombres, valores en el archivo privado del responsable):** `DATABASE_URL` (pooler transacción, usuario app_user, `sslmode=verify-full&sslrootcert=<ruta-del-asset>`), `DATABASE_URL_UNPOOLED` (pooler sesión, rol migración, solo para operación — no hace falta en el runtime de Vercel), más la decisión pendiente sobre `channel_binding` del punto 1. No hace falta variable nueva si el CA se distribuye como archivo del deploy.
7. **Cambio de tráfico:** desplegar la API apuntando a Supabase; smoke completo (health, login, padrón, verificación de credencial, una escritura menor); monitoreo.
8. **Rollback:** Neon no se borra ni se degrada durante la ventana ni después (mínimo 2 semanas). Volver es redeploy apuntando a las mismas variables de antes. Las escrituras que hubieran ocurrido en Supabase durante el período se replican de vuelta con el mismo mecanismo de copia incremental por tabla (ventana corta: volumen mínimo) o se acepta rehacerlas manualmente con la institución.
9. **Backups en el plan Free:** Supabase Free **no incluye backups automáticos**. Opciones: `pg_dump` programado externo (GitHub Actions con artifacts cifrados o almacenamiento propio — decide el responsable), o upgrade a plan Pro (decisión de costo fuera de alcance). Mientras tanto la custodia sigue siendo la misma que hoy con Neon según PA-0.4 (abierta).
10. **Pausa por inactividad:** el plan Free pausa el proyecto tras una semana sin actividad y hay que restaurarlo manualmente del dashboard. Mitigación operativa: un keep-alive liviano programado (consulta trivial periódica a `/health` ya existente — verificar si Supabase la cuenta como actividad de base de datos; la actividad que cuenta es contra Postgres, así que el health con query sí serviría) o aceptar el riesgo documentado si el uso real es diario (lo será con la institución activa).
11. **Post-migración:** actualizar `.env.example`, AGENT.md y cerebro; cerrar o reencuadrar las preguntas abiertas de plataforma; revisar `db-smoke.sh`/CI si se quiere cobertura contra Supabase.

## Material de la prueba

Las credenciales y la contraseña de runtime generada quedaron únicamente en el archivo privado del responsable (600). Los scripts de sondeo (`tmp-prueba/` del worktree) no forman parte del commit. El proyecto de prueba puede pausarse o borrarse cuando el responsable decida; no contiene nada real.
