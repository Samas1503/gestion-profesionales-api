# Etapa 4 (anexo C) — Código interno de afecciones del Colegio

Estado al 2026-12-24: especificado, sin implementar.  
Fecha: 2026-12-09.

Referencias: [etapa 4](etapa-4-historia-clinica.md), [anexo A — mapa corporal y afecciones (CIE-10)](etapa-4-anexo-mapa-corporal-y-afecciones.md), [anexo B — plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md), [ADR 0010](../adr/0010-codificacion-cie10-para-afecciones.md), [ADR 0013](../adr/0013-auditoria-global.md), [ADR 0014](../adr/0014-borrado-logico.md), [ADR 0016](../adr/0016-codigo-interno-de-afecciones.md), [anexo de auditoría](etapa-0-anexo-auditoria.md), [anexo de borrado lógico](etapa-0-anexo-borrado-logico.md), [anexo de usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md), [roles y permisos](../roles-y-permisos.md).  
Spec del frontend: `colegio-podologos-jujuy-web/docs/specs/etapa-4-anexo-c-codigo-interno-afecciones.md`.

Convenciones de este anexo: `HU-4C.n`, `RN-4C.n`, `T-4C.n`, `PA-4C.n`. Ejemplos ficticios oficiales: paciente `Ana Ejemplo`, DNI `00000000`, profesional `Mario Ejemplo`, correo `persona@ejemplo.invalid`.

## 1. Objetivo

El Colegio de Podólogos de la Provincia de Jujuy maneja una lámina propia de **charting podológico**: 30 símbolos numéricos que el profesional dibuja sobre la ficha del pie (heloma, onicomicosis, hallus valgus, pie plano, paciente diabético, entre otros). Este anexo especifica el catálogo de esos códigos, las marcas sobre la historia clínica, la API, la seguridad y la auditoría, para que los profesionales que son **miembros activos del Colegio** los usen de manera interna.

El código interno **se suma** al CIE-10 del anexo A, no lo reemplaza: es una simbología complementaria propia del Colegio ([ADR 0016](../adr/0016-codigo-interno-de-afecciones.md)).

Criterios de aceptación:

- CA-4C.1 Un profesional miembro activo lista el catálogo de los 30 códigos con nombre, descripción del símbolo e ícono.
- CA-4C.2 El profesional tratante marca un código sobre pie, lateralidad y zona de una historia propia, y la marca queda guardada y auditada.
- CA-4C.3 Ninguna marca activa se duplica en la misma historia, código, lateralidad y zona.
- CA-4C.4 Nadie fuera del alcance definido (público, otros roles, otros tenants sin habilitación) accede al catálogo ni a las marcas.
- CA-4C.5 Las marcas no se editan: la corrección es una anulación por borrado lógico con motivo obligatorio, auditada.

## 2. Alcance

| Dentro                                                                         | Fuera                                                    | Lo cubre                            |
| ------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------- |
| Catálogo global de los 30 códigos, inmutable, cargado por migración/seed       | Dibujo de los trazos SVG                                 | Frontend (anexo C del frontend)     |
| Marcas por historia con pie, zona, nota y profesional                          | Diagnóstico formal (CIE-10)                              | Anexo A                             |
| Anulación por borrado lógico con motivo                                        | Edición o borrado físico de marcas                       | RN-4C.8                             |
| Habilitación por tenant                                                        | Configuración del catálogo por el tenant                 | Anexo B (`catalogo_ajustes_tenant`) |
| Columna `cie10_sugerido` nullable, **sin valores**                             | Mapeo código interno ↔ CIE-10                            | PA-4C.2                             |
| Auditoría de marcas, anulaciones y lecturas, sin contenido clínico             | Exportación al paciente: nunca                           | Decisión 2026-12-09                 |
| Código 13 «PACIENTE DIABÉTICO» como condición del paciente (ámbito `paciente`) | Registro clínico formal de diabetes (CIE-10 `E10`–`E14`) | Anexo A (`neuropatica_diabetica`)   |
| Integración visual con el mapa del anexo A como capa distinta                  | Fusión de ambas capas en un solo modelo de datos         | Descartado (ADR 0016)               |

## 3. Roles

**Decisión del 2026-12-09 del responsable: los códigos son solo para los profesionales.** El rol `paciente` nunca ve el código interno (catálogo, símbolos, leyenda, selector ni marcas): ni en la API, ni en vistas del paciente, ni en exportaciones o impresión de su historia. Público y sin autenticar, nunca. Los roles administradores conservan solo el acceso ya especificado.

| Rol                       | Qué hace en este anexo                                                                                                                                                    | Alcance  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| profesional               | Lista el catálogo si es **miembro activo** del tenant con el catálogo habilitado y tiene su legajo propio vinculado; marca y anula en historias propias si es el tratante | Propio   |
| administrador_institucion | Lee **solo el catálogo** (para administrar la habilitación); sin acceso a marcas ni datos clínicos                                                                        | Catálogo |
| presidencia               | Sin acceso                                                                                                                                                                | No       |
| secretaria                | Sin acceso                                                                                                                                                                | No       |
| tesoreria                 | Sin acceso                                                                                                                                                                | No       |
| paciente                  | No (decidido por el responsable el 2026-12-09): nunca ve el código interno, ni en la API, ni en vistas del paciente, ni en exportaciones                                  | No       |
| administrador_plataforma  | Sin acceso a marcas; opera el catálogo solo por migración                                                                                                                 | No       |
| público                   | Sin acceso: `401` sin autenticar                                                                                                                                          | No       |

Permisos nuevos (se suman a la matriz de `docs/roles-y-permisos.md`):

| Permiso                   | profesional (miembro activo) | administrador_institucion | Resto y público |
| ------------------------- | ---------------------------- | ------------------------- | --------------- |
| `afeccion_interna.leer`   | Propio                       | Solo catálogo             | No              |
| `afeccion_interna.marcar` | Propio (tratante)            | No                        | No              |

«Miembro activo» = usuario activo con relación usuario-institución `validada` y membresía vigente según la fundación (RN-0.8 y anexo de usuarios) + legajo propio vinculado (`profesionales.user_id`) + `estadoHabilitacion` del legajo distinto de situación excluyente (ver PA-4C.8: qué pasa con `no_habilitado`).

## 4. Tabla de los 30 códigos

Transcripción fiel de la lámina del Colegio: se respeta la ortografía original («HALLUS», «HELOMA SÉPTICO»). Los pares 10/11 y 29/30 se distinguen por la forma del símbolo y respetan el orden de la lámina. La imagen original **no** se copia a ningún repositorio.

| codigo | nombre                         | descripcion_simbolo                                 | icono_clave | ambito   |
| -----: | ------------------------------ | --------------------------------------------------- | ----------- | -------- |
|      1 | HELOMA                         | ○ círculo vacío                                     | afi-01      | zona     |
|      2 | HELOMA CON HELOSIS             | ⊙ círculo con punto central                         | afi-02      | zona     |
|      3 | HIPERQUERATOSIS                | elipse horizontal vacía                             | afi-03      | zona     |
|      4 | HELOMA VASCULAR                | círculo con una diagonal (⊘)                        | afi-04      | zona     |
|      5 | HELOMA NEUROVASCULAR           | círculo con dos diagonales                          | afi-05      | zona     |
|      6 | ONICOMICOSIS                   | dos trazos verticales cruzados por uno horizontal   | afi-06      | zona     |
|      7 | HELOMA SÉPTICO                 | ⊗ círculo con X                                     | afi-07      | zona     |
|      8 | VERRUGA PLANTAR                | círculo relleno de puntos                           | afi-08      | zona     |
|      9 | HELOMA MILIAR                  | grupo irregular de puntos                           | afi-09      | zona     |
|     10 | HALLUS VALGUS INCIPIENTE       | gancho en forma de J                                | afi-10      | zona     |
|     11 | HALLUS VALGUS PRONUNCIADO      | J con barra superior                                | afi-11      | zona     |
|     12 | HEMATOMA                       | ● círculo relleno                                   | afi-12      | zona     |
|     13 | PACIENTE DIABÉTICO             | elipse con «XD» adentro                             | afi-13      | paciente |
|     14 | DEDO EN GARRA DISTAL           | ¬                                                   | afi-14      | zona     |
|     15 | DEDO EN GARRA TOTAL            | arco angular (barra con ambos extremos hacia abajo) | afi-15      | zona     |
|     16 | DEDO EN MARTILLO               | ∧                                                   | afi-16      | zona     |
|     17 | DEDO EN GARRA INVERTIDO        | zigzag tipo N                                       | afi-17      | zona     |
|     18 | ONICOCRIPTOSIS                 | / trazo diagonal                                    | afi-18      | zona     |
|     19 | ONICOFOSIS                     | cruz con horizontal larga (┼)                       | afi-19      | zona     |
|     20 | UÑA INVOLUTA O ENVOLUTA        | ∩                                                   | afi-20      | zona     |
|     21 | ONICOGRIFOSIS                  | una vertical cruzada por dos horizontales (tipo ‡)  | afi-21      | zona     |
|     22 | ONICOCAUSIS                    | ≠                                                   | afi-22      | zona     |
|     23 | HIPERTROFIA UNGUEAL            | # (dos verticales y dos horizontales)               | afi-23      | zona     |
|     24 | HERIDA                         | círculo con cruz y un cuadrante relleno             | afi-24      | zona     |
|     25 | HELOMA INTERDIGITAL            | trazo diagonal con una muesca pequeña               | afi-25      | zona     |
|     26 | DEDO ACABALGADO                | } curva tipo llave                                  | afi-26      | zona     |
|     27 | PIE PLANO LONGITUDINAL         | ( )                                                 | afi-27      | zona     |
|     28 | PIE PLANO ANTERIOR             | arco pequeño ⌒                                      | afi-28      | zona     |
|     29 | HALLUS DEL 5° VARO PRONUNCIADO | «JV» en negrita                                     | afi-29      | zona     |
|     30 | HALLUS DEL 5° VARO INCIPIENTE  | «JV» más fino/pequeño                               | afi-30      | zona     |

Notas:

- El código 13 «PACIENTE DIABÉTICO» es una **condición del paciente**, no de una zona: su `ambito` es `paciente` y la marca no lleva zona ni lateralidad (RN-4C.5).
- Los códigos 10/11 refieren al dedo 1 y los 29/30 al dedo 5 en la práctica de la lámina, pero la restricción de zona queda como pregunta abierta (PA-4C.6): la API no la impone.
- Los trazos SVG de `afi-01`…`afi-30` se implementan en el frontend y están **pendientes de validación por la profesional de referencia del Colegio** (PA-4C.4).

## 5. Historias de usuario

### HU-4C.1 — Listar el catálogo como profesional miembro

Traza a CA-4C.1.

**Dado** un profesional autenticado, con membresía validada en el tenant del Colegio (que tiene el catálogo habilitado) y legajo propio vinculado.  
**Cuando** envía `GET /v1/catalogos/afecciones-internas`.  
**Entonces** recibe `200` con los 30 ítems activos (`codigo`, `nombre`, `descripcionSimbolo`, `iconoClave`, `ambito`), ordenados por `orden`, y header `Cache-Control: private`.  
**Y cuando** un ítem tiene `activo = false`, **entonces** no aparece en la lista salvo que se pida `incluirInactivos=true` (reservado, PA-4C.9).

### HU-4C.2 — Acceso denegado al público y a otros roles

Traza a CA-4C.4.

**Dado** el catálogo cargado.  
**Cuando** alguien sin token envía `GET /v1/catalogos/afecciones-internas`.  
**Entonces** recibe `401 NO_AUTENTICADO`.  
**Y cuando** lo envía tesorería, secretaría, presidencia o paciente, **entonces** recibe `403 SIN_PERMISO`.  
**Y cuando** lo envía un profesional con membresía `pendiente`, `rechazada` o `suspendida`, o sin legajo propio vinculado, **entonces** recibe `403` (`SIN_PERMISO` o `PROFESIONAL_NO_VINCULADO`).  
**Y cuando** lo envía un profesional válido de un tenant **sin** el catálogo habilitado, **entonces** recibe `403 SIN_PERMISO`.  
**Y cuando** lo envía `administrador_institucion`, **entonces** recibe `200` con el catálogo, pero al pedir marcas de una historia recibe `403 SIN_PERMISO`.

### HU-4C.3 — Marcar una afección interna con pie y zona

Traza a CA-4C.2.

**Dado** una historia propia del profesional tratante, con paciente `Ana Ejemplo`.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/afecciones-internas` con `Idempotency-Key` y `{"codigo":1,"lateralidad":"derecho","zona":"PIE-CABEZA-MT-1","nota":"Nota de prueba"}`.  
**Entonces** recibe `201 MarcaAfeccionInterna` con `id`, `registradoEn` y `registradoPor`, y existe una fila de auditoría `afeccion_interna.marcar`.  
**Y cuando** repite el mismo request con la misma `Idempotency-Key`, **entonces** recibe la misma respuesta sin duplicar filas.  
**Y cuando** marca el código 13 con `{"codigo":13}` (sin zona ni lateralidad), **entonces** recibe `201` y la marca queda con `zona` y `lateralidad` nulas.

### HU-4C.4 — Validaciones de la marca

Traza a CA-4C.2.

**Dado** una historia propia.  
**Cuando** envía un código inexistente (`99`) o inactivo, una zona inexistente en `catalogo_zonas`, o zona/lateralidad para un código de ámbito `paciente`.  
**Entonces** recibe `422 CODIGO_INTERNO_NO_CATALOGADO`, `422 ZONA_NO_CATALOGADA` o `400` con `errores[]` por campo, sin devolver el valor enviado.  
**Y cuando** envía un código de ámbito `zona` sin `zona` o sin `lateralidad`, **entonces** recibe `400` con `errores[]`.

### HU-4C.5 — Marca duplicada

Traza a CA-4C.3.

**Dado** una marca activa del código 1 en pie derecho, zona `PIE-CABEZA-MT-1`.  
**Cuando** el profesional envía otra marca igual (misma historia, código, lateralidad y zona).  
**Entonces** recibe `409 MARCA_DUPLICADA` y no se crea la fila.  
**Y cuando** la marca anterior fue anulada (borrado lógico), **entonces** la nueva marca sí se crea con `201`.

### HU-4C.6 — Anular una marca con motivo

Traza a CA-4C.5.

**Dado** una marca activa propia.  
**Cuando** envía `DELETE /v1/historias-clinicas/{historiaId}/afecciones-internas/{marcaId}?motivo=Carga%20errónea%20de%20prueba`.  
**Entonces** recibe `204`, la fila queda con `eliminado_en`, `eliminado_por` y `motivo_eliminacion`, deja de aparecer en los listados, y existe una fila de auditoría `afeccion_interna.anular`.  
**Y cuando** envía el `DELETE` sin `motivo` o con motivo vacío, **entonces** recibe `400` con `errores[]`.  
**Y cuando** la marca ya estaba anulada, **entonces** recibe `404 NO_ENCONTRADO`.  
**Y cuando** intenta `PATCH` o `PUT` sobre la marca, **entonces** recibe `405`.

### HU-4C.7 — Listar las marcas de una historia

Traza a CA-4C.2.

**Dado** una historia propia con 2 marcas activas y 1 anulada.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}/afecciones-internas`.  
**Entonces** recibe `200 Pagina<MarcaAfeccionInterna>` solo con las activas, cada una con `codigo`, `nombre` e `iconoClave` resueltos del catálogo, `lateralidad`, `zona`, `nota`, `registradoEn` y `registradoPor`.  
**Y cuando** el profesional B (mismo tenant, no tratante) envía la misma ruta, **entonces** recibe `404 NO_ENCONTRADO`.  
**Y cuando** no hay token, **entonces** `401`; cuando es tesorería o paciente, **entonces** `403`.

### HU-4C.8 — Auditoría sin contenido clínico

Traza a CA-4C.5.

**Dado** un profesional que marca, anula y lista afecciones internas.  
**Cuando** se consulta la tabla `auditoria`.  
**Entonces** hay filas `afeccion_interna.marcar`, `afeccion_interna.anular` y `afeccion_interna.leer` con actor, tenant, historia y `marcaId` cuando aplique, y `detalle` solo con nombres de campos e ids: **sin** nota, zona ni contenido clínico (salvo el `codigo` del catálogo, que no es dato del paciente).

## 6. Reglas de negocio

- RN-4C.1 El código interno es simbología de charting propia del Colegio y **se suma** al CIE-10 del anexo A; ninguna marca infiere ni reemplaza un diagnóstico CIE-10 (ADR 0016).
- RN-4C.2 Los códigos 1–30 son **inmutables**: un trigger rechaza todo `UPDATE` de `codigo` o `nombre` de las filas 1–30 y todo `DELETE` de la tabla. Un código se retira con `activo = false`, nunca se borra. Los códigos mayores a 30 solo se agregan por migración (PA-4C.7: quién los pide y valida).
- RN-4C.3 La ortografía de los nombres es la de la lámina y no se corrige por cuenta propia (PA-4C.1).
- RN-4C.4 Lateralidad: `izquierdo`, `derecho` (el pie que lleva la marca). El catálogo de zonas es el de `catalogo_zonas` del anexo A.
- RN-4C.5 Los códigos con `ambito = 'paciente'` (hoy solo el 13) no llevan `zona` ni `lateralidad` (ambas nulas). Los de ámbito `zona` las exigen. La regla se valida en la API contra el catálogo y se refuerza en base con un `CHECK` de coherencia (ambas nulas o ambas no nulas).
- RN-4C.6 Una marca es append-only salvo anulación: no hay `UPDATE`. La corrección es anular (borrado lógico con motivo obligatorio de 1 a 300 caracteres) y, si corresponde, marcar de nuevo.
- RN-4C.7 No puede haber dos marcas **activas** con la misma `(tenant_id, historia_id, codigo, lateralidad, zona)`: índice único parcial `WHERE eliminado_en IS NULL`. El conflicto devuelve `409 MARCA_DUPLICADA`.
- RN-4C.8 Borrado lógico según el anexo de borrado lógico: columnas `eliminado_en`, `eliminado_por`, `motivo_eliminacion`; `REVOKE DELETE` a `app_user` (el DELETE físico no existe; el endpoint hace el UPDATE de anulación); en esta tabla el `motivo_eliminacion` es **obligatorio** (más estricto que RN-0.B2).
- RN-4C.9 `nota` hasta 300 caracteres, opcional, dato sensible: nunca en auditoría ni en eventos de tiempo real.
- RN-4C.10 Alta con `Idempotency-Key` obligatoria (`428` si falta), conforme a RN-0.26.
- RN-4C.11 El catálogo es global, pero **visible solo para tenants habilitados**. El mecanismo exacto de habilitación/ubicación multi-tenant no está resuelto y es PA-4C.10; `catalogo_ajustes_tenant` del anexo B no debe usarse como si ya modelara esa habilitación. Un tenant no habilitado recibe `403` en catálogo y marcas.
- RN-4C.12 `cie10_sugerido` es nullable y se crea **sin valores**: hasta cerrar PA-4C.2 no se carga ni se expone ninguna equivalencia.
- RN-4C.13 Las lecturas de marcas auditan `afeccion_interna.leer` por actor e historia como máximo una vez cada 5 minutos (mismo criterio que RN-4A.15).
- RN-4C.14 Las marcas se integran al stream SSE de la historia si existe (anexo A): el evento lleva solo `marcaId` y tipo (`marcada`/`anulada`), nunca contenido clínico. Si el stream no está implementado aún, no bloquea este anexo.

## 7. Modelo de datos

Migración sugerida: catálogo global en `db/migrations/global/<timestamp>_etapa4c_catalogo_interno.sql` y marcas del tenant en `db/migrations/tenant/<timestamp>_etapa4c_afecciones_internas.sql` (desde ADR 0020 el catálogo es control plane y las marcas son datos operativos del schema tenant). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica. El catálogo es global sin `tenant_id` (misma excepción que los catálogos del anexo A): sin datos personales, RLS con `SELECT USING (true)` solo para `app_user`, sin escritura para `app_user`.

**Limitación reconocida del esbozo.** Un `SELECT USING (true)` hace el catálogo legible por cualquier conexión `app_user`, aunque la API deba restringirlo por rol/profesional/tenant. Como el catálogo es de uso interno del Colegio y el mecanismo general de catálogos base del anexo B hoy no expresa «habilitado para este tenant», la implementación debe resolver primero la visibilidad por tenant —tabla de habilitación, función definer o catálogo tenant-local— sin debilitar la RLS ni exponerlo a otros tenants. Esa decisión técnica queda registrada como PA-4C.10.

**Nota de ubicación física (2026-12-24).** El DDL es conceptual. `marcas_afeccion_interna` es operativa y pertenece al schema tenant; el catálogo interno sigue dibujado en `public` solo como referencia porque su habilitación/ubicación multi-tenant está bloqueada por PA-4C.10. No debe migrarse tal cual hasta cerrar esa decisión.

```sql
CREATE TABLE public.catalogo_afecciones_internas (
  codigo smallint PRIMARY KEY,
  nombre text NOT NULL,
  descripcion_simbolo text NOT NULL,
  icono_clave text NOT NULL CHECK (icono_clave ~ '^afi-[0-9]{2}$'),
  orden int NOT NULL,
  ambito text NOT NULL DEFAULT 'zona' CHECK (ambito IN ('zona','paciente')),
  activo boolean NOT NULL DEFAULT true,
  cie10_sugerido text,               -- reservado, nulo (RN-4C.12)
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text
);

-- Inmutabilidad: los códigos 1–30 no cambian de codigo ni nombre; nada se borra
CREATE OR REPLACE FUNCTION public.catalogo_afecciones_internas_inmutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'catalogo_afecciones_internas es append-only';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.codigo BETWEEN 1 AND 30
     AND (NEW.codigo <> OLD.codigo OR NEW.nombre <> OLD.nombre) THEN
    RAISE EXCEPTION 'los codigos 1-30 son inmutables';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER catalogo_afecciones_internas_inmutable
BEFORE UPDATE OR DELETE ON public.catalogo_afecciones_internas
FOR EACH ROW EXECUTE FUNCTION public.catalogo_afecciones_internas_inmutable();

-- Seed de referencia (los 30 INSERT; nombres y símbolos según la sección 4)
INSERT INTO public.catalogo_afecciones_internas (codigo, nombre, descripcion_simbolo, icono_clave, orden, ambito) VALUES
  (1,  'HELOMA',                          '○ círculo vacío',                                        'afi-01', 1,  'zona'),
  (2,  'HELOMA CON HELOSIS',              '⊙ círculo con punto central',                            'afi-02', 2,  'zona'),
  (3,  'HIPERQUERATOSIS',                 'elipse horizontal vacía',                                'afi-03', 3,  'zona'),
  (4,  'HELOMA VASCULAR',                 'círculo con una diagonal (⊘)',                           'afi-04', 4,  'zona'),
  (5,  'HELOMA NEUROVASCULAR',            'círculo con dos diagonales',                             'afi-05', 5,  'zona'),
  (6,  'ONICOMICOSIS',                    'dos trazos verticales cruzados por uno horizontal',      'afi-06', 6,  'zona'),
  (7,  'HELOMA SÉPTICO',                  '⊗ círculo con X',                                        'afi-07', 7,  'zona'),
  (8,  'VERRUGA PLANTAR',                 'círculo relleno de puntos',                              'afi-08', 8,  'zona'),
  (9,  'HELOMA MILIAR',                   'grupo irregular de puntos',                              'afi-09', 9,  'zona'),
  (10, 'HALLUS VALGUS INCIPIENTE',        'gancho en forma de J',                                   'afi-10', 10, 'zona'),
  (11, 'HALLUS VALGUS PRONUNCIADO',       'J con barra superior',                                   'afi-11', 11, 'zona'),
  (12, 'HEMATOMA',                        '● círculo relleno',                                      'afi-12', 12, 'zona'),
  (13, 'PACIENTE DIABÉTICO',              'elipse con «XD» adentro',                                'afi-13', 13, 'paciente'),
  (14, 'DEDO EN GARRA DISTAL',            '¬',                                                      'afi-14', 14, 'zona'),
  (15, 'DEDO EN GARRA TOTAL',             'arco angular (barra con ambos extremos hacia abajo)',    'afi-15', 15, 'zona'),
  (16, 'DEDO EN MARTILLO',                '∧',                                                      'afi-16', 16, 'zona'),
  (17, 'DEDO EN GARRA INVERTIDO',         'zigzag tipo N',                                          'afi-17', 17, 'zona'),
  (18, 'ONICOCRIPTOSIS',                  '/ trazo diagonal',                                       'afi-18', 18, 'zona'),
  (19, 'ONICOFOSIS',                      'cruz con horizontal larga (┼)',                          'afi-19', 19, 'zona'),
  (20, 'UÑA INVOLUTA O ENVOLUTA',         '∩',                                                      'afi-20', 20, 'zona'),
  (21, 'ONICOGRIFOSIS',                   'una vertical cruzada por dos horizontales (tipo ‡)',     'afi-21', 21, 'zona'),
  (22, 'ONICOCAUSIS',                     '≠',                                                      'afi-22', 22, 'zona'),
  (23, 'HIPERTROFIA UNGUEAL',             '# (dos verticales y dos horizontales)',                  'afi-23', 23, 'zona'),
  (24, 'HERIDA',                          'círculo con cruz y un cuadrante relleno',                'afi-24', 24, 'zona'),
  (25, 'HELOMA INTERDIGITAL',             'trazo diagonal con una muesca pequeña',                  'afi-25', 25, 'zona'),
  (26, 'DEDO ACABALGADO',                 '} curva tipo llave',                                     'afi-26', 26, 'zona'),
  (27, 'PIE PLANO LONGITUDINAL',          '( )',                                                    'afi-27', 27, 'zona'),
  (28, 'PIE PLANO ANTERIOR',              'arco pequeño ⌒',                                         'afi-28', 28, 'zona'),
  (29, 'HALLUS DEL 5° VARO PRONUNCIADO',  '«JV» en negrita',                                        'afi-29', 29, 'zona'),
  (30, 'HALLUS DEL 5° VARO INCIPIENTE',   '«JV» más fino/pequeño',                                  'afi-30', 30, 'zona');

CREATE TABLE {{schema}}.marcas_afeccion_interna (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id),
  historia_id uuid NOT NULL,
  encuentro_id uuid,                       -- opcional: encuentro de la misma consulta
  codigo smallint NOT NULL REFERENCES public.catalogo_afecciones_internas(codigo),
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  zona_codigo text REFERENCES public.catalogo_zonas(codigo),
  nota text CHECK (char_length(nota) <= 300),
  registrado_por uuid NOT NULL,
  registrado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_en timestamptz,
  eliminado_por uuid,
  motivo_eliminacion text,
  FOREIGN KEY (tenant_id, historia_id) REFERENCES {{schema}}.historias_clinicas (tenant_id, id),
  FOREIGN KEY (tenant_id, registrado_por) REFERENCES {{schema}}.profesionales (tenant_id, id),
  UNIQUE (tenant_id, id),
  CONSTRAINT marcas_afeccion_interna_tenant_fijo_chk CHECK (tenant_id = '{{tenant_id}}'::uuid),
  CHECK ((zona_codigo IS NULL) = (lateralidad IS NULL)),
  CHECK (eliminado_en IS NULL OR motivo_eliminacion IS NOT NULL)
);

-- una sola marca activa por (historia, codigo, lateralidad, zona);
-- COALESCE unifica las marcas de ambito 'paciente' (zona y lateralidad nulas)
CREATE UNIQUE INDEX marcas_afeccion_interna_activa
ON {{schema}}.marcas_afeccion_interna
  (tenant_id, historia_id, codigo, COALESCE(lateralidad, ''), COALESCE(zona_codigo, ''))
WHERE eliminado_en IS NULL;

CREATE INDEX marcas_afeccion_interna_historia
ON {{schema}}.marcas_afeccion_interna (tenant_id, historia_id) WHERE eliminado_en IS NULL;

ALTER TABLE {{schema}}.marcas_afeccion_interna ENABLE ROW LEVEL SECURITY;
ALTER TABLE {{schema}}.marcas_afeccion_interna FORCE ROW LEVEL SECURITY;

CREATE POLICY marcas_afeccion_interna_tenant ON {{schema}}.marcas_afeccion_interna
USING (tenant_id = (SELECT app.current_tenant_id())
       AND (eliminado_en IS NULL OR (SELECT app.ver_eliminados())))
WITH CHECK (tenant_id = (SELECT app.current_tenant_id()));

CREATE POLICY marcas_afeccion_interna_profesional ON {{schema}}.marcas_afeccion_interna
  AS RESTRICTIVE FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = marcas_afeccion_interna.tenant_id
        AND h.id = marcas_afeccion_interna.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  )
  WITH CHECK (
    registrado_por = (SELECT app.current_profesional_id())
    AND EXISTS (
      SELECT 1 FROM {{schema}}.historias_clinicas h
      WHERE h.tenant_id = marcas_afeccion_interna.tenant_id
        AND h.id = marcas_afeccion_interna.historia_id
        AND h.profesional_id = (SELECT app.current_profesional_id())
    )
  );

REVOKE DELETE ON {{schema}}.marcas_afeccion_interna FROM app_user;
GRANT SELECT, INSERT, UPDATE ON {{schema}}.marcas_afeccion_interna TO app_user;
GRANT SELECT ON public.catalogo_afecciones_internas TO app_user;
```

Notas:

- La política restrictiva de historia propia (`EXISTS` sobre la historia con `app.current_profesional_id()`) impide que un profesional no tratante lea marcas ni por SQL directo. La política de ocultar eliminados admite la excepción `app.ver_eliminados()` del anexo de borrado lógico solo para soporte; la migración definitiva debe verificar que esa excepción no habilite lectura clínica por roles sin permiso.
- El `UPDATE` se otorga a `app_user` **solo** para la anulación (escribe `eliminado_en/por/motivo`); la aplicación no expone ninguna otra actualización. Se evalúa un trigger que rechace `UPDATE` de cualquier otra columna (pendiente de implementación, T-4C.3).
- La FK de `encuentro_id` es compuesta `(tenant_id, historia_id, encuentro_id)` hacia `encuentros` cuando la tabla exista; la columna admite nulo porque la marca se puede hacer fuera de un encuentro.
- Habilitación por tenant: **no implementable tal como estaba escrita**. El anexo B no define hoy una acción de `catalogo_ajustes_tenant` que habilite un catálogo completo para un tenant; esta necesidad queda bloqueada por PA-4C.10. Hasta resolverla, la API no debe inventar una fila ni interpretar ajustes por ítem como habilitación general.

## 8. Endpoints

Rutas bajo versión `1`. Errores en `application/problem+json` según el contrato (`type`, `title`, `status`, `codigo`, `detail` sin datos sensibles, `errores[]` por campo en validaciones).

| Método | Ruta                                                                | Permiso                            | Descripción                                                         |
| ------ | ------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| GET    | `/v1/catalogos/afecciones-internas`                                 | `afeccion_interna.leer`            | Lista el catálogo (ítems activos). Header `Cache-Control: private`. |
| GET    | `/v1/historias-clinicas/{historiaId}/afecciones-internas`           | `afeccion_interna.leer` (Propio)   | Marcas activas de la historia.                                      |
| POST   | `/v1/historias-clinicas/{historiaId}/afecciones-internas`           | `afeccion_interna.marcar` (Propio) | Crea una marca. `Idempotency-Key` obligatoria.                      |
| DELETE | `/v1/historias-clinicas/{historiaId}/afecciones-internas/{marcaId}` | `afeccion_interna.marcar` (Propio) | Anulación lógica con motivo obligatorio.                            |

### DTOs

`AfeccionInternaCatalogo` (respuesta del catálogo):

```json
{
  "codigo": 1,
  "nombre": "HELOMA",
  "descripcionSimbolo": "○ círculo vacío",
  "iconoClave": "afi-01",
  "ambito": "zona"
}
```

`MarcaAfeccionInterna` (respuesta de marca, con catálogo resuelto):

```json
{
  "id": "uuid",
  "codigo": 1,
  "nombre": "HELOMA",
  "iconoClave": "afi-01",
  "lateralidad": "derecho",
  "zona": "PIE-CABEZA-MT-1",
  "nota": "Nota de prueba",
  "encuentroId": "uuid | null",
  "registradoPor": "uuid",
  "registradoEn": "2026-12-09T00:00:00.000Z"
}
```

`CrearMarcaAfeccionInterna` (request del POST): `codigo` (obligatorio), `lateralidad` y `zona` (obligatorios salvo ámbito `paciente`, prohibidos en ámbito `paciente`), `nota` (opcional, ≤ 300), `encuentroId` (opcional).

`motivo` del DELETE: query string obligatoria, 1–300 caracteres, siguiendo la convención de borrado lógico ya implementada en formación y sugerencias. No se usa body en `DELETE`.

### Errores

| Situación                                                               | Status | Código                               |
| ----------------------------------------------------------------------- | ------ | ------------------------------------ |
| Sin token                                                               | 401    | `NO_AUTENTICADO`                     |
| Sin permiso, membresía no validada, tenant sin habilitación             | 403    | `SIN_PERMISO`                        |
| Profesional sin legajo propio vinculado                                 | 403    | `PROFESIONAL_NO_VINCULADO`           |
| Historia ajena o inexistente; marca anulada o inexistente               | 404    | `NO_ENCONTRADO`                      |
| Falta `Idempotency-Key`                                                 | 428    | `IDEMPOTENCIA_REQUERIDA`             |
| Cuerpo inválido (zona/lateralidad faltantes o prohibidas, motivo vacío) | 400    | `SOLICITUD_INVALIDA` con `errores[]` |
| `codigo` inexistente o inactivo                                         | 422    | `CODIGO_INTERNO_NO_CATALOGADO`       |
| `zona` inexistente en `catalogo_zonas`                                  | 422    | `ZONA_NO_CATALOGADA`                 |
| Marca activa duplicada                                                  | 409    | `MARCA_DUPLICADA`                    |
| `PATCH`/`PUT` sobre una marca                                           | 405    | —                                    |

## 9. Seguridad

- Tres capas como en el anexo de usuarios y roles: guard de autenticación (`401`), guard de permiso con alcance (`403`), RLS en base como última barrera. Nunca se autoriza con `user_metadata`.
- El permiso `afeccion_interna.leer` exige además, en la capa de aplicación: membresía `validada` en el tenant, legajo propio vinculado (`profesionales.user_id`) y tenant con el catálogo habilitado. Si el legajo está `no_habilitado`, el acceso queda denegado por defecto hasta cerrar PA-4C.8 («A definir» = denegado).
- Alcance Propio en marcas: solo el profesional tratante de la historia (misma regla que el anexo A); otro profesional recibe `404`, no `403`, para no revelar la existencia de la historia.
- `administrador_institucion` accede **solo** al endpoint de catálogo: las rutas de marcas le devuelven `403` aunque sea del mismo tenant (administra configuración, no ve datos clínicos).
- Nada es público ni anónimo: sin excepción, ni siquiera el catálogo (aunque no es dato personal, es saber interno del Colegio).
- `GET /v1/catalogos/afecciones-internas` responde con `Cache-Control: private` y sin `ETag` compartido entre tenants.
- Las denegaciones 401/403 se auditan según el anexo de auditoría.

## 10. Auditoría

| Acción                    | Cuándo                                                                                 | `detalle` (sin contenido clínico)                                         |
| ------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `afeccion_interna.marcar` | cada marca creada                                                                      | ids de historia, marca, `codigo` del catálogo, nombres de campos enviados |
| `afeccion_interna.anular` | cada anulación                                                                         | ids de historia y marca, `codigo`; **no** el motivo                       |
| `afeccion_interna.leer`   | lectura de marcas de una historia (máximo 1 cada 5 min por actor e historia, RN-4C.13) | ids de actor e historia                                                   |

La nota, la zona y la lateralidad **nunca** van en la fila de auditoría (mismo criterio que HU-4A.9). El `codigo` sí puede figurar porque es un valor de catálogo público interno, no un dato del paciente.

## 11. Integración con los anexos A y B

- **Anexo A (mapa corporal):** las marcas se muestran en el mismo mapa del pie que las afecciones CIE-10, pero como **capa distinta**: cada capa se puede mostrar u ocultar por separado y ninguna infiere a la otra. El frontend dibuja el símbolo `afi-NN` sobre la zona y lateralidad de la marca; las marcas de ámbito `paciente` (código 13) se muestran como distintivo general del paciente, no sobre una zona. Si el stream SSE de la historia existe, marca y anulación emiten eventos sin contenido clínico (RN-4C.14).
- **Anexo B (plantillas) — propuesta:** que el catálogo `afecciones_internas` sea referenciable como catálogo de opciones por campos de plantilla: un campo `zona_corporal` puede declarar `catalogo: "afecciones_internas"` para que, al elegir la zona, el profesional también elija el código interno a marcar, y la respuesta quede vinculada a `marcas_afeccion_interna` al cerrar el encuentro. Es una **propuesta** pendiente de validación (PA-4C.5): el anexo B no cambia por este anexo.
- **Habilitación por tenant:** la fila de `catalogo_ajustes_tenant` que habilita el catálogo se administra con `catalogo_hc.ajustar` (`administrador_institucion`), sin que ese rol vea marcas.

## 12. Diagramas

### Entidad-relación

```mermaid
erDiagram
  catalogo_afecciones_internas ||--o{ marcas_afeccion_interna : "codigo"
  historias_clinicas ||--o{ marcas_afeccion_interna : "lleva"
  profesionales ||--o{ marcas_afeccion_interna : "registra"
  encuentros |o--o{ marcas_afeccion_interna : "en el encuentro"
  catalogo_zonas |o--o{ marcas_afeccion_interna : "zona"
  catalogo_ajustes_tenant }o--|| catalogo_afecciones_internas : "habilita (por tenant)"

  catalogo_afecciones_internas {
    smallint codigo PK
    text nombre
    text descripcion_simbolo
    text icono_clave
    int orden
    text ambito
    boolean activo
    text cie10_sugerido "nulo, reservado"
  }
  marcas_afeccion_interna {
    uuid id PK
    uuid tenant_id FK
    uuid historia_id FK
    uuid encuentro_id FK "nulo"
    smallint codigo FK
    text lateralidad "nulo si ambito paciente"
    text zona_codigo FK "nulo si ambito paciente"
    text nota
    uuid registrado_por FK
    timestamptz registrado_en
    timestamptz eliminado_en
    uuid eliminado_por
    text motivo_eliminacion
  }
```

### Secuencia de marcar

```mermaid
sequenceDiagram
  actor P as Profesional (tratante)
  participant API as API
  participant DB as Postgres (RLS)
  participant AUD as auditoria

  P->>API: POST /v1/historias-clinicas/{id}/afecciones-internas (Idempotency-Key)
  API->>API: guard auth + afeccion_interna.marcar
  API->>API: membresía validada + legajo propio + tenant habilitado
  API->>API: valida codigo activo, zona, lateralidad segun ambito
  API->>DB: INSERT marcas_afeccion_interna (tenant, historia propia)
  alt índice único parcial violado
    DB-->>API: unique violation
    API-->>P: 409 MARCA_DUPLICADA
  else ok
    DB-->>API: marca creada
    API->>AUD: afeccion_interna.marcar (sin contenido clínico)
    API-->>P: 201 MarcaAfeccionInterna
  end
```

## 13. Tests

1. Catálogo: exactamente 30 filas, `codigo` 1–30 únicos y consecutivos, `icono_clave` `afi-01`…`afi-30` únicos, solo el código 13 con `ambito = 'paciente'`, `cie10_sugerido` nulo en todas las filas.
2. Inmutabilidad: `UPDATE` de `codigo` o `nombre` en cualquier fila 1–30 falla por trigger; todo `DELETE` falla; `UPDATE` de `activo` sí pasa.
3. Acceso por rol (e2e): profesional miembro → 200 catálogo; sin token → 401; tesorería/secretaría/presidencia/paciente → 403; profesional de tenant no habilitado → 403; membresía `pendiente` → 403; sin legajo vinculado → 403 `PROFESIONAL_NO_VINCULADO`; legajo `no_habilitado` → 403 (hasta cerrar PA-4C.8); `administrador_institucion` → 200 catálogo y 403 en marcas.
4. Marcas: alta feliz con zona y lateralidad; alta del código 13 sin zona; código inexistente/inactivo → 422; zona inexistente → 422; zona prohibida en ámbito `paciente` → 400; falta de zona en ámbito `zona` → 400; idempotencia con misma clave.
5. Duplicado: segunda marca activa igual → 409; tras anular, la misma marca vuelve a crearse con 201.
6. Borrado lógico: `DELETE` con motivo → 204 y columnas de anulación completas; sin motivo → 400; doble anulación → 404; la marca anulada no aparece en el listado; `PATCH` → 405; SQL directo de `DELETE` físico con `app_user` falla por `REVOKE`.
7. RLS entre tenants: con el contexto de otro tenant, `SELECT` directo no devuelve marcas ajenas ni siquiera del mismo profesional en dos tenants.
8. Auditoría: marcar y anular generan filas sin `nota`, `zona` ni `lateralidad` en `detalle`.
9. Cache: respuesta del catálogo con `Cache-Control: private`.

## 14. Riesgos

- Los trazos SVG podrían no coincidir con la lámina: mitigado con la validación de la tesorera (PA-4C.4) antes de producción; hasta entonces los íconos se muestran como «provisional».
- Un profesional podría usar la simbología como diagnóstico formal: mitigado por RN-4C.1 y por la UI, que separa visualmente las capas.
- Habilitación mal configurada expondría la simbología a un tenant que no es el Colegio: mitigado con la doble verificación (permiso + fila de habilitación) y tests de acceso por tenant.
- La ortografía de la lámina («HALLUS») puede confundir búsquedas: se mantiene fiel y se evalúa sinónimo de búsqueda solo si el Colegio lo pide (PA-4C.1).
- Marcas del código 13 sin respaldo clínico formal: la simbología no reemplaza el diagnóstico CIE-10 de diabetes del anexo A; la UI debería sugerirlo, sin imponerlo.

## 15. Preguntas abiertas

- **PA-4C.1** ¿«HALLUS» o «hallux»? La lámina dice «HALLUS» y se respeta; no se corrige por cuenta propia. Para la profesional de referencia.
- **PA-4C.2** ¿Cada código interno tiene equivalencia CIE-10 (`cie10_sugerido`) o conviven sin mapeo? Columna creada nula; no se carga nada hasta decidir.
- ~~**PA-4C.3** ¿El rol `paciente` ve las marcas de su propia historia?~~ **Cerrada el 2026-12-09:** paciente = No. **Decisión del 2026-12-09 del responsable: los códigos son solo para los profesionales.** El rol `paciente` nunca ve el código interno (catálogo, símbolos, leyenda, selector ni marcas): ni en la API, ni en vistas del paciente, ni en exportaciones o impresión de su historia. Público y sin autenticar, nunca. Los roles administradores conservan solo el acceso ya especificado.
- **PA-4C.4** Validación de los trazos de los 30 símbolos SVG por la profesional de referencia del Colegio contra la lámina original.
- **PA-4C.5** ¿Vale la propuesta de vincular campos `zona_corporal` de plantillas con el catálogo `afecciones_internas` (sección 11)?
- **PA-4C.6** ¿Los códigos 10/11 se aplican solo al dedo 1 y los 29/30 solo al dedo 5? Si es así, ¿la API lo valida o solo advierte?
- **PA-4C.7** ¿Quién del Colegio define y valida códigos nuevos (> 30) y con qué proceso? Solo se cargan por migración.
- **PA-4C.8** ¿Un profesional con legajo `no_habilitado` conserva acceso de lectura al catálogo y a marcas históricas, o pierde todo acceso? Por defecto, denegado.
- **PA-4C.9** ¿Hace falta `incluirInactivos=true` en el catálogo para profesionales (hoy reservado)?
- **PA-4C.10** ¿Cómo se representa la habilitación del catálogo interno por tenant sin contradecir ADR 0020 ni abrirlo a instituciones ajenas? Debe cerrarse antes de migrar el catálogo.
- **PA-4C.11** ¿La exportación/impresión de la historia incluye una leyenda de los códigos internos usados, una página de leyenda completa o ninguna? Nunca habilita ver el código al rol `paciente`; la pregunta es solo para copias internas/profesionales permitidas.

## 16. Tareas

- T-4C.1 Migración con `catalogo_afecciones_internas` (trigger de inmutabilidad, seed de los 30 códigos) y `marcas_afeccion_interna` (FK compuestas, RLS, índice único parcial, `REVOKE DELETE`).
- T-4C.2 Permisos `afeccion_interna.leer` y `afeccion_interna.marcar` en la matriz y seeds de `rol_permiso` (ver pedido al integrador).
- T-4C.3 Trigger o restricción que limite el `UPDATE` de `marcas_afeccion_interna` a las columnas de anulación.
- T-4C.4 Endpoint de catálogo con verificación de membresía validada + legajo vinculado + tenant habilitado + `Cache-Control: private`.
- T-4C.5 Endpoints de marcas (listar, crear con idempotencia, anular con motivo) con alcance Propio y errores de la sección 8.
- T-4C.6 Auditoría de `afeccion_interna.marcar`, `afeccion_interna.anular` y `afeccion_interna.leer` sin contenido clínico.
- T-4C.7 Resolución del catálogo habilitado por tenant vía `catalogo_ajustes_tenant` (depende del valor de acción del anexo B; ver pedido al integrador).
- T-4C.8 Tests de la sección 13.
- T-4C.9 Eventos SSE `marcada`/`anulada` si el stream del anexo A existe cuando se implemente.
- T-4C.10 Actualizar `docs/openapi/v1.yaml` con los endpoints en el mismo cambio que la implementación.

## Pendientes de integración documental/contractual

1. Cuando se implemente, agregar a `docs/roles-y-permisos.md` y a la matriz las filas de `afeccion_interna.leer` y `afeccion_interna.marcar` con los alcances de esta spec. No se agregan en esta rama porque el recurso sigue sin implementarse.
2. Resolver PA-4C.10 antes del modelo físico: el enum actual de `catalogo_ajustes_tenant` contempla solo `ocultar`, `renombrar`, `reordenar` y `desactivar` por ítem; ninguna acción expresa «habilitar catálogo completo para este tenant».
3. Los enlaces documentales principales ya existen desde la spec núcleo, anexos A/B y `docs/specs/README.md`; al implementar habrá que revisar además ADR y glosario si aparecen términos nuevos.
