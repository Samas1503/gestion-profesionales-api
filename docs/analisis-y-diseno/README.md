# Análisis y diseño

Estado revisado: **2026-12-23**. Esta carpeta documenta el análisis y el diseño del backend con diagramas Mermaid renderizables por GitHub. No es una fuente ejecutable: si un diagrama difiere del código o de las migraciones, se corrige el diagrama.

## Fuentes y precedencia

1. Migraciones activas: `db/migrations/global/` y `db/migrations/tenant/`.
2. Código y tests de `src/` y `test/`.
3. [../CEREBRO.md](../CEREBRO.md) para estado operativo vigente.
4. ADR y specs de cada etapa para decisiones y alcance planificado.
5. Estos documentos, como síntesis verificada.

La línea `supabase/migrations/` es solo referencia histórica de la arquitectura compartida anterior a ADR 0020.

## Cómo leerla

- **Implementado**: existe en migraciones/código actuales de `dev`. Los documentos lo marcan explícitamente.
- **Planificado o especificado**: sale de una spec aprobada/propuesta pero no tiene migraciones ni endpoints activos. En particular, historia clínica (etapa 4), economía (etapa 5) y comisión/plataforma comercial (etapa 6) no tienen flujos implementados.
- Las tablas operativas de una institución viven en `tenant_<slug_seguro>_<uuid12>`; identidad, membresías, autorización, auditoría de plataforma e índices opacos viven en `public`/`app`.
- Los diagramas ER son lógicos: no repiten `tenant_id`, índices ni cada CHECK. El inventario exacto se verifica contra las migraciones.
- `RF`, `RNF` y `CU` son identificadores de análisis; no implican por sí mismos implementación.

## Índice vigente

1. [Análisis](01-analisis.md): problema, actores, requisitos y modelo conceptual, con separación entre lo implementado y lo planificado.
2. [Casos de uso](02-casos-de-uso.md): casos por etapa y fichas textuales; las etapas no iniciadas quedan marcadas como objetivo.
3. [Secuencias](03-secuencias.md): flujos HTTP, transacciones, RLS, autorización, agenda, SSE, integraciones y auditoría.
4. [Modelo de datos ER](04-modelo-de-datos-er.md): inventario relacional verificado contra las migraciones globales/tenant y notas de constraints/estados reales.
5. [Arquitectura en capas](05-arquitectura-en-capas.md): módulos, capas, pipeline HTTP y reglas de dependencia implementadas.
6. [Componentes y despliegue](06-componentes-y-despliegue.md): Vercel serverless, Neon, worker-tick/cron externo, R2, proveedores, CI y deudas operativas.
7. [Estados y actividades](07-estados-y-actividades.md): máquinas de estado verificadas de tenant, usuarios, legajos, agenda, notificaciones, Calendar, portal del paciente, solicitudes y sugerencias; no inventa ciclos de historia/economía.
8. [Schema por institución](08-schema-por-institucion.md): análisis original de ADR 0020 más notas de implementación e inventario actual de control plane/data plane.

## Convenciones

- Nombres físicos en snake_case; DTOs/JSON en camelCase.
- Ejemplos siempre ficticios: personas, documentos, teléfonos, correos, IPs y matrículas no reales.
- No se documentan secretos, montos, aranceles ni datos personales.
- Las variables de entorno se nombran sin valores.
- Mermaid debe ser válido para GitHub. Después de editar diagramas, correr la verificación de sintaxis/enlaces documentada en la bitácora o el checklist de la sesión.

## Advertencias de coherencia vigentes

- `docs/diagramas/PLAN.md` es un plan histórico no ejecutado; no describe el inventario actual de diagramas.
- El worker interno `POST /v1/interno/worker-tick` está implementado pero excluido deliberadamente del documento OpenAPI público por `@ApiExcludeController` y protegido por `WORKER_TICK_CLAVE`.
- El stream de disponibilidad usa `text/event-stream`; no es un JSON paginado.
- Las operaciones de historia clínica y finanzas presentes en el contrato como objetivo están marcadas `x-implementado: false`; los controllers actuales son stubs y no prueban que el dominio exista.
- Los diagramas de etapas 4 a 10 son de diseño/planificación. No deben leerse como tablas, endpoints ni integraciones disponibles.
