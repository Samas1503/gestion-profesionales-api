# Análisis y diseño

Estado: documentación de análisis, sin implementar por sí sola.  
Fecha: 2026-12-08.

Esta carpeta reúne diagramas Mermaid renderizables por GitHub. No reemplaza las fuentes: primero mandan las migraciones aplicadas (`db/migrations/global/` y `db/migrations/tenant/` desde ADR 0020); después las specs de etapa, los ADR y el contrato borrador. Si un diagrama y una fuente difieren, se corrige el diagrama.

## Cómo leerla

- **Aplicado**: existe en las migraciones. Hasta el 2026-12-10 la línea activa era `supabase/migrations/` (hoy solo referencia legacy); desde la implementación de ADR 0020 son `db/migrations/global/` y `db/migrations/tenant/`. Los diagramas de tablas no distinguen el schema físico: las tablas operativas de una institución viven en su schema `tenant_<slug_seguro>_<uuid12>` y las de control plane en `public`.
- **Planificado**: sale de una spec y todavía no está migrado ni implementado.
- `RF-<etapa>.<n>`: requisito funcional.
- `RNF-<n>`: requisito no funcional.
- `CU-<etapa>.<n>`: caso de uso.
- Las rutas de los diagramas siguen las specs cuando el YAML todavía está en borrador anterior. Las diferencias están en “Notas de coherencia”.

## Índice

1. [Análisis](01-analisis.md): problema, actores, RF/RNF y modelo conceptual.
2. [Casos de uso](02-casos-de-uso.md): diagramas por etapa y fichas textuales.
3. [Secuencias](03-secuencias.md): flujos HTTP, transacciones, RLS, SSE y auditoría.
4. [Modelo de datos ER](04-modelo-de-datos-er.md): esquema aplicado y planificado.
5. [Arquitectura en capas](05-arquitectura-en-capas.md): módulo, imports y pipeline HTTP.
6. [Componentes y despliegue](06-componentes-y-despliegue.md): Vercel, Neon, Auth, proveedores y branches.
7. [Estados y actividades](07-estados-y-actividades.md): máquinas de estado y procesos.
8. [Schema por institución](08-schema-por-institucion.md): distribución control plane/data plane adoptada por ADR 0020, con `public` vs schemas tenant, riesgos y plan de migración. Implementada el 2026-12-10; ver sus notas de implementación.

## Diagramas

| ID  | Archivo                              | Tipo Mermaid      | Qué muestra                                                                           |
| --- | ------------------------------------ | ----------------- | ------------------------------------------------------------------------------------- |
| D1  | [01](01-analisis.md)                 | `classDiagram`    | Modelo conceptual de dominio                                                          |
| D2  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de fundación                                                             |
| D3  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de legajos y credencial                                                  |
| D4  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de agenda                                                                |
| D5  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso del portal                                                               |
| D6  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de historia clínica y anexo 4A                                           |
| D7  | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de economía                                                              |
| D8  | [03](03-secuencias.md)               | `sequenceDiagram` | Login, sesión y contexto RLS                                                          |
| D9  | [03](03-secuencias.md)               | `sequenceDiagram` | Alta de profesional                                                                   |
| D10 | [03](03-secuencias.md)               | `sequenceDiagram` | Emisión de credencial                                                                 |
| D11 | [03](03-secuencias.md)               | `sequenceDiagram` | Verificación pública con IP no falsificable                                           |
| D12 | [03](03-secuencias.md)               | `sequenceDiagram` | Reserva pública e idempotencia                                                        |
| D13 | [03](03-secuencias.md)               | `sequenceDiagram` | Entrada, afección y SSE                                                               |
| D14 | [03](03-secuencias.md)               | `sequenceDiagram` | Cuotas y auditoría                                                                    |
| D15 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Esquema completo                                                                      |
| D16 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Plataforma, legajos y credenciales                                                    |
| D17 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Agenda y notificaciones                                                               |
| D18 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Portal                                                                                |
| D19 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Historia clínica y afecciones                                                         |
| D20 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Economía                                                                              |
| D21 | [05](05-arquitectura-en-capas.md)    | `classDiagram`    | Capas del módulo profesionales                                                        |
| D22 | [05](05-arquitectura-en-capas.md)    | `flowchart LR`    | Imports prohibidos y verificación                                                     |
| D23 | [05](05-arquitectura-en-capas.md)    | `flowchart LR`    | Pipeline HTTP                                                                         |
| D24 | [06](06-componentes-y-despliegue.md) | `flowchart LR`    | Componentes y despliegue                                                              |
| D25 | [06](06-componentes-y-despliegue.md) | `flowchart TD`    | Branches de Neon                                                                      |
| D26 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estados del turno                                                                     |
| D27 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estados de la cuota                                                                   |
| D28 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estado de habilitación                                                                |
| D29 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Ciclo de credencial                                                                   |
| D30 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estados de notificación                                                               |
| D31 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Linaje de afección                                                                    |
| D32 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Importación conciliada                                                                |
| D33 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Barrido y reintento de recordatorios                                                  |
| D34 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Cálculo de huecos libres                                                              |
| D35 | [02](02-casos-de-uso.md)             | `flowchart LR`    | Casos de uso de comisión por uso (etapa 6, planificada)                               |
| D36 | [03](03-secuencias.md)               | `sequenceDiagram` | Factura mensual y consulta del tenant (etapa 6, planificada)                          |
| D37 | [04](04-modelo-de-datos-er.md)       | `erDiagram`       | Comisión por uso (etapa 6, planificada)                                               |
| D38 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estados de la factura de plataforma (etapa 6, planificada)                            |
| D39 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Conteo mensual de asociados activos (etapa 6, planificada)                            |
| D40 | [07](07-estados-y-actividades.md)    | `stateDiagram-v2` | Estados de la solicitud de alta de socio (etapa 6, planificada)                       |
| D41 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Alta de socio, resolución y conteo (etapa 6, planificada)                             |
| D42 | [07](07-estados-y-actividades.md)    | `flowchart TD`    | Qué usuarios cuentan como socios activos, incluido el personal (etapa 6, planificada) |
| D43 | [08](08-schema-por-institucion.md)   | `flowchart TD`    | Arquitectura destino de `public` como control plane y schemas tenant por institución  |

## Convenciones

- Los nombres de tablas y columnas van en snake_case como en la base.
- Los ejemplos son ficticios: `Ana Ejemplo`, `Profesional de prueba`, `MP-0000`, DNI `00000000`, teléfono `+540000000000` y `persona@ejemplo.invalid`.
- No se documentan montos: solo `<monto>` o `null`.
- Las IPs de ejemplo pertenecen a 203.0.113.0/24 o 198.51.100.0/24.
- Las variables se nombran sin valores: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`.

## Notas de coherencia

1. **Proveedores sin elegir.** ADR 0005 deja abierto Twilio o Meta para WhatsApp y Resend o Brevo para email. Los diagramas nombran ambos sin elegir.
2. **Auditoría con lista blanca.** RN-0.21 y RN-5.10 permiten guardar valores anterior/nuevo solo para `estado` y `monto` de `cuotas`. Para todo lo demás, `auditoria.detalle` lleva solo nombres de campos; nunca datos clínicos ni de identificación.
3. **Rutas públicas de turnos.** El YAML vigente todavía tiene `GET /v1/turnos/disponibilidad` y `POST /v1/turnos`, y no tiene el listado de profesionales con agenda. Las specs planifican las tres rutas bajo `/v1/publico/{tenantSlug}/turnos…`. Los diagramas usan las rutas planificadas.
4. **Webhook.** El YAML tiene `POST /v1/webhooks/whatsapp`; la spec de etapa 2 planifica `POST /v1/webhooks/whatsapp/{tenantSlug}` y agrega el GET de verificación de Meta.
5. **Tenant actual.** El YAML conserva `GET /v1/tenants`; la etapa 0 planifica `GET /v1/tenants/actual`.
6. **Credencial.** El YAML vigente describe una respuesta mínima anterior; la etapa 1 planifica `CredencialDetalle`, emisión, revocación y lectura propia. Los diagramas siguen la spec.
7. **Historia clínica.** El YAML conserva `POST /v1/historias-clinicas/{historiaId}/fichas` y no tiene el alta de entradas; la spec de etapa 4 retira la ficha independiente y la incorpora al alta de entrada. Los diagramas usan `POST /v1/historias-clinicas/{historiaId}/entradas`.
8. **Anexo 4A.** Los endpoints de catálogos, afecciones y stream todavía no existen en el YAML vigente; son planificados y aparecen como tales.
9. **Vercel y worker.** El responsable indicó Vercel, pero el worker de larga vida, el rate limit en memoria y el pool por instancia no cierran en serverless. PA-0.2 bloquea producción; los diagramas muestran cron como consecuencia abierta, no como decisión implementada.
10. **RLS aplicada y planificada.** La migración inicial aísla por tenant y restringe historias al profesional. Las políticas RESTRICTIVE por rol de legajos, agenda, portal, pacientes y finanzas son planificadas en specs.
11. **Vistas.** `padron_publico` existe en la migración inicial pero se elimina en etapa 1 y se reemplaza por una función DEFINER. `afecciones_vigentes` es planificada. Ninguna se dibuja como tabla.
12. **Estado `reservado`.** El enum lo admite, pero RN-2.9 dice que no se asigna hasta cerrar la diferencia Nuevo/Reservado.
13. **Integración Google Calendar.** PA-2.7 ya está resuelta y el anexo define `conexiones_calendario`, `conexiones_calendario_secretos`, `oauth_inicios_calendario` y `sincronizaciones_calendario`. Se dibujan como tablas planificadas de la etapa 2; el anexo manda en columnas, invariantes y manejo de secretos.
14. **Zonas de mano.** El catálogo las contempla como opcionales hasta PA-4A.2; el modelo de catálogo no cambia por eso.
15. **Cuotas.** El YAML vigente solo lista `GET /v1/finanzas/cuotas`; la etapa 5 planifica el alta y el PATCH usados en la secuencia de tesorería.
16. **Llamadas del navegador.** Solo verificación, disponibilidad y reserva (RN-0.37). Padrón, contenidos públicos y `turnos/profesionales` los pide el servidor de Next, con caché; los diagramas D11 y D12 son los únicos con llamada directa del navegador.
17. **Schema por institución.** ADR 0020 adoptó el documento 08 y se implementó el 2026-12-10. Los diagramas de tablas no cambian: describen el modelo lógico sin importar el schema físico. Donde una tabla dibujada es operativa, vive en el schema `tenant_<slug_seguro>_<uuid12>` de cada institución; las tablas de identidad, autorización, ruteo y auditoría de plataforma viven en `public`. Los diagramas anteriores a la implementación que dibujen todo en un solo schema se leen con esa corrección.
