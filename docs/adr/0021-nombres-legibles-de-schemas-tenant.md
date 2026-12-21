# ADR 0021 — Nombres legibles de schemas tenant

Estado: aceptada e implementada el 2026-12-10.

Fecha: 2026-12-10.

Modifica el punto 11 de [ADR 0020](0020-schema-por-institucion-con-control-plane-en-public.md), sin cambiar la separación control plane/data plane ni el nivel de aislamiento lógico.

## Contexto

ADR 0020 definió schemas `tenant_<slug_seguro>_<uuid12>`. Ese nombre es estable y único, pero resulta poco operable: al inspeccionar Neon, exports o backups no se ve de inmediato a qué institución pertenece cada schema.

El responsable pidió identificar físicamente los schemas con las instituciones. También se evaluó si convenía pasar directamente a un proyecto Neon por institución para evitar conflictos y separar backups. Por ahora se decidió mantener schema-per-institution —el nivel de aislamiento pedido sigue siendo lógico y la demo de fase 1 está demasiado cerca para un pivote federado— y reevaluar project-per-institution antes de producción si aparece un requisito firme de restauración/PITR independiente, residencia regional o ciclo de vida contractual por institución.

## Decisión

1. Los schemas tenant se llaman:

   ```text
   tenant_<slug_seguro>_<uuid12>
   ```

2. `slug_seguro` es el `slug` vigente en `public.tenants` al momento de provisionar, con `-` convertido en `_`. El slug ya es ASCII minúsculo por CHECK (`[a-z0-9-]`); la conversión evita identificadores con guiones y comillas obligatorias.
3. `uuid12` son los últimos 12 caracteres hex del UUID interno del tenant. El UUID completo sigue siendo la clave interna; el sufijo evita colisiones si un slug se reutiliza después de una baja y distingue fixtures que comparten prefijos artificiales.
4. Ejemplo ficticio:

   ```text
   slug: colegio-demo-b
   id:   10000000-0000-4000-8000-000000000002
   schema: tenant_colegio_demo_b_000000000002
   ```

5. El slug queda limitado a 43 bytes para que el identificador completo no supere el límite de 63 bytes de Postgres: `tenant_` (7) + slug (43) + `_` (1) + uuid12 (12).
6. `public.tenants.schema_nombre` sigue siendo la fuente autoritativa del schema. El servidor lo deriva solo de `tenant_id + slug` leídos en control plane o lo lee ya persistido; el cliente nunca envía schema.
7. El slug no puede cambiarse con un UPDATE una vez que el tenant tiene `schema_nombre`. Cambiarlo exige una migración operativa explícita porque implica renombrar el schema, actualizar el control plane y reescribir/revisar objetos dependientes.
8. La migración de corte renombra los schemas `tenant_<slug_seguro>_<uuid12>` existentes y actualiza `app.migraciones_tenant.schema_nombre`.
9. Como `ALTER SCHEMA ... RENAME TO` no reescribe las referencias internas de funciones ya creadas, el fan-out tenant incluye una migración que reescribe las funciones tenant-local cuando su definición todavía menciona el nombre legacy.

## Consecuencias

- La operación en Neon y los export/backup por schema quedan identificables por institución sin exponer datos personales ni usar el nombre libre con espacios/acentos.
- El nombre ya no depende solamente del UUID, pero sigue siendo determinístico, único y validado por regex. No se aceptan schemas desde el cliente.
- Si una institución cambia de slug o de nombre comercial, el schema no se renombra automáticamente. Esa operación queda como caso operativo excepcional.
- La longitud de slugs queda acotada; slugs más largos deben acortarse antes del alta.
- Esto **no** cambia el aislamiento: sigue siendo lógico dentro de una misma base. Tampoco da PITR independiente, compute independiente ni restauración de una institución sin afectar al resto.
- Los backups por institución siguen dependiendo de exportaciones lógicas por schema y runbooks propios. Si la exigencia real es restauración independiente de punto en el tiempo o custodia contractual separada, debe reevaluarse project-per-institution antes de cargar datos reales.

## Alternativas descartadas

- `tenant_<slug_seguro>_<uuid12>`: máxima estabilidad, pero ilegible en operación y backups.
- `tenant_<slug>` sin sufijo: legible, pero puede colisionar si un slug se reutiliza tras una baja y deja menos margen frente al límite de 63 bytes.
- Nombre libre de la institución: contiene espacios, acentos y puede cambiar; obligaría a normalización irreversible o identificadores quoteados.
- Project-per-institution ahora: arquitectura más fuerte para backups/PITR, pero exige catálogo de conexiones, enrutado por proyecto, migraciones federadas y reconciliación de escrituras entre proyectos. Se pospone como evaluación de producción, no se descarta definitivamente.
