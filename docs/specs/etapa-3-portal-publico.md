# Etapa 3 — Portal público, cursos y eventos

**Estado:** implementación inicial en local; etapa no cerrada.

**Fecha de la especificación:** 2026-12-08. Estado actualizado: 2026-12-09; detalle en [../CEREBRO.md](../CEREBRO.md).

Referencias: [roadmap de la etapa](../roadmap/etapa-3-portal-publico.md), [backlog](../backlog/etapa-3.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [roles y permisos](../roles-y-permisos.md), [anexo de convocatorias e inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md).

## 1. Objetivo y alcance

Servir el padrón público de matriculados habilitados, autoridades, legislación, cursos y eventos, y permitir que presidencia o secretaría administren contenidos sin cambios de código.

Criterios de la propuesta:

- CA-3.1 El público puede consultar habilitados, autoridades y legislación.
- CA-3.2 Secretaría o presidencia puede publicar y modificar capacitaciones y eventos sin ayuda técnica.
- CA-3.3 Un matriculado de otra provincia puede conocer las capacitaciones disponibles.
- CA-3.4 El listado público coincide con el estado de habilitación registrado en legajos.

## 2. Dentro / fuera de alcance

| Dentro                                           | Fuera                                          | Lo cubre                                                                                         |
| ------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Padrón público con búsqueda exacta por matrícula | Verificación por QR                            | Etapa 1                                                                                          |
| Contenidos públicos por tipo y vigencia          | Páginas, diseño y SEO                          | Frontend                                                                                         |
| CRUD y publicación de contenidos                 | Inscripción a cursos en esta spec base         | [Anexo de inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md), especificado post-demo |
| Filtro `abiertoOtrasProvincias`                  | Agregación de capacitaciones de otros colegios | Fuera del proyecto                                                                               |
| RLS por rol de `contenidos`                      | Decisión Google Sites vs portal propio         | Pregunta existente                                                                               |
|                                                  | Imágenes y adjuntos                            | PA-3.4 y almacén de archivos                                                                     |
|                                                  | Orden estructurado de autoridades              | PA-3.1                                                                                           |
|                                                  | Fuente de cada norma                           | PA-3.2                                                                                           |

## 3. Roles

| Rol         | Qué hace en esta etapa                 | Fuente                            |
| ----------- | -------------------------------------- | --------------------------------- |
| público     | Lee padrón y contenidos publicados     | Matriz: padrón y contenidos en Sí |
| presidencia | Gestiona contenidos                    | Matriz: publicar en Sí            |
| secretaria  | Gestiona contenidos                    | Matriz: publicar en Sí            |
| tesoreria   | Sin gestión de contenidos              | A definir; deny by default        |
| profesional | Lectura pública como cualquier persona | Matriz                            |
| paciente    | Lectura pública como cualquier persona | Matriz                            |

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-3.1 — Padrón solo habilitados

Traza a CA-3.1 y CA-3.4.

**Dado** un profesional `habilitado` y otro `no_habilitado` en el tenant `dev`.  
**Cuando** el público envía `GET /v1/publico/dev/padron`.  
**Entonces** recibe `200 Pagina<PadronItem>` solo con el habilitado, con `nombreCompleto` y `matricula`, sin `id`, y el header `Cache-Control: public, max-age=60`.  
**Y cuando** el habilitado pasa a `no_habilitado` y se consulta de nuevo sin usar cache, **entonces** la respuesta `200` ya no lo incluye.

### HU-3.2 — Búsqueda exacta por matrícula

Traza a CA-3.1 y CA-3.4.

**Dado** un profesional habilitado con matrícula `MP-0000`.  
**Cuando** el público envía `GET /v1/publico/dev/padron?matricula=MP-0000`.  
**Entonces** recibe `200` con un resultado.  
**Y dado** una matrícula inexistente o de alguien no habilitado, **cuando** consulta, **entonces** recibe `200` con `datos: []` idéntico en ambos casos.

### HU-3.3 — Autoridades y legislación publicadas

Traza a CA-3.1.

**Dado** contenidos de tipo `autoridad` y `legislacion` publicados, y un borrador.  
**Cuando** el público envía `GET /v1/publico/dev/contenidos?tipo=autoridad`.  
**Entonces** recibe `200` con solo contenidos publicados.  
**Y cuando** envía `GET /v1/publico/dev/contenidos/{contenidoId}` para el borrador, **entonces** recibe `404 NO_ENCONTRADO`.

### HU-3.4 — Ciclo de publicación de un curso

Traza a CA-3.2.

**Dado** secretaría autenticada.  
**Cuando** envía `POST /v1/contenidos` con un curso `publicado: false`.  
**Entonces** recibe `201` y `GET /v1/publico/dev/contenidos/{contenidoId}` responde `404`.  
**Y cuando** envía `PATCH /v1/contenidos/{contenidoId}` con `{"publicado":true}`, **entonces** recibe `200` y la misma ruta pública responde `200`.  
**Y cuando** lo despublica con `{"publicado":false}`, **entonces** la ruta pública vuelve a responder `404`.

### HU-3.5 — Edición por rol autorizado

Traza a CA-3.2.

**Dado** un evento publicado.  
**Cuando** presidencia envía `PATCH /v1/contenidos/{contenidoId}` con un nuevo título.  
**Entonces** recibe `200 Contenido`.  
**Y dado** tesorería autenticada, **cuando** envía el mismo PATCH, **entonces** recibe `403 SIN_PERMISO`.

### HU-3.6 — Capacitaciones abiertas a otras provincias

Traza a CA-3.3.

**Dado** cursos vigentes con `abiertoOtrasProvincias=true` y otros con `false`.  
**Cuando** el público envía `GET /v1/publico/dev/contenidos?tipo=curso&abiertoOtrasProvincias=true&vigentes=true`.  
**Entonces** recibe `200` solo con los cursos vigentes abiertos a otras provincias.

### HU-3.7 — Contenido inexistente o no publicado

Traza a CA-3.1.

**Dado** un contenido no publicado y un id inexistente.  
**Cuando** el público consulta ambos en `GET /v1/publico/dev/contenidos/{contenidoId}`.  
**Entonces** ambos reciben el mismo `404 NO_ENCONTRADO`.

## 5. Reglas de negocio

- RN-3.1 Padrón = `app.padron_publico(tenant_id)` creada en etapa 1, solo `habilitado`, columnas `nombreCompleto` y `matricula`, orden por `nombreCompleto`.
- RN-3.2 Búsqueda `q` por prefijo de nombre o matrícula con mínimo 2 caracteres. Búsqueda `matricula` exacta y normalizada.
- RN-3.3 Contenido público = `publicado = true`.
- RN-3.4 Vigencia: por defecto se muestran cursos/eventos sin `fin` pasada. Con `vigentes=false` se incluyen terminados. Si hay ambas fechas, `inicio <= fin`.
- RN-3.5 `cuerpo` es Markdown sin HTML crudo. La API rechaza `<script`, `<iframe` y `javascript:`. Máximo 20.000 caracteres. El frontend renderiza Markdown con HTML deshabilitado y sanitiza.
- RN-3.6 `titulo` entre 2 y 200 caracteres.
- RN-3.7 Borrar está permitido para presidencia/secretaria y queda auditado, pero se prefiere despublicar.
- RN-3.8 Se auditan crear, editar, publicar, despublicar y borrar.
- RN-3.9 `abierto_otras_provincias` solo puede ser true en `curso` o `evento`.

## 6. Cambios al modelo de datos

(2026-12-10: `contenidos` se implementó primero en la línea legacy y hoy vive en el pack portal del template tenant `db/migrations/tenant/`, dentro del schema `tenant_<slug_seguro>_<uuid12>` de cada institución. Las referencias a `public.contenidos` de esta sección quedaron reemplazadas en lo físico por [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md).)

Migración nueva sugerida en el diseño original: `supabase/migrations/<timestamp>_etapa3_portal.sql` (línea legacy, ya aplicada y hoy solo referencia).

Cambios:

```sql
ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_otras_provincias_tipo_chk
CHECK (abierto_otras_provincias = false OR tipo IN ('curso','evento'));

ALTER TABLE public.contenidos
ADD CONSTRAINT contenidos_fechas_chk
CHECK (inicio IS NULL OR fin IS NULL OR inicio <= fin);
```

Políticas RESTRICTIVE en `contenidos`:

- SELECT si `publicado` o rol presidencia/secretaria.
- INSERT/UPDATE/DELETE si presidencia/secretaria.

Índice opcional si la consulta lo requiere: `(tenant_id, tipo, inicio)` parcial para contenidos publicados.

No hay tabla nueva. Si apareciera una, debe cumplir tenant NOT NULL, FK compuestas, índice de FK, ENABLE/FORCE RLS, política por tenant, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

## 7. Endpoints de la API

| Método | Ruta                                                | Rol                     | Cache                 |
| ------ | --------------------------------------------------- | ----------------------- | --------------------- |
| GET    | `/v1/publico/{tenantSlug}/padron`                   | público                 | `public, max-age=60`  |
| GET    | `/v1/publico/{tenantSlug}/contenidos`               | público                 | `public, max-age=300` |
| GET    | `/v1/publico/{tenantSlug}/contenidos/{contenidoId}` | público                 | `public, max-age=300` |
| GET    | `/v1/contenidos`                                    | presidencia, secretaria | no-store              |
| POST   | `/v1/contenidos`                                    | presidencia, secretaria | no-store              |
| GET    | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |
| PATCH  | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |
| DELETE | `/v1/contenidos/{contenidoId}`                      | presidencia, secretaria | no-store              |

Throttler `publico` en rutas públicas y `global` en autenticadas.

DTOs:

`PadronItem`: `nombreCompleto` string, `matricula` string. Sin `id`.

`ContenidoPublico`:

| Campo                  | Tipo                                      | Regla                               |
| ---------------------- | ----------------------------------------- | ----------------------------------- |
| id                     | uuid                                      | identificador público del contenido |
| tipo                   | enum `autoridad/legislacion/curso/evento` | requerido                           |
| titulo                 | string                                    | 2 a 200                             |
| cuerpo                 | string Markdown                           | opcional, sin HTML crudo            |
| inicio                 | date-time o null                          | anterior o igual a fin              |
| fin                    | date-time o null                          | posterior o igual a inicio          |
| abiertoOtrasProvincias | boolean                                   | true solo en curso/evento           |

`Contenido`: campos públicos más `publicado`, `creadoEn`, `actualizadoEn`.

`ContenidoAlta`: `tipo` requerido, `titulo` requerido, `cuerpo`, `inicio`, `fin`, `abiertoOtrasProvincias` default false, `publicado` default false.

`ContenidoCambios`: todos opcionales, al menos uno; incluye `publicado`.

Fichas:

- `GET /v1/publico/{tenantSlug}/padron`: query `q`, `matricula`, `limite`, `cursor`; 200 `Pagina<PadronItem>`; operationId existente `getPadronPublico` cambia schema. Se pide desde el servidor de Next, con caché de hasta 60 s (RN-0.37); no se llama desde el navegador.
- `GET /v1/publico/{tenantSlug}/contenidos`: operationId `listContenidosPublicos`; query `tipo`, `abiertoOtrasProvincias`, `vigentes`, `limite`, `cursor`; 200 `Pagina<ContenidoPublico>`. Se pide desde el servidor de Next, con caché de hasta 300 s (RN-0.37); no se llama desde el navegador.
- `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}`: 200 o 404 uniforme.
- `GET /v1/contenidos`: filtros `tipo`, `publicado`, paginación.
- `POST /v1/contenidos`: 201; errores 400, 401, 403.
- `PATCH /v1/contenidos/{contenidoId}`: publicar/despublicar es PATCH con `publicado`; no hay rutas extra.
- `DELETE /v1/contenidos/{contenidoId}`: 204; auditado.

### Cambios al contrato `docs/openapi/v1.yaml`

Cambiar `PadronItem`: quitar `id` y envolver en `Pagina`. Agregar `getContenidoPublico`, `listContenidos`, `getContenido`, `updateContenido`, `deleteContenido`. Completar schemas de `createContenido`. Agregar `ContenidoPublico`, `Contenido`, `ContenidoAlta`, `ContenidoCambios`, `Pagina` y errores `Problema`.

## 8. Validaciones y errores

| Campo                  | Regla                                                 |
| ---------------------- | ----------------------------------------------------- |
| q                      | prefijo, 2 a 50 caracteres                            |
| matricula              | exacta, 1 a 30, caracteres de matrícula               |
| tipo                   | enum permitido                                        |
| vigentes               | boolean; default true                                 |
| abiertoOtrasProvincias | boolean; true solo curso/evento                       |
| titulo                 | 2 a 200                                               |
| cuerpo                 | Markdown máximo 20.000 caracteres, sin HTML peligroso |
| inicio/fin             | inicio no posterior a fin                             |

| Código                 | Status | Cuándo                                      |
| ---------------------- | ------ | ------------------------------------------- |
| SOLICITUD_INVALIDA     | 400    | filtro o cuerpo inválido                    |
| SIN_PERMISO            | 403    | rol sin gestión                             |
| NO_ENCONTRADO          | 404    | contenido inexistente, ajeno o no publicado |
| DEMASIADAS_SOLICITUDES | 429    | throttler superado                          |

## 9. Seguridad y privacidad

| Amenaza                       | Mitigación concreta                                                       | Test                                       |
| ----------------------------- | ------------------------------------------------------------------------- | ------------------------------------------ |
| Fuga de datos en padrón       | función DEFINER con dos columnas                                          | `test/contract/padron.contract.spec.ts`    |
| Scraping masivo               | throttler, límite máximo 100 y cache                                      | `test/e2e/padron.e2e-spec.ts`              |
| Enumeración de no habilitados | lista vacía idéntica para inexistente/no habilitado                       | `test/e2e/padron.e2e-spec.ts`              |
| XSS almacenado                | Markdown sin HTML crudo, validación, sanitización frontend                | `test/unit/contenido-markdown.spec.ts`     |
| Borradores filtrados          | RLS `publicado`                                                           | `test/rls/contenidos.rls-spec.ts`          |
| IDOR entre tenants por slug   | slug resuelto en servidor y 404                                           | `test/e2e/contenidos-publicos.e2e-spec.ts` |
| Cache cruzada entre tenants   | clave incluye ruta completa con slug; respuestas no dependen de identidad | test de integración HTTP                   |

Marco legal: Ley 25.326. El padrón publica datos mínimos con finalidad de protección del público; legitimación y aviso quedan en PA-1.4. Nombres de autoridades son datos de función institucional entregados por el Colegio.

## 10. Requisitos no funcionales

| Requisito                | Objetivo propuesto           |
| ------------------------ | ---------------------------- |
| Padrón                   | p95 ≤ 200 ms con cache       |
| Contenidos               | p95 ≤ 200 ms con cache       |
| Disponibilidad pública   | 99,5 % mensual propuesta     |
| Coherencia padrón-legajo | máximo 60 segundos por cache |

## 11. Estrategia de tests

- Unit: vigencia como tabla y validación de Markdown con payloads.
- Integración/RLS: público solo publicado; tesorería no escribe.
- E2E: cada HU.
- Contrato: schemas y operationIds.
- Seguridad: payloads XSS rechazados, borrador invisible y padrón sin `id`.
- Propiedades si PA-0.7: para estados generados, el conjunto del padrón coincide con legajos `habilitado` del tenant.

## 12. Dependencias

- Etapa 0 y etapa 1, incluida la función DEFINER del padrón.
- Frontend `/padron`, `/verificar`, `/autoridades`, `/legislacion`, `/cursos`, `/eventos`, `/panel/cursos`.

Inconsistencias con el frontend:

- `/v1/padron` y tenant por header vs `/v1/publico/{tenantSlug}/padron`.
- `/v1/cursos` y `/v1/eventos` vs `/v1/contenidos?tipo=`.
- Campo “título” en padrón: PA-3.3.
- Fuente de legislación: PA-3.2.
- Verificación manual por matrícula se resuelve con `?matricula=` en padrón.

## 13. Riesgos y mitigaciones

| Riesgo                                            | Mitigación                                   |
| ------------------------------------------------- | -------------------------------------------- |
| Contenido institucional sin estructura suficiente | texto Markdown inicial y PA-3.1/PA-3.2       |
| Publicación accidental                            | default `publicado=false` y auditoría        |
| Cache desactualizada                              | TTL corto y objetivo de coherencia explícito |
| XSS por contenido enriquecido                     | Markdown restringido y tests de payload      |
| Adjuntos sin almacén                              | no se implementan; PA-3.4                    |

## 14. Preguntas abiertas

- [PA-3.1](../preguntas-abiertas.md#sitio-y-portal): orden y campos estructurados de autoridades.
- [PA-3.2](../preguntas-abiertas.md#sitio-y-portal): enlace a fuente de cada norma.
- [PA-3.3](../preguntas-abiertas.md#sitio-y-portal): campo “título” en padrón.
- [PA-3.4](../preguntas-abiertas.md#sitio-y-portal): imágenes/adjuntos y almacén.
- PA-3.5 a PA-3.12 del [anexo de inscripciones](etapa-3-anexo-inscripciones-y-convocatorias.md).
- Existentes: [Google Sites](../preguntas-abiertas.md#sitio-y-portal). Inscripciones: resuelta el 2026-12-10, ver el anexo.

## 15. Desglose de tareas

| Tarea | Trabajo                                      | Terminado cuando                             |
| ----- | -------------------------------------------- | -------------------------------------------- |
| T-3.1 | Migración de constraints y RLS de contenidos | Políticas y checks pasan en CI               |
| T-3.2 | Endpoint de padrón                           | HU-3.1 y HU-3.2 pasan                        |
| T-3.3 | Endpoints públicos de contenidos             | HU-3.3, HU-3.6 y HU-3.7 pasan                |
| T-3.4 | Administración de contenidos                 | HU-3.4 y HU-3.5 pasan                        |
| T-3.5 | Validación Markdown                          | Payloads peligrosos rechazados en tests      |
| T-3.6 | Actualización YAML y contrato                | `openapi:diff` sin diferencias implementadas |
| T-3.7 | Campos estructurados de autoridades          | Bloqueada por PA-3.1                         |
| T-3.8 | Fuente de legislación                        | Bloqueada por PA-3.2                         |
| T-3.9 | Adjuntos                                     | Bloqueada por PA-3.4                         |
