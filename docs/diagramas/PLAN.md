# Plan: versiones diagram-design de los diagramas Mermaid

> **Copia en el repo back (`gestion-profesionales-api`).** Este plan cubre los 49 diagramas de los dos repos. Los de este repo son D1–D47; en la etapa de implementación van en `docs/diagramas/`. El repo front (`colegio-podologos-jujuy-web`) tiene una copia idéntica en `docs/diagramas/PLAN.md`.

Proyecto: sistema del Colegio de Podólogos de la Provincia de Jujuy.
Fecha: 2026-12-09. Versión 4 del plan, con todas las decisiones del responsable.
Estado: **solo plan.** Todavía no se generaron los diagramas, los scripts ni el workflow de sincronización. Este commit agrega únicamente este plan.

> **Nota de contexto (2026-12-23):** este plan sigue sin ejecutarse — `docs/diagramas/` no contiene ningún `.html` generado — y queda como documento histórico de decisiones. Además sus referencias están desactualizadas en dos sentidos: los documentos `05`, `06` y `07` de `analisis-y-diseno/` fueron reescritos el 2026-12-23 (cambiaron los diagramas, las líneas citadas y la cantidad de bloques Mermaid), y varios diagramas del inventario describen diseños que la implementación posterior modificó (estados de turnos, autenticación propia, agenda ya implementada). Si alguna vez se retoma, hay que rehacer el inventario de la sección 1 contra los documentos vigentes antes de generar nada; no usar las tablas de este plan como fuente.

Skill: [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) v2.6. Se instala con `npx skills add cathrynlavery/diagram-design`. Ofrece 54 tipos visuales; cada diagrama es un `.html` autocontenido con SVG inline, sin JS y sin build.

---

## 0. Decisiones (2026-12-09)

| #   | Pregunta                                                                         | Decisión del responsable                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | ¿Asignar IDs a los diagramas sin número y agregarlos a las tablas de los README? | **Sí.** Back D43–D47; front F1–F2. Las filas exactas están en §4.4.                                                                                                                    |
| 2   | ¿Incluir los 2 diagramas del front?                                              | **Sí.** El total es **49** (47 back + 2 front).                                                                                                                                        |
| 3   | Casos de uso D2–D7 y D35                                                         | **Matriz rol × caso de uso** (tipo _DP security matrix_).                                                                                                                              |
| 4   | ¿Partir los diagramas grandes y mostrar D15 sin columnas?                        | **Sí.** D12, D13, D36 y F1 se parten; D15 va sin columnas. Los subdiagramas exactos están en §2.1.                                                                                     |
| 5   | D25, branches de Neon                                                            | **Git graph.**                                                                                                                                                                         |
| 6   | Título de D9                                                                     | **“Alta de profesional”.** Se corrige el encabezado `## Alta de matriculado` de `03-secuencias.md:46`.                                                                                 |
| 7   | ¿Piloto o los 49 juntos?                                                         | **Los 49 juntos, sin fase piloto.** El plan completo está en §6.                                                                                                                       |
| 8   | Sincronización Mermaid ↔ HTML                                                    | **En CI.** El mecanismo está en §5.2.                                                                                                                                                  |
| 9   | Paleta de colores                                                                | **Estilo por defecto de la skill, sin onboarding.** Los diagramas son para la documentación y no necesitan la paleta del Colegio. Ver §3.                                              |
| 10  | Tabla de F1 y F2 en el front                                                     | **En `docs/README.md`** del repo front (la primera opción). Ver §4.4.                                                                                                                  |
| 11  | D6 y D7, matriz con un solo actor                                                | **Se agrega una columna “Sistema”**, tomada del `subgraph S["Sistema"]` de la fuente. Ver §2.3.                                                                                        |
| 12  | D13c, 17 mensajes                                                                | **Se parte** en “stream” y “corte y fallback”: `D13c-sse-stream-dispositivo-2.html` y `D13d-sse-corte-y-fallback.html`. Ver §2.1.                                                      |
| 13  | El chequeo de CI, ¿informativo u obligatorio?                                    | **Bloquea el merge hasta solucionarlo**, como check obligatorio en la protección de `main`. Decisión inicial; la reemplaza la 14.                                                      |
| 14  | Cómo se aplica el bloqueo del merge                                              | **Regla de trabajo:** el chequeo de CI se mantiene y **no se mergea con el check `sincronizacion` en rojo**. el responsable no pasa a GitHub Pro ni hace públicos los repos. Ver §5.3. |

No quedan preguntas ni impedimentos abiertos.

---

## 1. Inventario

Las cantidades se verificaron con `rg '^```mermaid'` y con el extractor de la skill (`scripts/mermaid_extract.py`).

| Repo                                  | Bloques Mermaid | Con ID      | IDs nuevos aprobados |
| ------------------------------------- | --------------- | ----------- | -------------------- |
| `gestion-profesionales-api` (back)    | **47**          | 42 (D1–D42) | D43–D47 (5)          |
| `colegio-podologos-jujuy-web` (front) | **2**           | 0           | F1–F2 (2)            |
| **Total**                             | **49**          |             |                      |

Si no se aclara otra ruta, los archivos `0x-…` están en `docs/analisis-y-diseno/`.

### Back: `gestion-profesionales-api`

| ID  | Título                                             | Archivo:línea                                                                        | Tipo Mermaid      | Nodos / aristas               |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------- | ----------------------------- |
| D1  | Modelo conceptual de dominio                       | `docs/analisis-y-diseno/01-analisis.md:95`                                           | `classDiagram`    | 23 clases                     |
| D2  | Casos de uso de fundación                          | `02-casos-de-uso.md:10`                                                              | `flowchart LR`    | 5 / 3                         |
| D3  | Casos de uso de legajos y credencial               | `02-casos-de-uso.md:24`                                                              | `flowchart LR`    | 10 / 6                        |
| D4  | Casos de uso de agenda                             | `02-casos-de-uso.md:44`                                                              | `flowchart LR`    | 9 / 6                         |
| D5  | Casos de uso del portal                            | `02-casos-de-uso.md:63`                                                              | `flowchart LR`    | 7 / 5                         |
| D6  | Casos de uso de historia clínica y anexo 4A        | `02-casos-de-uso.md:80`                                                              | `flowchart LR`    | 7 / 6                         |
| D7  | Casos de uso de economía                           | `02-casos-de-uso.md:100`                                                             | `flowchart LR`    | 6 / 5                         |
| D8  | Login, sesión y contexto RLS                       | `03-secuencias.md:10`                                                                | `sequenceDiagram` | 5 participantes / 18 mensajes |
| D9  | Alta de profesional                                | `03-secuencias.md:48` (encabezado en la línea 46: “Alta de matriculado”, a corregir) | `sequenceDiagram` | 3 / 11                        |
| D10 | Emisión de credencial                              | `03-secuencias.md:74`                                                                | `sequenceDiagram` | 3 / 11                        |
| D11 | Verificación pública con IP no falsificable        | `03-secuencias.md:100`                                                               | `sequenceDiagram` | 5 / 15                        |
| D12 | Reserva pública e idempotencia                     | `03-secuencias.md:142`                                                               | `sequenceDiagram` | 4 / 34                        |
| D13 | Entrada, afección y SSE                            | `03-secuencias.md:205`                                                               | `sequenceDiagram` | 6 / 34                        |
| D14 | Cuotas y auditoría                                 | `03-secuencias.md:265`                                                               | `sequenceDiagram` | 4 / 16                        |
| D15 | Esquema completo                                   | `04-modelo-de-datos-er.md:10`                                                        | `erDiagram`       | 27 entidades / 49 relaciones  |
| D16 | Plataforma, legajos y credenciales                 | `04-modelo-de-datos-er.md:347`                                                       | `erDiagram`       | 8 / 10                        |
| D17 | Agenda y notificaciones                            | `04-modelo-de-datos-er.md:443`                                                       | `erDiagram`       | 10 / 18                       |
| D18 | Portal                                             | `04-modelo-de-datos-er.md:575`                                                       | `erDiagram`       | 2 / 1                         |
| D19 | Historia clínica y afecciones                      | `04-modelo-de-datos-er.md:605`                                                       | `erDiagram`       | 11 / 20                       |
| D20 | Economía                                           | `04-modelo-de-datos-er.md:746`                                                       | `erDiagram`       | 5 / 5                         |
| D21 | Capas del módulo profesionales                     | `05-arquitectura-en-capas.md:10`                                                     | `classDiagram`    | 13 clases                     |
| D22 | Imports prohibidos y verificación                  | `05-arquitectura-en-capas.md:59`                                                     | `flowchart LR`    | 8 / 9                         |
| D23 | Pipeline HTTP                                      | `05-arquitectura-en-capas.md:76`                                                     | `flowchart LR`    | 14 / 15                       |
| D24 | Componentes y despliegue                           | `06-componentes-y-despliegue.md:8`                                                   | `flowchart LR`    | 20 / 20 (1 subgraph)          |
| D25 | Branches de Neon                                   | `06-componentes-y-despliegue.md:43`                                                  | `flowchart TD`    | 4 / 5                         |
| D26 | Estados del turno                                  | `07-estados-y-actividades.md:8`                                                      | `stateDiagram-v2` | 7 / 7                         |
| D27 | Estados de la cuota                                | `07-…:31`                                                                            | `stateDiagram-v2` | 3 / 5                         |
| D28 | Estado de habilitación                             | `07-…:46`                                                                            | `stateDiagram-v2` | 4 / 5                         |
| D29 | Ciclo de credencial                                | `07-…:62`                                                                            | `stateDiagram-v2` | 4 / 3                         |
| D30 | Estados de notificación                            | `07-…:75`                                                                            | `stateDiagram-v2` | 8 / 8                         |
| D31 | Linaje de afección                                 | `07-…:89`                                                                            | `stateDiagram-v2` | 4 / 4                         |
| D32 | Importación conciliada                             | `07-…:103`                                                                           | `flowchart TD`    | 11 / 11                       |
| D33 | Barrido y reintento de recordatorios               | `07-…:120`                                                                           | `flowchart TD`    | 12 / 13                       |
| D34 | Cálculo de huecos libres                           | `07-…:139`                                                                           | `flowchart TD`    | 9 / 8                         |
| D35 | Casos de uso de comisión por uso (etapa 6)         | `02-casos-de-uso.md:348`                                                             | `flowchart LR`    | 16 / 11                       |
| D36 | Factura mensual y consulta del tenant (etapa 6)    | `03-secuencias.md:301`                                                               | `sequenceDiagram` | 6 / 19                        |
| D37 | Comisión por uso, ER (etapa 6)                     | `04-modelo-de-datos-er.md:874`                                                       | `erDiagram`       | 10 / 10                       |
| D38 | Estados de la factura de plataforma (etapa 6)      | `07-…:155`                                                                           | `stateDiagram-v2` | 9 / 9                         |
| D39 | Conteo mensual de asociados activos (etapa 6)      | `07-…:172`                                                                           | `flowchart TD`    | 9 / 8                         |
| D40 | Estados de la solicitud de alta de socio (etapa 6) | `07-…:188`                                                                           | `stateDiagram-v2` | 8 / 7                         |
| D41 | Alta de socio, resolución y conteo (etapa 6)       | `07-…:199`                                                                           | `flowchart TD`    | 13 / 13                       |
| D42 | Qué usuarios cuentan como socios activos (etapa 6) | `07-…:220`                                                                           | `flowchart TD`    | 9 / 9                         |
| D43 | Arquitectura, vista general                        | `docs/arquitectura.md:5`                                                             | `flowchart LR`    | 7 / 8 (1 subgraph)            |
| D44 | Multi-tenant: contexto de tenant                   | `docs/arquitectura.md:50`                                                            | `sequenceDiagram` | 3 / 6                         |
| D45 | Modelo de datos (resumen)                          | `docs/modelo-de-datos.md:9`                                                          | `erDiagram`       | 18 / 19                       |
| D46 | Mapa de dependencias de las etapas                 | `docs/specs/README.md:60`                                                            | `flowchart LR`    | 11 / 13                       |
| D47 | Modelo de datos propuesto, etapa 6                 | `docs/specs/etapa-6-comision-por-uso.md:268`                                         | `erDiagram`       | 10 / 10                       |

### Front: `colegio-podologos-jujuy-web`

| ID  | Título                            | Archivo:línea              | Tipo Mermaid   | Nodos / aristas |
| --- | --------------------------------- | -------------------------- | -------------- | --------------- |
| F1  | Mapa del sitio                    | `docs/mapa-del-sitio.md:7` | `flowchart TD` | 30 / 27         |
| F2  | Dependencias entre etapas (front) | `docs/specs/README.md:34`  | `flowchart TD` | 12 / 12         |

---

## 2. Tipo diagram-design por diagrama

Nivel de detalle: `faithful`. El contenido es el mismo que el del Mermaid: no se inventa nada ni se descarta nada. Por encima de 9 nodos se agrupa por zonas dentro del mismo HTML, salvo los diagramas que se parten según la decisión 4.

| ID                     | Tipo diagram-design                                               | Por qué                                                                                                                | Nota                                                                                                             |
| ---------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| D1                     | **UML class**, un solo HTML, en zonas por dominio                 | Clases de dominio con asociaciones. El extractor rechaza `classDiagram`, así que se redibuja a mano leyendo la fuente. | ⚠️ 23 clases, agrupadas por zonas. Tamaño `doc-wide`.                                                            |
| D2–D7, D35             | **DP security matrix** (rol × caso de uso), **decidido**          | La skill no tiene diagrama de casos de uso. La matriz muestra qué actor hace qué caso sin flechas cruzadas.            | ⚠️ D6 y D7 tienen un solo actor, y la matriz pide 2 a 6 columnas (ver §8).                                       |
| D8–D11, D14, D44       | **Sequence**                                                      | Mensajes ordenados en el tiempo.                                                                                       | D8, D11 y D14 tienen entre 15 y 18 mensajes: se usan marcos de fase, sin partir.                                 |
| D12                    | **Sequence**, partida en 5 (**decidido**)                         | 34 mensajes; un `alt` de 4 ramas con `alt` anidados (la skill admite 2 regiones y 1 nivel de anidamiento).             | Ver §2.1.                                                                                                        |
| D13                    | **Sequence**, partida en 3 (**decidido**)                         | 6 lifelines (máximo 5) y 34 mensajes.                                                                                  | Ver §2.1.                                                                                                        |
| D36                    | **Sequence**, partida en 2 (**decidido**)                         | 6 lifelines y 19 mensajes.                                                                                             | Ver §2.1.                                                                                                        |
| D15                    | **ER** solo con nombres de entidades (**decidido: sin columnas**) | 27 entidades y 49 relaciones. Las columnas están en D16–D20.                                                           | Se agrupan por dominio. En el registro de fidelidad queda anotado que las columnas se omiten a propósito.        |
| D16–D20, D37, D47      | **Database schema**                                               | Tablas físicas con tipos SQL, PK, FK y unicidades.                                                                     | D17 (10), D19 (11), D37 (10) y D47 (10) se agrupan por zonas.                                                    |
| D45                    | **ER**                                                            | Resumen conceptual de 18 entidades, sin columnas.                                                                      | Agrupado por zonas.                                                                                              |
| D21                    | **Layer stack**                                                   | Controller → service → repository → DB. Se redibuja a mano (`classDiagram`).                                           |                                                                                                                  |
| D22                    | **Dependency graph**                                              | Imports permitidos y prohibidos (patrón “secure paved road”).                                                          |                                                                                                                  |
| D23                    | **Flowchart**                                                     | Pipeline HTTP con ramas.                                                                                               | 14 nodos, agrupados por zonas.                                                                                   |
| D24                    | **Deployment**                                                    | Dónde corre cada pieza.                                                                                                | 20 nodos: un HTML con zonas por entorno y el subgraph “Consecuencias abiertas de serverless” como bloque aparte. |
| D25                    | **Git graph** (**decidido**)                                      | Ramas de Neon: `main`, `dev`, `preview/pr-1` y `preview/pr-n`.                                                         | ⚠️ Ver §2.2.                                                                                                     |
| D26–D31, D38, D40      | **State machine** (patrón _lifecycle phase map_)                  | Estados, transiciones y guardas.                                                                                       |                                                                                                                  |
| D32–D34, D39, D41, D42 | **Flowchart**                                                     | Actividades con decisiones.                                                                                            | D32, D33 y D41 se agrupan por zonas.                                                                             |
| D43                    | **Architecture**                                                  | Componentes y conexiones en una sola vista.                                                                            |                                                                                                                  |
| D46, F2                | **Dependency graph**                                              | Dependencias entre etapas.                                                                                             |                                                                                                                  |
| F1                     | **Tree**, partida en 4 (**decidido**)                             | Jerarquía de rutas de 30 nodos.                                                                                        | Ver §2.1.                                                                                                        |

### 2.1 Subdiagramas de los diagramas partidos

Las líneas son del bloque Mermaid, contadas desde la línea ` ```mermaid `, que es la 1. La numeración de mensajes sigue el `autonumber` de la fuente.

| Diagrama | Archivo final en `docs/diagramas/`          | Contenido exacto de la fuente                                                                                                                                                                                                                                | Líneas del bloque | Mensajes o nodos                           |
| -------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------ |
| D12      | `D12a-reserva-consulta-disponibilidad.html` | Consulta de profesionales con agenda y de disponibilidad: de `GET …/turnos/profesionales` a `200 Disponibilidad`.                                                                                                                                            | 9–16              | 8 mensajes                                 |
| D12      | `D12b-reserva-control-idempotencia.html`    | `POST …/turnos + Idempotency-Key`, búsqueda de idempotencia y las ramas “misma clave y mismo cuerpo”, “misma clave y cuerpo distinto” (409) y “falta la clave requerida” (428).                                                                              | 17–25             | 6 mensajes                                 |
| D12      | `D12c-reserva-nueva-rechazos.html`          | Rama “request nueva”: `BEGIN + runPublico tenant`, validaciones y los rechazos 422 FUERA_DE_HORARIO y 422 TOPE_DE_TURNOS.                                                                                                                                    | 26–27 y 29–34     | 6 mensajes                                 |
| D12      | `D12d-reserva-nueva-confirmada.html`        | Rama “válida”: `app.reservar_turno`, upsert de paciente, trigger de ocupación, `opt` del recordatorio, `alt` de exclusión gist (409) y commit (201).                                                                                                         | 26–27 y 35–51     | 12 mensajes (en el límite)                 |
| D12      | `D12e-reservas-simultaneas.html`            | `par dos reservas simultáneas del mismo hueco`.                                                                                                                                                                                                              | 53–59             | 4 mensajes                                 |
| D13      | `D13a-entrada-historia.html`                | Nota y fichas desde el dispositivo 1 (mensajes 1–7).                                                                                                                                                                                                         | 11–17             | 7 mensajes, 5 lifelines                    |
| D13      | `D13b-registro-afeccion.html`               | Marca de afección en el mapa, advertencia ZONA_INUSUAL, eventos y auditoría (mensajes 8–17).                                                                                                                                                                 | 18–29             | 10 mensajes, 5 lifelines                   |
| D13      | `D13c-sse-stream-dispositivo-2.html`        | **Stream:** `par stream del dispositivo 2`: apertura del EventSource, `loop cada 2 segundos` y la lectura `GET …/afecciones?desde=<seq>`, con la `Note` del Bearer token.                                                                                    | 30–45             | 11 mensajes, 4 lifelines (D2, FE, API, DB) |
| D13      | `D13d-sse-corte-y-fallback.html`            | **Corte y fallback:** `opt corte del stream` (event reabrir o cierre por límite de duración, reapertura con `Last-Event-ID`) con su `opt stream falla tres veces` (fallback por sondeo cada 5 s), y la `Note` final “ping cada 25 s, stream máximo 15 min…”. | 46–56             | 6 mensajes, 3 lifelines (D2, FE, API)      |
| D36      | `D36a-conteo-y-factura-mensual.html`        | Corrida de conteo del worker (días 1 a 7) y emisión de la factura mensual por el administrador de plataforma.                                                                                                                                                | 16–23             | 7 mensajes, 4 lifelines (W, AP, API, DB)   |
| D36      | `D36b-consulta-tenant-y-pago.html`          | Consulta de facturas propias por presidencia, secretaría, tesorería o administrador de la institución, con su `alt` 403, y webhook de pago de Mercado Pago.                                                                                                  | 24–37             | 9 mensajes, 4 lifelines (TES, API, DB, MP) |
| F1       | `F1-mapa-del-sitio.html`                    | **Vista general:** los 3 actores y sus raíces (`/ Inicio`, `/panel`, `/profesional`).                                                                                                                                                                        | —                 | 6 nodos                                    |
| F1       | `F1a-mapa-publico.html`                     | Rama “Público y paciente, sin cuenta”: `/ Inicio`, `/padron`, `/verificar` (+`[token]`), `/cursos` (+`[id]`), `/eventos` (+`[id]`), `/autoridades`, `/legislacion`, `/reservar`, `/ingresar`.                                                                | —                 | 10 nodos                                   |
| F1       | `F1b-mapa-panel.html`                       | Rama “Presidencia, secretaría, tesorería, comisión” → `/panel` y sus 10 hijas.                                                                                                                                                                               | —                 | 12 nodos                                   |
| F1       | `F1c-mapa-profesional.html`                 | Rama “Profesional matriculado” → `/profesional` y sus 6 hijas.                                                                                                                                                                                               | —                 | 8 nodos                                    |

Reglas de las partes:

- Cada parte repite solo los encabezados de participantes que le corresponden. No se agrega ningún mensaje nuevo.
- D12c y D12d comparten el inicio de la rama “request nueva” (líneas 26–27: `BEGIN` y validaciones). Se repite en las dos para que cada parte se entienda sola, y queda anotado en el registro de fidelidad.
- D13d conserva un `opt` dentro de otro `opt`: un nivel de anidamiento, que es el máximo de la skill. Tiene 6 mensajes, así que entra en el presupuesto.

**D15:** un solo archivo, `D15-er-esquema-completo.html`, con las 27 entidades solo por nombre y las 49 relaciones con su cardinalidad, agrupadas en zonas por dominio (plataforma, legajos, agenda, portal, historia clínica, economía). Las columnas no se dibujan; el pie del diagrama dice “Columnas en D16–D20”.

### 2.2 D25 como Git graph

- **Carriles, de arriba abajo:** `main producción`, `dev sin datos reales`, `preview/pr-1 hijo de dev` y `preview/pr-n hijo de dev` (4 carriles; el máximo es 5).
- **Derivaciones:** `dev` sale de `main`; `preview/pr-1` y `preview/pr-n` salen de `dev`.
- **Límite:** el tipo pide entre 4 y 16 commits y dibuja un merge solo como commit con dos padres. D25 no tiene merges ni commits con nombre; las aristas punteadas “nunca hijo de main” son una prohibición. Se dibujan como una anotación “nunca hijo de main” junto a los carriles preview, no como un merge. Es una adaptación de la gramática y queda en el registro de fidelidad.

### 2.3 Casos de uso como matriz rol × caso de uso

Filas: casos de uso, en orden de ID. Columnas: actores. La celda se marca cuando el actor participa en el caso, con el texto de la relación de la fuente (una asociación, sin tipo de permiso).

| ID  | Actores (columnas)                                                                                                                                                             | Casos (filas)  | Nota                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| D2  | Usuario con membresía; Operador                                                                                                                                                | CU01–CU03 (3)  |                                                                                                                                      |
| D3  | Secretaría; Público; Responsable de migración; Profesional                                                                                                                     | CU11–CU16 (6)  |                                                                                                                                      |
| D4  | Público; Paciente sin cuenta; Profesional; Sistema interno                                                                                                                     | CU21–CU25 (5)  | CU25 lo hacen el sistema y el paciente.                                                                                              |
| D5  | Público; Secretaría; Presidencia                                                                                                                                               | CU31–CU34 (4)  | CU34 lo hacen secretaría y presidencia.                                                                                              |
| D6  | Profesional; **Sistema**                                                                                                                                                       | CU41–CU46 (6)  | La columna “Sistema” sale del `subgraph S["Sistema"]`. Todos los casos están dentro del sistema, así que todas sus celdas se marcan. |
| D7  | Tesorería; **Sistema**                                                                                                                                                         | CU51–CU55 (5)  | Igual que D6: columna “Sistema” del `subgraph S["Sistema"]`, con todas las celdas marcadas.                                          |
| D35 | Administrador de plataforma; Presidencia, secretaría, tesorería o administrador de la institución; Administrador de la institución o secretaría; Mercado Pago; Sistema, worker | CU61–CU71 (11) | 5 columnas y 11 filas, dentro del límite (6 y 14).                                                                                   |

---

## 3. Estilo: el de fábrica de la skill, con fuentes del sistema (decisión 9)

- **Colores:** se usan los tokens por defecto de la skill (`paper #f5f5f5`, `ink #2d3142`, `accent #bf4520`, `link #2e5aa8`, etc.). No hay onboarding de marca ni perfil, y no se agrega ningún marcador `.diagram-design` a los repos. Se quitó del plan la propuesta de paleta del Colegio.
- **Ajuste de fuentes, sin tocar la skill instalada:** el valor por defecto de `Font source` es `web`, que agrega un `<link>` a Google Fonts y hace pedidos de red. Como se piden solo fuentes del sistema, en cada HTML generado se omite ese `<link>`. Las pilas de fuentes de la skill ya terminan en `serif`, `system-ui, sans-serif` y `ui-monospace, monospace`, así que no hace falta cambiar ningún token. `style-guide.md` de la skill queda sin editar.
- **Verificación:** `python3 scripts/self_check.py --offline <archivo>` falla si quedó el link de Google Fonts. Playwright confirma 0 pedidos de red.
- **Variante:** clara mínima (`template.html`). No se usan las variantes terminal ni sketchy.

---

## 4. Estructura de salida

### 4.1 Carpetas

En cada repo:

```
docs/diagramas/
  index.html                         # índice agrupado por etapa
  D01-modelo-de-dominio.html
  …
scripts/verificar-diagramas-sync.py  # chequeo de sincronización (§5.2)
scripts/diagramas-sync.json          # manifiesto de fuentes (§5.2)
.github/workflows/diagramas-sync.yml # workflow de CI (§5.2 y §5.3)
```

Nunca se usan carpetas llamadas `build`, `dist`, `out` ni `target`.

### 4.2 Nombres de archivo

`D<NN>-<tema-en-kebab>.html`, con el número en dos dígitos. Las partes llevan una letra después del número (`D12a-…`).

| ID  | Archivo(s)                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `D01-modelo-de-dominio.html`                                                                                                                                                                      |
| D2  | `D02-casos-uso-fundacion.html`                                                                                                                                                                    |
| D3  | `D03-casos-uso-legajos-credencial.html`                                                                                                                                                           |
| D4  | `D04-casos-uso-agenda.html`                                                                                                                                                                       |
| D5  | `D05-casos-uso-portal.html`                                                                                                                                                                       |
| D6  | `D06-casos-uso-historia-clinica.html`                                                                                                                                                             |
| D7  | `D07-casos-uso-economia.html`                                                                                                                                                                     |
| D8  | `D08-secuencia-login-rls.html`                                                                                                                                                                    |
| D9  | `D09-secuencia-alta-profesional.html`                                                                                                                                                             |
| D10 | `D10-secuencia-emision-credencial.html`                                                                                                                                                           |
| D11 | `D11-secuencia-verificacion-publica.html`                                                                                                                                                         |
| D12 | `D12a-reserva-consulta-disponibilidad.html`, `D12b-reserva-control-idempotencia.html`, `D12c-reserva-nueva-rechazos.html`, `D12d-reserva-nueva-confirmada.html`, `D12e-reservas-simultaneas.html` |
| D13 | `D13a-entrada-historia.html`, `D13b-registro-afeccion.html`, `D13c-sse-stream-dispositivo-2.html`, `D13d-sse-corte-y-fallback.html`                                                               |
| D14 | `D14-secuencia-cuotas-auditoria.html`                                                                                                                                                             |
| D15 | `D15-er-esquema-completo.html`                                                                                                                                                                    |
| D16 | `D16-esquema-plataforma-legajos-credenciales.html`                                                                                                                                                |
| D17 | `D17-esquema-agenda-notificaciones.html`                                                                                                                                                          |
| D18 | `D18-esquema-portal.html`                                                                                                                                                                         |
| D19 | `D19-esquema-historia-clinica-afecciones.html`                                                                                                                                                    |
| D20 | `D20-esquema-economia.html`                                                                                                                                                                       |
| D21 | `D21-capas-modulo-profesionales.html`                                                                                                                                                             |
| D22 | `D22-imports-prohibidos.html`                                                                                                                                                                     |
| D23 | `D23-pipeline-http.html`                                                                                                                                                                          |
| D24 | `D24-componentes-despliegue.html`                                                                                                                                                                 |
| D25 | `D25-branches-neon.html`                                                                                                                                                                          |
| D26 | `D26-estados-turno.html`                                                                                                                                                                          |
| D27 | `D27-estados-cuota.html`                                                                                                                                                                          |
| D28 | `D28-estado-habilitacion.html`                                                                                                                                                                    |
| D29 | `D29-ciclo-credencial.html`                                                                                                                                                                       |
| D30 | `D30-estados-notificacion.html`                                                                                                                                                                   |
| D31 | `D31-linaje-afeccion.html`                                                                                                                                                                        |
| D32 | `D32-importacion-conciliada.html`                                                                                                                                                                 |
| D33 | `D33-barrido-recordatorios.html`                                                                                                                                                                  |
| D34 | `D34-calculo-huecos-libres.html`                                                                                                                                                                  |
| D35 | `D35-casos-uso-comision-por-uso.html`                                                                                                                                                             |
| D36 | `D36a-conteo-y-factura-mensual.html`, `D36b-consulta-tenant-y-pago.html`                                                                                                                          |
| D37 | `D37-er-comision-por-uso.html`                                                                                                                                                                    |
| D38 | `D38-estados-factura-plataforma.html`                                                                                                                                                             |
| D39 | `D39-conteo-mensual-asociados.html`                                                                                                                                                               |
| D40 | `D40-estados-solicitud-alta-socio.html`                                                                                                                                                           |
| D41 | `D41-alta-socio-resolucion-conteo.html`                                                                                                                                                           |
| D42 | `D42-usuarios-socios-activos.html`                                                                                                                                                                |
| D43 | `D43-arquitectura-vista-general.html`                                                                                                                                                             |
| D44 | `D44-secuencia-multi-tenant.html`                                                                                                                                                                 |
| D45 | `D45-er-modelo-de-datos-resumen.html`                                                                                                                                                             |
| D46 | `D46-dependencias-etapas.html`                                                                                                                                                                    |
| D47 | `D47-er-etapa-6-propuesto.html`                                                                                                                                                                   |
| F1  | `F1-mapa-del-sitio.html`, `F1a-mapa-publico.html`, `F1b-mapa-panel.html`, `F1c-mapa-profesional.html`                                                                                             |
| F2  | `F2-dependencias-etapas.html`                                                                                                                                                                     |

**Totales de archivos HTML de diagramas:**

| Repo      | Diagramas | Archivos HTML | Partes extra                                                     |
| --------- | --------- | ------------- | ---------------------------------------------------------------- |
| Back      | 47        | **55**        | D12: +4 (5 archivos); D13: +3 (4 archivos); D36: +1 (2 archivos) |
| Front     | 2         | **5**         | F1: +3 (4 archivos)                                              |
| **Total** | **49**    | **60**        |                                                                  |

Además hay 2 `index.html`, uno por repo.

### 4.3 Índice

- **Back `docs/diagramas/index.html`:**
  - **Transversal / etapa 0:** D1, D2, D8, D15, D21–D25, D43–D46.
  - **Etapa 1, legajos:** D3, D9, D10, D11, D16, D28, D29, D32.
  - **Etapa 2, agenda:** D4, D12 (a–e), D17, D26, D30, D33, D34.
  - **Etapa 3, portal:** D5, D18.
  - **Etapa 4, historia clínica:** D6, D13 (a–d), D19, D31.
  - **Etapa 5, economía:** D7, D14, D20, D27.
  - **Etapa 6, comisión por uso (planificada):** D35, D36 (a–b), D37–D42, D47.
- **Front `docs/diagramas/index.html`:** F1 (general y a–c) y F2, con un enlace al índice del back.
- Cada entrada muestra el ID, el título, el tipo diagram-design y un enlace al markdown de origen. Es HTML estático, sin JS y sin red.

### 4.4 Cambios exactos en los README (decisión 1)

**Back: `docs/analisis-y-diseno/README.md`, sección “## Diagramas”.** Después de la última fila, la de D42 (línea 72), se agregan estas 5 filas, con el mismo ancho de columnas:

```markdown
| D43 | [arquitectura](../arquitectura.md) | `flowchart LR` | Arquitectura, vista general |
| D44 | [arquitectura](../arquitectura.md) | `sequenceDiagram` | Multi-tenant: contexto de tenant |
| D45 | [modelo de datos](../modelo-de-datos.md) | `erDiagram` | Modelo de datos (resumen) |
| D46 | [specs](../specs/README.md) | `flowchart LR` | Mapa de dependencias de las etapas |
| D47 | [etapa 6](../specs/etapa-6-comision-por-uso.md) | `erDiagram` | Modelo de datos propuesto, etapa 6 |
```

Al ejecutarlo se ajusta el relleno de espacios para que las barras queden alineadas con las filas existentes. No se cambia ninguna otra fila.

**Front: no hay una tabla de diagramas. Decidido: va en `docs/README.md`.** Se crea una sección “## Diagramas” en `docs/README.md`, justo después de la tabla de documentos del índice, que termina en la fila de `sistema-de-diseno.md`:

```markdown
## Diagramas

| ID  | Archivo                             | Tipo Mermaid   | Qué muestra               |
| --- | ----------------------------------- | -------------- | ------------------------- |
| F1  | [mapa del sitio](mapa-del-sitio.md) | `flowchart TD` | Mapa del sitio            |
| F2  | [specs](specs/README.md)            | `flowchart TD` | Dependencias entre etapas |
```

### 4.5 Línea de enlace bajo cada bloque Mermaid

Va inmediatamente después del cierre ` ``` `, separada por una línea en blanco. Es el único cambio dentro de cada spec, salvo la corrección del encabezado de D9 y las filas de los README.

- **Diagramas sin partir** (ejemplo en `docs/analisis-y-diseno/03-secuencias.md`):

  ```markdown
  Versión diagram-design: [D08 — Login, sesión y contexto RLS](../diagramas/D08-secuencia-login-rls.html)
  ```

- **Diagramas partidos** (ejemplo D12):

  ```markdown
  Versión diagram-design: [D12a — consulta de disponibilidad](../diagramas/D12a-reserva-consulta-disponibilidad.html) · [D12b — control de idempotencia](../diagramas/D12b-reserva-control-idempotencia.html) · [D12c — reserva nueva, rechazos](../diagramas/D12c-reserva-nueva-rechazos.html) · [D12d — reserva nueva, confirmación](../diagramas/D12d-reserva-nueva-confirmada.html) · [D12e — reservas simultáneas](../diagramas/D12e-reservas-simultaneas.html)
  ```

- **F1:** la línea enlaza la vista general y las tres ramas. La vista general también enlaza cada rama.

### 4.6 Corrección del encabezado de D9 (decisión 6)

En `docs/analisis-y-diseno/03-secuencias.md:46`, `## Alta de matriculado` pasa a `## Alta de profesional`. El HTML usa `D09-secuencia-alta-profesional.html` y el título “D9 — Alta de profesional”.

---

## 5. Verificación

### 5.1 Revisión visual y técnica (local, con Playwright)

Se usa Playwright para Node, que ya está disponible en el repo front (`colegio-podologos-jujuy-web` tiene `playwright.config.ts`), o el de Python, instalado en una carpeta local fuera de los repos.

1. **Chequeos de la skill:** `self_check.py --offline` y `verify_geometry.py` en cada HTML. Se corrigen los hallazgos hasta que no quede ninguno.
2. **Playwright (Chromium headless), desde `file://`**, para cada HTML de `docs/diagramas/`, incluido el índice:
   - 0 errores de consola y 0 `pageerror`;
   - 0 pedidos de red: se interceptan y abortan todas las URL que no empiezan con `file://`;
   - existe `svg[role=img]` con `<title>` y su caja medida no es 0×0;
   - ningún `<text>` se sale del `viewBox`;
   - una captura PNG a escala 1 de cada archivo en una carpeta local de capturas, fuera de los repos;
   - en el índice, todos los enlaces apuntan a archivos que existen.
3. **Revisión visual** de al menos 10 capturas, entre ellas:
   - arquitectura: D24, D43;
   - ER y esquema: D15, D19;
   - secuencia: D12b, D13c, D13d, D36a (etapa 6);
   - estados: D26;
   - matriz de casos de uso: D35 (etapa 6);
   - git graph: D25;
   - árbol: F1.

   Se buscan textos solapados o recortados, etiquetas lejos de su flecha y flechas que cruzan cajas. Se redibuja como máximo 2 veces por archivo.

4. **Contenido:** se comparan las etiquetas de cada HTML con los nodos, mensajes y entidades del extractor del bloque fuente. Las diferencias quedan en el registro de fidelidad.
5. **Datos sensibles:** `rg` sobre `docs/diagramas/` en busca de montos, porcentajes, DNI, teléfonos, cadenas de conexión y valores de credenciales. Tiene que dar 0 coincidencias de valores.

### 5.2 Sincronización Mermaid ↔ HTML en CI (decisión 8)

**Archivos, iguales en los dos repos:**

| Archivo                                | Función                                                                                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/verificar-diagramas-sync.py`  | Script de verificación. Usa solo la biblioteca estándar de Python 3 (los runners de Ubuntu traen `python3`). No instala dependencias ni usa secretos.                              |
| `scripts/diagramas-sync.json`          | Manifiesto: asocia cada bloque Mermaid (archivo + número de orden del bloque dentro del archivo) con su ID y con los HTML que salen de él. Cubre las partes de D12, D13, D36 y F1. |
| `.github/workflows/diagramas-sync.yml` | Workflow nuevo, separado de `ci.yml`, que ya existe en los dos repos y no se modifica.                                                                                             |

**Qué se hashea:** el contenido del bloque Mermaid, sin las líneas de apertura y cierre ` ``` `.

**Normalización antes del hash:**

- finales de línea CRLF → LF;
- se quitan los espacios y tabulaciones al final de cada línea;
- se quitan las líneas vacías del final;
- se codifica en UTF-8.

El algoritmo es SHA-256. Un cambio de espacios al final o de fin de línea no dispara una falsa alarma; cualquier cambio de contenido sí.

**Dónde se guarda el hash en el HTML:** en un comentario HTML en la primera línea del archivo, antes de `<!DOCTYPE html>`:

```html
<!-- diagram-design-fuente: id=D12 diagrama=D12b archivo=docs/analisis-y-diseno/03-secuencias.md bloque=5 parte=b sha256=<64 hex> -->
```

- `id` identifica el HTML (la parte).
- `diagrama` es el ID del bloque Mermaid de origen.
- `bloque` es el número de orden (desde 1) del bloque Mermaid dentro de su archivo.

**Manifiesto `scripts/diagramas-sync.json`:** sirve para detectar diagramas nuevos sin HTML y HTML huérfanos. Ejemplo:

```json
{
  "diagramas": [
    {
      "diagrama": "D12",
      "archivo": "docs/analisis-y-diseno/03-secuencias.md",
      "bloque": 5,
      "html": [
        "docs/diagramas/D12a-reserva-consulta-disponibilidad.html",
        "docs/diagramas/D12b-reserva-control-idempotencia.html",
        "docs/diagramas/D12c-reserva-nueva-rechazos.html",
        "docs/diagramas/D12d-reserva-nueva-confirmada.html",
        "docs/diagramas/D12e-reservas-simultaneas.html"
      ]
    }
  ]
}
```

**Qué comprueba el script:**

1. Cada bloque ` ```mermaid ` de `docs/**/*.md` figura en el manifiesto. Si no figura: “diagrama sin versión diagram-design”.
2. Cada entrada del manifiesto apunta a un bloque que existe.
3. Cada HTML listado existe, y su comentario `diagram-design-fuente` coincide con la entrada: mismo archivo y bloque.
4. El `sha256` del comentario es igual al hash recalculado del bloque.
5. No hay HTML en `docs/diagramas/` que no estén en el manifiesto, salvo `index.html`.

Termina con código 0 si todo coincide y con 1 si hay algún problema. Imprime un error por línea.

**Workflow `.github/workflows/diagramas-sync.yml` (back y front, el mismo):**

```yaml
name: Sincronización de diagramas

on:
  push:
    branches: [main]
    paths:
      - 'docs/**'
      - 'scripts/verificar-diagramas-sync.py'
      - 'scripts/diagramas-sync.json'
      - '.github/workflows/diagramas-sync.yml'
  pull_request:

permissions:
  contents: read

jobs:
  sincronizacion:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Verificar que cada Mermaid y su HTML coinciden
        run: python3 scripts/verificar-diagramas-sync.py
```

**Mensajes de error** (cada uno lleva `::error file=<ruta>::` para que GitHub lo marque en el PR):

```text
[D12 / D12b] El Mermaid de docs/analisis-y-diseno/03-secuencias.md (bloque 5) cambió y docs/diagramas/D12b-reserva-control-idempotencia.html quedó desactualizado.
  sha256 actual del bloque: <nuevo>
  sha256 guardado en el HTML: <viejo>
  Acción: regenerá la versión diagram-design desde el Mermaid y actualizá el sha256 del comentario diagram-design-fuente.

[D48] docs/specs/etapa-7-….md (bloque 1) tiene un diagrama Mermaid sin versión diagram-design. Creá el HTML y agregalo a scripts/diagramas-sync.json.

[D13 / D13c] docs/diagramas/D13c-sse-stream-dispositivo-2.html no existe.

[—] docs/diagramas/D99-….html no está en scripts/diagramas-sync.json (HTML huérfano).

Sincronización de diagramas: N error(es).
```

Por la decisión 14, rige la regla de trabajo **no se mergea con el check `sincronizacion` en rojo** hasta que se corrija la desincronización. Ver §5.3.

### 5.3 Regla de trabajo para el merge (decisiones 13 y 14)

**Regla:** **no se mergea con el check `sincronizacion` en rojo.** El workflow de §5.2 se mantiene y corre en cada PR hacia `main`, incluidos los dos PR #2 (`docs/specs-etapas` → `main`). GitHub no impide el botón Merge: la regla la aplica quien mergea, revisando que el check esté en verde.

**Por qué es una regla de trabajo:** los dos repos son privados y de una cuenta personal. En GitHub Free, la protección de ramas y los rulesets no están disponibles (la API respondió 403). el responsable decidió no pasar a GitHub Pro ni hacer públicos los repos. Si en algún momento la cuenta pasa a Pro, se puede marcar `sincronizacion` como check obligatorio en la protección de `main`.

**Dónde se anota la regla**, como parte de los commits planeados:

- **Back `gestion-profesionales-api`**, en el commit B1:
  - `.github/PULL_REQUEST_TEMPLATE.md`, en la sección “## Docs”:
    ```markdown
    - [ ] Diagramas: si cambió un bloque Mermaid, se actualizó su versión diagram-design y el check `sincronizacion` está en verde
    ```
  - `CONTRIBUTING.md`, una línea en la sección de pull requests:
    ```markdown
    No se mergea con el check `sincronizacion` en rojo: indica que un diagrama Mermaid y su versión diagram-design no coinciden.
    ```
- **Front `colegio-podologos-jujuy-web`**, en el commit W1:
  - `.github/pull_request_template.md`, en la sección “## Checklist”: la misma casilla de arriba.
  - `CONTRIBUTING.md`, en “## Pull request”: la misma línea de arriba.

**Si el check está en rojo:** se regenera el HTML de diagram-design desde el Mermaid actualizado y se actualiza el `sha256` de su comentario `diagram-design-fuente`. Si se agregó un diagrama nuevo, se lo suma a `scripts/diagramas-sync.json`. Después se vuelve a correr el chequeo hasta que quede en verde.

---

## 6. Plan completo de los 49 (sin piloto)

Columnas:

- **Commit:** grupo de commit (ver tabla siguiente).
- **Partes:** cantidad de HTML por diagrama.

| ID  | Archivo(s) HTML en `docs/diagramas/`                                                                  | Tipo diagram-design | Fuente:línea                                 | Partes | Commit |
| --- | ----------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------- | ------ | ------ |
| D1  | `D01-modelo-de-dominio.html`                                                                          | UML class           | `01-analisis.md:95`                          | 1      | B3     |
| D2  | `D02-casos-uso-fundacion.html`                                                                        | DP security matrix  | `02-casos-de-uso.md:10`                      | 1      | B3     |
| D3  | `D03-casos-uso-legajos-credencial.html`                                                               | DP security matrix  | `02-casos-de-uso.md:24`                      | 1      | B3     |
| D4  | `D04-casos-uso-agenda.html`                                                                           | DP security matrix  | `02-casos-de-uso.md:44`                      | 1      | B3     |
| D5  | `D05-casos-uso-portal.html`                                                                           | DP security matrix  | `02-casos-de-uso.md:63`                      | 1      | B3     |
| D6  | `D06-casos-uso-historia-clinica.html`                                                                 | DP security matrix  | `02-casos-de-uso.md:80`                      | 1      | B3     |
| D7  | `D07-casos-uso-economia.html`                                                                         | DP security matrix  | `02-casos-de-uso.md:100`                     | 1      | B3     |
| D8  | `D08-secuencia-login-rls.html`                                                                        | Sequence            | `03-secuencias.md:10`                        | 1      | B4     |
| D9  | `D09-secuencia-alta-profesional.html`                                                                 | Sequence            | `03-secuencias.md:48`                        | 1      | B4     |
| D10 | `D10-secuencia-emision-credencial.html`                                                               | Sequence            | `03-secuencias.md:74`                        | 1      | B4     |
| D11 | `D11-secuencia-verificacion-publica.html`                                                             | Sequence            | `03-secuencias.md:100`                       | 1      | B4     |
| D12 | `D12a-…` a `D12e-…` (§2.1)                                                                            | Sequence            | `03-secuencias.md:142`                       | 5      | B4     |
| D13 | `D13a-…` a `D13d-…` (§2.1)                                                                            | Sequence            | `03-secuencias.md:205`                       | 4      | B4     |
| D14 | `D14-secuencia-cuotas-auditoria.html`                                                                 | Sequence            | `03-secuencias.md:265`                       | 1      | B4     |
| D15 | `D15-er-esquema-completo.html` (sin columnas)                                                         | ER                  | `04-modelo-de-datos-er.md:10`                | 1      | B5     |
| D16 | `D16-esquema-plataforma-legajos-credenciales.html`                                                    | Database schema     | `04-modelo-de-datos-er.md:347`               | 1      | B5     |
| D17 | `D17-esquema-agenda-notificaciones.html`                                                              | Database schema     | `04-modelo-de-datos-er.md:443`               | 1      | B5     |
| D18 | `D18-esquema-portal.html`                                                                             | Database schema     | `04-modelo-de-datos-er.md:575`               | 1      | B5     |
| D19 | `D19-esquema-historia-clinica-afecciones.html`                                                        | Database schema     | `04-modelo-de-datos-er.md:605`               | 1      | B5     |
| D20 | `D20-esquema-economia.html`                                                                           | Database schema     | `04-modelo-de-datos-er.md:746`               | 1      | B5     |
| D21 | `D21-capas-modulo-profesionales.html`                                                                 | Layer stack         | `05-arquitectura-en-capas.md:10`             | 1      | B2     |
| D22 | `D22-imports-prohibidos.html`                                                                         | Dependency graph    | `05-arquitectura-en-capas.md:59`             | 1      | B2     |
| D23 | `D23-pipeline-http.html`                                                                              | Flowchart           | `05-arquitectura-en-capas.md:76`             | 1      | B2     |
| D24 | `D24-componentes-despliegue.html`                                                                     | Deployment          | `06-componentes-y-despliegue.md:8`           | 1      | B2     |
| D25 | `D25-branches-neon.html`                                                                              | Git graph           | `06-componentes-y-despliegue.md:43`          | 1      | B2     |
| D26 | `D26-estados-turno.html`                                                                              | State machine       | `07-estados-y-actividades.md:8`              | 1      | B6     |
| D27 | `D27-estados-cuota.html`                                                                              | State machine       | `07-estados-y-actividades.md:31`             | 1      | B6     |
| D28 | `D28-estado-habilitacion.html`                                                                        | State machine       | `07-estados-y-actividades.md:46`             | 1      | B6     |
| D29 | `D29-ciclo-credencial.html`                                                                           | State machine       | `07-estados-y-actividades.md:62`             | 1      | B6     |
| D30 | `D30-estados-notificacion.html`                                                                       | State machine       | `07-estados-y-actividades.md:75`             | 1      | B6     |
| D31 | `D31-linaje-afeccion.html`                                                                            | State machine       | `07-estados-y-actividades.md:89`             | 1      | B6     |
| D32 | `D32-importacion-conciliada.html`                                                                     | Flowchart           | `07-estados-y-actividades.md:103`            | 1      | B6     |
| D33 | `D33-barrido-recordatorios.html`                                                                      | Flowchart           | `07-estados-y-actividades.md:120`            | 1      | B6     |
| D34 | `D34-calculo-huecos-libres.html`                                                                      | Flowchart           | `07-estados-y-actividades.md:139`            | 1      | B6     |
| D35 | `D35-casos-uso-comision-por-uso.html`                                                                 | DP security matrix  | `02-casos-de-uso.md:348`                     | 1      | B7     |
| D36 | `D36a-conteo-y-factura-mensual.html`, `D36b-consulta-tenant-y-pago.html`                              | Sequence            | `03-secuencias.md:301`                       | 2      | B7     |
| D37 | `D37-er-comision-por-uso.html`                                                                        | Database schema     | `04-modelo-de-datos-er.md:874`               | 1      | B7     |
| D38 | `D38-estados-factura-plataforma.html`                                                                 | State machine       | `07-estados-y-actividades.md:155`            | 1      | B7     |
| D39 | `D39-conteo-mensual-asociados.html`                                                                   | Flowchart           | `07-estados-y-actividades.md:172`            | 1      | B7     |
| D40 | `D40-estados-solicitud-alta-socio.html`                                                               | State machine       | `07-estados-y-actividades.md:188`            | 1      | B7     |
| D41 | `D41-alta-socio-resolucion-conteo.html`                                                               | Flowchart           | `07-estados-y-actividades.md:199`            | 1      | B7     |
| D42 | `D42-usuarios-socios-activos.html`                                                                    | Flowchart           | `07-estados-y-actividades.md:220`            | 1      | B7     |
| D43 | `D43-arquitectura-vista-general.html`                                                                 | Architecture        | `docs/arquitectura.md:5`                     | 1      | B2     |
| D44 | `D44-secuencia-multi-tenant.html`                                                                     | Sequence            | `docs/arquitectura.md:50`                    | 1      | B2     |
| D45 | `D45-er-modelo-de-datos-resumen.html`                                                                 | ER                  | `docs/modelo-de-datos.md:9`                  | 1      | B5     |
| D46 | `D46-dependencias-etapas.html`                                                                        | Dependency graph    | `docs/specs/README.md:60`                    | 1      | B3     |
| D47 | `D47-er-etapa-6-propuesto.html`                                                                       | Database schema     | `docs/specs/etapa-6-comision-por-uso.md:268` | 1      | B7     |
| F1  | `F1-mapa-del-sitio.html`, `F1a-mapa-publico.html`, `F1b-mapa-panel.html`, `F1c-mapa-profesional.html` | Tree                | front `docs/mapa-del-sitio.md:7`             | 4      | W2     |
| F2  | `F2-dependencias-etapas.html`                                                                         | Dependency graph    | front `docs/specs/README.md:34`              | 1      | W2     |

**Orden de ejecución y commits** (rama `docs/specs-etapas`, PR #2 de cada repo; sin force-push ni rebase):

| Orden | Commit                                                                            | Contenido                                                                                                                                                                                                      |
| ----- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | **B1** `docs: índice y chequeo de sincronización de diagramas`                    | Back: `index.html` inicial, script, manifiesto con las 47 entradas, workflow y la regla “no se mergea con el check `sincronizacion` en rojo” en `.github/PULL_REQUEST_TEMPLATE.md` y `CONTRIBUTING.md` (§5.3). |
| 2     | **B2** `docs: diagramas diagram-design de arquitectura, capas y despliegue`       | D21–D25, D43, D44.                                                                                                                                                                                             |
| 3     | **B3** `docs: diagramas diagram-design de dominio, casos de uso y dependencias`   | D1–D7, D46.                                                                                                                                                                                                    |
| 4     | **B4** `docs: diagramas diagram-design de secuencias`                             | D8–D14.                                                                                                                                                                                                        |
| 5     | **B5** `docs: diagramas diagram-design del modelo de datos`                       | D15–D20, D45.                                                                                                                                                                                                  |
| 6     | **B6** `docs: diagramas diagram-design de estados y actividades`                  | D26–D34.                                                                                                                                                                                                       |
| 7     | **B7** `docs: diagramas diagram-design de la etapa 6 (planificada)`               | D35–D42, D47, sin montos.                                                                                                                                                                                      |
| 8     | **B8** `docs: enlaza cada Mermaid con su versión diagram-design y numera D43–D47` | Back: líneas de enlace bajo los 47 bloques, 5 filas nuevas en la tabla del README, corrección del encabezado de D9 e índice completo.                                                                          |
| 9     | **W1** `docs: índice y chequeo de sincronización de diagramas`                    | Front: los mismos archivos de infraestructura que B1, con el manifiesto de F1 y F2, y la misma regla en `.github/pull_request_template.md` y `CONTRIBUTING.md` (§5.3).                                         |
| 10    | **W2** `docs: mapa del sitio y dependencias en diagram-design`                    | Front: F1 (4 archivos) y F2.                                                                                                                                                                                   |
| 11    | **W3** `docs: enlaza cada Mermaid con su versión diagram-design y numera F1–F2`   | Front: líneas de enlace bajo los 2 bloques y la nueva sección “Diagramas” del README.                                                                                                                          |

Cada commit se verifica antes de enviarlo:

- Playwright sobre los HTML del commit;
- `verificar-diagramas-sync.py`;
- el `rg` de datos sensibles.

---

## 7. Riesgos

- **Diffs ilegibles:** el HTML con SVG no se revisa bien como diff en un PR. Mitigación:
  - Mermaid sigue siendo la fuente de verdad que se revisa.
  - Se propone crear `.gitattributes` con `docs/diagramas/*.html linguist-generated=true -diff`. Es un archivo nuevo en cada repo.
- **Las dos versiones se desincronizan:** lo cubre el chequeo de CI (§5.2). El chequeo detecta que el Mermaid cambió, pero no regenera el HTML: la regeneración es manual.
- **Variabilidad del modelo:** el mismo pedido puede dar dos layouts distintos. Mitigación:
  - El tipo, el archivo y las partes de cada diagrama quedan fijos en §6.
  - Solo se regenera el HTML cuya fuente cambió.
- **Recomendación del README de la skill:** recomienda Mermaid para documentación en Git que cambia seguido, y diagram-design para diagramas que se publican. Mitigación: los HTML son la versión de lectura y presentación; se regeneran por etapa cuando su spec se congela.
- **Pérdida o repetición de contenido al partir:**
  - D12c y D12d repiten el inicio de la rama “request nueva”.
  - D15 omite las columnas a propósito.
  - D25 adapta la gramática del git graph.
  - Cada caso queda en el registro de fidelidad.
- **Presupuestos de la skill superados:** D1 (23 clases), D15 (27 entidades) y D24 (20 nodos). Se resuelven con zonas y tamaño `doc-wide`.
- **Datos sensibles:** la etapa 6 no lleva montos ni porcentajes. `matriculados.csv` nunca entra en un repo.
- **Merge con el check en rojo:** GitHub no deshabilita el botón Merge en estos repos. La regla de trabajo “no se mergea con el check `sincronizacion` en rojo” depende de quien mergea; por eso se anota en la plantilla de PR y en `CONTRIBUTING.md` (§5.3).
- **Volumen:** 60 HTML de diagramas, más los índices, el script y los workflows. Es trabajo de varias sesiones.

---

## 8. Preguntas abiertas para el responsable

No queda nada abierto: el responsable resolvió las 14 decisiones de §0.
