# Etapa 3 — Anexo: convocatorias, inscripciones y disertantes de cursos

**Estado al 2026-12-26:** implementado en la rama `feat/etapa-3-portal-publico-fase-2` (PR pendiente contra `dev`; sin mergear, desplegar ni migrar en Neon). El detalle de esta spec sigue siendo el requisito; cualquier diferencia fina con lo implementado manda sobre el código y los tests.

**Fecha de la especificación:** 2026-12-10, por decisión del responsable en esa misma fecha.

Referencias: [spec de la etapa 3](etapa-3-portal-publico.md), [roadmap de la etapa](../roadmap/etapa-3-portal-publico.md), [etapa 5](etapa-5-gestion-economica.md), [roles y permisos](../roles-y-permisos.md), [preguntas abiertas](../preguntas-abiertas.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 está implementado: todas las tablas de este anexo pertenecen al schema tenant `tenant_<slug_seguro>_<uuid12>` de cada institución y se crean como un pack nuevo de `db/migrations/tenant/` cuando se implemente. Cumplen `tenant_id` con CHECK fijo, FK compuestas, RLS forzada y grants explícitos a `app_user`.

## 1. Decisiones del responsable (2026-12-10)

- Los cursos y capacitaciones **pueden ser dictados por profesionales externos** al Colegio, no solo por matriculados.
- Cada curso o capacitación **tiene una convocatoria**: período de inscripción con apertura y cierre.
- Las **inscripciones se registran** en el sistema.
- Pueden inscribirse matriculados y, **dependiendo del curso**, también personas no matriculadas y estudiantes de la carrera de podología. La convocatoria define sus destinatarios.
- El cobro de una inscripción emite un **comprobante interno del Colegio** (no fiscal; no es factura AFIP).
- El cobro de inscripciones **se integra con la gestión económica** de la etapa 5: es un movimiento de ingreso del tenant vinculado a la inscripción.

## 2. Objetivo y alcance

Administrar la vida completa de la oferta de capacitaciones: quién la dicta, quién puede inscribirse y hasta cuándo, el registro de inscriptos y el cobro con su comprobante interno.

## 3. Dentro / fuera de alcance

| Dentro                                                             | Fuera                                               | Lo cubre                     |
| ------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------- |
| Catálogo de disertantes, externos o matriculados                   | Cuenta de usuario para disertantes externos         | No la tienen; no acceden     |
| Convocatoria por curso con apertura, cierre, destinatarios y costo | Convocatorias de eventos                            | PA-3.12                      |
| Inscripción manual por secretaría/presidencia                      | Autoinscripción pública sin cuenta (formulario web) | PA-3.5                       |
| Autoinscripción del profesional con cuenta                         | Acreditación de la condición de estudiante          | PA-3.6                       |
| Cobro integrado con finanzas y comprobante interno                 | Factura fiscal, AFIP, CAE                           | Fuera del proyecto           |
| Estados de inscripción registrada/confirmada/cancelada             | Cobro en línea o pasarela de pagos                  | Fuera del proyecto (etapa 5) |
| Cupo máximo por convocatoria                                       | Lista de espera y publicación de vacantes restantes | PA-3.8                       |
|                                                                    | Costos diferenciados por tipo de destinatario       | PA-3.9                       |
|                                                                    | Reintegro al cancelar una inscripción paga          | PA-3.10                      |
|                                                                    | Numeración y formato del comprobante interno        | PA-3.11                      |
|                                                                    | Certificados de asistencia o aprobación             | No pedido                    |

## 4. Conceptos

**Disertante.** Persona que dicta un curso. Puede ser externa al Colegio o una matriculada del tenant. La externa no tiene usuario ni acceso: es solo un dato de catálogo. Ver [glosario](../GLOSARY.md).

**Convocatoria.** Condiciones de inscripción de un curso: ventana de apertura/cierre, destinatarios habilitados, cupo máximo opcional y costo. Un curso tiene a lo sumo una convocatoria vigente. La convocatoria no existe sin el curso.

**Destinatarios.** Tipos de personas que pueden inscribirse a una convocatoria: `matriculados`, `no_matriculados`, `estudiantes` (de la carrera de podología). Cada convocatoria declara uno o más; la inscripción se rechaza si el tipo del inscripto no está habilitado.

**Inscripción.** Registro de una persona en una convocatoria. Guarda el tipo de inscripto, el nombre y el contacto mínimo; si es matriculada del tenant, además queda vinculada a su legajo.

**Comprobante interno.** Constancia interna del Colegio por el cobro de una inscripción. No es fiscal. Su numeración y formato están en PA-3.11.

## 5. Roles

| Rol         | Qué hace en este anexo                                                            |
| ----------- | --------------------------------------------------------------------------------- |
| público     | Ve disertantes y convocatoria en el detalle público del curso publicado           |
| presidencia | Gestiona disertantes, convocatoria e inscripciones                                |
| secretaria  | Gestiona disertantes, convocatoria e inscripciones                                |
| tesoreria   | Registra el cobro de inscripciones y lee inscripciones para esa gestión           |
| profesional | Se autoinscribe a convocatorias destinadas a matriculados y lee sus inscripciones |
| paciente    | Sin acceso de gestión                                                             |

## 6. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-3A.1 — Disertante externo en un curso publicado

**Dado** un disertante externo cargado con su nombre, sin vínculo a legajo.  
**Cuando** secretaría lo asigna a un curso publicado y el público envía `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}`.  
**Entonces** la respuesta incluye el disertante con su nombre en la lista `disertantes`, en el orden asignado.  
**Y** el disertante externo no existe como usuario del sistema ni aparece en el padrón.

### HU-3A.2 — Convocatoria visible en el curso publicado

**Dado** un curso publicado con convocatoria de apertura y cierre, destinatarios y costo.  
**Cuando** el público consulta el detalle del curso.  
**Entonces** recibe la convocatoria con `apertura`, `cierre`, `destinatarios`, `cupo` y `costo`.  
**Y dado** un contenido no publicado, **cuando** se consulta, **entonces** responde 404 uniforme como hoy, sin revelar convocatoria.

### HU-3A.3 — Inscripción manual dentro de destinatarios

**Dado** una convocatoria abierta con destinatarios `matriculados` y `estudiantes`.  
**Cuando** secretaría envía `POST /v1/contenidos/{contenidoId}/inscripciones` con tipo `estudiante`, nombre y contacto.  
**Entonces** recibe `201` con la inscripción en estado `registrada` y queda auditada.

### HU-3A.4 — Inscripción rechazada fuera de destinatarios

**Dado** una convocatoria abierta con destinatarios solo `matriculados`.  
**Cuando** secretaría intenta inscribir a una persona de tipo `no_matriculado`.  
**Entonces** recibe `409 DESTINATARIO_NO_HABILITADO` y no se crea la fila.

### HU-3A.5 — Inscripción fuera de término

**Dado** una convocatoria cuyo cierre ya pasó (o cuya apertura no llegó).  
**Cuando** se intenta inscribir a cualquier persona.  
**Entonces** recibe `409 CONVOCATORIA_CERRADA` y no se crea la fila.

### HU-3A.6 — Cupo completo

**Dado** una convocatoria con `cupo` cubierto por inscripciones vigentes (registradas o confirmadas).  
**Cuando** se intenta una inscripción más.  
**Entonces** recibe `409 CONVOCATORIA_SIN_CUPO`.  
**Y dado** que una inscripción vigente pasa a `cancelada`, **cuando** se reintenta, **entonces** se acepta.

### HU-3A.7 — Autoinscripción del profesional

**Dado** un profesional con cuenta y legajo en el tenant, y una convocatoria abierta con destinatario `matriculados`.  
**Cuando** envía `POST /v1/contenidos/{contenidoId}/inscripciones/yo`.  
**Entonces** recibe `201` con la inscripción vinculada a su legajo y tipo `matriculado`.  
**Y cuando** repite la misma inscripción, **entonces** recibe `409 INSCRIPCION_EXISTENTE` sin duplicar.  
**Y cuando** consulta `GET /v1/inscripciones/yo`, **entonces** ve solo sus inscripciones.

### HU-3A.8 — Cobro con comprobante interno integrado a finanzas

**Dado** una inscripción vigente en una convocatoria con costo.  
**Cuando** tesorería envía `POST /v1/inscripciones/{inscripcionId}/cobro` con medio de pago.  
**Entonces** recibe `201` con el comprobante interno, se crea un movimiento de ingreso en finanzas vinculado a la inscripción (etapa 5), y la inscripción queda con el cobro asociado.  
**Y cuando** se reintenta el cobro de la misma inscripción ya cobrada, **entonces** recibe `409 COBRO_YA_REGISTRADO` sin duplicar el movimiento.

### HU-3A.9 — Inscripción gratuita no requiere cobro

**Dado** una convocatoria sin costo (`costo` nulo).  
**Cuando** se registra una inscripción.  
**Entonces** no se genera movimiento ni comprobante, y la inscripción no exige cobro para confirmarse.

### HU-3A.10 — Lectura de tesorería para cobro

**Dado** inscripciones de varios cursos del tenant y una inscripción de otro tenant.  
**Cuando** tesorería envía `GET /v1/contenidos/{contenidoId}/inscripciones` o `GET /v1/inscripciones/{inscripcionId}` de una inscripción propia del tenant.  
**Entonces** recibe `200` con los datos mínimos de gestión y cobro, sin inscripciones de otros tenants.  
**Y cuando** consulta una inscripción ajena o inexistente, **entonces** recibe 404 uniforme.  
**Y cuando** intenta crear, confirmar o cancelar con ese solo permiso de lectura, **entonces** recibe 403.

## 7. Reglas de negocio

- RN-3A.1 Todo curso con inscripción tiene una sola convocatoria. La convocatoria es subrecurso del contenido de tipo `curso`; no existe para `autoridad` ni `legislacion`. Para `evento` ver PA-3.12.
- RN-3A.2 `apertura < cierre` obligatoriamente. Fuera de esa ventana no se aceptan inscripciones.
- RN-3A.3 `destinatarios` es un conjunto no vacío de `matriculados`, `no_matriculados`, `estudiantes`. El tipo del inscripto tiene que estar en el conjunto.
- RN-3A.4 `cupo` es entero positivo opcional; sin cupo no hay límite. Las inscripciones `cancelada` no ocupan lugar.
- RN-3A.5 `costo` es un decimal no negativo opcional; nulo significa inscripción gratuita. No hay valores de costo en el repositorio. Costos diferenciados por destinatario: PA-3.9.
- RN-3A.6 Estados de inscripción: `registrada` (inicial), `confirmada` (cobrada o validada administrativamente), `cancelada` (final, libera el cupo). Para evitar sobreventa transitoria, tanto `registrada` como `confirmada` ocupan cupo hasta su cancelación, como exige HU-3A.6. El paso a confirmada lo hace secretaría/presidencia o queda vinculado al cobro registrado; el detalle fino del flujo se ajusta en la implementación.
- RN-3A.7 Una misma persona no se inscribe dos veces vigentes a la misma convocatoria: unicidad por convocatoria e identidad del inscripto. Para matriculados la identidad es el legajo; para externos, ver PA-3.6.
- RN-3A.8 El cobro de una inscripción con costo crea exactamente un movimiento de ingreso en finanzas (etapa 5) vinculado: `movimiento.concepto` referencia la inscripción y el movimiento guarda el vínculo. Es idempotente por inscripción.
- RN-3A.9 El comprobante interno se emite con cada cobro: número, fecha, inscripto, curso y monto. No es fiscal. Numeración y formato: PA-3.11.
- RN-3A.10 Un disertante externo nunca se crea como usuario ni como profesional del tenant. Si luego se matricula, el catálogo permite vincular su registro de disertante al legajo sin duplicar.
- RN-3A.11 La asignación de disertantes a un curso es ordenada y se reemplaza completa en cada edición (no hay altas individuales sueltas).
- RN-3A.12 Se auditan: alta/edición de disertantes, cambios de convocatoria, inscripciones, confirmaciones, cancelaciones y cobros, con la cadena de hash del schema tenant.
- RN-3A.13 Los datos del inscripto son mínimos: nombre y contacto para coordinar el curso. No se guardan documento ni datos sensibles salvo decisión en PA-3.6.
- RN-3A.14 Borrado: disertantes e inscripciones no se borran físicamente; disertante se desactiva con borrado lógico y la inscripción se cancela.

## 8. Cambios al modelo de datos

Pack nuevo del template tenant `db/migrations/tenant/`, por ejemplo `YYYYMMDDHHMMSS_cursos_convocatorias.sql`. Tablas en el schema del tenant:

```sql
-- Catálogo de disertantes del tenant
disertantes (
  id uuid pk,
  tenant_id uuid not null references public.tenants,
  profesional_id uuid null,            -- vinculado al legajo si es matriculado; null = externo
  nombre_completo text not null,       -- nombre de exhibición, siempre explícito
  titulo_profesional text null,        -- alcance exacto en PA-3.7
  presentacion text null,              -- bio corta pública
  eliminado_en, eliminado_por, motivo_eliminacion,
  created_at, updated_at,
  check tenant fijo, FK compuesta a profesionales
)

-- Asignación ordenada de disertantes a un curso
curso_disertantes (
  tenant_id, contenido_id, disertante_id,
  orden int not null default 0,
  pk (tenant_id, contenido_id, disertante_id),
  FK compuestas a contenidos y disertantes
)

-- Una convocatoria vigente por curso
convocatorias (
  id uuid pk,
  tenant_id, contenido_id unique not null,   -- el curso
  apertura timestamptz not null,
  cierre timestamptz not null,
  cupo integer null check (cupo > 0),
  destinatarios text[] not null,             -- subconjunto no vacío de los tres tipos
  costo numeric(12,2) null check (costo >= 0),
  created_at, updated_at,
  check (apertura < cierre), check tenant fijo
)

inscripciones (
  id uuid pk,
  tenant_id, convocatoria_id not null,
  tipo_inscripto text not null check in ('matriculado','no_matriculado','estudiante'),
  profesional_id uuid null,                  -- legajo cuando es matriculada del tenant
  nombre_completo text not null,
  email text null,
  telefono text null,
  estado text not null default 'registrada'
    check in ('registrada','confirmada','cancelada'),
  movimiento_id uuid null,                   -- cobro integrado con finanzas (etapa 5)
  registrada_por uuid null,                  -- usuario que la cargó; null en autoinscripción
  cancelada_en timestamptz null, motivo_cancelacion text null,
  created_at, updated_at,
  check tenant fijo, FK compuestas
)
```

Impacto en etapa 5: el movimiento de ingreso por cobro de inscripción necesita vínculo a la inscripción (por ejemplo `origen_tipo`/`origen_id` o columna específica) y los datos del comprobante interno. Se resuelve en la implementación de la etapa 5 o en este pack, lo que ocurra primero, con migración nueva.

Índices mínimos: `inscripciones (tenant_id, convocatoria_id, estado)`, `disertantes (tenant_id)`, `curso_disertantes (tenant_id, contenido_id)`.

## 9. Endpoints de la API

| Método | Ruta                                                 | Rol                                | Cache    |
| ------ | ---------------------------------------------------- | ---------------------------------- | -------- |
| GET    | `/v1/disertantes`                                    | presidencia, secretaria            | no-store |
| POST   | `/v1/disertantes`                                    | presidencia, secretaria            | no-store |
| PATCH  | `/v1/disertantes/{disertanteId}`                     | presidencia, secretaria            | no-store |
| DELETE | `/v1/disertantes/{disertanteId}`                     | presidencia, secretaria            | no-store |
| PUT    | `/v1/contenidos/{contenidoId}/disertantes`           | presidencia, secretaria            | no-store |
| PUT    | `/v1/contenidos/{contenidoId}/convocatoria`          | presidencia, secretaria            | no-store |
| GET    | `/v1/contenidos/{contenidoId}/convocatoria`          | presidencia, secretaria            | no-store |
| GET    | `/v1/contenidos/{contenidoId}/inscripciones`         | presidencia, secretaria, tesoreria | no-store |
| POST   | `/v1/contenidos/{contenidoId}/inscripciones`         | presidencia, secretaria            | no-store |
| GET    | `/v1/contenidos/{contenidoId}/inscripciones/resumen` | presidencia, secretaria, tesoreria | no-store |
| GET    | `/v1/inscripciones/{inscripcionId}`                  | presidencia, secretaria, tesoreria | no-store |
| PATCH  | `/v1/inscripciones/{inscripcionId}`                  | presidencia, secretaria            | no-store |
| POST   | `/v1/inscripciones/{inscripcionId}/cobro`            | tesoreria                          | no-store |
| GET    | `/v1/inscripciones/yo`                               | profesional (propio)               | no-store |
| POST   | `/v1/contenidos/{contenidoId}/inscripciones/yo`      | profesional (propio)               | no-store |

En el detalle público `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}`, los contenidos de tipo `curso` agregan `disertantes` (nombre y, si se define, título/presentación) y `convocatoria` (apertura, cierre, destinatarios, cupo, costo). Sin datos de inscriptos.

**Contrato.** Este anexo no agrega operaciones al `docs/openapi/v1.yaml` vigente. Cuando se apruebe su implementación, primero se documentan las operaciones objetivo con `x-implementado: false` y después se sincronizan con el runtime en el mismo cambio que las implementa.

Convenciones de mutación del diseño objetivo: `POST /v1/contenidos/{contenidoId}/inscripciones`, `POST /v1/contenidos/{contenidoId}/inscripciones/yo` y `POST /v1/inscripciones/{inscripcionId}/cobro` exigen `Idempotency-Key` UUID; la repetición con la misma clave y cuerpo devuelve el mismo resultado sin duplicar inscripción, cobro ni movimiento. `PUT` de convocatoria/disertantes es reemplazo completo naturalmente idempotente. `DELETE /v1/disertantes/{disertanteId}` es borrado lógico con `motivo` opcional por query, siguiendo la convención implementada de borrado. `GET /v1/inscripciones/{inscripcionId}` devuelve el detalle mínimo necesario para gestión/cobro; nunca expone inscripciones de otro tenant y las inexistentes/ajenas responden 404 uniforme. En la implementación la ruta estática `/v1/inscripciones/yo` se registra antes que la parametrizada para que `yo` no se interprete como UUID.

Permisos nuevos a incorporar en la matriz como datos cuando se implemente (etapa 3): `disertante.leer/crear/actualizar/eliminar`, `convocatoria.leer/actualizar`, `inscripcion.leer/crear/actualizar`, `inscripcion.cobrar`. Alcances iniciales propuestos: gestión en presidencia/secretaria como `contenido.*`; lectura de inscripciones también para tesorería por la integración de cobro —incluidos listado, resumen y detalle—; `inscripcion.crear` del profesional con alcance propio; `inscripcion.cobrar` solo tesorería.

## 10. Validaciones y errores

Además de los errores existentes:

| Código                     | Status | Cuándo                                                      |
| -------------------------- | ------ | ----------------------------------------------------------- |
| IDEMPOTENCIA_REQUERIDA     | 428    | falta la clave en alta/autoinscripción/cobro                |
| IDEMPOTENCIA_CONFLICTO     | 409    | misma clave con cuerpo distinto                             |
| DESTINATARIO_NO_HABILITADO | 409    | el tipo de inscripto no está en los destinatarios           |
| CONVOCATORIA_CERRADA       | 409    | inscripción fuera de la ventana apertura/cierre             |
| CONVOCATORIA_SIN_CUPO      | 409    | cupo completo con inscripciones vigentes                    |
| INSCRIPCION_EXISTENTE      | 409    | la persona ya tiene inscripción vigente en esa convocatoria |
| COBRO_YA_REGISTRADO        | 409    | la inscripción ya tiene cobro vinculado                     |
| CONVOCATORIA_NO_ENCONTRADA | 404    | el curso no tiene convocatoria                              |
| ESTADO_INVALIDO            | 409    | transición de estado no permitida en la inscripción         |

## 11. Seguridad y privacidad

| Amenaza                                       | Mitigación concreta                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| Datos personales de inscriptos externos       | minimización (RN-3A.13), RLS tenant, acceso solo roles de gestión y tesorería  |
| Inscriptos de un tenant visibles desde otro   | schema tenant + RLS + tests de aislamiento A/B como el resto del data plane    |
| Cobros duplicados por reintento               | unicidad del vínculo inscripción↔movimiento e idempotencia por inscripción     |
| Inflar vacantes ocupadas                      | conteo de cupo solo con estados vigentes dentro de la misma transacción        |
| Disertante externo confundido con matriculado | la respuesta pública lo marca por ausencia de vínculo; no aparece en el padrón |

Marco legal: Ley 25.326. Los inscriptos no usuarios son titulares de datos con finalidad de gestión de capacitación; legitimación y aviso se resuelven con la operatoria del Colegio (ver PA-1.4 como referencia del mismo criterio).

## 12. Dependencias

- Etapa 3 implementada (contenidos). Los cursos ya existen como contenidos.
- Etapa 5 para el movimiento integrado del cobro. Hasta implementarla, el cobro puede quedar bloqueado o implementarse el vínculo desde este pack, decidido al momento de implementar.
- Almacén de archivos (ya implementado como módulo base) si el comprobante interno se emite como documento descargable.

## 13. Riesgos y mitigaciones

| Riesgo                                                          | Mitigación                                             |
| --------------------------------------------------------------- | ------------------------------------------------------ |
| Alcance fiscal confundido (creer que el comprobante es factura) | decisión explícita del responsable: interno, no fiscal |
| Datos de inscriptos sin consentimiento claro                    | minimización y aviso en el flujo de carga; PA-3.6      |
| Doble ocupación de cupo en concurrencia                         | conteo transaccional y constraint en la implementación |
| Crecer antes de la demo                                         | este anexo queda post-demo; no entra en la fase 1      |

## 14. Preguntas abiertas

- [PA-3.5](../preguntas-abiertas.md#sitio-y-portal): autoinscripción pública sin cuenta (formulario) o solo carga manual más autoinscripción de matriculados.
- [PA-3.6](../preguntas-abiertas.md#sitio-y-portal): datos mínimos del inscripto no matriculado/estudiante, unicidad de persona externa y cómo se acredita la condición de estudiante.
- [PA-3.7](../preguntas-abiertas.md#sitio-y-portal): datos del disertante externo (título, especialidad, presentación, contacto interno).
- [PA-3.8](../preguntas-abiertas.md#sitio-y-portal): lista de espera y publicación de vacantes restantes.
- [PA-3.9](../preguntas-abiertas.md#sitio-y-portal): costos diferenciados por tipo de destinatario.
- [PA-3.10](../preguntas-abiertas.md#sitio-y-portal): cancelación por el propio inscripto y reintegro del cobro.
- [PA-3.11](../preguntas-abiertas.md#sitio-y-portal): numeración y formato del comprobante interno.
- [PA-3.12](../preguntas-abiertas.md#sitio-y-portal): si los eventos también tienen convocatoria e inscripción.

## 15. Desglose de tareas

| Tarea  | Trabajo                                               | Terminado cuando                   |
| ------ | ----------------------------------------------------- | ---------------------------------- |
| T-3A.1 | Migración tenant del pack convocatorias/inscripciones | RLS, checks e índices pasan en CI  |
| T-3A.2 | CRUD de disertantes y asignación ordenada             | HU-3A.1 pasa                       |
| T-3A.3 | Upsert y lectura de convocatoria                      | HU-3A.2 pasa                       |
| T-3A.4 | Inscripción manual con destinatarios, ventana y cupo  | HU-3A.3 a HU-3A.6 pasan            |
| T-3A.5 | Autoinscripción y lectura propia del profesional      | HU-3A.7 pasa                       |
| T-3A.6 | Cobro integrado a finanzas con comprobante interno    | HU-3A.8, HU-3A.9 y HU-3A.10 pasan  |
| T-3A.7 | Permisos nuevos en la matriz y e2e endpoint × rol     | matriz sincronizada y e2e en verde |
| T-3A.8 | Actualización del OpenAPI y del contrato              | test de contrato en verde          |
