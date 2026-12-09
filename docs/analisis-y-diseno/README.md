# Análisis y diseño

Estado: documentación de análisis, sin implementar por sí sola.  
Fecha: 2026-12-08.

Esta carpeta reúne diagramas Mermaid renderizables por GitHub. No reemplaza las fuentes: primero manda la migración aplicada; después las specs de etapa, los ADR y el contrato borrador. Si un diagrama y una fuente difieren, se corrige el diagrama.

## Cómo leerla

- **Aplicado**: existe en `supabase/migrations/20261208120000_init_multitenant.sql`.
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
8. [Etapa 6: cuotas y auditoría (planificada)](08-etapa-6-cuotas-planificada.md): diagramas movidos desde la etapa 5; no se implementan hasta su aprobación.

## Diagramas

| ID  | Archivo                                | Tipo Mermaid      | Qué muestra                                              |
| --- | -------------------------------------- | ----------------- | -------------------------------------------------------- |
| D1  | [01](01-analisis.md)                   | `classDiagram`    | Modelo conceptual de dominio                             |
| D2  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso de fundación                                |
| D3  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso de legajos y credencial                     |
| D4  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso de agenda                                   |
| D5  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso del portal                                  |
| D6  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso de historia clínica y anexo 4A              |
| D7  | [02](02-casos-de-uso.md)               | `flowchart LR`    | Casos de uso de economía (movimientos)                   |
| D8  | [03](03-secuencias.md)                 | `sequenceDiagram` | Login, sesión y contexto RLS                             |
| D9  | [03](03-secuencias.md)                 | `sequenceDiagram` | Alta de profesional                                      |
| D10 | [03](03-secuencias.md)                 | `sequenceDiagram` | Emisión de credencial                                    |
| D11 | [03](03-secuencias.md)                 | `sequenceDiagram` | Verificación pública con IP no falsificable              |
| D12 | [03](03-secuencias.md)                 | `sequenceDiagram` | Reserva pública e idempotencia                           |
| D13 | [03](03-secuencias.md)                 | `sequenceDiagram` | Entrada, afección y SSE                                  |
| D14 | [03](03-secuencias.md)                 | `sequenceDiagram` | Movimiento y auditoría sin valores                       |
| D15 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Esquema completo                                         |
| D16 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Plataforma, legajos y credenciales                       |
| D17 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Agenda y notificaciones                                  |
| D18 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Portal                                                   |
| D19 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Historia clínica y afecciones                            |
| D20 | [04](04-modelo-de-datos-er.md)         | `erDiagram`       | Economía (D20 marca `cuotas` como Etapa 6 – planificada) |
| D21 | [05](05-arquitectura-en-capas.md)      | `classDiagram`    | Capas del módulo profesionales                           |
| D22 | [05](05-arquitectura-en-capas.md)      | `flowchart LR`    | Imports prohibidos y verificación                        |
| D23 | [05](05-arquitectura-en-capas.md)      | `flowchart LR`    | Pipeline HTTP                                            |
| D24 | [06](06-componentes-y-despliegue.md)   | `flowchart LR`    | Componentes y despliegue                                 |
| D25 | [06](06-componentes-y-despliegue.md)   | `flowchart TD`    | Branches de Neon                                         |
| D26 | [07](07-estados-y-actividades.md)      | `stateDiagram-v2` | Estados del turno                                        |
| D27 | [08](08-etapa-6-cuotas-planificada.md) | `stateDiagram-v2` | Estados de la cuota (Etapa 6 – planificada)              |
| D28 | [07](07-estados-y-actividades.md)      | `stateDiagram-v2` | Estado de habilitación                                   |
| D29 | [07](07-estados-y-actividades.md)      | `stateDiagram-v2` | Ciclo de credencial                                      |
| D30 | [07](07-estados-y-actividades.md)      | `stateDiagram-v2` | Estados de notificación                                  |
| D31 | [07](07-estados-y-actividades.md)      | `stateDiagram-v2` | Linaje de afección                                       |
| D32 | [07](07-estados-y-actividades.md)      | `flowchart TD`    | Importación conciliada                                   |
| D33 | [07](07-estados-y-actividades.md)      | `flowchart TD`    | Barrido y reintento de recordatorios                     |
| D34 | [07](07-estados-y-actividades.md)      | `flowchart TD`    | Cálculo de huecos libres                                 |
| D35 | [08](08-etapa-6-cuotas-planificada.md) | `sequenceDiagram` | Cuotas y auditoría (Etapa 6 – planificada)               |
| D36 | [08](08-etapa-6-cuotas-planificada.md) | `flowchart LR`    | Casos de uso de cuotas (Etapa 6 – planificada)           |

## Convenciones

- Los nombres de tablas y columnas van en snake_case como en la base.
- Los ejemplos son ficticios: `Ana Ejemplo`, `Profesional de prueba`, `MP-0000`, DNI `00000000`, teléfono `+540000000000` y `persona@ejemplo.invalid`.
- No se documentan montos: solo `<monto>` o `null`.
- Las IPs de ejemplo pertenecen a 203.0.113.0/24 o 198.51.100.0/24.
- Las variables se nombran sin valores: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`.

## Notas de coherencia

1. **Proveedores sin elegir.** ADR 0005 deja abierto Twilio o Meta para WhatsApp y Resend o Brevo para email. Los diagramas nombran ambos sin elegir.
2. **Auditoría sin valores.** RN-0.21 ya no tiene excepción: `auditoria.detalle` lleva solo nombres de campos en las etapas 0 a 5; nunca montos, datos clínicos ni de identificación. Si la etapa 6 audita valores de cuotas lo decide PA-6.2.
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
13. **`sincronizaciones_calendario`.** No se dibuja: su creación depende de PA-2.7.
14. **Zonas de mano.** El catálogo las contempla como opcionales hasta PA-4A.2; el modelo de catálogo no cambia por eso.
15. **Cuotas.** La tabla `cuotas` existe vacía en la migración inicial y el YAML ya no lista rutas de cuotas. Todo lo de cuotas es la etapa 6, planificada, y vive en [08](08-etapa-6-cuotas-planificada.md).
16. **Llamadas del navegador.** Solo verificación, disponibilidad y reserva (RN-0.37). Padrón, contenidos públicos y `turnos/profesionales` los pide el servidor de Next, con caché; los diagramas D11 y D12 son los únicos con llamada directa del navegador.
