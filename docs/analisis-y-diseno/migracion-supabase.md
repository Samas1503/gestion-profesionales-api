# Migración de la base de producción de Neon a Supabase

Documento operativo de la migración aprobada por el responsable. Describe el procedimiento genérico de preparación, corte y rollback, más el plan de backups. Los valores concretos (hosts, referencias de proyecto, credenciales, dumps) viven únicamente en el material privado del responsable; acá no hay secretos ni datos reales.

La compatibilidad se probó antes en un proyecto desechable con datos ficticios; la prueba evidenció dos condiciones de plataforma que este hotfix y este procedimiento resuelven:

1. El pooler de Supabase (Supavisor) encadena sus certificados a la CA propia "Supabase Root 2021 CA", ajena al bundle del sistema: la validación fuerte exige distribuir esa CA pública. Quedó embebida en `src/config/supabase-pooler.ts` y el driver la aplica automáticamente cuando el host es del pooler, con `rejectUnauthorized` y verificación de hostname estándar. En node-pg los parámetros de `connectionString` pisan el objeto `ssl`, así que el driver entrega la cadena sin parámetros de query en esos hosts; por eso la URL prevista lleva únicamente `?sslmode=verify-full`.
2. El pooler no ofrece SCRAM-SHA-256-PLUS, así que `channel_binding=require` no es usable ahí. La excepción a la regla productiva es exclusiva para hosts que coinciden exactamente con `^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$`, únicamente con `sslmode=verify-full` y sin ningún otro parámetro (ni `host`/`hostaddr` que desvíen, ni `ssl`/`uselibpqcompat`/`sslrootcert` que debiliten, ni duplicados). Para Neon y cualquier otro host la exigencia de `channel_binding=require` no cambia.

## Preparación (ya ejecutada sobre el proyecto destino)

1. Crear el proyecto Supabase en la región elegida. Crear el rol de migración/operación (`colegio_owner`): LOGIN, CREATEROLE, BYPASSRLS, sin SUPERUSER, con CREATE en la base y USAGE+CREATE en `public`, miembro de `app_user` — el equivalente al owner de Neon. `app_user` con LOGIN, sin SUPERUSER ni BYPASSRLS ni membresías. Revocar los default privileges del rol `postgres` en `public` para `anon`/`authenticated`/`service_role` (Supabase los preinstala y otorgarían privilegios automáticos sobre objetos creados por `postgres`; los objetos del Colegio se crean con el rol custom, que no tiene esos defaults).
2. Captura consistente desde Neon con `pg_dump --snapshot` en formato custom, junto con los checksums por tabla del mismo snapshot (un worker escribe auditoría cada minuto: sin snapshot compartido la verificación no cierra).
3. Restauración con el procedimiento reutilizable de la carpeta privada, como `colegio_owner` por el pooler de sesión, en una sola transacción y cortando ante el primer error. Ajustes aplicados, todos listados: exclusión de las entradas DEFAULT ACL de `cloud_admin`/`neon_superuser` (específicas de Neon), exclusión de las entradas EXTENSION y COMMENT ON EXTENSION (ya instaladas en el destino), y reescritura de `public.digest(` a `extensions.digest(` únicamente en `app.sha256_seguro` — exactamente lo que la migración original genera cuando resuelve el schema de pgcrypto en Supabase. `SET transaction_timeout` se conservó porque Postgres 17 lo acepta. El procedimiento tiene modo de limpieza explícito y separado, validación de sintaxis con ROLLBACK previa y guarda que lo congela cuando existe el archivo de corte realizado.
4. Verificación completa antes de considerar el corte: diff de checksums por tabla contra la referencia del mismo snapshot (idéntico), diff de catálogo (tablas, RLS/FORCE, columnas, constraints, índices, triggers, políticas, funciones, grants — diferencias solo de plataforma, cada una explicada), registros de migraciones globales y tenant coincidentes exactamente con los archivos de `main` (sin pendientes ni sobrantes — **las migraciones de etapas no publicadas en `dev` no se aplican**), vector conocido de `sha256_seguro` correcto, y exposición cero de `anon`/`authenticated`/`service_role` (privilegios efectivos de tablas/columnas, USAGE en schemas privados y EXECUTE en funciones SECURITY DEFINER).

## Corte (no ejecutado en esta preparación)

1. Ventana de mantenimiento anunciada; la API queda fuera de servicio o en solo lectura operativa.
2. Captura final consistente desde Neon (mismo mecanismo de snapshot). Repetir limpieza + restauración + verificación con el procedimiento — por eso es reutilizable.
3. Configurar en Vercel `DATABASE_URL` (rol `app_user`, pooler de transacción, solo `?sslmode=verify-full`) y `DATABASE_URL_UNPOOLED` (rol owner, pooler de sesión, solo para operación). La CA no necesita variable: va embebida en el código desde este hotfix.
4. Desplegar `main` con el hotfix, smoke completo (health, readiness, login, padrón, verificación de credencial) y monitoreo. Recién ahí abrir el tráfico.
5. Confirmado el corte, crear el archivo de guarda que congela el procedimiento de restauración.

## Rollback

Neon no se borra ni se degrada durante la ventana ni después (mínimo dos semanas). Volver es redeploy con las variables anteriores. Las escrituras que hubieran ocurrido en Supabase durante el período se replican de vuelta con el mismo mecanismo de copia consistente o se rehacen manualmente con la institución (volumen mínimo en ventana corta).

## Plan de backups en Supabase (plan, nada programado todavía)

El plan Free de Supabase no incluye backups automáticos. Plan propuesto:

- **Captura**: `pg_dump` diario en formato custom, limitado a los schemas del Colegio, ejecutado con un rol con BYPASSRLS (el de operación) para que el contenido no quede recortado por RLS. Consistencia con `--snapshot` o en ventana de baja actividad.
- **Cifrado antes de salir**: el dump se cifra localmente con una clave pública (age o similar) y solo el cifrado sale de la máquina que lo genera; la clave privada queda en custodia del responsable, nunca en el runner.
- **Almacenamiento**: destino privado externo a Supabase (objeto storage privado o repositorio de artifacts cifrado), decidido por el responsable.
- **Retención**: 14 diarios, 8 semanales, 6 mensuales, con poda automática.
- **Alerta**: si la captura o el cifrado fallan, el responsable recibe aviso el mismo día (un backup que falla en silencio es peor que ninguno).
- **Prueba de restauración**: mensual, en una base descartable, verificando checksums por tabla contra la referencia — un backup que nunca se restauró no es un backup.
- **Qué falta para programarlo**: elegir el runner (GitHub Actions programado o máquina del responsable), el almacenamiento externo, generar el par de claves y custodiarlo, y aprobar la automatización. Nada de eso está decidido ni programado todavía.

Nota de plataforma relacionada: el plan Free pausa el proyecto tras una semana de inactividad. `/health` no toca la base de datos y `/health/ready` sí — un keep-alive que quiera contar como actividad tiene que pegarle a `/health/ready` (o a cualquier endpoint con consulta), no a `/health`. Con la institución operando a diario la pausa no debería ocurrir, pero conviene saberlo para períodos de receso.
