# Etapa 4 — Historia clínica digital: núcleo relacional genérico

Estado: especificada, sin implementar.  
Fecha: 2026-12-09 (reescritura como núcleo genérico; conserva la especificación original de pacientes, historias y entradas append-only).

Anexos: [A — mapa corporal y afecciones codificadas con CIE-10](etapa-4-anexo-mapa-corporal-y-afecciones.md), [B — plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md) y [C — código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md), complementario del CIE-10.  
Referencias: [roadmap de la etapa](../roadmap/etapa-4-historia-clinica.md), [backlog](../backlog/etapa-4.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [anexo de auditoría](etapa-0-anexo-auditoria.md), [anexo de borrado lógico](etapa-0-anexo-borrado-logico.md), [anexo de usuarios, roles y permisos](etapa-0-anexo-usuarios-roles-permisos.md), [etapa 1](etapa-1-legajos-y-credencial.md), [etapa 2](etapa-2-agenda-de-turnos.md), [roles y permisos](../roles-y-permisos.md), [análisis de la historia clínica genérica](../referencias/historia-clinica-generica-analisis.md) y [transcripción de la plantilla podológica](../referencias/historia-clinica-podologica.md) (autora: María C. Pardo, solo crédito).

> Esta spec describe el **núcleo relacional fijo y genérico** de la historia clínica, válido para **cualquier institución y especialidad** del sistema multi-tenant. El Colegio de Podólogos de Jujuy es la **primera instancia configurada**, pero su formulario concreto (secciones, campos, casillas, layout) se define como **datos de configuración** en el [anexo B](etapa-4-anexo-b-plantillas-configurables.md), no en el código ni en este núcleo. Los nombres de tablas, endpoints, tipos y permisos siguen la «interfaz común» fijada en [plan-specs-etapas.md](plan-specs-etapas.md).

**2026-12-10 — Nota de arquitectura.** ADR 0020 ya está implementado: cuando esta etapa se implemente, sus tablas clínicas y de pacientes pertenecen al schema tenant de cada institución y los catálogos globales al control plane. El SQL de referencia de esta spec y sus anexos usa `public.<tabla>` por el diseño compartido original; se interpreta corregido por esa separación y no debe aplicarse tal cual en `public`.

## 1. Objetivo y alcance

Permitir al profesional crear y consultar historias clínicas de sus pacientes, registrar **encuentros** (evaluación inicial, control, urgencia) con respuestas guiadas por la plantilla vigente, evoluciones append-only, consentimientos firmados, firmas y adjuntos; garantizar la inalterabilidad del registro, el acceso exclusivo del profesional tratante y la trazabilidad completa, cumpliendo la Ley 26.529 y la Ley 25.326.

Criterios de la propuesta:

- CA-4.1 El profesional puede crear y consultar la historia clínica de sus pacientes.
- CA-4.2 La ficha gráfica permite indicar la zona afectada y queda guardada en la historia clínica.
- CA-4.3 Solo el profesional autorizado accede a la historia clínica de sus pacientes.

El diseño es **híbrido** (análisis c.2): el núcleo relacional de esta spec guarda lo que se filtra, reporta o protege con reglas propias (diagnósticos, alergias, medicación, antecedentes, procedimientos, derivaciones, consentimientos, firmas, adjuntos, evoluciones), y `hc_respuestas` del anexo B guarda el documento completo del encuentro en JSONB validado contra el JSON Schema de la versión de plantilla.

## 2. Dentro / fuera de alcance

| Dentro                                                        | Fuera                                                            | Lo cubre                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Búsqueda exacta de paciente por documento                     | Listado completo del directorio de pacientes                     | No pedido; minimización                                                            |
| Alta y edición básica de paciente, contactos y responsables   | Foto del paciente                                                | PA-4.4 y almacén de archivos                                                       |
| Historias, encuentros, evoluciones, núcleo clínico relacional | Definición de plantillas, secciones, campos, catálogos y layouts | Anexo B: [plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md)   |
| Proyección de `nucleo_destino` al cerrar el encuentro         | `hc_respuestas`, JSON Schema, `PUT …/respuestas`                 | Anexo B (esta spec solo consume el resultado)                                      |
| Consentimientos firmados, firmas y revocación                 | Textos legales y plantillas de consentimiento                    | Anexo B (`consentimiento_plantillas`)                                              |
| Adjuntos clínicos con consentimiento de fotos                 | Almacén de archivos concreto                                     | PA-4.6                                                                             |
| Catálogo de zonas y afecciones codificadas CIE-10             | —                                                                | Anexo A: [mapa corporal y afecciones](etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| Corrección por nueva entrada referenciada                     | Edición o borrado de asientos clínicos                           | Prohibido por RN-4.3                                                               |
| Auditoría de lecturas y escrituras                            | Acceso de auditoría de terceros                                  | Pregunta existente de roles                                                        |
| Endurecimiento append-only                                    | Acceso del paciente a su propia historia                         | PA-4.7 (A definir por titularidad, Ley 26.529)                                     |
|                                                               | Código interno de afecciones del Colegio                         | Anexo C (solo profesionales; **nunca** visible para el paciente)                   |
|                                                               | Historia compartida entre profesionales                          | Pregunta existente y PA-4.5                                                        |
|                                                               | Migración desde Geblix                                           | Pregunta existente                                                                 |
|                                                               | Videoconsultas                                                   | Fuera del proyecto                                                                 |
|                                                               | Turnos                                                           | Etapa 2                                                                            |

## 3. Roles

Roles finales según la decisión 2026-12-09: `presidencia`, `secretaria`, `tesoreria`, `administrador_institucion`, `profesional`, `paciente` (por tenant), `administrador_plataforma` (sin tenant) y **público**. **No existe el rol `comision`.**

| Rol                       | Qué hace en esta etapa                                                                                                                 | Fuente                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| profesional               | Propio: busca/crea pacientes, abre historias, registra encuentros, evoluciones, consentimientos, firmas y adjuntos                     | Matriz: `historia.leer`/`escribir`/`exportar` en Propio, `consentimiento.registrar`/`revocar` en Propio |
| administrador_institucion | Configura plantillas, catálogos y obligatoriedad **sin ver datos clínicos**                                                            | Matriz: `plantilla_hc.*`, `catalogo_hc.ajustar`                                                         |
| administrador_plataforma  | Plantillas base de plataforma; sin acceso a historias                                                                                  | Matriz: `plantilla_hc.base`                                                                             |
| presidencia               | Sin acceso a datos clínicos                                                                                                            | Matriz: No                                                                                              |
| secretaria                | Sin acceso a datos clínicos                                                                                                            | Matriz: No                                                                                              |
| tesoreria                 | Sin acceso a datos clínicos                                                                                                            | Matriz: No                                                                                              |
| paciente                  | Acceso a su **propia** historia **A definir** (titularidad, Ley 26.529): PA-4.7. **Nunca** al código interno de afecciones del anexo C | Matriz: A definir                                                                                       |
| público                   | Sin acceso                                                                                                                             | Matriz: No                                                                                              |

Un usuario con rol `profesional` sin legajo vinculado por `profesionales.user_id` recibe `403 PROFESIONAL_NO_VINCULADO`.

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-4.1 — Buscar paciente por documento

Traza a CA-4.1.

**Dado** un profesional autenticado y un paciente con DNI `00000000` en el tenant.  
**Cuando** envía `GET /v1/pacientes?documentoTipo=DNI&documentoNumero=00000000`.  
**Entonces** recibe `200 Pagina<PacienteResumen>` con cero o un resultado y existe una fila de auditoría de búsqueda sin documento, nombre ni teléfono en `detalle`.

### HU-4.2 — Alta de paciente

Traza a CA-4.1.

**Dado** un profesional autenticado y un documento no existente.  
**Cuando** envía `POST /v1/pacientes` con `{"documentoNumero":"00000000","nombreCompleto":"Ana Ejemplo","telefono":"+540000000000"}`.  
**Entonces** recibe `201 PacienteResumen`.  
**Y cuando** repite el alta para el mismo documento, **entonces** recibe `409 PACIENTE_EXISTENTE` con extensión `pacienteId`.

### HU-4.3 — Abrir historia

Traza a CA-4.1.

**Dado** un paciente sin historia con ese profesional.  
**Cuando** envía `POST /v1/historias-clinicas` con `{"pacienteId":"<uuid>"}`.  
**Entonces** recibe `201 HistoriaResumen` con el **número visible de historia** (`numeroHistoria`) generado por el servidor.  
**Y cuando** repite la operación, **entonces** recibe `409 HISTORIA_EXISTENTE` con extensión `historiaId`.

### HU-4.4 — Listar historias propias

Traza a CA-4.1.

**Dado** el profesional con historias propias y otro profesional con historias.  
**Cuando** envía `GET /v1/historias-clinicas?limite=50`.  
**Entonces** recibe `200 Pagina<HistoriaResumen>` solo con historias donde él es el profesional.

### HU-4.5 — Entrada de evolución con fichas

Traza a CA-4.1 y CA-4.2.

**Dado** una historia propia.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/entradas` con `{"nota":"Consulta de prueba","fichas":[{"zona":"PIE-TALON","detalle":"Detalle de prueba"}]}`.  
**Entonces** recibe `201 Entrada` con la ficha creada en la misma transacción. Si el mock hace fallar una ficha, la operación no devuelve `201` y los conteos de entradas y fichas quedan iguales a los iniciales.

### HU-4.6 — Ver historia completa

Traza a CA-4.1 y CA-4.2.

**Dado** una historia propia con entradas y fichas.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}?limite=50`.  
**Entonces** recibe `200 HistoriaDetalle` con entradas en orden cronológico y fichas asociadas.  
**Y** queda auditoría `historia.consultar` sin contenido clínico.

### HU-4.7 — Acceso restringido

Traza a CA-4.3.

**Dado** una historia del profesional A.  
**Cuando** el profesional B envía `GET /v1/historias-clinicas/{historiaId}`.  
**Entonces** recibe `404 NO_ENCONTRADO`, no `403`, para no confirmar existencia.  
**Y cuando** secretaría envía la ruta, **entonces** recibe `403 SIN_PERMISO`.  
**Y cuando** no hay token, **entonces** recibe `401 NO_AUTENTICADO`.

### HU-4.8 — Corrección sin alterar el asiento original

Traza a CA-4.1.

**Dado** una entrada propia existente.  
**Cuando** el profesional envía `POST /v1/historias-clinicas/{historiaId}/entradas` con `corrigeEntradaId` de esa entrada y una nueva nota.  
**Entonces** recibe `201`, la fila original conserva los mismos `id`, `nota` y `creadaEn`, sigue existiendo, y la respuesta la marca con `corregidaPor`.  
**Y cuando** `corrigeEntradaId` pertenece a otra historia, **entonces** recibe `422 REFERENCIA_INVALIDA`.

### HU-4.9 — Lectura auditada

Traza a CA-4.3.

**Dado** un profesional autorizado.  
**Cuando** consulta una historia o agrega una entrada.  
**Entonces** existe una fila de auditoría con actor profesional, acción, historia y tenant, sin nota, zona ni detalle clínico.

### HU-4.10 — Abrir un encuentro con la plantilla vigente

Traza a CA-4.1.

**Dado** una historia propia y una versión de plantilla publicada para la especialidad del profesional.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/encuentros` con `{"tipo":"evaluacion_inicial","motivo":"Dolor de prueba","tiempoEvolucion":"2 semanas de prueba","plantillaVersionId":"<uuid>"}`.  
**Entonces** recibe `201 Encuentro` con `estado: "borrador"` y `cerradoEn: null`.  
**Y cuando** la versión está retirada o en borrador, **entonces** recibe `422 PLANTILLA_NO_VIGENTE`.

### HU-4.11 — Cerrar un encuentro lo vuelve inmutable y proyecta el núcleo

Traza a CA-4.1 y CA-4.3.

**Dado** un encuentro propio en `borrador` con `hc_respuestas` completas, firma profesional registrada y campos de plantilla con `nucleo_destino` a `hc_diagnosticos` y `hc_procedimientos`.  
**Cuando** envía `POST /v1/encuentros/{encuentroId}/cerrar`.  
**Entonces** recibe `200 Encuentro` con `estado: "cerrado"` y `cerradoEn` del servidor, y en la **misma transacción** existen las filas proyectadas en `hc_diagnosticos` y `hc_procedimientos` con el `encuentro_id`.  
**Y cuando** intenta `PUT /v1/encuentros/{encuentroId}/respuestas` después del cierre, **entonces** recibe `409 ENCUENTRO_CERRADO`.  
**Y cuando** falta un campo obligatorio, **entonces** recibe `422 RESPUESTAS_INCOMPLETAS` con `errores[]` de punteros JSON (anexo B) y el encuentro sigue en `borrador`.  
**Y cuando** falta la firma del profesional, **entonces** recibe `422 FIRMA_FALTANTE`.

### HU-4.12 — Evolución dentro de un encuentro

Traza a CA-4.1.

**Dado** un encuentro propio cerrado.  
**Cuando** envía `POST /v1/encuentros/{encuentroId}/evoluciones` con `{"nota":"Evolución de prueba"}`.  
**Entonces** recibe `201 Entrada` con `encuentroId` informado, append-only como toda entrada de evolución.

### HU-4.13 — Registrar consentimiento firmado

Traza a CA-4.1.

**Dado** un paciente propio y una versión de plantilla de consentimiento publicada con cláusula de fotografías.  
**Cuando** envía `POST /v1/pacientes/{pacienteId}/consentimientos` con `{"plantillaVersionId":"<uuid>","procedimientos":["onicotomia de prueba"],"autorizaFotos":true,"observaciones":"Observación de prueba"}` y la firma del paciente.  
**Entonces** recibe `201 Consentimiento` con `estado: "vigente"` y la firma asociada en `firmas`.

### HU-4.14 — Consentimiento con responsable (menor o tutor)

Traza a CA-4.1 y Ley 26.529 art. 5 y concordantes.

**Dado** un paciente con un responsable registrado en `pacientes_responsables`.  
**Cuando** registra el consentimiento con `responsableId` y la firma del responsable además o en lugar de la del paciente, según el caso.  
**Entonces** el consentimiento queda `vigente` con `firmante` `responsable` en la firma correspondiente.

### HU-4.15 — Revocar consentimiento

Traza a CA-4.3.

**Dado** un consentimiento `vigente` con `autorizaFotos: true`.  
**Cuando** envía `POST /v1/consentimientos/{consentimientoId}/revocar` con `{"motivo":"Revocación de prueba"}`.  
**Entonces** recibe `200` con `estado: "revocado"` y `revocadoEn` del servidor, el consentimiento original **no se borra ni se edita**, y a partir de ese momento no se admiten adjuntos nuevos amparados en esa autorización.  
**Y cuando** falta el motivo, **entonces** recibe `400` de validación.

### HU-4.16 — Adjunto clínico solo con autorización de fotos

Traza a CA-4.2 y CA-4.3.

**Dado** una historia propia con consentimiento vigente que autoriza fotografías.  
**Cuando** registra un adjunto clínico vinculado a un encuentro.  
**Entonces** recibe `201 AdjuntoClinico`.  
**Y cuando** no existe consentimiento vigente con `autorizaFotos`, **entonces** recibe `422 CONSENTIMIENTO_FOTOS_FALTANTE`.

### HU-4.17 — Administrador sin datos clínicos

Traza a CA-4.3.

**Dado** un usuario con rol `administrador_institucion`.  
**Cuando** envía `GET /v1/historias-clinicas/{historiaId}` o `GET /v1/encuentros/{encuentroId}`.  
**Entonces** recibe `403 SIN_PERMISO` y ninguna respuesta le revela contenido clínico, aunque puede administrar plantillas según el anexo B.

## 5. Reglas de negocio

- RN-4.1 Una historia por `(tenant, paciente, profesional)`. Unicidad de establecimiento sujeta a PA-4.5.
- RN-4.2 Solo el profesional del contexto (`app.current_profesional_id()`) accede. El alcance Propio se implementa en RLS comparando `profesional_id` de la historia con el profesional del contexto.
- RN-4.3 Inalterabilidad: entradas de evolución, fichas, encuentros cerrados, filas del núcleo clínico, consentimientos y firmas **no se editan ni borran**. Corrección de evolución = nueva entrada con `corrige_entrada_id` del mismo profesional y misma historia. Corrección de cualquier otra fila clínica = **anulación** (fila nueva que referencia y deja constancia; nunca UPDATE del contenido).
- RN-4.4 Autoría: cada entrada, encuentro, consentimiento y firma lleva el `profesional_id`/actor y la fecha del servidor. El cliente no envía fecha de asiento ni de cierre.
- RN-4.5 `nota` de 1 a 10.000 caracteres; 0 a 20 fichas por entrada; `zona` es un `catalogo_zonas.codigo` del anexo A; `detalle` máximo 2.000.
- RN-4.6 El profesional puede buscar paciente por documento exacto, crearlo por función DEFINER y editar nombre/teléfono si ya está vinculado. No puede listar todo el directorio. Búsqueda y alta van por funciones DEFINER auditadas.
- RN-4.7 Todas las respuestas de historia, encuentro y paciente llevan `Cache-Control: no-store`.
- RN-4.8 Conservación mínima de 10 años según Ley 26.529 art. 18: sin DELETE para `app_user` y respaldo de largo plazo en PA-0.4.
- RN-4.9 Todas las lecturas y escrituras de historia, encuentro, evolución, consentimiento, firma, adjunto y paciente se auditan, sin contenido clínico en el detalle.
- RN-4.10 Si un profesional pasa a `no_habilitado`, el acceso actualmente sigue permitido porque restringirlo es decisión de negocio no tomada. La restricción queda bloqueada por PA-4.3.
- RN-4.11 **Encuentro borrador → cerrado.** El encuentro nace en `borrador`: admite guardado parcial de `hc_respuestas` (anexo B), fichas y evoluciones. Al cerrarse queda **inmutable** para siempre: no se reabre ni se edita. Los errores de un encuentro cerrado se corrigen en un encuentro o evolución posterior.
- RN-4.12 **Cierre transaccional.** `POST /v1/encuentros/{encuentroId}/cerrar` valida en una sola transacción: (a) esquema completo con `required` de la versión y obligatoriedad endurecida del tenant (anexo B), (b) firma del profesional presente, y (c) materializa en las tablas del núcleo los campos con `nucleo_destino` (`hc_diagnosticos`, `hc_procedimientos`, `hc_derivaciones`, `hc_alergias`, `hc_medicaciones`, `hc_antecedentes`). Si cualquier paso falla, rollback completo y el encuentro sigue en `borrador`.
- RN-4.13 **Número visible de historia.** `historias_clinicas.numero_historia` es un correlativo por tenant generado por el servidor (secuencia por tenant, sin reutilizar números), visible e impreso en la plantilla; es un dato administrativo de correlación, no un identificador de la API.
- RN-4.14 **Consentimiento.** Un consentimiento firmado es inalterable: la revocación es una transición de estado con motivo obligatorio y fecha de servidor, no un borrado. `autorizaFotos` habilita adjuntos clínicos con imágenes solo mientras el consentimiento esté `vigente`. Cuando el paciente es menor o tiene tutor, la firma la realiza el responsable registrado en `pacientes_responsables`, según la configuración de la plantilla de consentimiento (anexo B); la decisión clínica exacta es PA-4.8.
- RN-4.15 **Firma.** Toda firma registra firmante (`paciente`/`responsable`/`profesional`), trazo o imagen, y fecha de servidor. El cierre del encuentro exige firma del profesional que atiende; el consentimiento exige la firma del paciente o responsable.
- RN-4.16 Las tablas clínicas del núcleo llevan las columnas de borrado lógico (`eliminado_en`, `eliminado_por`, `motivo_eliminacion`) **por consistencia de plataforma** (anexo de borrado lógico), pero un trigger anti-borrado impide UPDATE/DELETE en ellas: la corrección es por anulación referenciada, no por eliminación. Las excepciones son `marcas_afeccion_interna` del anexo C, cuya anulación usa borrado lógico con motivo según su propia spec.
- RN-4.17 `pacientes` se amplía con fecha de nacimiento, ocupación y `user_id` opcional (vínculo con el rol `paciente`, para el acceso del titular de PA-4.7). El `user_id` no habilita acceso alguno mientras PA-4.7 esté abierta.
- RN-4.18 El código interno de afecciones del anexo C (`marcas_afeccion_interna`) se enlaza a la historia y opcionalmente al encuentro de este núcleo, pero es un complemento reservado a profesionales: nunca aparece en exportaciones ni accesos del paciente.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `db/migrations/tenant/<timestamp>_etapa4_historia_nucleo.sql` como pack tenant del template (las tablas clínicas son operativas de cada institución desde ADR 0020; los catálogos globales irían en `db/migrations/global/`). La referencia original a `supabase/migrations/` es de la línea legacy, que ya no se aplica. SQL de referencia, no definitivo. Todas las tablas cumplen: `tenant_id uuid NOT NULL` (salvo catálogos de plataforma), FK compuestas `(tenant_id, id)` entre tablas del tenant, índice de cada FK, `ENABLE` y `FORCE ROW LEVEL SECURITY`, políticas por tenant con `(SELECT app.current_tenant_id())` y alcance Propio del profesional tratante, `GRANT` explícito a `app_user` y nada a `anon` ni `authenticated`.

### 6.1 Endurecimiento append-only (conservado)

```sql
REVOKE UPDATE ON public.entradas_historia, public.fichas_graficas, public.historias_clinicas FROM app_user;
```

Entradas de evolución (conservado de la spec original, se agrega `encuentro_id`):

1. `entradas_historia.corrige_entrada_id uuid` con FK compuesta `(tenant_id, historia_id, corrige_entrada_id)` → `(tenant_id, historia_id, id)`, `CHECK (corrige_entrada_id <> id)` e índice.
2. `entradas_historia.encuentro_id uuid` opcional con FK compuesta a `encuentros` (la evolución pertenece a un encuentro o a la historia suelta, como en la spec original).
3. `nota SET NOT NULL` y CHECK de largo.

### 6.2 Ampliación de `pacientes`

```sql
ALTER TABLE public.pacientes
  ADD COLUMN fecha_nacimiento date,
  ADD COLUMN ocupacion text,
  ADD COLUMN user_id uuid; -- vínculo opcional con el rol paciente (RN-4.17), sin efecto de acceso mientras PA-4.7
```

Contactos de emergencia y responsables:

```sql
CREATE TABLE public.pacientes_contactos_emergencia (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  telefono text,
  vinculo text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES public.pacientes(tenant_id, id)
);

CREATE TABLE public.pacientes_responsables (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  nombre_completo text NOT NULL,
  documento_tipo text NOT NULL DEFAULT 'DNI',
  documento_numero text NOT NULL,
  vinculo text NOT NULL, -- tutor, padre/madre, familiar, representante legal (catálogo PA-4.8)
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES public.pacientes(tenant_id, id)
);
```

Estas dos tablas administrativas del paciente sí usan borrado lógico (no son registro clínico); el resto del núcleo clínico tiene trigger anti-borrado (RN-4.16).

### 6.3 Historias y encuentros

```sql
ALTER TABLE public.historias_clinicas
  ADD COLUMN numero_historia bigint; -- correlativo visible por tenant (RN-4.13)
CREATE UNIQUE INDEX historias_numero ON public.historias_clinicas (tenant_id, numero_historia);

CREATE TABLE public.encuentros (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL,
  profesional_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('evaluacion_inicial','control','urgencia')),
  motivo text NOT NULL,
  tiempo_evolucion text,          -- «tiempo de evolución» del motivo de consulta (interfaz común)
  plantilla_version_id uuid,      -- versión publicada vigente al crear (anexo B)
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','cerrado')),
  cerrado_en timestamptz,         -- solo del servidor, al cerrar
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text, -- inertes por trigger anti-borrado
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, profesional_id) REFERENCES public.profesionales(tenant_id, id),
  CHECK ((estado = 'cerrado') = (cerrado_en IS NOT NULL))
);
```

### 6.4 Tablas del núcleo clínico

```sql
CREATE TABLE public.hc_antecedentes (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL,
  encuentro_id uuid,               -- encuentro que lo registró, si aplica
  item_codigo text NOT NULL,       -- ítem del catálogo de condiciones (anexo B)
  ambito text NOT NULL CHECK (ambito IN ('personal','familiar')),
  familiar text,                   -- vínculo del familiar, cuando ambito = familiar
  observacion text,
  anulado_por uuid,                -- corrección por anulación: fila que la anula
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id)
);

CREATE TABLE public.hc_alergias (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  sustancia text NOT NULL, reaccion text,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id)
);

CREATE TABLE public.hc_medicaciones (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  medicamento text NOT NULL, dosis text, frecuencia text,
  vigente boolean NOT NULL DEFAULT true,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id)
);

CREATE TABLE public.hc_diagnosticos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  codigo text NOT NULL,            -- CIE-10 de catalogo_codigos (anexo A)
  version_catalogo text NOT NULL,  -- edición del catálogo usada
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  zona_codigo text,                -- catalogo_zonas.codigo (anexo A)
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES public.encuentros(tenant_id, id)
);

CREATE TABLE public.hc_procedimientos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  procedimiento_codigo text NOT NULL, -- catálogo de procedimientos (anexo B)
  lateralidad text CHECK (lateralidad IN ('izquierdo','derecho')),
  detalle text,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES public.encuentros(tenant_id, id)
);

CREATE TABLE public.hc_derivaciones (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid NOT NULL,
  destino text NOT NULL,           -- ítem del catálogo de derivaciones (anexo B)
  motivo text,
  proximo_control date,
  anulado_por uuid,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES public.encuentros(tenant_id, id)
);
```

### 6.5 Consentimientos, firmas y adjuntos

```sql
CREATE TABLE public.consentimientos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  paciente_id uuid NOT NULL,
  historia_id uuid,
  profesional_id uuid NOT NULL,
  plantilla_version_id uuid NOT NULL, -- consentimiento_plantilla_versiones (anexo B)
  procedimientos jsonb NOT NULL DEFAULT '[]',  -- procedimientos autorizados
  autoriza_fotos boolean NOT NULL,
  responsable_id uuid,             -- pacientes_responsables, cuando firma un tutor/responsable
  observaciones text,              -- «observaciones adicionales» del consentimiento (interfaz común)
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','revocado')),
  revocado_en timestamptz, motivo_revocacion text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, paciente_id) REFERENCES public.pacientes(tenant_id, id),
  FOREIGN KEY (tenant_id, responsable_id) REFERENCES public.pacientes_responsables(tenant_id, id),
  CHECK ((estado = 'revocado') = (revocado_en IS NOT NULL))
);

CREATE TABLE public.firmas (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  encuentro_id uuid,
  consentimiento_id uuid,
  firmante text NOT NULL CHECK (firmante IN ('paciente','responsable','profesional')),
  trazo jsonb,                     -- trazo vectorial capturado en pantalla
  imagen_ref text,                 -- referencia al almacén de archivos (PA-4.6), alternativa al trazo
  firmado_en timestamptz NOT NULL DEFAULT now(), -- servidor
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, encuentro_id) REFERENCES public.encuentros(tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id) REFERENCES public.consentimientos(tenant_id, id),
  CHECK ((encuentro_id IS NOT NULL) <> (consentimiento_id IS NOT NULL)), -- exactamente un destino
  CHECK ((trazo IS NOT NULL) OR (imagen_ref IS NOT NULL))
);

CREATE TABLE public.adjuntos_clinicos (
  tenant_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  historia_id uuid NOT NULL, encuentro_id uuid,
  consentimiento_id uuid NOT NULL, -- consentimiento vigente que autoriza fotos (RN-4.14)
  tipo text NOT NULL,              -- fotografia_clinica, documento (catálogo mínimo, ampliable)
  archivo_ref text NOT NULL,       -- referencia al almacén de archivos (PA-4.6)
  descripcion text,
  eliminado_en timestamptz, eliminado_por uuid, motivo_eliminacion text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, historia_id) REFERENCES public.historias_clinicas(tenant_id, id),
  FOREIGN KEY (tenant_id, consentimiento_id) REFERENCES public.consentimientos(tenant_id, id)
);
```

### 6.6 Trigger anti-borrado y anulación

```sql
CREATE OR REPLACE FUNCTION public.registro_clinico_inmutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'registro clinico inmutable: corrija por anulacion o nueva entrada';
END $$;

-- Se aplica BEFORE UPDATE OR DELETE en: entradas_historia, fichas_graficas, encuentros,
-- hc_antecedentes, hc_alergias, hc_medicaciones, hc_diagnosticos, hc_procedimientos,
-- hc_derivaciones, consentimientos, firmas, adjuntos_clinicos.
```

Excepciones controladas al trigger (implementadas con una segunda función o columnas de control de servicio): la transición `borrador` → `cerrado` del encuentro, la revocación del consentimiento (única actualización permitida, solo de `estado`, `revocado_en` y `motivo_revocacion`, ejecutada por la función de revocación) y las marcas de anulación (`anulado_por`) si se materializan como UPDATE. Decisión de implementación: preferir que la anulación sea una **fila nueva** que referencia la anulada, para no abrir UPDATE. Se documenta en la migración definitiva.

### 6.7 RLS y grants

Para cada tabla clínica:

```sql
ALTER TABLE public.encuentros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encuentros FORCE ROW LEVEL SECURITY;

CREATE POLICY encuentros_profesional ON public.encuentros
  USING (tenant_id = (SELECT app.current_tenant_id())
     AND EXISTS (SELECT 1 FROM public.historias_clinicas h
                 WHERE h.tenant_id = encuentros.tenant_id
                   AND h.id = encuentros.historia_id
                   AND h.profesional_id = (SELECT app.current_profesional_id())))
  WITH CHECK (tenant_id = (SELECT app.current_tenant_id())
     AND profesional_id = (SELECT app.current_profesional_id()));

GRANT SELECT, INSERT ON public.encuentros TO app_user;
-- Sin UPDATE ni DELETE para app_user en tablas clínicas (RN-4.3, RN-4.16).
-- Nada a anon ni a authenticated.
```

La política es RESTRICTIVE en el sentido del anexo de borrado lógico: no existe camino de lectura para otro profesional, roles institucionales ni el rol `paciente` mientras PA-4.7 esté abierta. `consentimientos` admite UPDATE acotado solo mediante la función de revocación SECURITY DEFINER en schema `app` (con `search_path` vacío y `REVOKE` de `PUBLIC`, como manda AGENT.md), que verifica actor, tenant, vínculo y motivo antes de la única transición permitida.

### 6.8 Pacientes: funciones DEFINER (conservado)

- Políticas RESTRICTIVE de `pacientes` para el profesional solo en SELECT y UPDATE, ambas con la condición `EXISTS` de turno o historia con ese profesional. Sin INSERT directo.
- `app.buscar_paciente_por_documento(p_tipo, p_numero)` SECURITY DEFINER devuelve solo `(id, documento_tipo, documento_numero, nombre_completo, telefono)` y se audita.
- `app.registrar_paciente(p_tipo, p_numero, p_nombre, p_telefono) RETURNS uuid` SECURITY DEFINER auditada; documento repetido produce unique violation y la API responde `409 PACIENTE_EXISTENTE` con `pacienteId`.

## 7. Endpoints de la API

Todos requieren rol `profesional` (salvo indicación), throttler `global` y `Cache-Control: no-store`. Los de configuración de plantillas (`GET/POST /v1/plantillas-hc`, `…/versiones`, `…/publicar`, `…/retirar`, `PUT /v1/plantillas-hc/{plantillaId}/obligatoriedad`, catálogos y `PUT /v1/encuentros/{encuentroId}/respuestas`, `GET …/exportacion`) son del **anexo B** y no se repiten acá.

| Método | Ruta                                             | Novedad                          |
| ------ | ------------------------------------------------ | -------------------------------- |
| GET    | `/v1/pacientes`                                  | búsqueda exacta por documento    |
| POST   | `/v1/pacientes`                                  | alta por función DEFINER         |
| PATCH  | `/v1/pacientes/{pacienteId}`                     | datos básicos y contactos        |
| GET    | `/v1/historias-clinicas`                         | listado propio por cursor        |
| POST   | `/v1/historias-clinicas`                         | alta, genera `numeroHistoria`    |
| GET    | `/v1/historias-clinicas/{historiaId}`            | detalle, lectura auditada        |
| POST   | `/v1/historias-clinicas/{historiaId}/entradas`   | evolución suelta con fichas      |
| POST   | `/v1/historias-clinicas/{historiaId}/encuentros` | abre encuentro en `borrador`     |
| GET    | `/v1/encuentros/{encuentroId}`                   | detalle del encuentro            |
| POST   | `/v1/encuentros/{encuentroId}/cerrar`            | cierre inmutable + proyección    |
| POST   | `/v1/encuentros/{encuentroId}/evoluciones`       | evolución vinculada al encuentro |
| POST   | `/v1/pacientes/{pacienteId}/consentimientos`     | registra consentimiento firmado  |
| POST   | `/v1/consentimientos/{consentimientoId}/revocar` | revoca con motivo                |

DTOs:

`PacienteResumen` (conservado, ampliado): `id`, `documentoTipo` (default DNI), `documentoNumero` (DNI 7 u 8 dígitos), `nombreCompleto` (2 a 200), `telefono` (E.164 opcional), `fechaNacimiento` opcional, `ocupacion` opcional.

`PacienteAlta`: `documentoTipo` opcional, `documentoNumero` requerido, `nombreCompleto` requerido, `telefono`, `fechaNacimiento`, `ocupacion` opcionales.

`PacienteCambios`: `nombreCompleto`, `telefono`, `fechaNacimiento`, `ocupacion` opcionales, con al menos uno presente.

`HistoriaAlta`: `pacienteId` uuid requerido.

`HistoriaResumen`: `id`, `numeroHistoria`, `paciente: {id,nombreCompleto,documentoNumero}`, `creadaEn`, `ultimaEntradaEn`.

`EncuentroAlta`: `tipo` requerido (`evaluacion_inicial`/`control`/`urgencia`), `motivo` requerido (1 a 2.000), `tiempoEvolucion` opcional (máx. 200), `plantillaVersionId` uuid requerido.

`Encuentro`: `id`, `historiaId`, `tipo`, `motivo`, `tiempoEvolucion`, `plantillaVersionId`, `estado`, `cerradoEn|null`, `creadoEn`, y en detalle las colecciones del núcleo proyectadas (`diagnosticos`, `procedimientos`, `derivaciones`, `evoluciones`) más la referencia a `hc_respuestas` del anexo B.

`EntradaAlta` (evolución): `nota` requerida (1 a 10.000), `fichas` array opcional de `{zona, detalle?}` (0 a 20; `zona` = código de `catalogo_zonas`), `corrigeEntradaId` uuid opcional. En evolución de encuentro puede incluir `dolor` 0–10 y campos bilaterales según la plantilla de evolución (anexo B): el núcleo los guarda en la nota estructurada de la plantilla, no en columnas fijas, salvo `nota`.

`Entrada`: `id`, `nota`, `creadaEn`, `encuentroId|null`, `corrigeEntradaId|null`, `corregidaPor`, `fichas: [{id,zona,detalle}]`.

`HistoriaDetalle`: `id`, `numeroHistoria`, `paciente`, `entradas: Pagina<Entrada>`, `encuentros: Pagina<EncuentroResumen>`.

`ConsentimientoAlta`: `plantillaVersionId` requerido, `procedimientos` array de texto (0 a 30), `autorizaFotos` booleano requerido, `responsableId` uuid opcional (debe ser responsable del paciente), `observaciones` opcional (máx. 2.000), `firma` requerida: `{firmante, trazo|imagenRef}`.

`Consentimiento`: `id`, `pacienteId`, `estado`, `autorizaFotos`, `procedimientos`, `responsableId|null`, `observaciones`, `firmas`, `creadoEn`, `revocadoEn|null`, `motivoRevocacion|null`.

`RevocacionAlta`: `motivo` requerido (1 a 500).

Fichas de endpoints:

- `GET /v1/pacientes`: query `documentoTipo` y `documentoNumero` ambos requeridos; 200 con 0 o 1 resultado.
- `POST /v1/pacientes`: 201 mediante `app.registrar_paciente`; `409 PACIENTE_EXISTENTE` con `pacienteId`; 400 por validación.
- `PATCH /v1/pacientes/{pacienteId}`: 200; 404 si no está vinculado al profesional.
- `POST /v1/historias-clinicas`: body `{pacienteId}`; 201 con `numeroHistoria`; `409 HISTORIA_EXISTENTE` con `historiaId`; `422 REFERENCIA_INVALIDA`.
- `POST /v1/historias-clinicas/{historiaId}/encuentros`: 201 `Encuentro` en `borrador`; 404 historia ajena; `422 PLANTILLA_NO_VIGENTE` si la versión no está publicada.
- `GET /v1/encuentros/{encuentroId}`: 200; 404 uniforme si ajeno o inexistente; lectura auditada.
- `POST /v1/encuentros/{encuentroId}/cerrar`: 200 con `estado cerrado`; `409 ENCUENTRO_CERRADO` si ya estaba cerrado; `422 RESPUESTAS_INCOMPLETAS` con `errores[]` de punteros JSON (formato del anexo B); `422 FIRMA_FALTANTE`; materialización de `nucleo_destino` en la misma transacción (RN-4.12).
- `POST /v1/encuentros/{encuentroId}/evoluciones`: 201 `Entrada` con `encuentroId`; `409 ENCUENTRO_CERRADO` no aplica: la evolución posterior a consultas sí puede agregarse según plantilla de evolución del anexo B; la decisión de si el encuentro cerrado admite evoluciones nuevas o estas exigen un encuentro nuevo es PA-4.9.
- `POST /v1/pacientes/{pacienteId}/consentimientos`: 201; `422 REFERENCIA_INVALIDA` si el responsable no corresponde al paciente o la versión no está publicada; exige firma.
- `POST /v1/consentimientos/{consentimientoId}/revocar`: 200; 404 uniforme si ajeno; `409 CONSENTIMIENTO_YA_REVOCADO`.

### Cambios al contrato `docs/openapi/v1.yaml`

Los cambios efectivos al contrato se aplican en la rama de implementación de cada etapa (esta rama no toca el YAML). Se prevén: `listPacientes`, `createPaciente`, `updatePaciente`, `getHistoria`, `createEntrada`, `createEncuentro`, `getEncuentro`, `cerrarEncuentro`, `createEvolucion`, `createConsentimiento`, `revocarConsentimiento`; completar schemas de `listHistorias` y `createHistoria`; quitar `POST /v1/historias-clinicas/{historiaId}/fichas` (`createFicha`) porque la ficha pertenece a una entrada; agregar los schemas de esta sección y `Pagina`/`Problema` si faltaran.

## 8. Validaciones y errores

| Campo             | Regla                                                                 |
| ----------------- | --------------------------------------------------------------------- |
| documentoTipo     | mayúsculas, default DNI                                               |
| documentoNumero   | DNI exactamente 7 u 8 dígitos normalizados                            |
| nombreCompleto    | 2 a 200                                                               |
| telefono          | E.164 opcional                                                        |
| fechaNacimiento   | fecha pasada, edad resultante 0 a 120 años                            |
| peso              | si la plantilla lo pide: número 0,5 a 500 kg (validación del esquema) |
| estatura          | si la plantilla lo pide: número 30 a 250 cm (validación del esquema)  |
| dolor             | escala entera 0–10 (tipo `escala` del anexo B)                        |
| tipo de encuentro | enum `evaluacion_inicial`/`control`/`urgencia`                        |
| motivo            | 1 a 2.000                                                             |
| tiempoEvolucion   | máx. 200                                                              |
| fechas clínicas   | ISO 8601; `proximoControl` no puede ser pasada al momento del alta    |
| nota              | 1 a 10.000 caracteres                                                 |
| fichas            | 0 a 20 por entrada; `zona` = `catalogo_zonas.codigo` existente        |
| detalle           | máximo 2.000                                                          |
| corrigeEntradaId  | entrada del mismo profesional y misma historia                        |
| lateralidad       | enum `izquierdo`/`derecho` donde aplique                              |
| autorizaFotos     | booleano requerido, nunca por defecto                                 |
| motivo revocación | 1 a 500                                                               |

Errores `application/problem+json` (formato de etapa 0):

| Código                        | Status | Cuándo                                                                                                                   |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| PROFESIONAL_NO_VINCULADO      | 403    | rol profesional sin legajo vinculado; definido en etapa 1                                                                |
| PACIENTE_EXISTENTE            | 409    | documento ya registrado en tenant                                                                                        |
| HISTORIA_EXISTENTE            | 409    | ya existe historia para paciente/profesional                                                                             |
| REFERENCIA_INVALIDA           | 422    | paciente, entrada de corrección, responsable o versión inválida                                                          |
| PLANTILLA_NO_VIGENTE          | 422    | versión de plantilla no publicada (borrador o retirada)                                                                  |
| ENCUENTRO_CERRADO             | 409    | escritura o cierre sobre encuentro cerrado                                                                               |
| RESPUESTAS_INCOMPLETAS        | 422    | faltan obligatorios al cerrar; `errores[]` con punteros JSON como `/pulso_pedio/derecho`; el encuentro sigue en borrador |
| RESPUESTAS_INVALIDAS          | 400    | `PUT …/respuestas` con un valor fuera del esquema; `errores[]` con punteros JSON (anexo B)                               |
| FIRMA_FALTANTE                | 422    | cierre sin firma del profesional, o consentimiento sin firma                                                             |
| CONSENTIMIENTO_FOTOS_FALTANTE | 422    | adjunto con imagen sin consentimiento vigente que autorice fotos                                                         |
| CONSENTIMIENTO_YA_REVOCADO    | 409    | revocación repetida                                                                                                      |
| NO_ENCONTRADO                 | 404    | historia/paciente/encuentro inexistente o ajeno                                                                          |
| SIN_PERMISO                   | 403    | rol sin acceso                                                                                                           |
| NO_AUTENTICADO                | 401    | sin token válido                                                                                                         |

## 9. Seguridad y privacidad

### Marco legal

**Ley 26.529** (derechos del paciente, art. 2 y 12 a 19): confidencialidad (RLS por profesional tratante, 404 uniforme, administrador sin datos clínicos), integridad e inalterabilidad (append-only, trigger anti-borrado, cierre inmutable, corrección por anulación), autenticidad (autoría de servidor, firmas con fecha), titularidad (el paciente es titular de su historia: acceso propio pendiente de PA-4.7; copia al paciente PA-4.1), conservación (10 años mínimo, RN-4.8) y recuperabilidad (backups, PA-0.4).

**Ley 25.326** (protección de datos personales, arts. 2, 7, 8 y 9): los datos de salud son **datos sensibles**; se aplican minimización (búsqueda exacta, sin listado del directorio), finalidad (el dato clínico solo se usa para la atención), consentimiento informado registrado y revocable (`consentimientos`), y prohibición de cesión (ningún endpoint expone datos clínicos fuera del profesional tratante).

**Cifrado en reposo (notas):** la base se apoya en el cifrado de disco del proveedor gestionado. El cifrado a nivel de columna para notas clínicas y el cifrado del almacén de adjuntos son decisiones pendientes (PA-4.2, PA-4.6): no se implementan sin diseño de custodia de claves. Ninguna clave ni secreto se versiona.

### Amenazas y mitigaciones

| Amenaza                                             | Mitigación concreta                                            | Test                                       |
| --------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------ |
| Acceso a datos de salud de otro profesional         | RLS por profesional, roles y 404 uniforme                      | `test/rls/historias.rls-spec.ts`           |
| Acceso de roles institucionales                     | matriz No y RLS; administrador solo configuración              | `test/rls/historias.rls-spec.ts`           |
| Escalamiento por rol combinado                      | `profesional_id` sale de legajo vinculado, no del rol          | `test/e2e/historia-authz.e2e-spec.ts`      |
| IDOR por ids de historia/encuentro/entrada          | FK compuestas y RLS                                            | `test/e2e/historias.e2e-spec.ts`           |
| Enumeración de pacientes por DNI                    | búsqueda exacta, solo profesional, función auditada            | `test/e2e/pacientes.e2e-spec.ts`           |
| Alteración de asientos                              | REVOKE UPDATE/DELETE, trigger anti-borrado, cierre inmutable   | `test/rls/historia-append-only.spec.ts`    |
| Edición de un encuentro cerrado                     | 409 + trigger                                                  | `test/e2e/encuentros.e2e-spec.ts`          |
| Adjuntos sin consentimiento                         | FK a consentimiento + validación de vigencia y `autorizaFotos` | `test/e2e/adjuntos.e2e-spec.ts`            |
| Datos clínicos en cache                             | `no-store`                                                     | test e2e de headers                        |
| Contenido clínico en logs/auditoría                 | logging prohibido y auditoría sin valores                      | `test/unit/auditoria.spec.ts`              |
| Exposición en branches/backups                      | previews sin datos reales, dumps cifrados                      | revisión operativa                         |
| Acceso del paciente al código interno de afecciones | anexo C nunca expone marcas al rol paciente                    | `test/rls/afecciones-internas.rls-spec.ts` |

### Auditoría sin datos clínicos

Siguiendo el anexo de auditoría: toda lectura (`historia.consultar`, `encuentro.consultar`) y escritura (`historia.crear`, `encuentro.crear`, `encuentro.cerrar`, `evolucion.crear`, `consentimiento.registrar`, `consentimiento.revocar`, `adjunto.registrar`, búsqueda y alta de paciente) genera fila con actor, tenant, ip, user_agent, método, ruta plantilla, resultado y status. El `detalle` solo lleva ids y nombres de campos: **nunca** nota, motivo, zona, diagnóstico, observaciones ni documento del paciente. Las denegaciones 401/403 también se registran.

## 10. Requisitos no funcionales

| Requisito           | Objetivo propuesto                          |
| ------------------- | ------------------------------------------- |
| Abrir historia      | p95 ≤ 300 ms con 50 entradas                |
| Abrir encuentro     | p95 ≤ 400 ms con respuestas                 |
| Escritura           | p95 ≤ 500 ms                                |
| Cierre de encuentro | p95 ≤ 1.500 ms (transacción con proyección) |
| Disponibilidad      | 99,5 % mensual propuesta                    |
| Auditoría           | 100 % de accesos y escrituras               |
| RPO                 | según ventana de Neon, PA-0.4               |
| RTO                 | ≤ 4 horas propuesto                         |

## 11. Estrategia de tests

- Unit: validación de zona/nota/enums/rangos (dolor 0–10, peso, estatura, fechas), regla de corrección en misma historia, transición borrador→cerrado sin re-apertura.
- Integración/RLS: profesional B no ve datos de A; UPDATE/DELETE rechazados en tablas clínicas; corrección cruzada rechazada por FK; `administrador_institucion` sin lectura clínica; revocación solo por la función autorizada; adjunto sin consentimiento de fotos rechazado.
- E2E: cada HU-4.x.
- Contrato: operations y schemas.
- Seguridad: 404 uniforme para ajena/inexistente, secretaría 403, `no-store`, auditoría en lecturas sin contenido clínico.
- Cierre transaccional: mock que falla en la materialización de `nucleo_destino` deja el encuentro en `borrador` y sin filas del núcleo.
- Propiedades si PA-0.7: para secuencias generadas de altas, cierres y correcciones, la cantidad de entradas solo crece y ninguna entrada existente cambia.

## 12. Dependencias

- Etapa 0 (plataforma, auditoría, borrado lógico, usuarios y permisos), etapa 1 para legajo vinculado al usuario y etapa 2 por la tabla `pacientes`.
- Anexo A (catálogos de zonas y CIE-10), anexo B (plantillas, `hc_respuestas`, validación de esquema, exportación), anexo C (marcas enlazadas a historia/encuentro).
- Frontend `/profesional/mis-pacientes` y `/panel/historia-clinica`, que no debe abrir historias ajenas.

## 13. Riesgos y mitigaciones

| Riesgo                                       | Mitigación                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| Contenido clínico indeleble por error        | corrección por nueva entrada/anulación y capacitación                     |
| Necesidad legal de exportar historia         | PA-4.1 antes de operación real                                            |
| Clave de cifrado mal custodiada si se agrega | PA-4.2; no implementar sin diseño                                         |
| Historia compartida cambia modelo            | PA-4.5 y pregunta existente                                               |
| Acceso tras baja de habilitación ambiguo     | estado actual documentado y tarea bloqueada por PA-4.3                    |
| Cierre parcial con proyección inconsistente  | transacción única con rollback completo (RN-4.12)                         |
| Revocación de fotos con adjuntos ya cargados | no se admiten adjuntos nuevos; el destino de los existentes es PA-4.10    |
| Almacén de adjuntos sin definir              | PA-4.6 bloquea fotos reales; las firmas usan trazo o referencia pendiente |

## 14. Preguntas abiertas

Dentro de esta spec (no se inventan decisiones clínicas):

- PA-4.1: copia/exportación de historia al paciente dentro de 48 h ([preguntas abiertas](../preguntas-abiertas.md#legal-y-datos-personales)).
- PA-4.2: cifrado a nivel de columna y custodia de clave.
- PA-4.3: acceso si el profesional queda `no_habilitado`.
- PA-4.4: foto del paciente y momento de carga.
- PA-4.5: unicidad de historia y establecimiento.
- PA-4.6: almacén de archivos para adjuntos y firmas en imagen (proveedor, cifrado, retención).
- PA-4.7: acceso del paciente a su propia historia (titularidad, Ley 26.529): alcance, canal y qué partes se muestran. **Nunca** incluye el código interno de afecciones del anexo C. Hoy: denegado.
- PA-4.8: menores y pacientes con tutor: qué firma exige cada caso y catálogo de vínculos de `pacientes_responsables` (consultar a María C. Pardo y al Colegio).
- PA-4.9: si un encuentro cerrado admite evoluciones posteriores o cada evolución exige un encuentro nuevo de tipo `control`.
- PA-4.10: destino de los adjuntos existentes cuando se revoca la autorización de fotografías.
- Existentes: [catálogo de zonas, historia compartida y Geblix](../preguntas-abiertas.md#historia-clinica).

## 15. Desglose de tareas

| Tarea  | Trabajo                                                                                                | Terminado cuando                                                              |
| ------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| T-4.1  | Migración append-only y corrección                                                                     | UPDATE/DELETE fallan por privilegio y FK de corrección aplica                 |
| T-4.2  | Pacientes: búsqueda, alta y edición (+ ampliación de campos)                                           | HU-4.1 y HU-4.2 pasan                                                         |
| T-4.3  | Historias: alta y listado con `numeroHistoria`                                                         | HU-4.3 y HU-4.4 pasan                                                         |
| T-4.4  | Entradas de evolución con fichas atómicas                                                              | HU-4.5 pasa                                                                   |
| T-4.5  | Detalle de historia y auditoría de lectura                                                             | HU-4.6 y HU-4.9 pasan                                                         |
| T-4.6  | Correcciones                                                                                           | HU-4.8 pasa                                                                   |
| T-4.7  | Contrato YAML                                                                                          | `openapi:diff` sin diferencias implementadas                                  |
| T-4.8  | Restricción por no habilitado                                                                          | Bloqueada por PA-4.3                                                          |
| T-4.9  | Exportación/copia al paciente                                                                          | Bloqueada por PA-4.1                                                          |
| T-4.10 | Cifrado de columna                                                                                     | Bloqueada por PA-4.2                                                          |
| T-4.11 | Foto del paciente                                                                                      | Bloqueada por PA-4.4                                                          |
| T-4.12 | Migración del núcleo: encuentros, hc\_\*, consentimientos, firmas, adjuntos, trigger anti-borrado, RLS | Migración aplica en Postgres 16/18 local y políticas verificadas en tests RLS |
| T-4.13 | Contactos de emergencia y responsables                                                                 | CRUD básico dentro de `PATCH /v1/pacientes` con tests                         |
| T-4.14 | Encuentros: abrir, consultar y cerrar con proyección `nucleo_destino`                                  | HU-4.10, HU-4.11 pasan (coordinado con anexo B)                               |
| T-4.15 | Evoluciones vinculadas a encuentro                                                                     | HU-4.12 pasa                                                                  |
| T-4.16 | Consentimientos: registro con firma y revocación                                                       | HU-4.13, HU-4.14 y HU-4.15 pasan                                              |
| T-4.17 | Adjuntos clínicos con validación de autorización de fotos                                              | HU-4.16 pasa; bloqueada por PA-4.6 para almacén real                          |
| T-4.18 | Acceso del paciente a su historia                                                                      | Bloqueada por PA-4.7                                                          |

## Notas de interoperabilidad FHIR

Notas orientativas, sin implementar: no hay exportación FHIR en esta etapa; el mapeo guía el diseño y el `fhir_path` opcional de los campos de plantilla (anexo B).

| Núcleo                               | Recurso FHIR orientativo                    | Comentario                                             |
| ------------------------------------ | ------------------------------------------- | ------------------------------------------------------ |
| `pacientes`                          | `Patient`                                   | identificador = documento                              |
| `encuentros`                         | `Encounter`                                 | `tipo` de visita, `cerrado` = `finished`               |
| `hc_diagnosticos`, `hc_antecedentes` | `Condition` (CIE-10), `FamilyMemberHistory` | antecedente familiar = historia familiar               |
| examen y respuestas de plantilla     | `Observation`                               | con componente de lateralidad y zona                   |
| `hc_alergias`                        | `AllergyIntolerance`                        | sustancia y reacción                                   |
| `hc_medicaciones`                    | `MedicationStatement`                       | medicación habitual                                    |
| `hc_procedimientos`                  | `Procedure`                                 | procedimientos del catálogo                            |
| `consentimientos`                    | `Consent`                                   | incluye autorización de fotos y revocación             |
| `adjuntos_clinicos`                  | `DocumentReference` / `Media`               | referencia al almacén (PA-4.6)                         |
| `firmas`, profesional                | `Practitioner`                              | datos del perfil del profesional, nunca impresos fijos |

## Diagramas

### ER del núcleo relacional

```mermaid
erDiagram
    tenants ||--o{ pacientes : tiene
    pacientes ||--o{ pacientes_contactos_emergencia : "contactos"
    pacientes ||--o{ pacientes_responsables : "responsables"
    pacientes ||--o{ historias_clinicas : "historias"
    profesionales ||--o{ historias_clinicas : "atiende"
    historias_clinicas ||--o{ encuentros : "encuentros"
    encuentros ||--o{ entradas_historia : "evoluciones"
    historias_clinicas ||--o{ entradas_historia : "evoluciones sueltas"
    entradas_historia ||--o{ entradas_historia : "corrige"
    entradas_historia ||--o{ fichas_graficas : "fichas"
    historias_clinicas ||--o{ hc_antecedentes : "antecedentes"
    historias_clinicas ||--o{ hc_alergias : "alergias"
    historias_clinicas ||--o{ hc_medicaciones : "medicacion"
    encuentros ||--o{ hc_diagnosticos : "diagnosticos cie10"
    encuentros ||--o{ hc_procedimientos : "procedimientos"
    encuentros ||--o{ hc_derivaciones : "derivaciones"
    pacientes ||--o{ consentimientos : "consentimientos"
    pacientes_responsables ||--o{ consentimientos : "firma responsable"
    consentimientos ||--o{ firmas : "firmas"
    encuentros ||--o{ firmas : "firma profesional"
    consentimientos ||--o{ adjuntos_clinicos : "ampara fotos"
    historias_clinicas ||--o{ adjuntos_clinicos : "adjuntos"
    historias_clinicas ||--o{ marcas_afeccion_interna : "marcas (anexo C)"
```

(`hc_respuestas`, `plantillas_hc` y demás tablas de configuración: ver ER del anexo B. `marcas_afeccion_interna`: anexo C. Catálogos `catalogo_zonas`/`catalogo_codigos`: anexo A.)

### Estados del encuentro y del consentimiento

```mermaid
stateDiagram-v2
    direction LR
    state Encuentro {
        [*] --> borrador: POST encuentros
        borrador --> cerrado: POST cerrar (valida esquema + firma,\nmaterializa nucleo_destino, transacción única)
        cerrado --> [*]: inmutable para siempre
    }
    state Consentimiento {
        [*] --> vigente: POST consentimientos (con firma)
        vigente --> revocado: POST revocar (motivo obligatorio)
        revocado --> [*]: se conserva, no se edita ni borra
    }
```

### Secuencia del flujo de atención

```mermaid
sequenceDiagram
    actor P as Profesional
    participant API
    participant DB as Base (RLS, app_user)
    participant AUD as Auditoría

    P->>API: GET /v1/pacientes?documento...
    API->>DB: app.buscar_paciente_por_documento()
    DB-->>API: 0 o 1 paciente
    API->>AUD: búsqueda auditada (sin datos)
    API-->>P: 200 Pagina

    P->>API: POST /v1/historias-clinicas {pacienteId}
    API->>DB: insert historia + numero_historia
    API-->>P: 201 HistoriaResumen

    P->>API: POST .../encuentros {tipo, motivo, plantillaVersionId}
    API->>DB: insert encuentro (borrador)
    API-->>P: 201 Encuentro

    loop Guardado parcial (anexo B)
        P->>API: PUT /v1/encuentros/{id}/respuestas
        API->>DB: upsert hc_respuestas validado por esquema
    end

    P->>API: firma profesional + POST /v1/encuentros/{id}/cerrar
    API->>DB: transacción: valida esquema required + firma,
    API->>DB: materializa nucleo_destino en hc_diagnosticos/hc_procedimientos/...
    API->>DB: update estado=cerrado, cerrado_en=now()
    API->>AUD: encuentro.cerrar (sin datos clínicos)
    API-->>P: 200 Encuentro cerrado e inmutable

    P->>API: POST /v1/pacientes/{id}/consentimientos (con firma)
    API->>DB: insert consentimiento vigente + firma
    API-->>P: 201 Consentimiento
```
