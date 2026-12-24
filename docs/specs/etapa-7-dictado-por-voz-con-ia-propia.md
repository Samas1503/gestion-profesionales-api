# Etapa 7 — Dictado por voz de la historia clínica con IA propia

> **Planificada — no implementar hasta su aprobación. Etapa futura posterior a la etapa 6.**

Estado al 2026-12-24: planificada, sin implementar. Fecha de especificación inicial: 2026-12-14; cotejo documental 2026-12-24.

Referencias: [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md), [ADR 0025](../adr/0025-dictado-por-voz-con-ia-propia-post-etapa-6.md), [etapa 4 — historia clínica](etapa-4-historia-clinica.md), [anexo de Google Calendar](etapa-2-anexo-google-calendar.md), [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md), [roles y permisos](../roles-y-permisos.md) y [plan de specs](plan-specs-etapas.md#tanda-2026-12-14-reunión-del-1312-con-el-colegio).

## 1. Qué es esta etapa

Decisión de la reunión del 2026-12-13: el dictado de la historia clínica no forma parte de las primeras etapas. Se evalúa como una etapa futura, **después de la etapa 6**, con la IA propia de cada profesional.

La regla central es «trae tu propia IA»: cada profesional conecta y paga su propia suscripción del servicio de IA que elija entre los soportados. La plataforma no compra una suscripción institucional compartida ni usa una credencial del Colegio para todos. El costo se documenta solo como «requiere un servicio pago, a definir por separado»; este repositorio no registra montos ni condiciones comerciales.

La salida de la IA nunca entra sola a la historia clínica. La transcripción llega como **borrador** y el profesional la revisa, la edita si corresponde y la confirma o la descarta. La autoría clínica sigue siendo humana. Una vez incorporada y cerrada según las reglas de la etapa 4, la entrada queda append-only e inmutable como cualquier otra parte de la historia.

### Decisiones ya cerradas

- Etapa futura posterior a la etapa 6; no se implementa antes de aprobación explícita.
- Modelo «trae tu propia IA»: cada profesional conecta y paga su propia suscripción entre los servicios soportados.
- No se usa una suscripción institucional compartida ni una credencial única del Colegio.
- La transcripción llega como borrador revisable; ninguna salida de IA entra directamente a la historia oficial.
- La autoría clínica y la confirmación son humanas; el cierre respeta la inmutabilidad de la etapa 4.
- No hay diagnóstico, codificación ni sugerencia clínica automatizada como objetivo de esta etapa.
- Las credenciales se cifran en reposo y nunca se exponen por API, logs, auditoría ni frontend.
- La auditoría registra operaciones y resultados, nunca audio, transcripción ni contenido clínico.
- Los permisos conceptuales son `integracion_ia.conectar` y `dictado.usar`, ambos de alcance propio del profesional.

### Pendientes antes de cualquier implementación

- **PA-7.1:** servicio o servicios soportados, tipo de credencial, sincronía, retención, ubicación de datos, subprocessors, uso para entrenamiento, seguridad y evaluación contractual.
- **PA-7.2:** consentimiento del paciente, texto, canal, evidencia, revocación y menores/responsables.
- Diseño final de retención temporal de audio, vencimiento/eliminación de borradores y custodia de claves de producción.
- Contrato, modelo físico, endpoints definitivos y criterios verificables después de implementar la etapa 4.

Este documento es solo un plan funcional y de seguridad. No hay código, endpoints implementados, migraciones, tablas, seeds ni integración con proveedores. Tampoco reemplaza la evaluación legal y de privacidad previa a la aprobación.

## 2. Objetivo previsto

Cuando se apruebe, permitir que el profesional dicte durante o después de un encuentro y reciba una transcripción como borrador dentro del flujo de la historia clínica, reduciendo carga de escritura sin debilitar:

- la confidencialidad de los datos de salud;
- la revisión y autoría humana;
- la inmutabilidad del registro clínico cerrado;
- el aislamiento por tenant y el alcance Propio del profesional;
- la auditoría completa sin contenido clínico.

## 3. Alcance funcional previsto

| Dentro previsto                                                            | Fuera previsto                                                         | Estado                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------- |
| Conexión, estado, reconexión y desconexión de la IA propia del profesional | Suscripción institucional compartida o credencial única del Colegio    | Descartado por la reunión |
| Dictado durante o después del encuentro                                    | Dictado automático permanente o escucha oculta                         | Fuera                     |
| Transcripción como borrador revisable                                      | Diagnóstico automatizado, sugerencia clínica o codificación automática | Fuera                     |
| Confirmación humana para incorporar el texto al borrador clínico           | Inserción directa de salida de IA en la historia sin revisión          | Prohibido                 |
| Cifrado en reposo de credenciales del profesional                          | Exposición de credenciales por API, logs, auditoría o frontend         | Prohibido                 |
| Auditoría de operaciones y denegaciones                                    | Audio, transcripciones o contenido clínico en auditoría                | Prohibido                 |
| Evaluación de transferencia de datos al procesador de IA                   | Contrato, evaluación y configuración final del proveedor               | PA-7.1                    |
| Registro del consentimiento del paciente para ser dictado/procesado        | Texto legal, canal y momento exactos del consentimiento                | PA-7.2                    |
| Integración con el borrador de encuentro o entrada de la etapa 4           | Cambiar la inmutabilidad de la etapa 4                                 | Prohibido                 |
| Manual de operación y capacitación posterior                               | Implementación antes de aprobación                                     | Bloqueado                 |

## 4. Dependencias y orden

1. La etapa 4 tiene que estar implementada y operativa: pacientes, historias, encuentros, borradores, cierre e inmutabilidad.
2. La etapa 6 tiene que estar resuelta o al menos no bloquear operativamente el orden de entrega, porque la reunión ubicó esta función después de ella.
3. La infraestructura de custodia de claves tiene que estar definida para producción antes de guardar credenciales reales.
4. PA-7.1 y PA-7.2 tienen que estar cerradas antes de escribir el contrato final y las migraciones.

Mientras tanto no se implementa nada. Toda referencia técnica de esta spec es conceptual.

## 5. Roles y permisos previstos

Permisos fijados por la interfaz común de la tanda 2026-12-14. No existen en la matriz implementada. Además, al 2026-12-24 `permisos.etapa` y el tipo `FilaMatriz["etapa"]` solo admiten etapas 0 a 6: antes de incorporar estos permisos habrá que ampliar deliberadamente esa cota junto con la migración de la etapa aprobada.

| Permiso                   | Acción                                                      | P   | S   | T   | AI  | Prof   | Pac | AP  | Púb |
| ------------------------- | ----------------------------------------------------------- | --- | --- | --- | --- | ------ | --- | --- | --- |
| `integracion_ia.conectar` | Conectar, ver estado, reconectar o desconectar la IA propia | No  | No  | No  | No  | Propio | No  | No  | No  |
| `dictado.usar`            | Dictar y revisar el borrador de una entrada                 | No  | No  | No  | No  | Propio | No  | No  | No  |

- **Propio** significa que la conexión, el dictado y el borrador pertenecen al profesional del contexto y a historias propias, con RLS además del guard de permisos.
- Ningún rol institucional ve credenciales, audio, transcripciones ni borradores del profesional.
- `administrador_plataforma` tampoco accede al contenido clínico ni a las credenciales operativas.
- Si una tarea operativa futura requiere contexto `sistema` —por ejemplo, un worker de transcripción— ese contexto no se expone como rol de usuario y sigue sujeto a minimización, auditoría y RLS diseñada al aprobar la etapa.

## 6. Flujo previsto

### 6.1 Conexión de la IA propia

1. El profesional elige un servicio soportado. La lista de servicios, capacidades requeridas y modalidades de credenciales es **PA-7.1**.
2. La plataforma registra solo la metadata mínima de la conexión: proveedor, estado, cuenta o identificador opaco si el proveedor lo requiere, fecha y errores técnicos acotados.
3. El secreto o credencial del profesional se guarda únicamente cifrado. Nunca se devuelve por API ni se muestra después de cargado.
4. El profesional puede consultar el estado (`sin_conexion`, `conectada`, `requiere_reconexion`, `desconectada` como conjunto propuesto), reconectar, rotar credenciales o desconectar.
5. Al desconectar, la plataforma deja de usar la credencial, intenta revocarla si el proveedor lo permite y elimina el material operativo según el ciclo de vida definido. Los detalles dependen del proveedor de PA-7.1, pero la regla mínima es no conservar secretos innecesarios.

### 6.2 Dictado y transcripción

1. El profesional inicia el dictado de forma explícita durante o después del encuentro. La interfaz tiene que mostrar cuándo se está grabando.
2. Antes de usar el dictado con un paciente, debe existir el consentimiento requerido. Alcance, texto, canal, prueba y revocación son **PA-7.2**.
3. El audio se envía al servicio de IA del profesional usando la credencial cifrada de ese profesional. La llamada se hace del lado servidor o por un flujo seguro equivalente; las credenciales no pasan al navegador.
4. La respuesta llega como texto borrador. Si el servicio devuelve estructura adicional —por ejemplo segmentos temporales o confianza— se evalúa su utilidad y privacidad al cerrar PA-7.1; no se guarda por defecto si no aporta al flujo clínico.
5. El borrador queda asociado al profesional, a la historia y, cuando corresponda, al encuentro en borrador. No cambia el estado clínico por sí solo.
6. Si el proveedor falla, la historia clínica existente no se altera y la carga manual sigue disponible. Los reintentos no pueden duplicar borradores ni perder la trazabilidad mínima del error.

### 6.3 Revisión, edición y confirmación

1. El profesional lee el borrador completo antes de confirmarlo.
2. Puede editarlo antes de incorporarlo al encuentro o entrada en borrador.
3. Al confirmar, el texto aprobado pasa por las mismas validaciones, autoría, firma y cierre de la etapa 4 que una entrada redactada manualmente.
4. Mientras el encuentro siga en borrador, se aplican las reglas de edición de borrador de la etapa 4. Cuando el encuentro se cierra, no hay edición ni borrado: cualquier corrección posterior es una entrada o anulación nueva según RN-4.3.
5. Si el profesional descarta el borrador, ese texto no se convierte en registro clínico. La conservación o eliminación del borrador descartado se define al aprobar la etapa, con criterio de minimización.

## 7. Historias de usuario preliminares

### HU-7.1 — Conectar la IA propia

**Dado** un profesional autenticado con legajo vinculado y un servicio soportado.  
**Cuando** inicia la conexión de su IA y completa la configuración de credenciales.  
**Entonces** la conexión queda registrada para ese profesional con estado `conectada`, sin exponer el secreto en la respuesta.  
**Y** queda auditoría de conexión sin credenciales ni datos clínicos.

### HU-7.2 — Credencial solo del profesional

**Dado** la conexión del profesional A.  
**Cuando** el profesional B consulta el estado o intenta usar esa integración.  
**Entonces** recibe `404 NO_ENCONTRADO` si la ruta representa una integración ajena y `403 SIN_PERMISO` si no tiene el permiso requerido, sin confirmar existencia ni filtrar metadata.  
**Y** una consulta con contexto del profesional B no devuelve filas por RLS.

### HU-7.3 — Dictado produce un borrador

**Dado** un profesional autorizado, una historia propia de `Ana Ejemplo` y consentimiento válido según PA-7.2.  
**Cuando** dicta una evolución de prueba y la transcripción se recibe correctamente.  
**Entonces** se crea un borrador asociado a la historia o encuentro, marcado como no confirmado.  
**Y** la historia oficial no cambia todavía.

### HU-7.4 — Confirmación humana incorpora el texto

**Dado** un borrador de dictado no confirmado.  
**Cuando** el profesional lo revisa, lo edita y confirma.  
**Entonces** el texto aprobado se incorpora al borrador clínico de la etapa 4 con autoría del profesional.  
**Y** al cerrar el encuentro queda sujeto a la misma inmutabilidad que cualquier registro manual.

### HU-7.5 — Nada entra sin revisión

**Dado** una transcripción generada por IA.  
**Cuando** el profesional no la confirma.  
**Entonces** no existe entrada clínica oficial derivada de esa transcripción.  
**Y** ningún proceso automático la convierte en diagnóstico, evolución, procedimiento ni código CIE-10.

### HU-7.6 — Descarte del borrador

**Dado** un borrador de dictado incorrecto.  
**Cuando** el profesional lo descarta.  
**Entonces** el borrador queda marcado o eliminado según el diseño final, sin formar parte de la historia oficial.  
**Y** la auditoría registra solo el descarte, sin el texto.

### HU-7.7 — Sin consentimiento no hay dictado

**Dado** una historia propia sin el consentimiento requerido por PA-7.2.  
**Cuando** el profesional intenta iniciar un dictado.  
**Entonces** recibe `422 CONSENTIMIENTO_DICTADO_FALTANTE` —código preliminar— y no se envía audio al proveedor.

### HU-7.8 — Auditoría sin contenido clínico

**Dado** un profesional que conecta, dicta, revisa y confirma un borrador.  
**Cuando** se consulta la auditoría.  
**Entonces** existen eventos de conexión, dictado, transcripción, revisión/confirmación y errores con actor, tenant, recurso e ids técnicos.  
**Y** ningún evento contiene audio, transcripción, nota clínica, documento, nombre del paciente ni credenciales.

## 8. Criterios de aceptación preliminares

- CA-7.1 Cada profesional configura una integración propia; no existe una credencial institucional compartida para el dictado.
- CA-7.2 Las credenciales se cifran en reposo y nunca se exponen por API, logs, auditoría ni frontend.
- CA-7.3 El profesional puede dictar y recibir una transcripción como borrador dentro de una historia propia.
- CA-7.4 Ninguna salida de IA entra a la historia oficial sin revisión y confirmación humana.
- CA-7.5 Una vez cerrado el encuentro, el texto confirmado cumple la inmutabilidad y corrección de la etapa 4.
- CA-7.6 Sin consentimiento del paciente conforme a PA-7.2 no se procesa audio.
- CA-7.7 Toda operación queda auditada sin contenido clínico ni secretos.
- CA-7.8 Un profesional no puede leer ni usar la integración, el audio, la transcripción o el borrador de otro profesional.

## 9. Reglas previstas

- RN-7.1 `integracion_ia.conectar` y `dictado.usar` son permisos de alcance **Propio** del profesional.
- RN-7.2 La IA no es autora clínica: el autor del contenido confirmado es el profesional que revisa y firma según la etapa 4.
- RN-7.3 La salida de IA no crea diagnósticos, códigos, procedimientos, indicaciones ni afecciones por sí sola.
- RN-7.4 Toda escritura confirmada entra por el flujo normal de la etapa 4; no hay una puerta trasera de inserción clínica.
- RN-7.5 El cierre de un encuentro vuelve inmutable el contenido confirmado; corrección posterior solo por nueva entrada o anulación.
- RN-7.6 Las credenciales no se muestran después de cargadas. Una rotación reemplaza el material cifrado anterior sin exponerlo.
- RN-7.7 La desconexión impide nuevos dictados con esa integración y dispara revocación/eliminación del secreto cuando el proveedor lo permita.
- RN-7.8 La indisponibilidad del servicio de IA no bloquea el registro manual de la historia clínica.
- RN-7.9 La grabación siempre es una acción visible e intencional del profesional; no hay escucha en segundo plano.
- RN-7.10 Toda respuesta que incluya borradores o datos de historia usa `Cache-Control: no-store`.
- RN-7.11 La auditoría registra operaciones y resultados, nunca contenido.
- RN-7.12 No se versionan valores de costo ni condiciones comerciales. La existencia de costo se documenta como «requiere un servicio pago, a definir por separado».

## 10. Seguridad, privacidad y auditoría

### 10.1 Credenciales del profesional

Se adopta como referencia el patrón ya elegido para Google Calendar en el [anexo de Google Calendar](etapa-2-anexo-google-calendar.md#8-cifrado-de-tokens) y en [ADR 0019](../adr/0019-google-calendar-por-profesional-y-cifrado-de-tokens.md):

- cifrado envelope con DEK aleatoria por conexión;
- AES-256-GCM con nonce aleatorio para cada secreto;
- datos autenticados asociados (AAD) ligados a tenant, profesional, conexión, proveedor y tipo de secreto, para que un ciphertext copiado a otro contexto no sea válido;
- KEK fuera de la base, en KMS o secret manager para producción;
- secretos efímeros solo en memoria cuando haga falta usarlos;
- prohibición de derivar claves de DNI, matrícula, email u otros datos personales;
- `version_clave` o mecanismo equivalente para rotación;
- revocación y eliminación del material operativo al desconectar, dentro de lo que permita el proveedor.

La API nunca devuelve el secreto, ciphertext, claves envueltas ni material de verificación reusable. Tampoco permite que el navegador llame al proveedor con credenciales del profesional si eso expone el secreto. La implementación exacta depende de PA-7.1, pero estas garantías no se relajan.

### 10.2 Datos sensibles de salud

El audio y la transcripción pueden contener datos sensibles de salud. Se aplican:

- **Ley 25.326:** los datos de salud son datos sensibles; se requiere finalidad específica, minimización, seguridad y evaluación de cualquier cesión o transferencia.
- **Ley 26.529:** la información clínica es confidencial; la historia pertenece al paciente y el profesional responsable debe preservar autenticidad, integridad y confidencialidad.

Antes de aprobar la etapa hay que evaluar al proveedor como procesador o destinatario de datos: ubicación, transferencia internacional si la hubiera, subprocessors, retención, entrenamiento de modelos, medidas de seguridad, eliminación y contrato. No se elige un servicio sin esa evaluación. PA-7.1 incluye esta revisión.

### 10.3 Consentimiento del paciente

El consentimiento para dictado y procesamiento por el servicio de IA es **PA-7.2**. Deben definirse como mínimo:

- si se integra al consentimiento clínico existente o es específico;
- texto y momento de información al paciente;
- canal y evidencia suficiente;
- revocación y efectos sobre dictados futuros y borradores aún no confirmados;
- tratamiento de menores o personas con responsable;
- si el consentimiento cubre solo la transcripción o también retenciones temporales exigidas por el proveedor.

Sin esa definición no se implementa ni se usa con pacientes reales.

### 10.4 Retención de audio: decisión de diseño propuesta

**Propuesta a validar al aprobar la etapa:** la plataforma no retiene el audio una vez que la transcripción fue recibida y asociada al borrador. El audio existe solo de forma transitoria para procesar o transmitir la solicitud.

Si el proveedor elegido exige procesamiento asincrónico o reintentos que hagan inevitable una copia temporal:

- se almacena cifrada y fuera de respuestas de API;
- se borra automáticamente al completarse la transcripción o al vencer una retención mínima configurable;
- el valor concreto de esa retención se define con PA-7.1 y la evaluación legal;
- ninguna retención temporal habilita reproducción por otros roles;
- los borradores descartados no conservan audio asociado.

Esta propuesta privilegia minimización sobre reutilización. El profesional no debería usar el sistema como archivo de grabaciones. Si el Colegio o el responsable piden conservar audio por evidencia o calidad, esa sería una decisión distinta que exigiría revisión legal y de seguridad antes de implementarse.

### 10.5 Borradores y minimización

La transcripción sin confirmar también es dato sensible mientras exista. El diseño final debe definir:

- si se guarda como respuesta parcial del encuentro, como objeto separado de dictado o ambos;
- vencimiento de borradores abandonados;
- eliminación o anonimización al descartar;
- trazabilidad mínima de que una salida de IA fue revisada.

La trazabilidad de auditoría no exige conservar el texto completo de borradores descartados. Si se conservan por una necesidad clínica o legal, debe justificarse y protegerse como parte de la historia en borrador.

### 10.6 RLS y aislamiento

- Las tablas operativas futuras pertenecen al schema tenant según ADR 0020.
- Toda fila lleva `tenant_id`, CHECK fijo, FK compuestas donde corresponda, RLS habilitada y forzada, y grants mínimos a `app_user`.
- La conexión y los dictados se filtran por `profesional_id` del contexto además del tenant.
- Ninguna credencial se guarda en control plane.
- Un profesional ajeno recibe el mismo resultado que un recurso inexistente cuando corresponda, para no confirmar existencia.

### 10.7 Auditoría sin contenido clínico

Eventos mínimos propuestos:

| Evento                                      | Qué puede registrar                                                                            | Qué nunca registra                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| conexión, reconexión, rotación, desconexión | actor, tenant, proveedor, estado, id interno, resultado                                        | secreto, ciphertext, token, claves                              |
| inicio y fin de dictado                     | actor, tenant, historia/encuentro por id, estado técnico, duración aproximada si hiciera falta | audio, transcripción, datos del paciente                        |
| resultado de transcripción                  | éxito/error acotado, proveedor, id de dictado                                                  | texto transcrito, confianza asociada a contenido, payload crudo |
| revisión, confirmación, descarte            | actor, recurso, fecha, resultado                                                               | contenido confirmado o descartado                               |
| denegaciones y errores de permiso           | actor, ruta plantilla, status                                                                  | metadata de conexión ajena                                      |

La ruta y la auditoría usan ids internos, no documento ni nombre del paciente. Los payloads crudos del proveedor no se registran si pueden contener audio, texto clínico o identificadores innecesarios.

## 11. Modelo conceptual previsto (no crear)

Solo para orientar la spec final. Ninguna tabla se crea ahora.

```mermaid
erDiagram
  PROFESIONALES ||--o{ INTEGRACIONES_IA : "conecta (conceptual)"
  INTEGRACIONES_IA ||--o{ INTEGRACIONES_IA_SECRETOS : "material cifrado (conceptual)"
  HISTORIAS_CLINICAS ||--o{ DICTADOS : "recibe borradores (conceptual)"
  ENCUENTROS |o--o{ DICTADOS : "contexto opcional (conceptual)"
  INTEGRACIONES_IA ||--o{ DICTADOS : "procesa con (conceptual)"

  INTEGRACIONES_IA {
    uuid tenant_id
    uuid profesional_id
    text proveedor
    text estado
    timestamptz conectada_en
    timestamptz desconectada_en
  }

  INTEGRACIONES_IA_SECRETOS {
    uuid tenant_id
    uuid integracion_id
    bytea secreto_cifrado
    bytea clave_datos_envuelta
    text version_clave
    text tipo_secreto
  }

  DICTADOS {
    uuid tenant_id
    uuid historia_id
    uuid encuentro_id
    uuid profesional_id
    uuid integracion_id
    text estado
    text origen_borrador
    timestamptz iniciado_en
    timestamptz transcrito_en
    timestamptz confirmado_en
    timestamptz descartado_en
  }
```

Notas:

- Los nombres son provisorios.
- `INTEGRACIONES_IA_SECRETOS` representa material cifrado, no un secreto legible.
- `DICTADOS` no implica retener audio. Si hubiera copia temporal, tendría ubicación y ciclo de vida separados.
- El texto de la transcripción podría no vivir en `DICTADOS` si se integra directamente como borrador de la etapa 4. Esto se decide en la spec final, después de PA-7.1 y de la implementación real de la etapa 4.
- No hay endpoints definitivos ni cambios de OpenAPI en esta etapa planificada; la orientación conceptual no vinculante está en la sección 12.

## 12. Endpoints y cambios al contrato conceptuales

No se cambia `docs/openapi/v1.yaml` desde esta etapa planificada. Si la etapa se aprueba, primero hay que incorporar las operaciones elegidas con `x-implementado: false` y después sincronizarlas con la implementación real. Las rutas siguientes son **orientación conceptual no vinculante** porque PA-7.1 todavía no define proveedor, modo de credencial ni sincronía de transcripción.

| Método | Ruta conceptual                                | Acceso conceptual                | operationId conceptual |
| ------ | ---------------------------------------------- | -------------------------------- | ---------------------- |
| GET    | `/v1/integraciones/ia/conexion`                | `integracion_ia.conectar` propio | `getConexionIa`        |
| POST   | `/v1/integraciones/ia/conexion`                | `integracion_ia.conectar` propio | `upsertConexionIa`     |
| DELETE | `/v1/integraciones/ia/conexion`                | `integracion_ia.conectar` propio | `deleteConexionIa`     |
| POST   | `/v1/historias-clinicas/{historiaId}/dictados` | `dictado.usar` propio            | `createDictado`        |
| GET    | `/v1/dictados/{dictadoId}`                     | `dictado.usar` propio            | `getDictado`           |
| POST   | `/v1/dictados/{dictadoId}/confirmar`           | `dictado.usar` propio            | `confirmarDictado`     |
| POST   | `/v1/dictados/{dictadoId}/descartar`           | `dictado.usar` propio            | `descartarDictado`     |

Criterios de contrato que no dependen del proveedor:

- `POST /v1/integraciones/ia/conexion` es solo una forma posible: según PA-7.1 puede convertirse en inicio/callback OAuth, carga de una credencial del profesional o ambas. Nunca devuelve la credencial ni la expone al navegador después de cargada.
- `POST …/dictados` exige `Idempotency-Key`; si la carga de audio es directa, por multipart o por URL de subida del proveedor se decide al cerrar PA-7.1, pero nunca se expone una credencial reusable.
- `GET /v1/dictados/{dictadoId}` usa `Cache-Control: no-store` y devuelve estado y, si la implementación lo decide, transcripción/borrador solo al profesional propio. Nunca devuelve audio ni credenciales.
- `POST …/confirmar` recibe la revisión humana y escribe por el flujo normal de la etapa 4. No crea una inserción clínica paralela.
- `DELETE` de conexión es idempotente y revoca/elimina el material operativo dentro de lo que permita el proveedor.
- Respuestas de conexión limitadas a proveedor, estado, identificadores internos y error técnico sanitizado. Sin secretos, ciphertext ni payloads crudos.

DTOs conceptuales mínimos:

- `ConexionIa`: `proveedor`, `estado`, `conectadaEn`, `ultimoErrorCodigo`; nunca credenciales.
- `Dictado`: `id`, `historiaId`, `encuentroId` nullable, `estado`, `iniciadoEn`, `transcritoEn`, `confirmadoEn`, `descartadoEn`, `ultimoErrorCodigo`; la transcripción en borrador se modela en la spec final.
- `ConfirmacionDictado`: texto revisado y referencia al borrador/entrada de la etapa 4, sujeto al modelo final de esa etapa.

Errores conceptuales: `INTEGRACION_IA_NO_CONECTADA`, `INTEGRACION_YA_CONECTADA` si aplica, `CONSENTIMIENTO_DICTADO_FALTANTE`, `PROVEEDOR_IA_NO_DISPONIBLE`, `DICTADO_NO_ENCONTRADO` como 404 uniforme y `TRANSICION_INVALIDA`. Los textos no incluyen contenido clínico ni datos del paciente.

## 13. Requisitos no funcionales preliminares

| Requisito              | Objetivo preliminar                                                           |
| ---------------------- | ----------------------------------------------------------------------------- |
| Disponibilidad clínica | La carga manual sigue disponible aunque el proveedor de IA falle              |
| Auditoría              | Todas las operaciones de conexión, dictado, confirmación y descarte           |
| Aislamiento            | 0 lecturas cross-professional o cross-tenant verificadas por tests RLS        |
| Minimización           | Sin audio persistente por defecto; sin contenido clínico en logs ni auditoría |
| Latencia               | No se fija hasta conocer el proveedor; la espera no bloquea otras historias   |
| Resiliencia            | Reintentos idempotentes y sin duplicar borradores                             |

## 14. Fuera de alcance

- Implementación de endpoints, migraciones, workers, frontend o almacenamiento de audio.
- Selección final del servicio de IA.
- Diagnóstico, resumen clínico automatizado, codificación CIE-10 automática o sugerencias de tratamiento.
- Acceso del paciente a audio o transcripciones; su acceso general a la historia sigue siendo PA-4.7.
- Integración con dispositivos específicos de grabación.
- Contratos, montos, suscripciones o condiciones comerciales.

## 15. Condiciones para empezar

1. Aprobación explícita del responsable y del Colegio.
2. Etapa 4 implementada y verificada.
3. PA-7.1 cerrada: servicio o servicios soportados, capacidades, credenciales, retención del proveedor, transferencia de datos y evaluación contractual.
4. PA-7.2 cerrada: consentimiento del paciente, texto, canal, evidencia y revocación.
5. Diseño final de retención de audio y borradores validado desde privacidad.
6. Custodia de claves de producción definida.
7. Spec completa actualizada con contrato, modelo final, errores y criterios verificables.

## 16. Preguntas abiertas

- **PA-7.1 — servicio de IA para el dictado.** Qué servicio o servicios se soportan; tipo de credencial; si transcribe sincrónica o asincrónicamente; retención y ubicación de datos; si usa audio para entrenamiento; subprocessors; medidas de seguridad; límites técnicos; la existencia de costo se registra solo como «requiere un servicio pago, a definir por separado».
- **PA-7.2 — consentimiento del paciente para el dictado.** Texto, alcance, canal, evidencia, revocación, menores/responsables y relación con los consentimientos de la etapa 4.

## 17. Tareas preliminares

| Tarea  | Trabajo                                  | Terminado cuando                                                         |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------ |
| T-7.1  | Cerrar PA-7.1                            | Hay evaluación aprobada del proveedor y capacidades mínimas              |
| T-7.2  | Cerrar PA-7.2                            | Existe texto/circuito de consentimiento aprobado                         |
| T-7.3  | Evaluación de privacidad y transferencia | El análisis del procesador queda aprobado antes de datos reales          |
| T-7.4  | Diseño final de audio y borradores       | Retención, borrado y vencimiento quedan escritos y aprobados             |
| T-7.5  | Diseño final de cifrado y custodia       | KMS/secret manager y rotación quedan definidos                           |
| T-7.6  | Spec y contrato finales                  | Endpoints, errores, DTOs y OpenAPI propuestos están completos            |
| T-7.7  | Implementación de conexión de IA         | HU-7.1 y HU-7.2 pasan con credenciales cifradas y tests RLS              |
| T-7.8  | Implementación de dictado y borrador     | HU-7.3 a HU-7.7 pasan                                                    |
| T-7.9  | Integración con etapa 4                  | Confirmación usa el flujo normal y el cierre queda inmutable             |
| T-7.10 | Auditoría, privacidad y hardening        | HU-7.8 y tests de no-store/RLS/logs pasan                                |
| T-7.11 | Piloto controlado                        | Profesionales de prueba usan datos ficticios y se documentan incidencias |

No se inician T-7.6 a T-7.11 antes de la aprobación de la etapa.
