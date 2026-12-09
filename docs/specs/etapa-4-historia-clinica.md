# Etapa 4 — Historia clínica digital

Estado: especificada, sin implementar.  
Fecha: 2026-12-08.

Anexos: [A — mapa corporal y afecciones codificadas con CIE-10](etapa-4-anexo-mapa-corporal-y-afecciones.md), [B — plantillas configurables](etapa-4-anexo-b-plantillas-configurables.md) y [C — código interno de afecciones del Colegio](etapa-4-anexo-c-codigo-interno-afecciones.md), complementario del CIE-10.  
Referencias: [roadmap de la etapa](../roadmap/etapa-4-historia-clinica.md), [backlog](../backlog/etapa-4.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [etapa 2](etapa-2-agenda-de-turnos.md), [roles y permisos](../roles-y-permisos.md).

## 1. Objetivo y alcance

Permitir al profesional crear y consultar historias clínicas de sus pacientes, registrar entradas con nota y fichas gráficas, corregir mediante nuevas entradas y garantizar que solo el profesional autorizado acceda.

Criterios de la propuesta:

- CA-4.1 El profesional puede crear y consultar la historia clínica de sus pacientes.
- CA-4.2 La ficha gráfica permite indicar la zona afectada y queda guardada en la historia clínica.
- CA-4.3 Solo el profesional autorizado accede a la historia clínica de sus pacientes.

## 2. Dentro / fuera de alcance

| Dentro                                    | Fuera                                        | Lo cubre                                                                           |
| ----------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------- |
| Búsqueda exacta de paciente por documento | Listado completo del directorio de pacientes | No pedido; minimización                                                            |
| Alta y edición básica de nombre/teléfono  | Foto del paciente                            | PA-4.4 y almacén de archivos                                                       |
| Historias propias, entradas y fichas      | Catálogo de zonas y afecciones codificadas   | Anexo A: [mapa corporal y afecciones](etapa-4-anexo-mapa-corporal-y-afecciones.md) |
| Corrección por nueva entrada referenciada | Edición o borrado de asientos                | Prohibido por RN-4.3                                                               |
| Auditoría de lecturas y escrituras        | Acceso de auditoría de terceros              | Pregunta existente de roles                                                        |
| Endurecimiento append-only                | Exportación/copia para paciente              | PA-4.1                                                                             |
|                                           | Historia compartida entre profesionales      | Pregunta existente y PA-4.5                                                        |
|                                           | Migración desde Geblix                       | Pregunta existente                                                                 |
|                                           | Videoconsultas                               | Fuera del proyecto                                                                 |
|                                           | Turnos                                       | Etapa 2                                                                            |

## 3. Roles

| Rol         | Qué hace en esta etapa                                                  | Fuente                             |
| ----------- | ----------------------------------------------------------------------- | ---------------------------------- |
| profesional | Propio: busca/crea pacientes, abre y escribe historias de sus pacientes | Matriz: historia y ficha en Propio |
| presidencia | Sin acceso                                                              | Matriz: No                         |
| secretaria  | Sin acceso                                                              | Matriz: No                         |
| tesoreria   | Sin acceso                                                              | Matriz: No                         |
| paciente    | Sin acceso a la API de historia                                         | Matriz: No                         |
| público     | Sin acceso                                                              | Matriz: No                         |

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
**Entonces** recibe `201 HistoriaResumen`.  
**Y cuando** repite la operación, **entonces** recibe `409 HISTORIA_EXISTENTE` con extensión `historiaId`.

### HU-4.4 — Listar historias propias

Traza a CA-4.1.

**Dado** el profesional con historias propias y otro profesional con historias.  
**Cuando** envía `GET /v1/historias-clinicas?limite=50`.  
**Entonces** recibe `200 Pagina<HistoriaResumen>` solo con historias donde él es el profesional.

### HU-4.5 — Entrada con fichas

Traza a CA-4.1 y CA-4.2.

**Dado** una historia propia.  
**Cuando** envía `POST /v1/historias-clinicas/{historiaId}/entradas` con `{"nota":"Consulta de prueba","fichas":[{"zona":"Zona de prueba","detalle":"Detalle de prueba"}]}`.  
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

## 5. Reglas de negocio

- RN-4.1 Una historia por `(tenant, paciente, profesional)`. Unicidad de establecimiento sujeta a PA-4.5.
- RN-4.2 Solo el profesional del contexto (`app.current_profesional_id()`) accede.
- RN-4.3 Inalterabilidad: entradas y fichas no se editan ni borran. Corrección = nueva entrada con `corrige_entrada_id` del mismo profesional y misma historia.
- RN-4.4 Autoría: cada entrada lleva `profesional_id` y `created_at` del servidor. El cliente no envía fecha de asiento.
- RN-4.5 `nota` de 1 a 10.000 caracteres; 0 a 20 fichas por entrada; `zona` de 1 a 100 con letras, números, espacios y signos básicos; `detalle` máximo 2.000.
- RN-4.6 El profesional puede buscar paciente por documento exacto, crearlo por función DEFINER y editar nombre/teléfono si ya está vinculado. No puede listar todo el directorio. Búsqueda y alta van por funciones DEFINER auditadas.
- RN-4.7 Todas las respuestas de historia y paciente llevan `Cache-Control: no-store`.
- RN-4.8 Conservación mínima de 10 años según Ley 26.529 art. 18: sin DELETE para `app_user` y respaldo de largo plazo en PA-0.4.
- RN-4.9 Todas las lecturas y escrituras de historia, entrada, ficha y paciente se auditan.
- RN-4.10 Si un profesional pasa a `no_habilitado`, el acceso actualmente sigue permitido porque restringirlo es decisión de negocio no tomada. La restricción queda bloqueada por PA-4.3.

## 6. Cambios al modelo de datos

Migración nueva sugerida: `supabase/migrations/<timestamp>_etapa4_historia_inalterable.sql`.

Cambios:

```sql
REVOKE UPDATE ON public.entradas_historia, public.fichas_graficas, public.historias_clinicas FROM app_user;
```

La migración inicial había otorgado UPDATE. Los triggers `set_updated_at` pueden quedar porque no disparan sin UPDATE.

Entradas:

1. Agregar `entradas_historia.corrige_entrada_id uuid`.
2. Agregar `UNIQUE (tenant_id, historia_id, id)` para permitir una FK compuesta que exija misma historia.
3. Agregar FK compuesta `(tenant_id, historia_id, corrige_entrada_id)` que referencia `(tenant_id, historia_id, id)` de `entradas_historia`.
4. `CHECK (corrige_entrada_id <> id)`.
5. Índice para la FK.
6. `nota SET NOT NULL` y CHECK de largo. Seguro si la tabla está vacía; si no, la migración falla a propósito.

Pacientes:

- Políticas RESTRICTIVE de `pacientes` para el profesional solo en SELECT y UPDATE, ambas con la condición `EXISTS` de turno o historia con ese profesional. Sin INSERT directo: `INSERT ... RETURNING` exige que la fila nueva pase la política SELECT y el profesional todavía no está vinculado a ella.
- La búsqueda exacta por documento no abre SELECT general: función `app.buscar_paciente_por_documento(p_tipo, p_numero)` SECURITY DEFINER que devuelve solo `(id, documento_tipo, documento_numero, nombre_completo, telefono)` y se audita.
- El alta usa `app.registrar_paciente(p_tipo, p_numero, p_nombre, p_telefono) RETURNS uuid` SECURITY DEFINER y se audita. Si el documento ya existe, la función produce unique violation y la API responde `409 PACIENTE_EXISTENTE` con `pacienteId` obtenido mediante la función de búsqueda.
- Las políticas existentes de historias, entradas y fichas se mantienen.

Toda tabla nueva futura cumple tenant NOT NULL, FK compuestas, índices, ENABLE/FORCE RLS, política por tenant, grants explícitos a `app_user` y nada a `anon`/`authenticated`.

## 7. Endpoints de la API

Todos requieren rol `profesional`, throttler `global` y `Cache-Control: no-store`.

| Método | Ruta                                           | Novedad                |
| ------ | ---------------------------------------------- | ---------------------- |
| GET    | `/v1/pacientes`                                | nuevo, búsqueda exacta |
| POST   | `/v1/pacientes`                                | nuevo                  |
| PATCH  | `/v1/pacientes/{pacienteId}`                   | nuevo                  |
| GET    | `/v1/historias-clinicas`                       | agrega schema          |
| POST   | `/v1/historias-clinicas`                       | agrega body/response   |
| GET    | `/v1/historias-clinicas/{historiaId}`          | nuevo                  |
| POST   | `/v1/historias-clinicas/{historiaId}/entradas` | nuevo                  |

DTOs:

`PacienteResumen`:

| Campo           | Tipo          | Regla                 |
| --------------- | ------------- | --------------------- |
| id              | uuid          | requerido en response |
| documentoTipo   | string        | default DNI           |
| documentoNumero | string        | DNI 7 u 8 dígitos     |
| nombreCompleto  | string        | 2 a 200               |
| telefono        | string o null | E.164 si existe       |

`PacienteAlta`: `documentoTipo` opcional, `documentoNumero` requerido, `nombreCompleto` requerido, `telefono` opcional.

`PacienteCambios`: `nombreCompleto` y `telefono` opcionales, con al menos uno presente.

`HistoriaAlta`: `pacienteId` uuid requerido.

`HistoriaResumen`: `id`, `paciente: {id,nombreCompleto,documentoNumero}`, `creadaEn`, `ultimaEntradaEn`.

`EntradaAlta`: `nota` requerida, `fichas` array opcional de `{zona, detalle?}`, `corrigeEntradaId` uuid opcional.

`Entrada`: `id`, `nota`, `creadaEn`, `corrigeEntradaId|null`, `corregidaPor`, `fichas: [{id,zona,detalle}]`.

`HistoriaDetalle`: `id`, `paciente`, `entradas: Pagina<Entrada>`.

Fichas de endpoints:

- `GET /v1/pacientes`: query `documentoTipo` y `documentoNumero` ambos requeridos; 200 con 0 o 1 resultado.
- `POST /v1/pacientes`: 201 mediante `app.registrar_paciente`; `409 PACIENTE_EXISTENTE` con `pacienteId`; 400 por validación.
- `PATCH /v1/pacientes/{pacienteId}`: solo `nombreCompleto` y `telefono`; 200; 404 si no está vinculado al profesional.
- `GET /v1/historias-clinicas`: paginación por cursor; 200 `Pagina<HistoriaResumen>`.
- `POST /v1/historias-clinicas`: body `{pacienteId}`; 201; `409 HISTORIA_EXISTENTE` con `historiaId`; `422 REFERENCIA_INVALIDA`.
- `GET /v1/historias-clinicas/{historiaId}`: 200 `HistoriaDetalle`; 404 uniforme si ajena o inexistente; lectura auditada.
- `POST /v1/historias-clinicas/{historiaId}/entradas`: 201 `Entrada`; 404 si historia ajena; 422 si corrección inválida.

### Cambios al contrato `docs/openapi/v1.yaml`

Agregar `listPacientes`, `createPaciente`, `updatePaciente`, `getHistoria`, `createEntrada`. Completar schemas de `listHistorias` y `createHistoria`. Quitar `POST /v1/historias-clinicas/{historiaId}/fichas` (`createFicha`) porque la ficha pertenece a una entrada y se crea junto con ella. Mantener `Ficha` como ítem de `EntradaAlta`. Agregar `PacienteResumen`, `PacienteAlta`, `PacienteCambios`, `HistoriaAlta`, `HistoriaResumen`, `HistoriaDetalle`, `Entrada`, `EntradaAlta`, `Pagina` y `Problema`.

## 8. Validaciones y errores

| Campo            | Regla                                          |
| ---------------- | ---------------------------------------------- |
| documentoTipo    | mayúsculas, default DNI                        |
| documentoNumero  | DNI exactamente 7 u 8 dígitos normalizados     |
| nombreCompleto   | 2 a 200                                        |
| telefono         | E.164 opcional                                 |
| nota             | 1 a 10.000 caracteres                          |
| fichas           | 0 a 20 por entrada                             |
| zona             | 1 a 100 caracteres permitidos                  |
| detalle          | máximo 2.000                                   |
| corrigeEntradaId | entrada del mismo profesional y misma historia |

| Código                   | Status | Cuándo                                                    |
| ------------------------ | ------ | --------------------------------------------------------- |
| PROFESIONAL_NO_VINCULADO | 403    | rol profesional sin legajo vinculado; definido en etapa 1 |
| PACIENTE_EXISTENTE       | 409    | documento ya registrado en tenant                         |
| HISTORIA_EXISTENTE       | 409    | ya existe historia para paciente/profesional              |
| REFERENCIA_INVALIDA      | 422    | paciente o entrada de corrección inválida                 |
| NO_ENCONTRADO            | 404    | historia/paciente inexistente o ajeno                     |
| SIN_PERMISO              | 403    | rol sin acceso                                            |

## 9. Seguridad y privacidad

| Amenaza                                     | Mitigación concreta                                   | Test                                    |
| ------------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| Acceso a datos de salud de otro profesional | RLS por profesional, roles y 404 uniforme             | `test/rls/historias.rls-spec.ts`        |
| Escalamiento por rol combinado              | `profesional_id` sale de legajo vinculado, no del rol | `test/e2e/historia-authz.e2e-spec.ts`   |
| IDOR por ids de historia/entrada            | FK compuestas y RLS                                   | `test/e2e/historias.e2e-spec.ts`        |
| Enumeración de pacientes por DNI            | búsqueda exacta, solo profesional, función auditada   | `test/e2e/pacientes.e2e-spec.ts`        |
| Alteración de asientos                      | REVOKE UPDATE/DELETE en base                          | `test/rls/historia-append-only.spec.ts` |
| Datos clínicos en cache                     | `no-store`                                            | test e2e de headers                     |
| Contenido clínico en logs/auditoría         | logging prohibido y auditoría sin valores             | `test/unit/auditoria.spec.ts`           |
| Exposición en branches/backups              | previews sin datos reales, dumps cifrados             | revisión operativa                      |
| Acceso institucional indebido               | matriz No y RLS                                       | `test/rls/historias.rls-spec.ts`        |

Marco legal: Ley 25.326 arts. 2, 7, 8 y 9. Ley 26.529 arts. 2, 12, 13, 14, 15, 16, 17, 18 y 19. Integridad, autenticidad, inalterabilidad, perdurabilidad y recuperabilidad se implementan con autoría de servidor, append-only, RLS, auditoría y backups. Copia al paciente en 48 h: PA-4.1. Cifrado de columna: PA-4.2. Unicidad: PA-4.5.

## 10. Requisitos no funcionales

| Requisito      | Objetivo propuesto            |
| -------------- | ----------------------------- |
| Abrir historia | p95 ≤ 300 ms con 50 entradas  |
| Escritura      | p95 ≤ 500 ms                  |
| Disponibilidad | 99,5 % mensual propuesta      |
| Auditoría      | 100 % de accesos y escrituras |
| RPO            | según ventana de Neon, PA-0.4 |
| RTO            | ≤ 4 horas propuesto           |

## 11. Estrategia de tests

- Unit: validación de zona/nota y regla de corrección en misma historia.
- Integración/RLS: profesional B no ve datos de A; UPDATE/DELETE rechazados; corrección cruzada rechazada por FK.
- E2E: cada HU.
- Contrato: operations y schemas.
- Seguridad: 404 uniforme para ajena/inexistente, secretaría 403, `no-store`, auditoría en lecturas.
- Propiedades si PA-0.7: para secuencias generadas de altas y correcciones, la cantidad de entradas solo crece y ninguna entrada existente cambia.

## 12. Dependencias

- Etapa 0, etapa 1 para legajo vinculado al usuario y etapa 2 por la tabla `pacientes`.
- Frontend `/profesional/mis-pacientes` y `/panel/historia-clinica`, que no debe abrir historias ajenas.

Inconsistencias con el frontend:

- Foto como identificador: bloqueada por almacén; PA-4.4.
- Teléfono como identificador: sí se soporta en paciente.
- `POST /v1/historias-clinicas` coincide conceptualmente.
- Fichas por entrada en backend vs posibles fichas por historia en frontend.

## 13. Riesgos y mitigaciones

| Riesgo                                       | Mitigación                                             |
| -------------------------------------------- | ------------------------------------------------------ |
| Contenido clínico indeleble por error        | corrección por nueva entrada y capacitación            |
| Necesidad legal de exportar historia         | PA-4.1 antes de operación real                         |
| Clave de cifrado mal custodiada si se agrega | PA-4.2; no implementar sin diseño                      |
| Historia compartida cambia modelo            | PA-4.5 y pregunta existente                            |
| Acceso tras baja de habilitación ambiguo     | estado actual documentado y tarea bloqueada por PA-4.3 |

## 14. Preguntas abiertas

- [PA-4.1](../preguntas-abiertas.md#legal-y-datos-personales): copia de historia al paciente dentro de 48 h.
- [PA-4.2](../preguntas-abiertas.md#legal-y-datos-personales): cifrado a nivel de columna y custodia de clave.
- [PA-4.3](../preguntas-abiertas.md#historia-clinica): acceso si el profesional queda `no_habilitado`.
- [PA-4.4](../preguntas-abiertas.md#historia-clinica): foto del paciente y momento de carga.
- [PA-4.5](../preguntas-abiertas.md#historia-clinica): unicidad de historia y establecimiento.
- Existentes: [catálogo de zonas, historia compartida y Geblix](../preguntas-abiertas.md#historia-clinica).

## 15. Desglose de tareas

| Tarea  | Trabajo                                    | Terminado cuando                                              |
| ------ | ------------------------------------------ | ------------------------------------------------------------- |
| T-4.1  | Migración append-only y corrección         | UPDATE/DELETE fallan por privilegio y FK de corrección aplica |
| T-4.2  | Pacientes: búsqueda, alta y edición        | HU-4.1 y HU-4.2 pasan                                         |
| T-4.3  | Historias: alta y listado                  | HU-4.3 y HU-4.4 pasan                                         |
| T-4.4  | Entradas con fichas atómicas               | HU-4.5 pasa                                                   |
| T-4.5  | Detalle de historia y auditoría de lectura | HU-4.6 y HU-4.9 pasan                                         |
| T-4.6  | Correcciones                               | HU-4.8 pasa                                                   |
| T-4.7  | Contrato YAML                              | `openapi:diff` sin diferencias implementadas                  |
| T-4.8  | Restricción por no habilitado              | Bloqueada por PA-4.3                                          |
| T-4.9  | Exportación/copia al paciente              | Bloqueada por PA-4.1                                          |
| T-4.10 | Cifrado de columna                         | Bloqueada por PA-4.2                                          |
| T-4.11 | Foto del paciente                          | Bloqueada por PA-4.4                                          |
