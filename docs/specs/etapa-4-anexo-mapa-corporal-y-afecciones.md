# Etapa 4 (anexo A) — Mapa corporal y afecciones codificadas (CIE-10)

Estado: especificada, sin implementar.  
Fecha: 2026-12-08.

Referencias: [etapa 4](etapa-4-historia-clinica.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [ADR 0010](../adr/0010-codificacion-cie10-para-afecciones.md), [ADR 0011](../adr/0011-tiempo-real-con-sse.md), [roles y permisos](../roles-y-permisos.md), [preguntas abiertas](../preguntas-abiertas.md#historia-clinica).  
Complemento: el [anexo C — código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md) agrega la simbología propia del Colegio sin reemplazar el CIE-10.

Spec del frontend: `colegio-podologos-jujuy-web/docs/specs/etapa-4-anexo-mapa-corporal-y-afecciones.md`.

Convenciones de este anexo: `HU-4A.n`, `RN-4A.n`, `T-4A.n`, `PA-4A.n`. Ejemplos ficticios oficiales de [README](README.md): paciente `Ana Ejemplo`, DNI `00000000`.

## 1. Objetivo y alcance

Una podóloga necesita ver, sobre una ilustración del pie (o de la mano u otra zona tratada), **las afecciones que tiene el paciente, separadas y clasificadas por el código sanitario estándar**, y que la ilustración se actualice en tiempo real mientras ella registra durante la consulta. Este anexo especifica la parte de backend: catálogo versionado de códigos, catálogo de zonas, registro append-only de afecciones por paciente, API, mecanismo de tiempo real, seguridad y auditoría.

Este anexo **reemplaza** la fila “Catálogo de zonas del pie” de la sección 2 de la spec de etapa 4 (que estaba como pregunta abierta) y define el significado del campo `zona` de la ficha gráfica: `fichas_graficas.zona` pasa a ser el `codigo` de `catalogo_zonas` (ver sección 6).

Criterios de aceptación (propios del anexo; trazan a CA-4.2 de la propuesta):

- CA-4A.1 El profesional registra una afección con zona, código CIE-10, lateralidad y severidad, y queda guardada en la historia del paciente.
- CA-4A.2 Las afecciones vigentes del paciente se pueden listar separadas y agrupadas por categoría de código, y filtradas por código, zona y lateralidad.
- CA-4A.3 Un cambio hecho desde un dispositivo llega a los demás dispositivos del mismo profesional abiertos sobre esa historia en menos de 5 segundos.
- CA-4A.4 Nadie más que el profesional dueño de la historia accede a las afecciones.
- CA-4A.5 Ningún registro se edita ni se borra: resolver, corregir o anular generan eventos nuevos.

## 2. Dentro / fuera de alcance

| Dentro                                                                     | Fuera                                                        | Lo cubre                      |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------- |
| Catálogo CIE-10 podológico (subconjunto) con versión                       | Catálogo completo de CIE-10 (≈ 14.000 códigos)               | Fuera: no es necesario ahora  |
| Catálogo de zonas: pie, mano, uñas por dedo                                | Zonas de otros segmentos (rodilla, columna, etc.)            | PA-4A.2                       |
| Registro append-only de afecciones y eventos                               | Diagnóstico automático o sugerencias clínicas                | Fuera del proyecto            |
| Lateralidad, severidad y nota breve                                        | Fotos de la lesión                                           | PA-4.4 y almacén de archivos  |
| Endpoints REST, resumen y SSE con reanudación                              | WebSocket bidireccional                                      | ADR 0011 (descartado)         |
| Columnas nulas reservadas para `cie11_codigo` y `snomed_ct_id` sin valores | Mapeos CIE-10 ↔ CIE-11 ↔ SNOMED CT                           | PA-4A.1; licencias (ADR 0010) |
| Seed solo desde el catálogo público de la OMS                              | Cualquier dato de pacientes en seeds, fixtures o migraciones | Prohibido                     |
| Auditoría sin contenido clínico                                            | Exportación de afecciones al paciente                        | PA-4.1                        |
| Compatibilidad código ↔ zona como advertencia                              | Bloquear por incompatibilidad código ↔ zona                  | PA-4A.5                       |

## 3. Roles

| Rol         | Qué hace en este anexo                                                                                 | Fuente                             |
| ----------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| profesional | Propio: lee catálogos; registra, corrige, resuelve y anula afecciones de sus historias; abre el stream | Igual que historia y ficha: Propio |
| presidencia | Sin acceso                                                                                             | Igual que etapa 4                  |
| secretaria  | Sin acceso                                                                                             | Igual que etapa 4                  |
| tesoreria   | Sin acceso                                                                                             | Igual que etapa 4                  |
| paciente    | Sin acceso a la API de historia                                                                        | Igual que etapa 4                  |
| público     | Sin acceso                                                                                             | Igual que etapa 4                  |

Los catálogos (`/v1/catalogos/*`) los lee solo `profesional`: no son datos personales, pero no hay razón para exponerlos a otros roles. Si en el futuro el padrón público necesita mostrar especialidades, será otra decisión.

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-4A.1 — Consultar el catálogo de códigos

Traza a CA-4A.1 y CA-4A.2.

**Dado** un profesional autenticado y el catálogo CIE-10 podológico cargado en la versión activa.  
**Cuando** envía `GET /v1/catalogos/codigos?sistema=CIE-10&grupo=ungueal&limite=50`.  
**Entonces** recibe `200 Pagina<CodigoCatalogo>` con los códigos del grupo `ungueal`, cada uno con `codigo`, `tituloOms` (inglés oficial), `tituloEs`, `grupo`, `versionCatalogo`, `asignable`.  
**Y cuando** envía `q=tiña`, **entonces** la búsqueda sin tildes ni mayúsculas incluye `B35.1` y `B35.3`.

### HU-4A.2 — Consultar el catálogo de zonas

Traza a CA-4A.1.

**Dado** un profesional autenticado.  
**Cuando** envía `GET /v1/catalogos/zonas?region=pie`.  
**Entonces** recibe `200 Pagina<Zona>` con zonas estables (`codigo` como `PIE-UNA-1`, `PIE-CABEZA-MT-1`), su `region`, `vista` (`dorsal`, `plantar`, `ambas`), `nombreEs` y `orden`.

### HU-4A.3 — Registrar una afección

Traza a CA-4A.1.

**Dado** una historia propia con paciente `Ana Ejemplo` y las zonas y códigos del catálogo.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/afecciones` con `Idempotency-Key` y `{"zona":"PIE-UNA-1","lateralidad":"derecha","codigo":"B35.1","severidad":"moderada","nota":"Nota de prueba"}`.  
**Entonces** recibe `201 Afeccion` con `id`, `estado: "vigente"`, `seq` y `profesional`, y existe un evento `registrada`.  
**Y cuando** repite el mismo request con la misma `Idempotency-Key`, **entonces** recibe la misma respuesta sin duplicar filas.

### HU-4A.4 — Validar zona, código y lateralidad

Traza a CA-4A.1.

**Dado** una historia propia.  
**Cuando** envía un alta con `"codigo":"B35.1X"`, o con una `zona` inexistente, o `"lateralidad":"ninguna"`.  
**Entonces** recibe `422 CODIGO_NO_CATALOGADO`, `422 ZONA_NO_CATALOGADA` o `400` con `errores[]` por campo, sin devolver el valor enviado.  
**Y cuando** el código existe pero es una categoría no asignable (por ejemplo `E11` sin cuarto carácter), **entonces** recibe `422 CODIGO_NO_ASIGNABLE`.

### HU-4A.5 — Listar afecciones vigentes agrupadas y filtradas

Traza a CA-4A.2.

**Dado** una historia propia con 3 afecciones vigentes de grupos distintos y 1 resuelta.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}/afecciones?estado=vigente&grupo=micotica&lateralidad=derecha`.  
**Entonces** recibe `200 Pagina<Afeccion>` solo con las vigentes que cumplen los filtros, ordenadas por `seq`.  
**Y cuando** envía `GET .../afecciones/resumen`, **entonces** recibe conteos por `grupo` y por `codigo`, por lateralidad, solo de las vigentes.

### HU-4A.6 — Actualizar, resolver y anular sin editar

Traza a CA-4A.5.

**Dado** una afección vigente.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/afecciones/{afeccionId}/eventos` con `{"tipo":"actualizar","severidad":"severa","motivo":"Evolución de prueba"}`.  
**Entonces** recibe `201 Afeccion` con la severidad nueva, y el evento `registrada` original conserva `id`, `severidad` y `creadoEn`.  
**Y cuando** envía `{"tipo":"resolver"}`, **entonces** `estado` pasa a `resuelta` y deja de aparecer con `estado=vigente`.  
**Y cuando** envía `{"tipo":"anular","motivo":"Carga errónea de prueba"}`, **entonces** `estado` pasa a `anulada`, el evento se conserva y `motivo` es obligatorio.  
**Y cuando** intenta `PATCH` o `DELETE` sobre cualquier ruta de afecciones, **entonces** recibe `405`.

### HU-4A.7 — Acceso restringido

Traza a CA-4A.4.

**Dado** una historia del profesional A.  
**Cuando** el profesional B envía `GET /v1/historias-clinicas/{historiaId}/afecciones`.  
**Entonces** recibe `404 NO_ENCONTRADO`.  
**Y cuando** secretaría envía la ruta, **entonces** recibe `403 SIN_PERMISO`.  
**Y cuando** no hay token, **entonces** recibe `401 NO_AUTENTICADO`.  
**Y** una consulta SQL directa con el rol `app_user` y el contexto del profesional B no devuelve filas (test de RLS).

### HU-4A.8 — Tiempo real por SSE

Traza a CA-4A.3.

**Dado** el profesional con dos clientes abiertos sobre la misma historia y un stream abierto en cada uno con `GET /v1/historias-clinicas/{historiaId}/afecciones/stream`.  
**Cuando** el cliente 1 registra una afección.  
**Entonces** el cliente 2 recibe en menos de 5 segundos un evento SSE `afeccion` con `{ "seq": <n>, "afeccionId": "<uuid>", "tipo": "registrada" }` y ningún dato clínico, y luego pide el delta con `GET .../afecciones?desde=<seq>`.  
**Y cuando** el stream se corta y reabre con `Last-Event-ID: <seq>`, **entonces** recibe los eventos con `seq` mayor, sin perder ni repetir.  
**Y cuando** el profesional B abre el stream de una historia ajena, **entonces** recibe `404 NO_ENCONTRADO` y no se abre ningún stream.

### HU-4A.9 — Auditoría sin contenido clínico

Traza a CA-4A.4.

**Dado** un profesional que registra, resuelve y lista afecciones.  
**Cuando** se consulta la tabla `auditoria`.  
**Entonces** hay filas `afeccion.registrar`, `afeccion.resolver` y `afeccion.consultar` con actor, historia, `afeccionId` y tenant, y `detalle` solo con nombres de campos; **sin** código, zona, severidad ni nota.

### HU-4A.10 — Versionado del catálogo

Traza a CA-4A.5.

**Dado** una afección registrada con `B35.1` en la versión `v1` del catálogo.  
**Cuando** se carga una versión `v2` que reemplaza el título de `B35.1`.  
**Entonces** la afección existente sigue apuntando a la fila de `v1` y se muestra con su título de `v1`, los códigos nuevos se registran contra `v2`, y el intento de `UPDATE` o `DELETE` sobre filas referenciadas falla.

### HU-4A.11 — Seed solo desde el catálogo público

Traza a CA-4A.5.

**Dado** el script `scripts/seed-catalogo-cie10.ts` y el archivo oficial de la OMS descargado.  
**Cuando** se ejecuta contra una base vacía.  
**Entonces** carga `catalogo_versiones`, `catalogo_codigos` y `catalogo_zonas`, nada más; ninguna tabla con `tenant_id` recibe filas, y el script falla si el archivo de entrada no coincide con el hash declarado.

## 5. Reglas de negocio

- RN-4A.1 El estándar de codificación es **CIE-10** (OMS/OPS). Cada afección referencia una fila de `catalogo_codigos` de una versión concreta. Ver [ADR 0010](../adr/0010-codificacion-cie10-para-afecciones.md).
- RN-4A.2 Solo se pueden asignar códigos con `asignable = true`: la categoría de nivel más específico que el CIE-10 define. Para diabetes (`E10`–`E14`) el cuarto carácter es obligatorio.
- RN-4A.3 Una afección es un linaje de eventos: `registrada`, `actualizada`, `resuelta`, `anulada`. El estado vigente es el del último evento por `afeccion_id`. Nunca hay `UPDATE` ni `DELETE`.
- RN-4A.4 `anulada` y `actualizada` exigen `motivo` de 1 a 300 caracteres. `resuelta` lo admite opcional.
- RN-4A.5 Lateralidad: `izquierda`, `derecha`. El catálogo de zonas es independiente del lado. Si una zona es impar (por ejemplo `MANO-MUNECA`), igualmente lleva lado.
- RN-4A.6 Severidad: `leve`, `moderada`, `severa`, `no_especificada`. No es un campo del CIE-10: es del registro del profesional y no se mapea a ningún estándar.
- RN-4A.7 `nota` hasta 1.000 caracteres, opcional, dato sensible.
- RN-4A.8 Compatibilidad código ↔ zona: por ejemplo `L60.*`, `B35.1` y `B37.2` en zonas `UNA`. Una incompatibilidad **no bloquea**: la respuesta incluye `advertencias: [{codigo:"ZONA_INUSUAL"}]` y el front pide confirmación (PA-4A.5).
- RN-4A.9 `seq` es un `bigint` monótono por base, asignado por secuencia en el INSERT. Permite reanudar el stream y pedir deltas. Puede tener saltos (rollbacks), nunca repeticiones.
- RN-4A.10 El stream **no transporta datos clínicos**: solo `seq`, `afeccionId` y `tipo`. El contenido siempre se obtiene por GET con RLS.
- RN-4A.11 Máximo 3 streams concurrentes por usuario y 1 por usuario e historia; el cuarto cierra el más antiguo. Heartbeat cada 25 s; duración máxima del stream 15 minutos y el cliente reabre con `Last-Event-ID`.
- RN-4A.12 Alta con `Idempotency-Key` obligatoria (`428` si falta), conforme a RN-0.26.
- RN-4A.13 El seed solo carga códigos y títulos publicados por la OMS y las zonas definidas en esta spec. Nunca datos de pacientes ni del Colegio.
- RN-4A.14 `tituloEs` solo es oficial si `titulo_es_verificado = true`. Hasta validar la edición en español contra la fuente de la DEIS, la UI usa `tituloOms` como respaldo y marca el título español como provisional.
- RN-4A.15 Las lecturas delta del stream (`desde=`) no auditan cada llamada: se audita una fila `afeccion.consultar` por actor e historia como máximo cada 5 minutos (PA-4A.8).
- RN-4A.16 Las columnas `cie11_codigo` y `snomed_ct_id` existen **nulas** y no se cargan ni exponen hasta cerrar PA-4A.1 y la licencia correspondiente.

## 6. Cambios al modelo de datos

Migración sugerida: catálogos globales en `db/migrations/global/<timestamp>_etapa4a_catalogos.sql` y tablas del tenant en `db/migrations/tenant/<timestamp>_etapa4a_afecciones.sql` (desde ADR 0020 los catálogos de referencia son control plane y las afecciones son datos operativos del schema tenant). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica. Todas las tablas nuevas siguen las reglas de etapa 0, con la **excepción explícita** de los catálogos públicos (sin `tenant_id`): sin datos personales, `ENABLE` y `FORCE ROW LEVEL SECURITY`, política `SELECT USING (true)` solo para `app_user`, sin INSERT/UPDATE/DELETE para `app_user`. La carga la hace el rol de migraciones por `DATABASE_URL_UNPOOLED`.

### Catálogos (globales, solo lectura para la API)

```sql
CREATE TABLE public.catalogo_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sistema text NOT NULL CHECK (sistema IN ('CIE-10')),
  edicion text NOT NULL,                 -- p. ej. 'OMS 2019 (ClaML en)'
  fuente_url text NOT NULL,
  archivo_sha256 text NOT NULL,
  atribucion text NOT NULL,              -- texto de cita exigido por la OMS
  activa boolean NOT NULL DEFAULT false,
  cargada_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sistema, edicion)
);
-- una sola versión activa por sistema
CREATE UNIQUE INDEX catalogo_versiones_activa ON public.catalogo_versiones (sistema) WHERE activa;

CREATE TABLE public.catalogo_codigos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.catalogo_versiones(id),
  codigo text NOT NULL CHECK (codigo ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,2})?$'),
  titulo_oms text NOT NULL,              -- título oficial en inglés, tal como lo publica la OMS
  titulo_es text,                        -- edición en español de la DEIS/OPS, si está verificada
  titulo_es_verificado boolean NOT NULL DEFAULT false,
  grupo text NOT NULL CHECK (grupo IN ('micotica','viral','infeccion_local','ungueal','hiperqueratosis',
    'deformidad','dolor_osteoarticular','neuropatica_diabetica','ulcera','vascular','dermatologica',
    'traumatica','lesion_pigmentada','otra')),
  asignable boolean NOT NULL DEFAULT true,
  nota_oms text,                         -- p. ej. inclusión 'Plantar fasciitis' bajo M72.2
  cie11_codigo text,                     -- reservado, nulo (RN-4A.16)
  snomed_ct_id text,                     -- reservado, nulo (RN-4A.16)
  UNIQUE (version_id, codigo)
);
CREATE INDEX catalogo_codigos_grupo ON public.catalogo_codigos (version_id, grupo);

CREATE TABLE public.catalogo_zonas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z0-9-]{3,40}$'),
  region text NOT NULL CHECK (region IN ('pie','mano')),
  vista text NOT NULL CHECK (vista IN ('dorsal','plantar','palmar','ambas')),
  tipo text NOT NULL CHECK (tipo IN ('una','dedo','espacio','antepie','mediopie','retropie','palma','dorso','muneca')),
  nombre_es text NOT NULL,
  orden int NOT NULL,
  activa boolean NOT NULL DEFAULT true
);

CREATE TABLE public.catalogo_codigo_zonas_usuales (   -- advertencia RN-4A.8
  codigo_id uuid NOT NULL REFERENCES public.catalogo_codigos(id),
  tipo_zona text NOT NULL,
  PRIMARY KEY (codigo_id, tipo_zona)
);
```

Catálogo de zonas inicial (pie, mismo para izquierdo y derecho):

| Tipo     | Códigos                                                                    | Vista           |
| -------- | -------------------------------------------------------------------------- | --------------- |
| una      | `PIE-UNA-1` … `PIE-UNA-5`                                                  | dorsal          |
| dedo     | `PIE-DEDO-1` … `PIE-DEDO-5`                                                | ambas           |
| espacio  | `PIE-ESPACIO-1` … `PIE-ESPACIO-4`                                          | ambas           |
| antepie  | `PIE-CABEZA-MT-1` … `PIE-CABEZA-MT-5`, `PIE-ANTEPIE-DORSAL`                | plantar, dorsal |
| mediopie | `PIE-ARCO`, `PIE-BORDE-MEDIAL`, `PIE-BORDE-LATERAL`, `PIE-MEDIOPIE-DORSAL` | plantar, dorsal |
| retropie | `PIE-TALON`, `PIE-RETROPIE-DORSAL`                                         | plantar, dorsal |

Mano (opcional hasta cerrar PA-4A.2): `MANO-UNA-1…5`, `MANO-DEDO-1…5`, `MANO-ESPACIO-1…4`, `MANO-PALMA`, `MANO-DORSO`, `MANO-MUNECA`. El dedo 1 es el primero (hallux o pulgar) y el 5 el último.

**Tobillo.** No hay un código propio de tobillo. En el mapa 3D aprobado, el tobillo forma parte de `PIE-RETROPIE-DORSAL`, cuyo `nombreEs` pasa a ser **«Retropié y tobillo»**. Si la podóloga necesita registrar el tobillo por separado, se evalúa agregar `PIE-TOBILLO` (tipo `retropie`, vista `ambas`) como zona nueva del catálogo, sin cambiar los códigos existentes (PA-4A.12).

**Mapa 3D en el frontend.** El 2026-12-08 el usuario aprobó el [prototipo 3D del mapa de afecciones](https://colegio-podologos-prototipo-mapa.netlify.app). El frontend muestra las zonas como regiones seleccionables de un modelo 3D (mallas nombradas o atributo de zona en el GLB) y los marcadores usan solo la paleta del Colegio, con forma y sigla por categoría. Este anexo no cambia por eso: el contrato de catálogos, afecciones y stream sigue igual, y cada zona del modelo corresponde a un `catalogo_zonas.codigo`.

### Registro por paciente (por tenant, append-only)

```sql
CREATE SEQUENCE public.afecciones_seq;

CREATE TABLE public.afecciones_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint NOT NULL DEFAULT nextval('public.afecciones_seq') UNIQUE,
  tenant_id uuid NOT NULL,
  historia_id uuid NOT NULL,
  afeccion_id uuid NOT NULL,             -- = id del primer evento del linaje
  tipo text NOT NULL CHECK (tipo IN ('registrada','actualizada','resuelta','anulada')),
  zona_id uuid NOT NULL REFERENCES public.catalogo_zonas(id),
  codigo_id uuid NOT NULL REFERENCES public.catalogo_codigos(id),
  lateralidad text NOT NULL CHECK (lateralidad IN ('izquierda','derecha')),
  severidad text NOT NULL DEFAULT 'no_especificada' CHECK (severidad IN ('leve','moderada','severa','no_especificada')),
  nota text CHECK (char_length(nota) <= 1000),
  motivo text CHECK (char_length(motivo) BETWEEN 1 AND 300),
  entrada_id uuid,                       -- opcional: entrada de la misma consulta
  fecha_atencion date NOT NULL,
  profesional_id uuid NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales (tenant_id, id),
  CHECK (tipo NOT IN ('actualizada','anulada') OR motivo IS NOT NULL)
);
CREATE INDEX afecciones_eventos_historia ON public.afecciones_eventos (tenant_id, historia_id, seq);
CREATE INDEX afecciones_eventos_linaje ON public.afecciones_eventos (tenant_id, afeccion_id, seq);
```

Notas:

- Cada evento repite `zona_id`, `codigo_id`, `lateralidad` y `severidad` (valores completos después del cambio), así el estado vigente es una lectura del último evento sin recomponer. En un `resuelta` o `anulada` repite los del evento anterior.
- La FK de `entrada_id` es compuesta `(tenant_id, historia_id, entrada_id)` hacia `entradas_historia` cuando existe; la columna admite nulo porque la afección se puede registrar durante la consulta antes de guardar la entrada.
- Política RLS: tenant + `app.current_profesional_id()` mediante `EXISTS` sobre la historia propia (igual que fichas). `ENABLE` y `FORCE`. Grants: `SELECT, INSERT` a `app_user`; nada a `anon`/`authenticated`. Triggers: ninguno de `set_updated_at` (no hay columna).
- Vista `public.afecciones_vigentes` (`security_invoker = true`): último evento por `afeccion_id`, con `estado` derivado (`vigente` si el tipo es `registrada` o `actualizada`; `resuelta` o `anulada` según el tipo).
- `fichas_graficas.zona` se mantiene como texto, pero la API valida contra `catalogo_zonas.codigo`. El `COMMENT` de la columna se actualiza y el texto “El catálogo anatómico no está definido” se elimina del contrato.
- Seed: `scripts/seed-catalogo-cie10.ts` lee el ClaML de la OMS (`icd102019en.xml`) y carga solo la lista blanca de la sección 7 (catálogo). No hay seed de afecciones ni de pacientes. Los títulos en español se cargan desde un archivo derivado de la fuente oficial de la DEIS cuando esté validado (RN-4A.14).

## 7. Catálogo inicial de códigos podológicos (CIE-10)

Todos los códigos y títulos en inglés se **verificaron contra el archivo oficial de la OMS** `icd102019en.xml` (CIE-10 2019, `icdcdn.who.int/icd10/claml/icd102019en.zip`, publicado en la plataforma de clasificaciones de la OMS). Los títulos en español de la edición OPS/DEIS están pendientes de verificación (RN-4A.14); la columna “Nota” indica los términos de inclusión que publica la OMS. Dos precisiones sobre el pedido original: `M72.2` se titula oficialmente _Plantar fascial fibromatosis_ y la OMS lista _Plantar fasciitis_ como término incluido; y `L97` es una categoría de tres caracteres sin subdivisión en esta edición.

| Grupo (`grupo`)       | Código                            | Título oficial (OMS, inglés)                                                                                                 | Nota (OMS)                                                                 |
| --------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| micotica              | B35.1                             | Tinea unguium                                                                                                                | Onicomicosis por dermatofito                                               |
| micotica              | B35.3                             | Tinea pedis                                                                                                                  |                                                                            |
| micotica              | B35.9                             | Dermatophytosis, unspecified                                                                                                 |                                                                            |
| micotica              | B37.2                             | Candidiasis of skin and nail                                                                                                 | Incluye onychia y paronychia por Candida                                   |
| viral                 | B07                               | Viral warts                                                                                                                  | Incluye verruga simple y vulgar (verruga plantar)                          |
| infeccion_local       | L03.0                             | Cellulitis of finger and toe                                                                                                 | Incluye infección de la uña, onychia, paronychia, perionychia              |
| infeccion_local       | L02.4                             | Cutaneous abscess, furuncle and carbuncle of limb                                                                            |                                                                            |
| infeccion_local       | L08.9                             | Local infection of skin and subcutaneous tissue, unspecified                                                                 |                                                                            |
| ungueal               | L60.0                             | Ingrowing nail                                                                                                               | Uña encarnada                                                              |
| ungueal               | L60.1                             | Onycholysis                                                                                                                  |                                                                            |
| ungueal               | L60.2                             | Onychogryphosis                                                                                                              |                                                                            |
| ungueal               | L60.3                             | Nail dystrophy                                                                                                               |                                                                            |
| ungueal               | L60.8                             | Other nail disorders                                                                                                         |                                                                            |
| ungueal               | L60.9                             | Nail disorder, unspecified                                                                                                   |                                                                            |
| hiperqueratosis       | L84                               | Corns and callosities                                                                                                        | Incluye callus y clavus (callo, callosidad)                                |
| hiperqueratosis       | L85.1                             | Acquired keratosis [keratoderma] palmaris et plantaris                                                                       |                                                                            |
| deformidad            | M20.1                             | Hallux valgus (acquired)                                                                                                     | Incluye bunion (juanete)                                                   |
| deformidad            | M20.2                             | Hallux rigidus                                                                                                               |                                                                            |
| deformidad            | M20.4                             | Other hammer toe(s) (acquired)                                                                                               | Dedo en martillo                                                           |
| deformidad            | M20.5                             | Other deformities of toe(s) (acquired)                                                                                       |                                                                            |
| deformidad            | M21.4                             | Flat foot [pes planus] (acquired)                                                                                            | Excluye pie plano congénito (Q66.5)                                        |
| deformidad            | M21.6                             | Other acquired deformities of ankle and foot                                                                                 |                                                                            |
| deformidad            | Q66.7                             | Pes cavus                                                                                                                    | Pie cavo                                                                   |
| dolor_osteoarticular  | M72.2                             | Plantar fascial fibromatosis                                                                                                 | Incluye plantar fasciitis (fascitis plantar)                               |
| dolor_osteoarticular  | M77.3                             | Calcaneal spur                                                                                                               | Espolón calcáneo                                                           |
| dolor_osteoarticular  | M77.4                             | Metatarsalgia                                                                                                                | Excluye metatarsalgia de Morton (G57.6)                                    |
| dolor_osteoarticular  | M25.5                             | Pain in joint                                                                                                                |                                                                            |
| dolor_osteoarticular  | M79.6                             | Pain in limb                                                                                                                 |                                                                            |
| dolor_osteoarticular  | M10.9                             | Gout, unspecified                                                                                                            |                                                                            |
| neuropatica_diabetica | E11.4                             | Type 2 diabetes mellitus, with neurological complications                                                                    | Pie diabético neuropático. Cuarto carácter `.4` del modificador de E10–E14 |
| neuropatica_diabetica | E11.5                             | Type 2 diabetes mellitus, with peripheral circulatory complications                                                          | Incluye úlcera y gangrena diabéticas. Cuarto carácter `.5`                 |
| neuropatica_diabetica | E11.6                             | Type 2 diabetes mellitus, with other specified complications                                                                 | Incluye artropatía neuropática diabética (M14.6). Cuarto carácter `.6`     |
| neuropatica_diabetica | E10.4, E10.5, E10.6               | Type 1 diabetes mellitus con los mismos cuartos caracteres                                                                   | Mismo modificador                                                          |
| neuropatica_diabetica | G57.6                             | Lesion of plantar nerve                                                                                                      | Incluye metatarsalgia de Morton                                            |
| neuropatica_diabetica | M14.6                             | Neuropathic arthropathy                                                                                                      | Incluye Charcot no sifilítico y artropatía neuropática diabética           |
| ulcera                | L97                               | Ulcer of lower limb, not elsewhere classified                                                                                | Excluye úlcera por presión (L89) y varicosa (I83.0, I83.2)                 |
| ulcera                | L98.4                             | Chronic ulcer of skin, not elsewhere classified                                                                              |                                                                            |
| ulcera                | L89.0, L89.1, L89.2, L89.3, L89.9 | Stage I decubitus ulcer and pressure area; Stage II, III, IV decubitus ulcer; Decubitus ulcer and pressure area, unspecified | Por estadio. La categoría `L89` no es asignable                            |
| vascular              | I83.0                             | Varicose veins of lower extremities with ulcer                                                                               |                                                                            |
| vascular              | I87.2                             | Venous insufficiency (chronic)(peripheral)                                                                                   |                                                                            |
| vascular              | I70.2                             | Atherosclerosis of arteries of extremities                                                                                   |                                                                            |
| vascular              | I73.9                             | Peripheral vascular disease, unspecified                                                                                     |                                                                            |
| vascular              | I89.0                             | Lymphoedema, not elsewhere classified                                                                                        |                                                                            |
| vascular              | R60.0                             | Localized oedema                                                                                                             |                                                                            |
| dermatologica         | L30.9                             | Dermatitis, unspecified                                                                                                      |                                                                            |
| dermatologica         | L24.9                             | Irritant contact dermatitis, unspecified cause                                                                               |                                                                            |
| dermatologica         | L40.9                             | Psoriasis, unspecified                                                                                                       |                                                                            |
| dermatologica         | L85.3                             | Xerosis cutis                                                                                                                |                                                                            |
| dermatologica         | R61.0                             | Localized hyperhidrosis                                                                                                      |                                                                            |
| dermatologica         | L75.0                             | Bromhidrosis                                                                                                                 |                                                                            |
| traumatica            | S90.1                             | Contusion of toe(s) without damage to nail                                                                                   |                                                                            |
| traumatica            | S90.2                             | Contusion of toe(s) with damage to nail                                                                                      |                                                                            |
| traumatica            | S91.1                             | Open wound of toe(s) without damage to nail                                                                                  |                                                                            |
| traumatica            | S91.3                             | Open wound of other parts of foot                                                                                            |                                                                            |
| lesion_pigmentada     | D22.7                             | Melanocytic naevi of lower limb, including hip                                                                               |                                                                            |
| lesion_pigmentada     | D23.7                             | Other benign neoplasm: Skin of lower limb, including hip                                                                     |                                                                            |
| lesion_pigmentada     | C43.7                             | Malignant melanoma of lower limb, including hip                                                                              |                                                                            |
| lesion_pigmentada     | C44.7                             | Other malignant neoplasm of skin: Skin of lower limb, including hip                                                          |                                                                            |
| lesion_pigmentada     | D48.5                             | Neoplasm of uncertain or unknown behaviour: Skin                                                                             |                                                                            |

Notas del catálogo:

- `asignable`: `E10`–`E14` sin cuarto carácter, y cualquier categoría padre (con hijos en la edición cargada) son `asignable = false`. El script de seed calcula `asignable` desde la jerarquía del ClaML, no a mano.
- Los títulos de `D23.7` y `C44.7` en la OMS se heredan del encabezado de la categoría (“Other benign neoplasms of skin” y “Other malignant neoplasms of skin”); el seed los compone desde el ClaML.
- El catálogo es un **subconjunto de trabajo**. Códigos nuevos se agregan en una versión nueva de `catalogo_versiones` con la fecha y la fuente; no se editan filas existentes.
- Los códigos de la lista **no se deducen de memoria**: el script falla si un código de la lista blanca no existe en el ClaML de la edición cargada.
- La lista es insumo para validar con la podóloga (PA-4A.3).

## 8. Endpoints de la API

Todos requieren rol `profesional`, `Cache-Control: no-store`, `Content-Type: application/json` salvo el stream. Throttler `global`, salvo el stream (`afecciones_stream`: 6 aperturas por minuto por usuario).

| Método | Ruta                                                                  | Descripción                                    | `operationId`           |
| ------ | --------------------------------------------------------------------- | ---------------------------------------------- | ----------------------- |
| GET    | `/v1/catalogos/versiones`                                             | Versiones y atribución de catálogos            | `listCatalogoVersiones` |
| GET    | `/v1/catalogos/codigos`                                               | Códigos filtrables por `grupo`, `q`, `sistema` | `listCatalogoCodigos`   |
| GET    | `/v1/catalogos/zonas`                                                 | Zonas por `region`                             | `listCatalogoZonas`     |
| GET    | `/v1/historias-clinicas/{historiaId}/afecciones`                      | Lista con filtros y `desde`                    | `listAfecciones`        |
| POST   | `/v1/historias-clinicas/{historiaId}/afecciones`                      | Registra una afección                          | `createAfeccion`        |
| GET    | `/v1/historias-clinicas/{historiaId}/afecciones/resumen`              | Conteos por grupo, código y lado               | `getAfeccionesResumen`  |
| GET    | `/v1/historias-clinicas/{historiaId}/afecciones/stream`               | SSE de cambios                                 | `streamAfecciones`      |
| GET    | `/v1/historias-clinicas/{historiaId}/afecciones/{afeccionId}`         | Afección con su historial de eventos           | `getAfeccion`           |
| POST   | `/v1/historias-clinicas/{historiaId}/afecciones/{afeccionId}/eventos` | Actualiza, resuelve o anula                    | `createAfeccionEvento`  |

DTOs principales:

- `CodigoCatalogo`: `id`, `sistema`, `codigo`, `tituloOms`, `tituloEs|null`, `tituloEsVerificado`, `grupo`, `asignable`, `versionCatalogo`.
- `Zona`: `id`, `codigo`, `region`, `vista`, `tipo`, `nombreEs`, `orden`.
- `AfeccionAlta`: `zona` (código), `codigo` (CIE-10), `lateralidad`, `severidad?`, `nota?`, `entradaId?`, `fechaAtencion?` (default hoy en la zona horaria del tenant).
- `AfeccionEventoAlta`: `tipo` (`actualizar|resolver|anular`), `zona?`, `codigo?`, `lateralidad?`, `severidad?`, `nota?`, `motivo?`.
- `Afeccion`: `id`, `historiaId`, `estado`, `zona: Zona`, `codigo: CodigoCatalogo`, `lateralidad`, `severidad`, `nota|null`, `fechaAtencion`, `profesional: {id, nombre}`, `creadaEn`, `actualizadaEn`, `seq`, `advertencias[]`.
- `AfeccionesResumen`: `porGrupo: [{grupo, vigentes}]`, `porCodigo: [{codigo, lateralidad, vigentes}]`, `seqActual`.
- Evento SSE: `id: <seq>`, `event: afeccion`, `data: {"seq":n,"afeccionId":"<uuid>","tipo":"registrada"}`; además `event: ping` cada 25 s y `event: reabrir` cuando el servidor cierra por límite de duración.

Errores específicos (se agregan al catálogo de etapa 0): `CODIGO_NO_CATALOGADO` (422), `CODIGO_NO_ASIGNABLE` (422), `ZONA_NO_CATALOGADA` (422), `AFECCION_NO_VIGENTE` (409, evento sobre una afección ya resuelta o anulada), `LIMITE_STREAMS` (429).

Swagger y Scalar: cada operación va primero en `docs/openapi/v1.yaml` (contract-first, ADR 0009) con ejemplos ficticios; el stream se documenta con `text/event-stream` y un ejemplo de evento, y `x-implementado: false` hasta implementarse. Los schemas `Afeccion*`, `CodigoCatalogo` y `Zona` se agregan a `components`.

### Cambios al contrato `docs/openapi/v1.yaml`

Agregar las operaciones de la tabla. Sin tocar `createFicha`: ya se retira por la spec de etapa 4. Cambiar la descripción de `Ficha.zona` a “código de `catalogo_zonas`”.

## 9. Tiempo real (decisión)

**SSE** sobre HTTP (ver [ADR 0011](../adr/0011-tiempo-real-con-sse.md)):

- El flujo es unidireccional servidor → cliente; las escrituras siguen por `POST`. WebSocket agrega un canal bidireccional, handshake propio, sticky sessions y otra superficie de autenticación sin beneficio.
- No hay `LISTEN/NOTIFY` (RN-0.15, pooler de Neon). Cada stream abierto consulta cada 2 segundos `SELECT seq, afeccion_id, tipo FROM afecciones_eventos WHERE historia_id=$1 AND seq > $2` (índice `(tenant_id, historia_id, seq)`) dentro del contexto RLS del usuario; la consulta es barata y no mantiene transacción abierta.
- Autenticación: el stream exige `Authorization: Bearer`. El frontend lo consume desde su servidor (route handler de Next que reenvía el stream y mantiene el token fuera del navegador), de modo que el navegador usa `EventSource` nativo con su cookie de sesión. Otros clientes usan `fetch` con lectura de stream. El token se valida al abrir; el servidor cierra el stream cuando el token vence y el cliente reabre.
- Reanudación: `Last-Event-ID` = último `seq`.
- Fallback: `GET .../afecciones?desde=<seq>` cada 5 s si el stream falla tres veces seguidas.
- Capacidad: 3 streams por usuario (RN-4A.11); consulta de 2 s con índice. A una escala de decenas de profesionales simultáneos el costo es despreciable. Si crece, se reevalúa con un bus propio (otra ADR).
- Carga útil sin datos clínicos (RN-4A.10).

## 10. Validaciones y errores

| Campo / caso                  | Regla                                                               | Error                                                    |
| ----------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------- |
| `codigo`                      | Patrón de código CIE-10, existe en la versión activa y es asignable | 400 / 422 `CODIGO_NO_CATALOGADO` / `CODIGO_NO_ASIGNABLE` |
| `zona`                        | Existe y está activa                                                | 422 `ZONA_NO_CATALOGADA`                                 |
| `lateralidad`                 | `izquierda` o `derecha`                                             | 400 con `errores[]`                                      |
| `severidad`                   | Valores de RN-4A.6                                                  | 400                                                      |
| `nota`                        | Hasta 1.000 caracteres, sin caracteres de control                   | 400                                                      |
| `motivo`                      | Obligatorio en `actualizar` y `anular`, 1 a 300                     | 400                                                      |
| Evento sobre afección cerrada | Solo se actualiza o resuelve una afección `vigente`                 | 409 `AFECCION_NO_VIGENTE`                                |
| `desde`                       | Entero positivo                                                     | 400                                                      |
| Historia ajena o inexistente  | Uniforme                                                            | 404 `NO_ENCONTRADO`                                      |

Los errores nunca devuelven el valor enviado ni el contenido de otras afecciones (RN-0.18).

## 11. Seguridad y privacidad

Marco legal: Ley 25.326 arts. 2, 7, 8, 9 y 10 (datos sensibles de salud; confidencialidad); Ley 26.529 (historia clínica). Las afecciones son **datos de salud sensibles** vinculados a una persona identificable.

- RLS por tenant y por profesional, con `FORCE`. Prueba de que `app_user` de otro profesional no lee filas.
- Sin `UPDATE` ni `DELETE`: append-only como el resto de la historia clínica (RN-4.3).
- Auditoría en la misma transacción (RN-0.21). **Sin lista blanca**: `detalle` solo registra nombres de campos; el código CIE-10, la zona o la severidad junto a una historia identifican una condición de salud de una persona y no se guardan en la auditoría ni en logs (RN-0.20).
- El stream no emite datos clínicos y se corta si el token vence. Respuestas con `Cache-Control: no-store`. Las rutas se enmascaran en logs y las query no se registran.
- El catálogo es público y sin datos de pacientes. El seed nunca incluye datos personales ni reales (RN-4A.13). El `.gitignore` y los controles de etapa 0 aplican.
- Cifrado de columna de `nota`: sigue PA-4.2. Hasta resolverla, `nota` queda protegida por RLS y por el cifrado del disco de Neon.
- Licencias: ver sección 12 y ADR 0010. La cita de la OMS se muestra en la UI (versión, fuente, atribución).

## 12. Licencias y atribución (resumen; detalle en ADR 0010)

- **CIE-10 (OMS):** la OMS licencia sus clasificaciones (CIE y CIF) bajo CC BY-ND 3.0 IGO, con uso comercial permitido “siempre que no haya adaptación de los códigos y se cite la obra” (página de licencias de la OMS). Se usa el catálogo sin modificar códigos ni títulos y con atribución. Las traducciones al español de la OMS/OPS y los mapeos requieren acuerdo escrito con la OMS: **no se redistribuye una traducción propia**; los títulos en español se toman de la edición oficial cuando se valide.
- **CIE-11:** misma licencia CC BY-ND 3.0 IGO; las traducciones y los mapeos entre clasificaciones requieren acuerdo escrito de la OMS. No se usa ahora (ADR 0010).
- **SNOMED CT:** requiere licencia de afiliado, gratuita en países miembros como Argentina, tramitada ante el Centro Nacional de Terminología en Salud; quien distribuye un producto con SNOMED CT debe ser afiliado y sublicenciar, y hay informes de uso. No se incluye contenido de SNOMED CT en el repositorio ni en seeds. La columna `snomed_ct_id` queda nula.
- Esto no es asesoría legal: el texto exacto y su vigencia se confirman con la fuente antes de producción (PA-4A.1).

## 13. Requisitos no funcionales

| Atributo      | Requisito                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Latencia      | `GET afecciones` p95 < 200 ms con 500 eventos; catálogos p95 < 100 ms (cacheables en proceso por versión) |
| Tiempo real   | Evento visible en otro cliente < 5 s (CA-4A.3); sondeo de 2 s por stream                                  |
| Capacidad     | 3 streams por usuario; heartbeat 25 s; vida máxima 15 min                                                 |
| Integridad    | 100 % de eventos con FK a código y zona; sin huérfanos                                                    |
| Contrato      | `openapi:diff` sin diferencias implementadas (ADR 0009)                                                   |
| Accesibilidad | Los textos del catálogo son legibles por lector de pantalla (los usa el front)                            |

## 14. Estrategia de tests

- Unit: validación de código y zona, máquina de estados de eventos, derivación de estado vigente, cálculo de `asignable`.
- Integración con Postgres real (Neon branch o contenedor): RLS por tenant y por profesional, ausencia de `UPDATE`/`DELETE` para `app_user`, FK compuestas, índice de `seq`, idempotencia.
- E2E de API: HU-4A.1 a HU-4A.11, incluido el corte y la reanudación del stream con `Last-Event-ID`.
- Contrato: el documento generado coincide con `v1.yaml`.
- Seguridad: auditoría sin contenido clínico; logs sin código ni zona; el stream no emite datos clínicos; `405` en `PATCH`/`DELETE`.
- Seed: falla con código inexistente o hash distinto; no inserta en tablas con `tenant_id`.
- Carga corta: 50 streams simultáneos con sondeo de 2 s sin degradar el pool.

## 15. Dependencias

- Etapa 0 (Neon, RLS, auditoría, idempotencia, paginación, throttlers) y etapa 4 (historias, pacientes, entradas).
- Insumo externo: archivo ClaML oficial de la OMS, con hash. Edición en español de la DEIS, pendiente.
- Front: spec `etapa-4-anexo-mapa-corporal-y-afecciones.md` en el repo del frontend.
- Decisiones del cliente: PA-4A.1 a PA-4A.10.

## 16. Riesgos y mitigaciones

| Riesgo                                                    | Mitigación                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Subconjunto de códigos insuficiente para la práctica real | Validar la lista con la podóloga (PA-4A.3); versión nueva del catálogo        |
| Códigos mal cargados a mano                               | El seed lee el ClaML oficial y falla si un código no existe                   |
| Título en español no oficial                              | `titulo_es_verificado`; respaldo con el título oficial de la OMS              |
| Licencias de CIE-11 o SNOMED CT incumplidas               | No se incluyen ni se mapean; columnas nulas; ADR 0010                         |
| Costo del sondeo del stream                               | Índice y límite de streams; reevaluar con bus propio si crece                 |
| Filtración de datos de salud por logs, auditoría o stream | RN-4A.10, RN-0.20 y tests de seguridad                                        |
| Dos dispositivos registran lo mismo a la vez              | Idempotencia por request y estado derivado por eventos; el duplicado se anula |
| Confusión entre severidad del registro y estándar         | RN-4A.6 y leyenda en la UI                                                    |

## 17. Preguntas abiertas

Para la podóloga o el Colegio (se suman a [preguntas abiertas](../preguntas-abiertas.md)):

- **PA-4A.1** Qué codificación usa hoy (CIE-10, nomenclador propio, otra) y si el Colegio quiere interoperar con SNOMED CT o con CIE-11 más adelante.
- **PA-4A.2** Si necesita manos u otras zonas además del pie y las uñas, y con qué nivel de detalle (por falange, por cara).
- **PA-4A.3** Validar la lista de códigos de la sección 7: sobran, faltan, y si usa códigos genéricos o específicos.
- **PA-4A.4** Si la severidad se expresa en una escala propia (por ejemplo leve, moderada, severa) o en una escala clínica reconocida (por ejemplo clasificaciones de pie diabético).
- **PA-4A.5** Si una zona inusual para un código debe bloquear o solo advertir.
- **PA-4A.6** Qué datos de la afección deben salir en un informe o epicrisis al paciente.
- **PA-4A.7** Si las afecciones se registran durante la consulta (tiempo real, tablet) o después, para dimensionar el stream.
- **PA-4A.8** Política de auditoría de lecturas del mapa (una fila cada 5 minutos o cada lectura).
- **PA-4A.9** Una captura o descripción del ejemplo de referencia de la podóloga (el enlace de Pinterest devolvió solo la portada y no se pudo ver) y qué le gusta de él.
- **PA-4A.10** Si prefiere ilustración realista o esquemática, y si necesita vista lateral del pie. _Parcialmente resuelta el 2026-12-08:_ el usuario aprobó el prototipo 3D con acabado tipo arcilla y vistas medial y lateral.
- **PA-4A.11** Validación de la anatomía del modelo 3D (pie y mano) por la podóloga.
- **PA-4A.12** Si hace falta una zona propia para el tobillo (`PIE-TOBILLO`) o si alcanza con `PIE-RETROPIE-DORSAL` («Retropié y tobillo»).

Las tres preguntas generales del proyecto siguen abiertas (correo del Colegio, Ley 5784/13 o /18, teléfono de una autoridad).

## 18. Desglose de tareas

| Tarea   | Descripción                                                                   | Criterio de cierre                                   |
| ------- | ----------------------------------------------------------------------------- | ---------------------------------------------------- |
| T-4A.1  | Migración: catálogos, `afecciones_eventos`, vista, RLS y grants               | Tests de RLS y de ausencia de UPDATE/DELETE          |
| T-4A.2  | Script de seed desde el ClaML con lista blanca, hash y cálculo de `asignable` | HU-4A.11 pasa                                        |
| T-4A.3  | Módulo `catalogos` en capas (controller, service, repository)                 | HU-4A.1 y HU-4A.2 pasan                              |
| T-4A.4  | Módulo `afecciones`: alta, validación, idempotencia y eventos                 | HU-4A.3, HU-4A.4 y HU-4A.6 pasan                     |
| T-4A.5  | Lista, filtros, delta por `seq` y resumen                                     | HU-4A.5 pasa                                         |
| T-4A.6  | Stream SSE con sondeo, heartbeat, límites y reanudación                       | HU-4A.8 pasa                                         |
| T-4A.7  | Auditoría y logs sin contenido clínico                                        | HU-4A.9 pasa                                         |
| T-4A.8  | Contrato YAML, Swagger y Scalar                                               | `openapi:diff` sin diferencias implementadas         |
| T-4A.9  | Versionado de catálogo y reemplazo                                            | HU-4A.10 pasa                                        |
| T-4A.10 | Títulos en español verificados de la DEIS                                     | Bloqueada por la validación de la edición en español |
| T-4A.11 | Zonas de mano y otras                                                         | Bloqueada por PA-4A.2                                |
