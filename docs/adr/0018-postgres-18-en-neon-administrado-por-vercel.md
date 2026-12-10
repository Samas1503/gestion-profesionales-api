# ADR 0018 — Postgres 18 en Neon administrado por Vercel

- Estado: aceptada
- Fecha: 2026-12-09

## Contexto

[ADR 0008](0008-neon-como-base-postgres.md) fijó Neon serverless Postgres 16. La organización de Neon elegida está administrada por Vercel y no permite crear proyectos directamente con la CLI/API de Neon. La integración de Vercel sí puede provisionar el recurso, pero no ofrece elegir la versión de Postgres: los recursos nuevos usan la versión por defecto actual de Neon, Postgres 18. El responsable aceptó esa salida el 2026-12-09, con la condición operativa de verificar compatibilidad real.

## Decisión

- El proyecto Neon inicial se provisiona por la integración de Vercel en la región `gru1` y usa Postgres 18.
- Postgres 18 reemplaza a Postgres 16 como versión del entorno cloud gestionado. No se fuerza un downgrade ni se crea el proyecto en otra organización solo por la versión.
- El SQL de migraciones sigue siendo plano y portable: se mantiene compatibilidad con Postgres 16 y Postgres 18 siempre que no haya un motivo nuevo para romperla.
- CI verifica migraciones y smoke contra Postgres 16 y Postgres 18. El compose local existente queda en Postgres 16 como prueba de compatibilidad; las pruebas puntuales de Postgres 18 pueden usar un contenedor descartable.
- La región `gru1` se eligió por latencia para el entorno inicial. No resuelve la base legal de transferencia internacional de datos personales: PA-0.3 sigue abierta.

## Consecuencias

- Las migraciones, RLS, seed, rollback, `SET LOCAL ROLE`, `statement_timeout` y aislamiento por tenant fueron verificados localmente contra Postgres 18.7 además de Postgres 16. Después de la provisión, migraciones, seed, rol `app_user`, pooler y arranque de la API también fueron verificados contra la branch cloud `dev` en Postgres 18.
- Los documentos que digan solo «Postgres 16» se interpretan como compatibilidad mínima histórica salvo que se actualicen; el entorno Neon/Vercel es Postgres 18.
- Si una exigencia futura obliga a Postgres 16 exacto, habrá que crear otro proyecto fuera de la organización administrada por Vercel o migrar el recurso; esa no es la decisión actual.
- Esta decisión actualiza ADR 0008 sin cambiar Neon como proveedor, el modelo de branches ni el uso de Supabase solo para Auth.
