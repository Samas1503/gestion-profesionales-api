# Etapa 4 (anexo B) — Plantillas de historia clínica configurables

Estado: especificada, sin implementar.
Fecha: 2026-12-09.

Referencias: [etapa 4 — historia clínica genérica, núcleo relacional](etapa-4-historia-clinica.md) (H1, especificado en paralelo; este anexo **no duplica** ese núcleo), [anexo A — mapa corporal y afecciones](etapa-4-anexo-mapa-corporal-y-afecciones.md), [anexo de auditoría](etapa-0-anexo-auditoria.md), [análisis de la historia clínica genérica](../referencias/historia-clinica-generica-analisis.md), [transcripción de la plantilla podológica](../referencias/historia-clinica-podologica.md), [roles y permisos](../roles-y-permisos.md), [plan de la rama](plan-specs-etapas.md).

Complemento: [anexo C — código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md).

Convenciones de este anexo: `HU-4B.n`, `RN-4B.n`, `T-4B.n`, `PA-4B.n`. Ejemplos ficticios oficiales de [README](README.md): paciente `Ana Ejemplo`, DNI `00000000`, matrícula `MP-0000`, email `persona@ejemplo.invalid`. La plantilla impresa de referencia es obra de la podóloga **María C. Pardo** (crédito de autora; no hay datos personales reales en esta spec).

## 1. Objetivo y alcance

Que cada institución configure su historia clínica **como datos, no como código**: plantillas versionadas con secciones y campos tipados, catálogos compartidos con ajustes por institución, plantillas de consentimiento versionadas, layouts de impresión y respuestas guardadas en JSONB validado contra el esquema de la versión. El Colegio de Podólogos de Jujuy es la **primera instancia configurada** (sección 13), no un formulario fijo.

Este anexo cubre la **configuración** de la interfaz común de la historia clínica genérica (ver [plan de la rama](plan-specs-etapas.md#interfaz-común-de-la-historia-clínica-genérica-h1-h2-h3)). El **núcleo relacional** —pacientes, encuentros, antecedentes, diagnósticos, evoluciones, consentimientos firmados, firmas, adjuntos— está especificado en [etapa-4-historia-clinica.md](etapa-4-historia-clinica.md) y aquí solo se referencia.

Criterios de aceptación propios:

- CA-4B.1 Una institución copia una plantilla base de plataforma, la adapta y publica una versión; los encuentros nuevos la usan y los anteriores conservan la suya.
- CA-4B.2 Una versión publicada es inmutable: todo cambio incompatible genera versión nueva.
- CA-4B.3 Las respuestas de un encuentro se validan contra el JSON Schema generado de la versión; en borrador se permite guardado parcial y al cerrar se exigen los obligatorios.
- CA-4B.4 La exportación de un encuentro reproduce el layout de la versión con que se registró (en Jujuy, la plantilla de 7 páginas).
- CA-4B.5 El administrador de la institución configura plantillas y catálogos **sin acceder a datos clínicos**.
- CA-4B.6 Un ítem de catálogo usado en una historia nunca se borra.

## 2. Dentro / fuera de alcance

| Dentro                                                       | Fuera                                                             | Lo cubre                                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `plantillas_hc`, versiones, secciones, campos, layouts       | Núcleo clínico relacional (encuentros, diagnósticos, evoluciones) | [etapa-4-historia-clinica.md](etapa-4-historia-clinica.md)                           |
| `hc_respuestas` JSONB validado por JSON Schema de la versión | Motor de formularios del frontend (renderizador)                  | spec H3 del frontend                                                                 |
| Catálogos de plataforma con ajustes por tenant               | Catálogo CIE-10 y `catalogo_zonas`                                | [anexo A](etapa-4-anexo-mapa-corporal-y-afecciones.md)                               |
| Plantillas de consentimiento versionadas                     | Consentimientos firmados y su revocación                          | núcleo (H1)                                                                          |
| Layouts de impresión declarados como datos                   | Generación del PDF/imprimible en sí                               | frontend + servicio de exportación (H1/H3)                                           |
| Instancia `podologia-jujuy` v1 como datos                    | Textos legales definitivos de consentimiento                      | PA-4B.4, validación del Colegio                                                      |
| Auditoría de la configuración                                | Contenido clínico en la auditoría                                 | prohibido por RN-0.A5                                                                |
| Permisos de configuración                                    | Matriz completa de roles                                          | [etapa-0-anexo-usuarios-roles-permisos.md](etapa-0-anexo-usuarios-roles-permisos.md) |

## 3. Roles

| Rol                                | Alcance en este anexo                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| profesional                        | Usa la plantilla vigente al atender: lee la definición, guarda respuestas parciales, exporta. No configura.                     |
| administrador_institucion          | `plantilla_hc.leer/administrar/publicar` y `catalogo_hc.ajustar` de su tenant. Configura **sin ver datos clínicos** (RN-4B.20). |
| administrador_plataforma           | `plantilla_hc.base`: crea y publica las plantillas base de plataforma (`tenant_id` nulo) y los catálogos de plataforma.         |
| presidencia, secretaria, tesoreria | Sin acceso a plantillas ni a datos clínicos.                                                                                    |
| paciente                           | Sin acceso a la administración. Su acceso a su propia historia es **A definir** (PA del núcleo, Ley 26.529).                    |
| público                            | Sin acceso.                                                                                                                     |

Los roles finales son los fijados por el plan de la rama: no existe `comision`.

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-4B.1 — Copiar la plantilla base

Traza a CA-4B.1.

**Dado** `administrador_institucion` del tenant de prueba y la plantilla base `podologia-base` publicada por la plataforma.
**Cuando** envía `POST /v1/plantillas-hc` con `{"origenVersionId":"<uuid-base>","codigo":"podologia-jujuy","nombre":"Historia clínica podológica","especialidad":"podologia"}`.
**Entonces** recibe `201 PlantillaHc` y existe una versión `1` en estado `borrador`, copia íntegra de la base pero con `tenant_id` del tenant.

### HU-4B.2 — Editar solo en borrador

Traza a CA-4B.1 y CA-4B.2.

**Dado** la versión en `borrador`.
**Cuando** envía `PUT /v1/plantillas-hc/versiones/{versionId}` con secciones y campos modificados.
**Entonces** recibe `200` y la definición queda actualizada.
**Y cuando** la versión está `publicada` y repite el `PUT`, **entonces** recibe `409 VERSION_PUBLICADA_INMUTABLE` sin aplicar cambios.

### HU-4B.3 — Publicar e inmutabilidad

Traza a CA-4B.2.

**Dado** una versión en borrador con al menos una sección y un campo.
**Cuando** envía `POST /v1/plantillas-hc/versiones/{versionId}/publicar`.
**Entonces** recibe `200` con `estado: "publicada"`, `publicadaEn` y el `jsonSchema` generado y congelado, y se audita `plantilla_hc.publicar`.
**Y cuando** intenta publicar una versión ya publicada o retirada, **entonces** recibe `409 ESTADO_INVALIDO`.

### HU-4B.4 — Cambio incompatible exige versión nueva

Traza a CA-4B.2.

**Dado** la versión 1 publicada y en uso.
**Cuando** el administrador necesita quitar un campo o cambiarle el tipo.
**Entonces** crea la versión 2 (`POST /v1/plantillas-hc/{plantillaId}/versiones` con `copiarDe: 1`), edita el borrador y la publica; los encuentros registrados con la versión 1 siguen validando y exportando con la versión 1.

### HU-4B.5 — Definición para el renderizador

Traza a CA-4B.3.

**Dado** un profesional autenticado del tenant.
**Cuando** envía `GET /v1/plantillas-hc/versiones/{versionId}/definicion`.
**Entonces** recibe `200 DefinicionPlantilla` con secciones ordenadas, campos con tipo/opciones/obligatoriedad ya fusionada con la política del tenant, catálogos resueltos y condiciones de visibilidad.

### HU-4B.6 — Guardado parcial y cierre

Traza a CA-4B.3.

**Dado** un encuentro propio en `borrador` con `plantilla_version_id`.
**Cuando** el profesional envía `PUT /v1/encuentros/{encuentroId}/respuestas` con solo algunos campos.
**Entonces** recibe `200` y se validan **solo los campos presentes** contra el esquema de la versión (borrador parcial permitido).
**Y cuando** al cerrar el encuentro falta un campo obligatorio, **entonces** `POST /v1/encuentros/{encuentroId}/cerrar` responde `422 RESPUESTAS_INCOMPLETAS` con `errores[]` con punteros JSON (`/secciones/piel/campos/coloracion`).

### HU-4B.7 — Obligatoriedad por tenant solo endurece

Traza a CA-4B.3.

**Dado** un campo opcional en la plantilla base.
**Cuando** el administrador envía `PUT /v1/plantillas-hc/{plantillaId}/obligatoriedad` marcándolo obligatorio.
**Entonces** los cierres de encuentros nuevos lo exigen.
**Y cuando** intenta relajar un campo que la plantilla marca obligatorio, **entonces** recibe `422 OBLIGATORIEDAD_NO_RELAJABLE`.

### HU-4B.8 — Ajustes de catálogo sin borrar lo usado

Traza a CA-4B.6.

**Dado** el catálogo de plataforma `procedimientos` con el ítem `onicotomia`.
**Cuando** el administrador envía `PUT /v1/catalogos-hc/procedimientos/ajustes` ocultando un ítem sin uso y renombrando otro.
**Entonces** recibe `200` y el catálogo resuelto del tenant refleja los ajustes sin tocar el catálogo base.
**Y cuando** intenta ocultar un ítem ya usado en respuestas registradas sin modo «desactivar», **entonces** recibe `409 ITEM_EN_USO`.
**Y cuando** intenta renombrar el ítem usado, **entonces** el ajuste se acepta pero las historias existentes conservan la etiqueta congelada en su versión de plantilla (RN-4B.17).

### HU-4B.9 — Administrador sin datos clínicos

Traza a CA-4B.5.

**Dado** `administrador_institucion` configurando la plantilla.
**Cuando** envía `GET /v1/encuentros/{encuentroId}` o `GET /v1/historias-clinicas/{id}`.
**Entonces** recibe `403 SIN_PERMISO`.
**Y cuando** envía `GET /v1/plantillas-hc/versiones/{versionId}/definicion`, **entonces** recibe `200` (la definición no es dato clínico).

### HU-4B.10 — Consentimiento versionado

Traza a CA-4B.1.

**Dado** el administrador del tenant.
**Cuando** envía `POST /v1/consentimiento-plantillas` con procedimientos asociados, texto legal y cláusula de fotografías, y publica su versión 1.
**Entonces** los consentimientos firmados del núcleo referencian `consentimiento_plantilla_version_id` y el texto exacto aceptado queda reproducible.

### HU-4B.11 — Exportación con la versión de registro

Traza a CA-4B.4.

**Dado** un encuentro cerrado con la versión 1 y existiendo ya una versión 2 publicada.
**Cuando** el profesional envía `GET /v1/encuentros/{encuentroId}/exportacion?formato=pdf`.
**Entonces** el documento se genera con el **layout de la versión 1** y muestra número de versión de plantilla y fecha de cierre.

## 5. Reglas de negocio

- **RN-4B.1 Versionado inmutable.** Estados de versión: `borrador` → `publicada` → `retirada`. `publicada` es inmutable: no se edita ni se elimina nunca. `retirada` no admite encuentros nuevos pero sigue sirviendo lectura y exportación de los existentes.
- **RN-4B.2 Compatibilidad.** Son cambios **compatibles** (podrían admitirse como corrección menor en borrador sin efectos): agregar un campo **opcional**, agregar una opción a un catálogo propio de la plantilla, cambiar etiquetas. Son **incompatibles** (exigen versión nueva): quitar un campo, cambiar `tipo` o `codigo`, endurecer relajar validaciones, quitar opciones, cambiar `nucleo_destino`. Como la publicada es inmutable, en la práctica **todo** cambio se hace en una versión nueva copiada de la anterior; la clasificación compatible/incompatible solo orienta al administrador y la advierte la API (`advertencias` al validar la definición).
- **RN-4B.3 Cada encuentro guarda `plantilla_version_id`** (regla del núcleo) y la exportación usa exactamente esa versión y su layout.
- **RN-4B.4 Código estable de campo.** `plantilla_hc_campos.codigo` es único por versión, cumple `^[a-z][a-z0-9_]{2,40}$` y se mantiene estable entre versiones mientras el campo sea el mismo concepto; es la clave del JSON de respuestas.
- **RN-4B.5 Obligatoriedad por tenant solo endurece.** La obligatoriedad efectiva es `base OR tenant`. Nunca se relaja un obligatorio de la plantilla; los obligatorios del núcleo legal (identidad mínima del paciente) no dependen de la plantilla (PA-4B.1).
- **RN-4B.6 Guardado parcial.** En encuentro `borrador` se validan solo los campos presentes y sus tipos. Al cerrar, se validan todos los `obligatorio` efectivos y las condiciones de visibilidad (un campo invisible no exige su obligatoriedad, salvo que su condición se cumpla).
- **RN-4B.7 `tenant_id` nulo = plataforma.** `plantillas_hc`, `catalogos_hc` y `catalogo_hc_items` con `tenant_id` nulo son de plataforma: lectura permitida a cualquier tenant, escritura solo de `administrador_plataforma` (RLS de la sección 6).
- **RN-4B.8 Copia, no referencia.** Al copiar una plantilla base, secciones y campos se copian como filas propias del tenant: la institución puede divergir y la plataforma puede actualizar la base sin romper copias existentes.
- **RN-4B.9 Una sola vigente por plantilla.** A lo sumo una versión `publicada` y no retirada por plantilla (índice único parcial). Al publicar la versión n, la n−1 pasa automáticamente a `retirada` salvo que se indique `mantenerVigente: false` explícito… (simplificación: publicar retira la anterior en la misma transacción).
- **RN-4B.10 Catálogos compartidos.** Los ítems de plataforma tienen `codigo` estable. Los ajustes del tenant pueden: `ocultar`, `renombrar` (etiqueta visible del tenant), `reordenar` y `agregar` ítems propios del tenant. Nunca modifican la fila base.
- **RN-4B.11 Ítem usado no se borra.** Un ítem referenciado en respuestas registradas no se oculta ni elimina en sentido estricto: solo puede marcarse `desactivado` (no seleccionable en encuentros nuevos, visible en las historias viejas). Ninguna tabla de configuración publicada admite borrado físico ni lógico de filas usadas.
- **RN-4B.12 Etiqueta congelada.** La versión publicada congela en su propia definición las etiquetas y opciones usadas, de modo que renombrar un ítem de catálogo no reescribe la historia ya registrada.
- **RN-4B.13 `bilateral`.** Tipo de campo con valor `{ "izquierdo": ..., "derecho": ..., "noAplica": true? }`. El subvalor puede ser texto corto, opción única, opción múltiple o escala, declarado en la definición del campo. La UI lo muestra lado a lado; la exportación lo imprime en dos columnas.
- **RN-4B.14 `zona_corporal`.** El valor es `{ "zona": "<catalogo_zonas.codigo>", "lateralidad": "izquierda"|"derecha" }` (o lista de estos, según `multiple`). Los códigos existen en `catalogo_zonas` del anexo A; la validación verifica existencia, no compatibilidad clínica.
- **RN-4B.15 `cie10`.** El valor es `{ "codigo": "B35.1", "versionCatalogo": "<edicion>" }` y debe existir en `catalogo_codigos` con `asignable = true` (anexo A). Si el campo tiene `nucleo_destino: hc_diagnosticos`, el servidor **además** inserta la fila relacional del núcleo al cerrar el encuentro.
- **RN-4B.16 `nucleo_destino`.** Campos de plantilla que alimentan tablas del núcleo (`hc_diagnosticos`, `hc_procedimientos`, `hc_derivaciones`, `hc_alergias`, `hc_medicaciones`, `hc_antecedentes`). El JSONB es la fuente de la forma; la fila del núcleo se materializa **al cerrar el encuentro** para poder filtrar con SQL y RLS. Solo un campo por versión puede apuntar a cada destino salvo que el destino sea repetible.
- **RN-4B.17 Consentimientos versionados.** `consentimiento_plantilla_versiones` sigue el mismo ciclo `borrador/publicada/retirada`. El texto legal aceptado es el de la versión firmada. La cláusula de fotografías es booleana obligatoria del consentimiento firmado (`autoriza_fotos` del núcleo), nunca implícita (PA-4B.3).
- **RN-4B.18 Layouts por versión.** `plantilla_hc_layouts` pertenece a una versión concreta. Describe orden de secciones en la impresión, disposición (ancho completo / dos columnas por lateralidad / tabla), encabezado institucional, pie de página con numeración y autoría de la plantilla, y páginas especiales. El layout de Jujuy reproduce la plantilla de 7 páginas; el uso de la página 6 queda en PA-4B.6.
- **RN-4B.19 Sin datos clínicos en configuración.** Ni las plantillas ni los catálogos ni los ejemplos de vista previa contienen datos de pacientes: la vista previa usa solo los ejemplos ficticios oficiales.
- **RN-4B.20 Separación de poderes.** `administrador_institucion` tiene permisos `plantilla_hc.*` y `catalogo_hc.ajustar` pero **no** `historia.leer` ni `historia.escribir`. El permiso de exportación (`historia.exportar`) es del profesional tratante (alcance Propio).
- **RN-4B.21 JSON Schema congelado.** Al publicar, el servidor genera el JSON Schema (borrador 2020-12) de la versión a partir de los campos y lo guarda en `plantilla_hc_versiones.json_schema`. La validación usa siempre ese esquema congelado, no la definición editable.
- **RN-4B.22 Firma.** El tipo `firma` guarda `{ "firmante": "paciente"|"responsable"|"profesional", "tipo": "trazo"|"imagen", "firmadoEn": "<timestamptz>" }`; el binario del trazo o imagen vive en `firmas` del núcleo (H1) y el JSONB solo referencia. La firma en pantalla vs. papel es PA-4B.7.
- **RN-4B.23 Adjuntos.** El tipo `adjunto` guarda referencias a `adjuntos_clinicos` del núcleo. Registrar un adjunto fotográfico exige consentimiento vigente con `autoriza_fotos` (regla del núcleo). Si el paciente no autoriza, el campo queda bloqueado en la interfaz.
- **RN-4B.24 `tabla_repetible`.** Valor: lista de objetos, cada uno validado contra el subesquema de columnas declarado en el campo. Mínimo/máximo de filas configurables.
- **RN-4B.25 Visibilidad condicional.** `condicion_visible` es una expresión declarativa simple: `{ "campo": "<codigo>", "operador": "igual|distinto|presente|ausente", "valor": ... }`. Sin lógica arbitraria ejecutable.
- **RN-4B.26 Borrado lógico.** Las tablas de configuración llevan `eliminado_en/eliminado_por/motivo_eliminacion` según la decisión compartida 6, pero **nunca** se borra (ni lógicamente) una versión publicada o retirada, ni un ítem usado: esas filas son permanentes. El borrado lógico aplica solo a borradores nunca publicados y a ítems nunca usados.
- **RN-4B.27 Especialidad.** `plantillas_hc.especialidad` es texto corto (`podologia` en la primera instancia). `GET /v1/plantillas-hc/vigente?especialidad=` resuelve qué versión usa el profesional al abrir un encuentro nuevo.

## 6. Modelo de datos

Migración sugerida: `db/migrations/tenant/<timestamp>_etapa4b_plantillas.sql` como pack tenant del template, más `db/migrations/global/` para lo que se decida como catálogo de plataforma (desde ADR 0020 las tablas operativas viven en el schema tenant; la ubicación final de las tablas «base de plataforma» de este anexo se define al implementar la etapa). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica. Convenciones heredadas: FK compuestas `(tenant_id, id)` entre tablas del tenant; `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY` en todas; `GRANT` explícito a `app_user` y ninguno a `anon`/`authenticated`; columnas de borrado lógico salvo donde se indique; índices únicos parciales `WHERE eliminado_en IS NULL`. La excepción deliberada a «tenant NOT NULL» es esta: `tenant_id` **nullable solo en las tablas de plataforma** (`plantillas_hc` base, `catalogos_hc`, `catalogo_hc_items`), cuya política permite **leer base y escribir solo lo propio** (RN-4B.7).

```sql
-- ============ Plantillas ============
CREATE TABLE public.plantillas_hc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),   -- NULL = plantilla base de plataforma
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9-]{2,40}$'),
  nombre text NOT NULL,
  especialidad text NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, codigo)  -- en plataforma, tenant NULL usa índice parcial
);
CREATE UNIQUE INDEX plantillas_hc_codigo_plataforma
  ON public.plantillas_hc (codigo) WHERE tenant_id IS NULL AND eliminado_en IS NULL;

CREATE TABLE public.plantilla_hc_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),   -- copia del tenant de la plantilla (NULL en base)
  plantilla_id uuid NOT NULL,
  numero int NOT NULL,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','publicada','retirada')),
  json_schema jsonb,                               -- congelado al publicar (RN-4B.21)
  publicada_en timestamptz,
  publicada_por uuid,
  retirada_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,   -- solo borradores nunca publicados (RN-4B.26)
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (plantilla_id, numero),
  FOREIGN KEY (tenant_id, plantilla_id) REFERENCES public.plantillas_hc (tenant_id, id)
);
-- a lo sumo una vigente (publicada y no retirada) por plantilla
CREATE UNIQUE INDEX plantilla_hc_versiones_vigente
  ON public.plantilla_hc_versiones (plantilla_id) WHERE estado = 'publicada';

CREATE TABLE public.plantilla_hc_secciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),
  version_id uuid NOT NULL,
  codigo text NOT NULL CHECK (codigo ~ '^[a-z][a-z0-9_]{2,40}$'),
  titulo text NOT NULL,
  orden int NOT NULL,
  bloque_nucleo text CHECK (bloque_nucleo IN ('paciente','encuentro','motivo','antecedentes',
    'alergias_medicacion','examen','diagnostico','plan','evolucion','consentimiento',
    'adjuntos','firma','ninguno')),
  condicion_visible jsonb,                          -- RN-4B.25
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (version_id, codigo),
  FOREIGN KEY (tenant_id, version_id) REFERENCES public.plantilla_hc_versiones (tenant_id, id)
);

CREATE TABLE public.plantilla_hc_campos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),
  seccion_id uuid NOT NULL,
  codigo text NOT NULL,                             -- RN-4B.4
  etiqueta text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('texto_corto','texto_largo','numero','fecha','fecha_hora',
    'booleano','opcion_unica','opcion_multiple','escala','bilateral','zona_corporal',
    'tabla_repetible','firma','adjunto','cie10')),
  orden int NOT NULL,
  obligatorio boolean NOT NULL DEFAULT false,
  opciones jsonb,            -- opciones propias: [{codigo, etiqueta}] o {"catalogo": "<catalogo_hc.codigo>"}
  validaciones jsonb,        -- {min, max, unidad, patron, maxLargo, filasMin, filasMax, subtipo, multiple}
  lateralidad boolean NOT NULL DEFAULT false,        -- se muestra lado a lado por pie
  zona_codigo text,                                  -- zona corporal por defecto, si aplica
  nucleo_destino text CHECK (nucleo_destino IN ('hc_antecedentes','hc_alergias','hc_medicaciones',
    'hc_diagnosticos','hc_procedimientos','hc_derivaciones')),
  condicion_visible jsonb,
  fhir_path text,                                    -- sección 11
  eliminado_en timestamptz,   -- solo en borrador; la publicada es inmutable por RLS de versión
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (seccion_id, codigo),
  FOREIGN KEY (tenant_id, seccion_id) REFERENCES public.plantilla_hc_secciones (tenant_id, id)
);

CREATE TABLE public.plantilla_hc_obligatoriedad_tenant (
  tenant_id uuid NOT NULL,
  plantilla_id uuid NOT NULL,
  campo_codigo text NOT NULL,      -- código estable del campo (RN-4B.4)
  obligatorio boolean NOT NULL,    -- solo puede endurecer (RN-4B.5); la API rechaza false si base es true
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, plantilla_id, campo_codigo)
);

CREATE TABLE public.plantilla_hc_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),
  version_id uuid NOT NULL,
  nombre text NOT NULL,
  definicion jsonb NOT NULL,       -- orden de secciones, disposición, encabezado, pie, páginas especiales
  creado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  FOREIGN KEY (tenant_id, version_id) REFERENCES public.plantilla_hc_versiones (tenant_id, id)
);

-- ============ Respuestas ============
CREATE TABLE public.hc_respuestas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  encuentro_id uuid NOT NULL,
  plantilla_version_id uuid NOT NULL,
  respuestas jsonb NOT NULL DEFAULT '{}'::jsonb,   -- validado contra json_schema de la versión
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_por uuid NOT NULL,
  -- registro clínico: columnas por convención, sin borrado (append-only del núcleo)
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (encuentro_id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES public.encuentros (tenant_id, id)
);

-- ============ Catálogos compartidos ============
CREATE TABLE public.catalogos_hc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),   -- NULL = catálogo de plataforma
  codigo text NOT NULL,                            -- p. ej. 'antecedentes', 'procedimientos', 'derivaciones'
  nombre text NOT NULL,
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text
);
CREATE UNIQUE INDEX catalogos_hc_codigo_plataforma
  ON public.catalogos_hc (codigo) WHERE tenant_id IS NULL AND eliminado_en IS NULL;

CREATE TABLE public.catalogo_hc_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id),   -- NULL = ítem de plataforma
  catalogo_id uuid NOT NULL,
  codigo text NOT NULL,
  etiqueta text NOT NULL,
  orden int NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  ambito text CHECK (ambito IN ('personal','familiar','ambos')),  -- antecedentes
  eliminado_en timestamptz,   -- nunca si está usado (RN-4B.11)
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (catalogo_id, codigo)
);

CREATE TABLE public.catalogo_ajustes_tenant (
  tenant_id uuid NOT NULL,
  catalogo_codigo text NOT NULL,
  item_codigo text NOT NULL,       -- del catálogo base
  accion text NOT NULL CHECK (accion IN ('ocultar','renombrar','reordenar','desactivar')),
  etiqueta text,                   -- para renombrar
  orden int,                       -- para reordenar
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, catalogo_codigo, item_codigo, accion)
);
-- los ítems propios del tenant se agregan como filas de catalogo_hc_items con su tenant_id

-- ============ Consentimientos (plantillas) ============
CREATE TABLE public.consentimiento_plantillas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  codigo text NOT NULL,
  nombre text NOT NULL,
  procedimientos jsonb NOT NULL DEFAULT '[]'::jsonb,  -- códigos del catálogo 'procedimientos'
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (tenant_id, codigo)
);

CREATE TABLE public.consentimiento_plantilla_versiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  consentimiento_plantilla_id uuid NOT NULL,
  numero int NOT NULL,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','publicada','retirada')),
  texto_legal text NOT NULL,               -- incluye cláusula de fotografías
  opciones_procedimiento jsonb NOT NULL,   -- procedimientos marcables en esta versión
  exige_tutor_menor boolean NOT NULL DEFAULT true,
  publicada_en timestamptz,
  eliminado_en timestamptz,                -- solo borradores nunca publicados
  eliminado_por uuid,
  motivo_eliminacion text,
  UNIQUE (consentimiento_plantilla_id, numero),
  FOREIGN KEY (tenant_id, consentimiento_plantilla_id)
    REFERENCES public.consentimiento_plantillas (tenant_id, id)
);

-- RLS de ejemplo: tablas con base de plataforma (RN-4B.7)
ALTER TABLE public.plantillas_hc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plantillas_hc FORCE ROW LEVEL SECURITY;
CREATE POLICY plantillas_hc_lectura ON public.plantillas_hc
  FOR SELECT TO app_user
  USING (tenant_id IS NULL OR tenant_id = (SELECT app.current_tenant_id()));
CREATE POLICY plantillas_hc_escritura ON public.plantillas_hc
  FOR ALL TO app_user
  USING (tenant_id = (SELECT app.current_tenant_id()))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));
GRANT SELECT, INSERT, UPDATE ON public.plantillas_hc TO app_user;
REVOKE DELETE ON public.plantillas_hc FROM app_user;
-- la escritura de filas base (tenant_id NULL) la hace el rol de migraciones/seeds
-- de plataforma, nunca app_user: la política de escritura exige tenant propio.
```

El resto de tablas sigue el mismo patrón (política restrictiva de lectura por tenant o base, política de escritura solo tenant propio, `REVOKE DELETE`, ocultamiento de eliminados salvo `app.incluir_eliminados()` según el anexo de borrado lógico). La inmutabilidad de lo publicado se refuerza con un trigger: si la versión de la fila está `publicada` o `retirada`, se rechaza `UPDATE`/`DELETE` de secciones, campos, layout y de la propia versión.

Notas:

- `hc_respuestas` valida en la aplicación contra `json_schema` congelado; además un CHECK de forma (`jsonb_typeof(respuestas) = 'object'`) protege la columna.
- La correspondencia `encuentros` ↔ `hc_respuestas` es 1 a 1 por plantilla de evaluación. Las evoluciones del seguimiento son `entradas_historia` del núcleo (H1); la plantilla de evolución define qué campos lleva cada evolución y también se guarda como respuestas JSONB por entrada (diseño detallado en H1; aquí solo se define el tipo de plantilla `evolucion`).

## 7. Definición de campos y tipos de la interfaz común

Forma JSON del **valor** de cada tipo dentro de `hc_respuestas.respuestas` (la clave es el `codigo` del campo):

| Tipo              | Forma JSON del valor                                                           | Validaciones                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `texto_corto`     | `"texto"`                                                                      | `maxLargo` (por defecto 200)                                                                                                                                      |
| `texto_largo`     | `"texto multilínea"`                                                           | `maxLargo` (por defecto 4000)                                                                                                                                     |
| `numero`          | `42.5`                                                                         | `min`, `max`, `unidad` (solo etiqueta)                                                                                                                            |
| `fecha`           | `"2026-12-09"`                                                                 | formato ISO date                                                                                                                                                  |
| `fecha_hora`      | `"2026-12-09T14:30:00-03:00"`                                                  | ISO 8601 con zona                                                                                                                                                 |
| `booleano`        | `true`                                                                         | —                                                                                                                                                                 |
| `opcion_unica`    | `"egipcio"`                                                                    | valor ∈ opciones o catálogo resuelto                                                                                                                              |
| `opcion_multiple` | `["diabetes","hta"]`                                                           | cada valor ∈ opciones; sin duplicados                                                                                                                             |
| `escala`          | `7`                                                                            | entero entre `min` y `max` (dolor: 0–10)                                                                                                                          |
| `bilateral`       | `{ "izquierdo": <subvalor>, "derecho": <subvalor>, "noAplica": true? }`        | subvalor validado según `validaciones.subtipo` (`texto_corto`, `opcion_unica`, `opcion_multiple` o `escala`); `noAplica` opcional solo si la definición lo admite |
| `zona_corporal`   | `{ "zona": "PIE-UNA-1", "lateralidad": "izquierda" }` o lista si `multiple`    | `zona` existe en `catalogo_zonas` (anexo A); `lateralidad` ∈ `izquierda`, `derecha`                                                                               |
| `tabla_repetible` | `[{ "lesion": "…", "pie": "izquierdo", "zona": {…}, "caracteristicas": "…" }]` | cada fila contra el subesquema de `validaciones.columnas`; `filasMin`/`filasMax`                                                                                  |
| `cie10`           | `{ "codigo": "B35.1", "versionCatalogo": "OMS 2019" }`                         | existe en `catalogo_codigos` con `asignable = true` (RN-4B.15)                                                                                                    |
| `firma`           | `{ "firmaId": "<uuid>" }`                                                      | referencia a `firmas` del núcleo; la forma completa está en RN-4B.22                                                                                              |
| `adjunto`         | `[{ "adjuntoId": "<uuid>" }]`                                                  | referencia a `adjuntos_clinicos`; exige consentimiento con fotos si es imagen clínica (RN-4B.23)                                                                  |

Ejemplo ficticio de fragmento de `respuestas`:

```json
{
  "tipo_pie_longitud": { "izquierdo": "egipcio", "derecho": "griego" },
  "arco_plantar": { "izquierdo": "normal", "derecho": "plano" },
  "pulso_pedio": { "izquierdo": "presente", "derecho": "disminuido" },
  "dolor_intensidad": { "izquierdo": 3, "derecho": 0, "noAplica": false },
  "evaluacion_ungueal": [
    { "zona": "PIE-UNA-1", "lateralidad": "derecha", "alteraciones": ["engrosamiento"] }
  ],
  "impresion_podologica_cie10": { "codigo": "B35.1", "versionCatalogo": "OMS 2019 (ClaML en)" }
}
```

## 8. JSON Schema por versión y validación de `hc_respuestas`

Al publicar, el servidor genera y congela `json_schema` (RN-4B.21):

1. Por cada campo, una propiedad con `type`/`format`/`enum`/`items` según la tabla de la sección 7.
2. `required` = campos con obligatoriedad efectiva (base OR tenant) de esa versión, calculado al publicar.
3. `additionalProperties: false` en cada nivel: un código desconocido invalida el documento.
4. Las condiciones de visibilidad **no** se expresan en el esquema: se evalúan en el servidor al cerrar (un campo obligatorio cuya condición no se cumple no se exige; RN-4B.6).
5. Los catálogos se resuelven al congelar: el `enum` queda fijo en la versión (RN-4B.12), de modo que los ajustes posteriores del tenant no invalidan historias viejas ni cambian lo que una versión publicada acepta.

Validación en runtime:

- `PUT /v1/encuentros/{id}/respuestas` con el encuentro en `borrador`: valida solo las claves presentes (guardado parcial), sus tipos y enumeraciones. Los errores devuelven punteros JSON.
- `POST /v1/encuentros/{id}/cerrar` (endpoint del núcleo): valida el documento completo contra el esquema **con `required`**. Si falla, `422 RESPUESTAS_INCOMPLETAS` con `errores: [{ "puntero": "/pulso_pedio/derecho", "mensaje": "falta campo obligatorio" }]`.
- Los campos con `nucleo_destino` se materializan en las tablas del núcleo en la misma transacción del cierre (RN-4B.16). Si el materializado falla, el cierre hace rollback completo.

## 9. Catálogos compartidos y ajustes por tenant

Catálogos iniciales de plataforma (semilla; las etiquetas clínicas definitivas se validan con la profesional, PA-4B.9):

| Catálogo                 | Contenido (extracto)                                                                                                                                                                                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `antecedentes`           | diabetes, hta, cardiopatias, alteraciones_circulatorias, enfermedad_renal, enfermedad_tiroidea, cancer, enfermedades_dermatologicas, hallux_valgus, ulceras_amputaciones, enfermedad_respiratoria, hepatitis, vih, tuberculosis, anticoagulante, quimioterapia, alergias, cirugias_previas, protesis, otros, niega — con `ambito` |
| `tipos_pie_longitud`     | egipcio, romano, griego                                                                                                                                                                                                                                                                                                           |
| `arco_plantar`           | normal, plano, cavo                                                                                                                                                                                                                                                                                                               |
| `retropie`               | neutro, valgo, varo                                                                                                                                                                                                                                                                                                               |
| `pulso`                  | presente, disminuido, ausente                                                                                                                                                                                                                                                                                                     |
| `llenado_capilar`        | normal, retardado                                                                                                                                                                                                                                                                                                                 |
| `edema`                  | ausente, leve, moderado, severo                                                                                                                                                                                                                                                                                                   |
| `sensibilidad`           | conservada, disminuida, ausente                                                                                                                                                                                                                                                                                                   |
| `monofilamento`          | conservado, alterado, no_realizado                                                                                                                                                                                                                                                                                                |
| `alteraciones_ungueales` | engrosamiento, cambio_color, fragilidad, deformacion, onicocriptosis, desprendimiento, hematoma, sospecha_onicomicosis                                                                                                                                                                                                            |
| `procedimientos`         | antisepsia_inicial, onicotomia, limpieza_surcos, fresado_ungueal, deslaminacion_hiperqueratosis, enucleacion_heloma, tratamiento_conservador_onicocriptosis, ortonixia, curacion, descarga_proteccion, ortesis, hidratacion, antisepsia_final, educacion_recomendaciones, derivacion, fotografia_clinica_autorizada, otro         |
| `derivaciones`           | no_requiere, dermatologia, diabetologia, cirugia_vascular, traumatologia, clinica_medica, otra                                                                                                                                                                                                                                    |

Resolución del catálogo para un tenant: ítems base de plataforma + ítems propios del tenant, aplicando ajustes en orden (`ocultar`/`desactivar` → `renombrar` → `reordenar`). `GET /v1/catalogos-hc/{catalogo}` devuelve el resultado ya resuelto. Los códigos base nunca cambian; el renombrado es solo de etiqueta visible y no retroactivo (RN-4B.12).

## 10. Endpoints de la API

Convenciones de la interfaz común. Cambios al contrato pendientes en `docs/openapi/v1.yaml` (esta entrega no lo modifica). Todos requieren membresía salvo que se indique; errores en `application/problem+json` según RT-0.3.

| Método   | Ruta                                                                                  | Permiso                               | Descripción                                         |
| -------- | ------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------- |
| GET      | `/v1/plantillas-hc`                                                                   | `plantilla_hc.leer`                   | Lista plantillas del tenant + bases de plataforma   |
| POST     | `/v1/plantillas-hc`                                                                   | `plantilla_hc.administrar`            | Crea plantilla (vacía o copia de `origenVersionId`) |
| POST     | `/v1/plantillas-hc/{plantillaId}/versiones`                                           | `plantilla_hc.administrar`            | Nueva versión borrador o copia (`copiarDe`)         |
| GET      | `/v1/plantillas-hc/versiones/{versionId}/definicion`                                  | `plantilla_hc.leer` o profesional     | Definición fusionada para el renderizador           |
| PUT      | `/v1/plantillas-hc/versiones/{versionId}`                                             | `plantilla_hc.administrar`            | Reemplaza secciones/campos/layout del borrador      |
| POST     | `/v1/plantillas-hc/versiones/{versionId}/publicar`                                    | `plantilla_hc.publicar`               | Publica, congela esquema y retira la anterior       |
| POST     | `/v1/plantillas-hc/versiones/{versionId}/retirar`                                     | `plantilla_hc.publicar`               | Retira sin reemplazo                                |
| GET      | `/v1/plantillas-hc/vigente?especialidad=`                                             | profesional                           | Versión vigente del tenant por especialidad         |
| PUT      | `/v1/plantillas-hc/{plantillaId}/obligatoriedad`                                      | `plantilla_hc.administrar`            | Política de obligatoriedad del tenant               |
| GET      | `/v1/catalogos-hc/{catalogo}`                                                         | profesional o `plantilla_hc.leer`     | Catálogo resuelto del tenant                        |
| PUT      | `/v1/catalogos-hc/{catalogo}/ajustes`                                                 | `catalogo_hc.ajustar`                 | Ocultar/renombrar/reordenar/desactivar/agregar      |
| PUT      | `/v1/encuentros/{encuentroId}/respuestas`                                             | `historia.escribir` (Propio)          | Guardado parcial en borrador                        |
| GET      | `/v1/encuentros/{encuentroId}/exportacion?formato=pdf\|html`                          | `historia.exportar` (Propio)          | Exporta con el layout de la versión de registro     |
| GET/POST | `/v1/consentimiento-plantillas`                                                       | `plantilla_hc.leer`/`administrar`     | Lista/crea plantillas de consentimiento             |
| POST     | `/v1/consentimiento-plantillas/{id}/versiones` y `.../versiones/{versionId}/publicar` | `plantilla_hc.administrar`/`publicar` | Versionado de consentimientos                       |

DTOs de ejemplo (ficticios):

```jsonc
// POST /v1/plantillas-hc — request
{ "codigo": "podologia-jujuy", "nombre": "Historia clínica podológica", "especialidad": "podologia", "origenVersionId": "11111111-1111-4111-8111-111111111111" }

// PUT respuestas — response 200
{ "encuentroId": "22222222-2222-4222-8222-222222222222", "plantillaVersionId": "33333333-3333-4333-8333-333333333333", "guardadoEn": "2026-12-09T14:30:00-03:00" }

// 400 problem+json (PUT respuestas con valores inválidos)
{
  "type": "https://api.ejemplo.invalid/problemas/respuestas-invalidas",
  "title": "Las respuestas no cumplen el esquema de la versión",
  "status": 400,
  "codigo": "RESPUESTAS_INVALIDAS",
  "errores": [
    { "puntero": "/dolor_intensidad/izquierdo", "mensaje": "debe estar entre 0 y 10" }
  ]
}
```

Errores propios (`codigo`):

| Código                        | Status | Cuándo                                                                                        |
| ----------------------------- | ------ | --------------------------------------------------------------------------------------------- |
| `VERSION_PUBLICADA_INMUTABLE` | 409    | PUT/DELETE sobre versión publicada o retirada                                                 |
| `ESTADO_INVALIDO`             | 409    | publicar lo ya publicado, editar lo retirado                                                  |
| `RESPUESTAS_INVALIDAS`        | 400    | `PUT …/respuestas`: un valor no cumple el esquema (tipo, rango, opción), con punteros JSON    |
| `RESPUESTAS_INCOMPLETAS`      | 422    | `POST …/cerrar`: faltan obligatorios, con punteros JSON; el encuentro sigue en borrador       |
| `ITEM_EN_USO`                 | 409    | ocultar/eliminar ítem referenciado en historias                                               |
| `OBLIGATORIEDAD_NO_RELAJABLE` | 422    | relajar un obligatorio de la plantilla                                                        |
| `PLANTILLA_NO_VIGENTE`        | 409    | abrir encuentro nuevo con versión retirada                                                    |
| `CATALOGO_DESCONOCIDO`        | 404    | catálogo inexistente                                                                          |
| `DEFINICION_INVALIDA`         | 422    | al publicar: sección sin campos, condición con campo inexistente, `zona_codigo` no catalogado |

La exportación no incluye montos ni datos administrativos: es un documento clínico.

## 11. Notas de interoperabilidad FHIR

Sin implementar exportación FHIR en la etapa 4: se deja el mapeo documentado y el gancho en los datos.

- Analogía principal: la plantilla versionada ≈ **`Questionnaire`** (con `version`), y `hc_respuestas` ≈ **`QuestionnaireResponse`** (`questionnaire` referencia la versión exacta, `encounter` el encuentro). Los campos de plantilla son `item` con `linkId` = `codigo` estable.
- Cada campo admite `fhir_path` opcional (columna ya prevista) que indica el destino en el recurso del núcleo: p. ej. `Observation.component[laterality]`, `Condition.code` para `cie10`, `Consent.provision` para la cláusula de fotos.
- El mapeo de recursos del núcleo (`Patient`, `Encounter`, `Condition`, `Observation`, `AllergyIntolerance`, `MedicationStatement`, `Procedure`, `Consent`, `DocumentReference`, `Practitioner`) está en la spec del núcleo (H1) y en la sección c.10 del análisis; no se duplica aquí.
- Campos sin `fhir_path` (la mayoría de los configurables) se exportarían como `Observation` genérica o dentro del `QuestionnaireResponse`. La decisión de implementar FHIR real es PA-4B.11.

## 12. Permisos y auditoría

Permisos nuevos (se suman a la matriz del anexo de usuarios y permisos; formato `recurso.accion`):

| Permiso                    | profesional             | administrador_institucion | administrador_plataforma | resto |
| -------------------------- | ----------------------- | ------------------------- | ------------------------ | ----- |
| `plantilla_hc.leer`        | Sí (definición vigente) | Sí                        | Sí                       | No    |
| `plantilla_hc.administrar` | No                      | Sí (su tenant)            | No                       | No    |
| `plantilla_hc.publicar`    | No                      | Sí (su tenant)            | No                       | No    |
| `plantilla_hc.base`        | No                      | No                        | Sí                       | No    |
| `catalogo_hc.ajustar`      | No                      | Sí (su tenant)            | No                       | No    |

`administrador_institucion` **no** recibe `historia.leer`, `historia.escribir` ni `historia.exportar` (RN-4B.20). `historia.exportar` es del profesional, alcance Propio. La clave de acceso de los endpoints clínicos la define el núcleo (H1). Roles finales sin `comision`.

Acciones de auditoría (detalle sin datos clínicos, conforme al [anexo de auditoría](etapa-0-anexo-auditoria.md)):

| Acción                              | Cuándo                        | Detalle permitido                                      |
| ----------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `plantilla_hc.crear`                | alta/copia de plantilla       | ids, código, especialidad                              |
| `plantilla_hc.editar`               | PUT de versión en borrador    | ids, nombres de secciones tocadas                      |
| `plantilla_hc.publicar`             | publicación                   | plantilla, número de versión, hash del esquema         |
| `plantilla_hc.retirar`              | retiro                        | ids                                                    |
| `catalogo_hc.ajustar`               | ajuste de catálogo            | catálogo, ítem, acción (sin etiquetas clínicas largas) |
| `plantilla_hc.obligatoriedad`       | cambio de política            | campo código, valor                                    |
| `consentimiento_plantilla.publicar` | publicación de consentimiento | plantilla, número                                      |
| `encuentro.respuestas_guardar`      | guardado parcial              | encuentro, versión, **sin** valores de respuestas      |
| `encuentro.exportar`                | exportación                   | encuentro, formato, versión                            |

Las lecturas de definición y catálogos no se auditan una por una (no son datos sensibles); la exportación sí.

## 13. Instancia Jujuy: plantilla `podologia-jujuy` v1 como datos

Definición de la primera instancia configurada, derivada de la [transcripción fiel de la plantilla](../referencias/historia-clinica-podologica.md) (autora: María C. Pardo). **No inventa decisiones clínicas**: lo que la plantilla no indica (obligatoriedad, página 6, correspondencia exacta de zonas) queda en preguntas abiertas y los valores provisionales se marcan.

### 13.1 Secciones en el orden de la plantilla

| Orden | Sección (`codigo`)                 | Título                                           | Página | Bloque del núcleo      |
| ----- | ---------------------------------- | ------------------------------------------------ | ------ | ---------------------- |
| 1     | `datos_filiatorios`                | Datos filiatorios                                | 1      | `paciente`             |
| 2     | `contacto_emergencia`              | Emergencia                                       | 1      | `paciente`             |
| 3     | `motivo_consulta`                  | Motivo de consulta                               | 1      | `motivo`               |
| 4     | `antecedentes_heredofamiliares`    | Antecedentes heredofamiliares                    | 1      | `antecedentes`         |
| 5     | `antecedentes_personales`          | Antecedentes personales patológicos              | 1      | `antecedentes`         |
| 6     | `medicacion_alergias`              | Medicación habitual, alergias y heridas          | 1      | `alergias_medicacion`  |
| 7     | `caracteristicas_pies`             | Características generales de los pies            | 1      | `examen`               |
| 8     | `registro_lesiones`                | Registro escrito de lesiones y alteraciones      | 2      | `examen`               |
| 9     | `exploracion_vascular_neurologica` | Exploración cutánea vascular y neurológica       | 2      | `examen`               |
| 10    | `evaluacion_ungueal`               | Evaluación ungueal                               | 2      | `examen`               |
| 11    | `localizacion_lesiones`            | Localización detallada de lesiones               | 2      | `examen`               |
| 12    | `procedimientos_realizados`        | Tratamiento inicial — procedimientos             | 3      | `plan`                 |
| 13    | `descripcion_y_conducta`           | Descripción, impresión podológica e indicaciones | 3      | `plan` / `diagnostico` |
| 14    | `derivacion`                       | Derivación                                       | 3      | `plan`                 |
| 15    | `constancia_atencion`              | Constancia de atención                           | 3      | `firma`                |
| 16    | `seguimiento`                      | Seguimiento (evoluciones)                        | 4–5    | `evolucion`            |
| 17    | `pagina_seis`                      | (sin uso declarado)                              | 6      | `ninguno` — PA-4B.6    |
| 18    | `consentimiento`                   | Consentimiento informado                         | 7      | `consentimiento`       |

La sección `seguimiento` es una **plantilla de evolución**: cada entrada de evolución del núcleo se registra con estos campos, no dentro del JSONB de la evaluación inicial. El consentimiento se administra además como `consentimiento_plantillas` (sección 13.4); la sección 18 solo indica su lugar en la impresión.

### 13.2 Campos por sección (extracto completo de las secciones 1–14)

`nucleo_destino` vacío = solo JSONB. Obligatoriedad provisional marcada con `?` = pendiente de PA-4B.1.

| Sección                          | `codigo`                           | Tipo                             | Opciones / catálogo                                                                                                                                            | Lateralidad / zona | `nucleo_destino`                   |
| -------------------------------- | ---------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------- |
| datos_filiatorios                | `fecha`                            | fecha                            | —                                                                                                                                                              | —                  | — (la guarda `encuentros`)         |
| datos_filiatorios                | `numero_historia`                  | texto_corto                      | generado                                                                                                                                                       | —                  | — (lo genera el núcleo)            |
| datos_filiatorios                | `apellido_nombre`                  | texto_corto                      | —                                                                                                                                                              | —                  | — (paciente)                       |
| datos_filiatorios                | `dni`                              | texto_corto                      | —                                                                                                                                                              | —                  | — (paciente)                       |
| datos_filiatorios                | `fecha_nacimiento`                 | fecha                            | —                                                                                                                                                              | —                  | — (paciente)                       |
| datos_filiatorios                | `domicilio`                        | texto_corto                      | —                                                                                                                                                              | —                  | — (paciente)                       |
| datos_filiatorios                | `telefono`                         | texto_corto                      | —                                                                                                                                                              | —                  | — (paciente)                       |
| datos_filiatorios                | `peso_kg`                          | numero                           | unidad kg, 1–300                                                                                                                                               | —                  | —                                  |
| datos_filiatorios                | `estatura_cm`                      | numero                           | unidad cm, 30–250                                                                                                                                              | —                  | —                                  |
| datos_filiatorios                | `ocupacion`                        | texto_corto                      | —                                                                                                                                                              | —                  | — (paciente)                       |
| contacto_emergencia              | `emergencia_nombre`                | texto_corto                      | —                                                                                                                                                              | —                  | — (pacientes_contactos_emergencia) |
| contacto_emergencia              | `emergencia_telefono`              | texto_corto                      | —                                                                                                                                                              | —                  | ídem                               |
| contacto_emergencia              | `emergencia_vinculo`               | texto_corto                      | —                                                                                                                                                              | —                  | ídem                               |
| motivo_consulta                  | `motivo`                           | texto_largo                      | —                                                                                                                                                              | —                  | — (encuentros.motivo)              |
| motivo_consulta                  | `tiempo_evolucion`                 | texto_corto                      | —                                                                                                                                                              | —                  | — (encuentros)                     |
| motivo_consulta                  | `sintomas_principales`             | texto_largo                      | —                                                                                                                                                              | —                  | —                                  |
| antecedentes_heredofamiliares    | `ant_heredofamiliares`             | opcion_multiple                  | catálogo `antecedentes` (ámbito familiar/ambos)                                                                                                                | —                  | `hc_antecedentes`                  |
| antecedentes_heredofamiliares    | `ant_familiar_observaciones`       | texto_largo                      | familiar y observaciones                                                                                                                                       | —                  | `hc_antecedentes`                  |
| antecedentes_personales          | `ant_personales`                   | opcion_multiple                  | catálogo `antecedentes` (ámbito personal/ambos)                                                                                                                | —                  | `hc_antecedentes`                  |
| medicacion_alergias              | `medicacion_habitual`              | texto_largo                      | —                                                                                                                                                              | —                  | `hc_medicaciones`                  |
| medicacion_alergias              | `alergias_conocidas`               | texto_largo                      | estructurado en el núcleo                                                                                                                                      | —                  | `hc_alergias`                      |
| medicacion_alergias              | `ant_heridas_ulceras_amputaciones` | texto_largo                      | —                                                                                                                                                              | —                  | `hc_antecedentes`                  |
| caracteristicas_pies             | `tipo_pie_longitud`                | bilateral (subtipo opcion_unica) | catálogo `tipos_pie_longitud`                                                                                                                                  | bilateral por pie  | —                                  |
| caracteristicas_pies             | `arco_plantar`                     | bilateral (opcion_unica)         | catálogo `arco_plantar`                                                                                                                                        | bilateral          | —                                  |
| caracteristicas_pies             | `retropie`                         | bilateral (opcion_unica)         | catálogo `retropie`                                                                                                                                            | bilateral          | —                                  |
| caracteristicas_pies             | `alteraciones_digitales`           | bilateral (texto_corto)          | —                                                                                                                                                              | bilateral          | —                                  |
| registro_lesiones                | `cara_plantar`                     | bilateral (texto_largo)          | zonas plantares (13.5)                                                                                                                                         | bilateral          | —                                  |
| registro_lesiones                | `cara_dorsal`                      | bilateral (texto_largo)          | zonas dorsales                                                                                                                                                 | bilateral          | —                                  |
| registro_lesiones                | `talon_y_bordes`                   | bilateral (texto_largo)          | retropié y bordes                                                                                                                                              | bilateral          | —                                  |
| registro_lesiones                | `dedos_espacios`                   | bilateral (texto_largo)          | dedos y espacios                                                                                                                                               | bilateral          | —                                  |
| registro_lesiones                | `unas`                             | bilateral (texto_largo)          | `PIE-UNA-1…5`                                                                                                                                                  | bilateral          | —                                  |
| registro_lesiones                | `otras_observaciones`              | texto_largo                      | —                                                                                                                                                              | —                  | —                                  |
| exploracion_vascular_neurologica | `coloracion`                       | bilateral (texto_corto)          | catálogo futuro                                                                                                                                                | bilateral          | —                                  |
| exploracion_vascular_neurologica | `temperatura`                      | bilateral (texto_corto)          | catálogo futuro                                                                                                                                                | bilateral          | —                                  |
| exploracion_vascular_neurologica | `pulso_pedio`                      | bilateral (opcion_unica)         | catálogo `pulso`                                                                                                                                               | bilateral          | —                                  |
| exploracion_vascular_neurologica | `pulso_tibial_posterior`           | bilateral (opcion_unica)         | catálogo `pulso`                                                                                                                                               | bilateral          | —                                  |
| exploracion_vascular_neurologica | `llenado_capilar`                  | bilateral (opcion_unica)         | catálogo `llenado_capilar`                                                                                                                                     | bilateral          | —                                  |
| exploracion_vascular_neurologica | `edema`                            | bilateral (opcion_unica)         | catálogo `edema`                                                                                                                                               | bilateral          | —                                  |
| exploracion_vascular_neurologica | `sensibilidad_superficial`         | bilateral (opcion_unica)         | catálogo `sensibilidad`                                                                                                                                        | bilateral          | —                                  |
| exploracion_vascular_neurologica | `monofilamento`                    | bilateral (opcion_unica)         | catálogo `monofilamento`                                                                                                                                       | bilateral          | —                                  |
| exploracion_vascular_neurologica | `dolor_localizacion`               | bilateral (texto_corto)          | —                                                                                                                                                              | bilateral          | —                                  |
| exploracion_vascular_neurologica | `dolor_intensidad`                 | bilateral (escala 0–10)          | —                                                                                                                                                              | bilateral          | —                                  |
| exploracion_vascular_neurologica | `piel`                             | bilateral (texto_corto)          | catálogo futuro                                                                                                                                                | bilateral          | —                                  |
| evaluacion_ungueal               | `evaluacion_ungueal`               | tabla_repetible                  | columnas: zona (`zona_corporal` restringida a `PIE-UNA-1…5`), alteraciones (opcion_multiple catálogo `alteraciones_ungueales`), observacion (texto_corto)      | zona + lateralidad | —                                  |
| localizacion_lesiones            | `lesiones`                         | tabla_repetible                  | columnas: lesion (texto_corto), pie (opcion_unica izquierdo/derecho), zona (`zona_corporal`), localizacion_exacta (texto_corto), caracteristicas (texto_largo) | zona               | —                                  |
| procedimientos_realizados        | `procedimientos`                   | opcion_multiple con lateralidad  | catálogo `procedimientos`; cada ítem marcable por pie (valor `{ item, izquierdo, derecho }` por ítem — forma exacta PA-4B.10)                                  | bilateral          | `hc_procedimientos`                |
| procedimientos_realizados        | `proximo_control`                  | fecha                            | —                                                                                                                                                              | —                  | —                                  |
| descripcion_y_conducta           | `descripcion_procedimiento`        | texto_largo                      | —                                                                                                                                                              | —                  | —                                  |
| descripcion_y_conducta           | `impresion_podologica`             | texto_largo                      | —                                                                                                                                                              | —                  | —                                  |
| descripcion_y_conducta           | `impresion_podologica_cie10`       | cie10                            | catálogo CIE-10 anexo A                                                                                                                                        | —                  | `hc_diagnosticos`                  |
| descripcion_y_conducta           | `indicaciones_domiciliarias`       | texto_largo                      | —                                                                                                                                                              | —                  | —                                  |
| derivacion                       | `derivacion`                       | opcion_multiple                  | catálogo `derivaciones`                                                                                                                                        | —                  | `hc_derivaciones`                  |
| derivacion                       | `derivacion_motivo`                | texto_largo                      | —                                                                                                                                                              | —                  | `hc_derivaciones`                  |
| constancia_atencion              | `firma_paciente`                   | firma                            | firmante paciente                                                                                                                                              | —                  | —                                  |
| constancia_atencion              | `firma_profesional`                | firma                            | firmante profesional                                                                                                                                           | —                  | —                                  |

Los campos marcados «(paciente)» / «(encuentros)» no duplican el núcleo: en la definición sirven para **ubicarlos en la impresión y en el formulario**, pero su valor vive en las tablas del núcleo (H1). El renderizador los trata como campos enlazados, no editables dos veces.

### 13.3 Extracto JSON de ejemplo: sección `caracteristicas_pies`

```json
{
  "codigo": "caracteristicas_pies",
  "titulo": "Características generales de los pies",
  "orden": 7,
  "bloqueNucleo": "examen",
  "campos": [
    {
      "codigo": "tipo_pie_longitud",
      "etiqueta": "Tipo según longitud digital",
      "tipo": "bilateral",
      "orden": 1,
      "obligatorio": false,
      "validaciones": { "subtipo": "opcion_unica" },
      "opciones": { "catalogo": "tipos_pie_longitud" },
      "lateralidad": true,
      "fhirPath": "Observation.component"
    },
    {
      "codigo": "arco_plantar",
      "etiqueta": "Arco plantar",
      "tipo": "bilateral",
      "orden": 2,
      "obligatorio": false,
      "validaciones": { "subtipo": "opcion_unica" },
      "opciones": { "catalogo": "arco_plantar" },
      "lateralidad": true
    },
    {
      "codigo": "retropie",
      "etiqueta": "Retropié",
      "tipo": "bilateral",
      "orden": 3,
      "obligatorio": false,
      "validaciones": { "subtipo": "opcion_unica" },
      "opciones": { "catalogo": "retropie" },
      "lateralidad": true
    },
    {
      "codigo": "alteraciones_digitales",
      "etiqueta": "Alteraciones digitales",
      "tipo": "bilateral",
      "orden": 4,
      "obligatorio": false,
      "validaciones": { "subtipo": "texto_corto", "maxLargo": 200 },
      "lateralidad": true
    }
  ]
}
```

### 13.4 Consentimiento informado de Jujuy como datos

`consentimiento_plantillas` con `codigo: "consentimiento-podologia-general"`, `procedimientos` = los 9 ítems de la página 7 (onicotomía, fresado ungueal, tratamiento conservador de onicocriptosis, ortonixia, eliminación de hiperqueratosis o callosidades, enucleación de heloma, curación, órtesis o descarga, otro). La versión 1 contiene:

- `texto_legal`: los tres párrafos de «Información recibida» transcritos de la plantilla (sección de referencia), con la cláusula de fotografías: «Autorizo / No autorizo la toma de fotografías de los pies para incorporarlas a la historia clínica y realizar el seguimiento. Esta autorización no incluye su publicación o difusión.»
- `opciones_procedimiento`: los 9 códigos del catálogo `procedimientos` + `otro` con texto libre.
- `exige_tutor_menor: true` (tutor o responsable legal, DNI y vínculo — datos del núcleo `pacientes_responsables`).
- Profesional y matrícula **no** impresos fijos: salen del perfil del profesional que atiende (problema 9 del análisis). En la impresión de referencia figura la firma de la autora porque es su plantilla en papel.

### 13.5 Mapeo de zonas de la plantilla a `catalogo_zonas` (propuesta a confirmar — PA-4B.8)

| Zona de la plantilla (página 2) | Códigos propuestos de `catalogo_zonas` (anexo A)                   | Notas                                      |
| ------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ |
| Cara plantar                    | `PIE-ARCO`, `PIE-TALON`, `PIE-CABEZA-MT-1…5`                       | superficie plantar completa                |
| Cara dorsal                     | `PIE-ANTEPIE-DORSAL`, `PIE-MEDIOPIE-DORSAL`, `PIE-RETROPIE-DORSAL` | incluye «Retropié y tobillo» del anexo A   |
| Talón y bordes                  | `PIE-TALON`, `PIE-BORDE-MEDIAL`, `PIE-BORDE-LATERAL`               | el talón comparte cara plantar y posterior |
| Dedos y espacios interdigitales | `PIE-DEDO-1…5`, `PIE-ESPACIO-1…4`                                  | —                                          |
| Uñas                            | `PIE-UNA-1…5`                                                      | evaluación ungueal usa estos códigos       |
| Otras observaciones             | sin zona (texto libre)                                             | —                                          |

**Propuesta a confirmar con la profesional**; no es una decisión clínica tomada.

### 13.6 Layout de impresión de Jujuy (extracto de `plantilla_hc_layouts.definicion`)

```json
{
  "paginas": [
    {
      "numero": 1,
      "secciones": [
        "datos_filiatorios",
        "contacto_emergencia",
        "motivo_consulta",
        "antecedentes_heredofamiliares",
        "antecedentes_personales",
        "medicacion_alergias",
        "caracteristicas_pies"
      ],
      "titulo": "Historia clínica podológica · Evaluación inicial"
    },
    {
      "numero": 2,
      "secciones": [
        "registro_lesiones",
        "exploracion_vascular_neurologica",
        "evaluacion_ungueal",
        "localizacion_lesiones"
      ],
      "titulo": "Exploración podológica"
    },
    {
      "numero": 3,
      "secciones": [
        "procedimientos_realizados",
        "descripcion_y_conducta",
        "derivacion",
        "constancia_atencion"
      ],
      "titulo": "Tratamiento inicial"
    },
    {
      "numero": 4,
      "secciones": ["seguimiento"],
      "disposicion": "bloques_evolucion",
      "titulo": "Seguimiento"
    },
    {
      "numero": 5,
      "secciones": ["seguimiento"],
      "disposicion": "bloques_evolucion",
      "titulo": "Seguimiento (continuación)"
    },
    { "numero": 6, "secciones": [], "titulo": null, "nota": "PA-4B.6 — uso pendiente de definir" },
    { "numero": 7, "secciones": ["consentimiento"], "titulo": "Consentimiento informado" }
  ],
  "pieDePagina": "Historia clínica podológica • María C. Pardo • Página {n}",
  "disposicionBilateral": "dos_columnas_pie",
  "encabezadoInstitucional": { "usarLogoTenant": true }
}
```

El pie de página reproduce el de la plantilla original con el crédito de su autora. En la exportación digital, la numeración y cantidad de páginas de seguimiento son dinámicas (los bloques de evolución no están limitados a 14: esa era una restricción del papel).

## 14. Tabla de trazabilidad completa

Cada campo de la plantilla → bloque del núcleo / código de campo. «sin equivalente» = no existe en la plantilla digital porque el núcleo lo cubre o queda en PA.

| Página | Sección plantilla             | Campo plantilla                                                                                          | Destino             | Código de campo / bloque                                                 |
| ------ | ----------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------ |
| 1      | Evaluación inicial            | Fecha                                                                                                    | núcleo              | `encuentros.creado_en` / campo enlazado `fecha`                          |
| 1      | Evaluación inicial            | N.º de historia                                                                                          | núcleo              | `historias_clinicas.id` (número visible a definir en H1)                 |
| 1      | Evaluación inicial            | Apellido y nombre                                                                                        | núcleo              | `pacientes`                                                              |
| 1      | Evaluación inicial            | DNI                                                                                                      | núcleo              | `pacientes`                                                              |
| 1      | Evaluación inicial            | Fecha de nacimiento / Edad                                                                               | núcleo              | `pacientes.fecha_nacimiento` (edad calculada)                            |
| 1      | Evaluación inicial            | Domicilio, Teléfono                                                                                      | núcleo              | `pacientes`                                                              |
| 1      | Evaluación inicial            | Peso                                                                                                     | plantilla           | `peso_kg`                                                                |
| 1      | Evaluación inicial            | Estatura                                                                                                 | plantilla           | `estatura_cm`                                                            |
| 1      | Evaluación inicial            | Ocupación                                                                                                | núcleo              | `pacientes.ocupacion`                                                    |
| 1      | Emergencia                    | Nombre, teléfono, vínculo                                                                                | núcleo              | `pacientes_contactos_emergencia` (`emergencia_*`)                        |
| 1      | Motivo de consulta            | Motivo                                                                                                   | núcleo              | `encuentros.motivo`                                                      |
| 1      | Motivo de consulta            | Tiempo de evolución                                                                                      | núcleo              | `encuentros.tiempo_evolucion`                                            |
| 1      | Motivo de consulta            | Síntomas principales                                                                                     | plantilla           | `sintomas_principales`                                                   |
| 1      | Antecedentes heredofamiliares | 12 casillas                                                                                              | núcleo + plantilla  | `ant_heredofamiliares` → `hc_antecedentes` (ambito familiar)             |
| 1      | Antecedentes heredofamiliares | Familiar y observaciones                                                                                 | núcleo + plantilla  | `ant_familiar_observaciones` → `hc_antecedentes`                         |
| 1      | Antecedentes personales       | 18 casillas                                                                                              | núcleo + plantilla  | `ant_personales` → `hc_antecedentes` (ambito personal)                   |
| 1      | —                             | Medicación habitual                                                                                      | núcleo + plantilla  | `medicacion_habitual` → `hc_medicaciones`                                |
| 1      | —                             | Alergias conocidas                                                                                       | núcleo + plantilla  | `alergias_conocidas` → `hc_alergias`                                     |
| 1      | —                             | Heridas, úlceras o amputaciones                                                                          | plantilla           | `ant_heridas_ulceras_amputaciones`                                       |
| 1      | Características de los pies   | Tipo según longitud digital                                                                              | plantilla           | `tipo_pie_longitud`                                                      |
| 1      | Características de los pies   | Arco plantar                                                                                             | plantilla           | `arco_plantar`                                                           |
| 1      | Características de los pies   | Retropié                                                                                                 | plantilla           | `retropie`                                                               |
| 1      | Características de los pies   | Alteraciones digitales                                                                                   | plantilla           | `alteraciones_digitales`                                                 |
| 2      | Registro de lesiones          | Cara plantar                                                                                             | plantilla           | `cara_plantar` (+ zonas 13.5)                                            |
| 2      | Registro de lesiones          | Cara dorsal                                                                                              | plantilla           | `cara_dorsal`                                                            |
| 2      | Registro de lesiones          | Talón y bordes                                                                                           | plantilla           | `talon_y_bordes`                                                         |
| 2      | Registro de lesiones          | Dedos y espacios interdigitales                                                                          | plantilla           | `dedos_espacios`                                                         |
| 2      | Registro de lesiones          | Uñas                                                                                                     | plantilla           | `unas`                                                                   |
| 2      | Registro de lesiones          | Otras observaciones                                                                                      | plantilla           | `otras_observaciones`                                                    |
| 2      | Exploración                   | Coloración                                                                                               | plantilla           | `coloracion`                                                             |
| 2      | Exploración                   | Temperatura                                                                                              | plantilla           | `temperatura`                                                            |
| 2      | Exploración                   | Pulso pedio                                                                                              | plantilla           | `pulso_pedio`                                                            |
| 2      | Exploración                   | Pulso tibial posterior                                                                                   | plantilla           | `pulso_tibial_posterior`                                                 |
| 2      | Exploración                   | Llenado capilar                                                                                          | plantilla           | `llenado_capilar`                                                        |
| 2      | Exploración                   | Edema                                                                                                    | plantilla           | `edema`                                                                  |
| 2      | Exploración                   | Sensibilidad superficial                                                                                 | plantilla           | `sensibilidad_superficial`                                               |
| 2      | Exploración                   | Monofilamento                                                                                            | plantilla           | `monofilamento`                                                          |
| 2      | Exploración                   | Dolor localización / intensidad                                                                          | plantilla           | `dolor_localizacion`, `dolor_intensidad`                                 |
| 2      | Exploración                   | Piel                                                                                                     | plantilla           | `piel`                                                                   |
| 2      | Evaluación ungueal            | Matriz pie × dedo 1–5                                                                                    | plantilla           | `evaluacion_ungueal` (zona `PIE-UNA-1…5`)                                |
| 2      | Localización de lesiones      | Tabla de 5 filas                                                                                         | plantilla           | `lesiones` (tabla_repetible, filas ilimitadas)                           |
| 3      | Tratamiento inicial           | 18 procedimientos por pie                                                                                | núcleo + plantilla  | `procedimientos` → `hc_procedimientos`                                   |
| 3      | Tratamiento inicial           | Descripción                                                                                              | plantilla           | `descripcion_procedimiento`                                              |
| 3      | Tratamiento inicial           | Impresión podológica y conducta                                                                          | núcleo + plantilla  | `impresion_podologica`, `impresion_podologica_cie10` → `hc_diagnosticos` |
| 3      | Tratamiento inicial           | Indicaciones domiciliarias                                                                               | plantilla           | `indicaciones_domiciliarias`                                             |
| 3      | Derivación                    | 7 opciones + motivo                                                                                      | núcleo + plantilla  | `derivacion`, `derivacion_motivo` → `hc_derivaciones`                    |
| 3      | Derivación                    | Próximo control                                                                                          | plantilla           | `proximo_control`                                                        |
| 3      | Constancia de atención        | Firma paciente / profesional                                                                             | núcleo              | `firma_paciente`, `firma_profesional` → `firmas`                         |
| 3      | Constancia                    | Texto de declaración                                                                                     | layout              | texto del layout por versión                                             |
| 4–5    | Seguimiento                   | 14 bloques de consulta                                                                                   | núcleo + plantilla  | `entradas_historia` + plantilla de evolución (`seguimiento`)             |
| 4–5    | Seguimiento                   | Evolución, dolor, hallazgos PI/PD, tratamiento, indicaciones, derivación, próximo control, observaciones | núcleo + plantilla  | campos de la plantilla de evolución (definición detallada en H1/H3)      |
| 6      | En blanco                     | —                                                                                                        | **sin equivalente** | PA-4B.6                                                                  |
| 7      | Consentimiento                | Profesional y matrícula impresos                                                                         | **sin equivalente** | sale del perfil del profesional; no se imprime fijo                      |
| 7      | Consentimiento                | Paciente, DNI, fecha                                                                                     | núcleo              | `consentimientos` + `pacientes`                                          |
| 7      | Consentimiento                | Tutor/responsable, DNI, vínculo                                                                          | núcleo              | `pacientes_responsables` / datos del consentimiento                      |
| 7      | Consentimiento                | Procedimiento autorizado (9 opciones)                                                                    | núcleo              | `consentimientos.procedimientos`                                         |
| 7      | Consentimiento                | Información recibida                                                                                     | configuración       | `consentimiento_plantilla_versiones.texto_legal`                         |
| 7      | Consentimiento                | Autorización de fotografías                                                                              | núcleo              | `consentimientos.autoriza_fotos`                                         |
| 7      | Consentimiento                | Aceptación, firmas y aclaraciones                                                                        | núcleo              | `firmas` (paciente/responsable y profesional)                            |
| 7      | Consentimiento                | Observaciones adicionales                                                                                | núcleo              | observaciones del consentimiento (H1)                                    |

Sin equivalente en papel (nuevos en digital): `json_schema` congelado, catálogos ajustables, versionado, auditoría, tipos `bilateral` y `zona_corporal` vinculados al mapa 3D.

## 15. Diagramas

### ER de configuración

```mermaid
erDiagram
  plantillas_hc ||--o{ plantilla_hc_versiones : tiene
  plantilla_hc_versiones ||--o{ plantilla_hc_secciones : define
  plantilla_hc_secciones ||--o{ plantilla_hc_campos : contiene
  plantilla_hc_versiones ||--o{ plantilla_hc_layouts : imprime
  plantilla_hc_versiones ||--o{ hc_respuestas : valida
  encuentros ||--o| hc_respuestas : responde
  plantillas_hc ||--o{ plantilla_hc_obligatoriedad_tenant : endurece
  catalogos_hc ||--o{ catalogo_hc_items : agrupa
  catalogos_hc ||--o{ catalogo_ajustes_tenant : ajusta
  consentimiento_plantillas ||--o{ consentimiento_plantilla_versiones : versiona
  plantilla_hc_campos }o--o| catalogos_hc : referencia
  plantilla_hc_campos }o--o| catalogo_zonas : zona
  hc_respuestas }o--|| encuentros : pertenece
```

(`catalogo_zonas` y `encuentros` son del anexo A y del núcleo H1 respectivamente; se muestran para la lectura del diagrama.)

### Estados de versión

```mermaid
stateDiagram-v2
  [*] --> borrador : crear / copiar
  borrador --> borrador : editar secciones, campos, layout
  borrador --> publicada : publicar (congela json_schema, retira la anterior)
  borrador --> [*] : borrado lógico (nunca publicada)
  publicada --> retirada : publicar versión nueva o retirar
  publicada --> publicada : inmutable
  retirada --> retirada : solo lectura y exportación histórica
```

### Secuencia: configurar → atender → exportar

```mermaid
sequenceDiagram
  actor A as administrador_institucion
  participant API as API
  participant DB as Postgres (RLS)
  actor P as profesional
  participant F as frontend (renderizador)

  A->>API: POST /v1/plantillas-hc (copia de base)
  API->>DB: copia secciones y campos al tenant
  A->>API: PUT /v1/plantillas-hc/versiones/{v} (borrador)
  A->>API: POST .../publicar
  API->>DB: genera y congela json_schema, estado=publicada
  API-->>A: 200 + auditoría plantilla_hc.publicar

  P->>API: POST /v1/historias-clinicas/{h}/encuentros
  API->>DB: encuentro borrador con plantilla_version_id vigente
  P->>F: abre el encuentro
  F->>API: GET .../versiones/{v}/definicion
  API-->>F: secciones, campos, catálogos resueltos
  P->>API: PUT /v1/encuentros/{e}/respuestas (parcial)
  API->>API: valida campos presentes contra json_schema
  P->>API: POST /v1/encuentros/{e}/cerrar
  API->>API: valida obligatorios + materializa nucleo_destino
  API-->>P: 200 (encuentro inmutable)
  P->>API: GET /v1/encuentros/{e}/exportacion?formato=pdf
  API-->>P: documento con el layout de la versión de registro
```

## 16. Estrategia de tests

Unitarios:

1. Generador de JSON Schema: cada tipo de campo produce el subesquema correcto (incluidos `bilateral` con cada subtipo, `zona_corporal`, `tabla_repetible` con columnas, `cie10`).
2. Validador de respuestas: acepta guardado parcial; rechaza tipo incorrecto con puntero JSON correcto; `additionalProperties` rechaza códigos desconocidos.
3. Fusión de obligatoriedad: base OR tenant; intento de relajar rechazado.
4. Resolución de catálogo: ocultar/renombrar/reordenar/agregar; ítem usado solo desactivable.
5. Clasificador de cambios compatibles/incompatibles.

Integración (con base de prueba):

6. Publicar congela esquema: editar la definición después de publicar es imposible a nivel SQL (trigger) y API (409).
7. Un encuentro cerrado con la versión 1 sigue validando/exportando aunque exista la versión 2.
8. Materialización de `nucleo_destino` en la transacción de cierre; rollback completo si falla.

RLS:

9. `app_user` del tenant A no ve plantillas del tenant B, pero sí las bases (`tenant_id` nulo); no puede escribir filas con `tenant_id` nulo.
10. `administrador_institucion` accede a `/v1/plantillas-hc*` y recibe 403 en `/v1/encuentros` e `/v1/historias-clinicas` (test e2e de separación de poderes).
11. `REVOKE DELETE` verificado: `DELETE` directo falla; trigger anti-edición de publicadas verificado.

E2E:

12. Flujo HU-4B.1→HU-4B.11 completo con datos ficticios (paciente `Ana Ejemplo`).
13. Exportación de Jujuy reproduce 7 páginas con pie «Historia clínica podológica • María C. Pardo • Página N» y versión de plantilla visible.
14. `PUT` de respuestas con `zona_corporal` inexistente en `catalogo_zonas` → 422.
15. Auditoría: existe `plantilla_hc.publicar` sin datos clínicos; `encuentro.exportar` registrado.

## 17. Dependencias

- [etapa-4-historia-clinica.md](etapa-4-historia-clinica.md) (H1): `encuentros`, `plantilla_version_id` en el encuentro, `firmas`, `adjuntos_clinicos`, `consentimientos` firmados, endpoints de cerrar. **Interfaz consumida, no duplicada.**
- [Anexo A](etapa-4-anexo-mapa-corporal-y-afecciones.md): `catalogo_zonas` y `catalogo_codigos` (CIE-10 versionado).
- [Anexo de auditoría](etapa-0-anexo-auditoria.md): interceptor y `AuditoriaService`.
- Anexo de borrado lógico y de usuarios/permisos (etapa 0): convención de columnas, `app.incluir_eliminados()`, matriz de permisos.
- Frontend H3: renderizador, administración de plantillas, captura de firma y exportación.
- Motor de validación JSON Schema (librería a elegir en la implementación: Ajv o equivalente; decisión técnica no especificada aquí).

## 18. Riesgos y mitigaciones

| Riesgo                                                                  | Mitigación                                                                                                                                                            |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Esquema JSONB diverge del relacional del núcleo al cerrar               | Materialización transaccional en el cierre (RN-4B.16); test 8                                                                                                         |
| Una institución rompe su plantilla y no puede cerrar encuentros         | Obligatoriedad solo endurece lo configurable; validación de definición al publicar (`DEFINICION_INVALIDA`); vista previa obligatoria en el frontend antes de publicar |
| Renombrados de catálogo reescriben la historia                          | Etiquetas congeladas en la versión (RN-4B.12)                                                                                                                         |
| Pérdida de la trazabilidad de qué versión se usó                        | `plantilla_version_id` obligatorio en encuentro y en `hc_respuestas`; esquema congelado                                                                               |
| Textos legales de consentimiento incorrectos                            | Son datos de configuración revisables por la institución; validación del Colegio antes del uso real (PA-4B.4)                                                         |
| `administrador_institucion` termina viendo datos clínicos «para probar» | Separación de permisos (RN-4B.20) + test e2e 10 + auditoría de accesos                                                                                                |
| Rendimiento de validación JSON Schema en cada guardado                  | Esquema compilado y cacheado por versión (inmutable → cache seguro)                                                                                                   |
| Migraciones de plantillas entre tenants inconsistentes                  | Copia profunda transaccional con ids nuevos (RN-4B.8)                                                                                                                 |

## 19. Preguntas abiertas (PA-4B.n) — para María C. Pardo y el Colegio

Heredadas de la sección (e) del análisis y de la orden; **no se inventaron decisiones clínicas**:

- **PA-4B.1** ¿Qué campos son obligatorios en la evaluación inicial y en cada evolución? ¿Motivo, antecedentes, evaluación ungueal, impresión podológica? (la plantilla en papel no lo indica).
- **PA-4B.2** ¿Plazo de conservación de la historia clínica y de los consentimientos firmados?
- **PA-4B.3** ¿La autorización de fotografías es por historia, por visita o por foto? ¿Cuánto tiempo se conservan las fotos? ¿Debe ser un consentimiento separado del consentimiento del procedimiento?
- **PA-4B.4** ¿El consentimiento se firma por procedimiento o por tratamiento completo? ¿Los textos legales transcritos requieren revisión profesional o legal antes de usarse?
- **PA-4B.5** ¿Quién puede ver la historia clínica además del profesional tratante? ¿Es por profesional o compartida entre profesionales de la institución?
- **PA-4B.6** ¿La página 6 en blanco tiene un uso previsto (p. ej. diagrama de pies, fotografías clínicas impresas, espacio para adjuntos)? Hasta tanto, el layout la conserva en blanco.
- **PA-4B.7** ¿La firma se registra en pantalla (trazo digital), en papel escaneado, o ambos? ¿Qué validez se exige a la firma electrónica?
- **PA-4B.8** ¿La correspondencia de zonas propuesta en 13.5 es correcta? ¿Falta alguna zona (tobillo por separado, ver PA-4A.12)?
- **PA-4B.9** ¿Los catálogos de antecedentes, procedimientos y alteraciones ungueales transcritos son correctos y completos? ¿Qué ítems propios quiere agregar el Colegio?
- **PA-4B.10** En los procedimientos por pie, ¿alcanza marcar izquierdo/derecho por ítem o se necesita también «ambos»/detalle por dedo o zona?
- **PA-4B.11** ¿Se necesita interoperabilidad FHIR real con otros sistemas o alcanza con dejar el mapeo documentado?
- **PA-4B.12** ¿El diagnóstico CIE-10 es obligatorio en la impresión podológica? ¿En la evaluación inicial, en cada control o nunca obligatorio?
- **PA-4B.13** ¿Cómo se tratan menores de edad y pacientes con tutor: edad mínima para firmar solo, datos del responsable obligatorios?
- **PA-4B.14** ¿El contacto de emergencia es obligatorio para todo paciente o solo en ciertos casos?
- **PA-4B.15** ¿Qué instituciones además del Colegio usarían la historia clínica genérica y con qué especialidades?
- **PA-4B.16** ¿Los catálogos compartidos los administra la plataforma o cada institución propone ítems nuevos?
- **PA-4B.17** ¿La numeración visible de historia clínica es por profesional, por institución o correlativa del sistema?

## 20. Desglose de tareas (T-4B.n)

1. **T-4B.1** Migración `etapa4b_plantillas.sql`: tablas de la sección 6, índices, FK compuestas, RLS, GRANT/REVOKE, triggers de inmutabilidad de lo publicado y de ítem en uso.
2. **T-4B.2** Seed de catálogos de plataforma de la sección 9 (sin datos reales) y plantilla base `podologia-base` = contenido de la sección 13 como datos.
3. **T-4B.3** Módulo `plantillas-hc`: CRUD de plantillas y versiones, copia profunda, publicar/retirar con transición y retiro de la anterior.
4. **T-4B.4** Generador de JSON Schema por versión + compilación cacheada; congelado al publicar.
5. **T-4B.5** Validador de `hc_respuestas` (parcial en borrador, completo en cierre) con errores por puntero JSON.
6. **T-4B.6** `PUT /v1/encuentros/{id}/respuestas` y `GET .../definicion` con fusión de obligatoriedad y catálogos resueltos.
7. **T-4B.7** Obligatoriedad por tenant (`PUT .../obligatoriedad`) con rechazo de relajamiento.
8. **T-4B.8** Catálogos: `GET` resuelto, `PUT ajustes` con guarda `ITEM_EN_USO`.
9. **T-4B.9** Consentimiento plantillas: CRUD, versionado y publicación.
10. **T-4B.10** Layouts por versión y endpoint de exportación que usa la versión de registro (integración con el generador de PDF/html de H1/H3).
11. **T-4B.11** Materialización de `nucleo_destino` en el cierre del encuentro (coordinado con H1).
12. **T-4B.12** Permisos y seeds de roles: `plantilla_hc.*`, `catalogo_hc.ajustar`, sin acceso clínico del administrador.
13. **T-4B.13** Auditoría de las acciones de la sección 12.
14. **T-4B.14** Tests de la sección 16 (unitarios, integración, RLS, e2e).
15. **T-4B.15** Actualizar `docs/openapi/v1.yaml` con los endpoints de la sección 10 en el PR de implementación.
16. **T-4B.16** Instancia `podologia-jujuy` v1: seed por tenant del Colegio copiada de la base, pendiente de validación de las PA-4B.x antes de uso real.
