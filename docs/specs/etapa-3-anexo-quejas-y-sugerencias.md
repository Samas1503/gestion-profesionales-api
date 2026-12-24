# Etapa 3 — Anexo: quejas y sugerencias para directivos

**Estado al 2026-12-24:** implementado en backend y desplegado en producción; pendiente solo de cerrar PA-3.15/PA-3.16 si se amplían roles visibles o emisores.

**Fecha de la especificación:** 2026-12-14, por lo decidido en la [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md) (requerimiento 1).

Referencias: [spec de la etapa 3](etapa-3-portal-publico.md), [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md), [roles y permisos](../roles-y-permisos.md), [preguntas abiertas](../preguntas-abiertas.md), [anexo de usuarios y roles](etapa-0-anexo-usuarios-roles-permisos.md).

**Nota de arquitectura.** Por ADR 0020 la tabla de este anexo pertenece al schema tenant `tenant_<slug_seguro>_<uuid12>` de cada institución y se crea como un pack nuevo de `db/migrations/tenant/` en la migración implementada. Cumple `tenant_id` con CHECK fijo, FK compuestas, RLS forzada y grants explícitos a `app_user`.

## 1. Decisiones del 2026-12-14 (reunión del 13/12)

- La pestaña de quejas y sugerencias es **visible solo para directivos**: presidencia accede siempre; qué otros roles entran lo define la comisión directiva (PA-3.15). Ver [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md).
- **Nunca hay exposición pública**: ni publicación, ni lectura pública, ni agregados. No es un muro de comentarios; es un canal interno de gestión.
- El envío inicial es de **profesionales matriculados con cuenta** (`sugerencia.registrar`, profesional Sí). Pacientes y público quedan «A definir» (PA-3.16), incluida la cuestión del anonimato.
- **El sistema siempre registra al autor** (postura de este anexo, ver §4 y §7): no existe anonimato para el sistema, por auditoría y por la Ley 25.326. Lo que puede ocultarse por decisión de la comisión es la visualización del nombre, y eso se resuelve en la capa de presentación sin borrar el dato.

## 2. Objetivo y alcance

Canal interno para que un profesional matriculado envíe una queja o una sugerencia a la comisión directiva, y para que los directivos la lean, la tomen en revisión, la respondan y la cierren, todo dentro del tenant y con trazabilidad completa.

## 3. Dentro / fuera de alcance

| Dentro                                                            | Fuera                                                         | Lo cubre                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Envío autenticado por profesional matriculado                     | Envío por pacientes o por el público                          | PA-3.16                                                                |
| Lectura y gestión por presidencia                                 | Lectura por secretaría, tesorería o administrador_institucion | PA-3.15: lo define la comisión; hoy denegado                           |
| Estados nueva/en revisión/respondida/cerrada y respuesta opcional | Publicación, muro, comentarios o agregados públicos           | Nunca: [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md) |
| Auditoría de lectura y escritura                                  | Lectura de las propias por el autor                           | Matriz: `sugerencia.leer` profesional No                               |
| Borrado lógico con motivo                                         | Notificación automática al autor cuando hay respuesta         | No pedido; la respuesta se comunica por los canales institucionales    |
|                                                                   | Archivos adjuntos en la queja                                 | No pedido                                                              |
|                                                                   | Categorías o etiquetas más allá del tipo queja/sugerencia     | No pedido                                                              |
|                                                                   | Reapertura de una cerrada                                     | No pedido; cerrada es final                                            |

## 4. Conceptos

**Queja / sugerencia.** Texto breve que un profesional matriculado dirige a la comisión directiva. El `tipo` distingue `queja` de `sugerencia` sin más taxonomía. No es un canal de atención al paciente ni un reclamo formal ante el Colegio: es comunicación interna de la matrícula con sus directivos.

**Autor siempre identificado.** Postura decidida en este anexo: toda fila guarda el profesional que la envió (`autor_profesional_id` obligatorio) y ese dato no se borra ni se omite de la fila en ningún caso. Las razones: la auditoría exige trazabilidad; la Ley 25.326 exige poder identificar el tratamiento de datos personales (el texto puede contener datos del propio autor o de terceros); y la gestión necesita poder verificar que el remitente es matriculado y responderle. El envío es autenticado, así que el anonimato técnico no existe.

**Visualización del autor.** Por defecto, los directivos que leen ven el nombre del autor, porque lo necesitan para gestionar. Si la comisión decide ocultarlo (se decide con PA-3.16), la configuración del tenant `sugerencias.mostrarAutor` en `<schema>.configuracion(datos)` pasa a `false` y el mapper omite `autorNombre` de las respuestas, **sin tocar la fila**: la decisión es reversible y de presentación, nunca de datos.

**Gestión.** Un directivo toma la novedad (`en_revision`), registra una respuesta opcional (`respondida`) y la cierra (`cerrada`, final). La respuesta queda registrada en el sistema y se comunica al autor por los canales institucionales, porque la matriz no le da lectura al profesional.

## 5. Roles

| Rol                       | Qué hace en este anexo                                    | Matriz (fijada el 2026-12-14)                            |
| ------------------------- | --------------------------------------------------------- | -------------------------------------------------------- |
| presidencia               | Lee, gestiona, responde y cierra                          | `sugerencia.leer`/`sugerencia.gestionar` Sí              |
| secretaria                | Sin acceso hasta que la comisión lo defina                | «A definir» = denegado (PA-3.15)                         |
| tesoreria                 | Sin acceso hasta que la comisión lo defina                | «A definir» = denegado (PA-3.15)                         |
| administrador_institucion | Sin acceso hasta que la comisión lo defina                | «A definir» = denegado (PA-3.15)                         |
| profesional               | Envía sus quejas y sugerencias; no las lee ni ve el buzón | `sugerencia.registrar` Sí; `sugerencia.leer` No          |
| paciente                  | Sin acceso                                                | «A definir» = denegado (PA-3.16)                         |
| público                   | Sin acceso; no existe superficie pública                  | «A definir» = denegado (PA-3.16); lectura pública: nunca |

«Directivos» no es un rol del sistema (el rol `comision` se eliminó el 2026-12-09): la visibilidad se expresa solo con la matriz de permisos. Cuando la comisión responda PA-3.15, la matriz y las políticas RLS se actualizan en el mismo cambio, sin excepciones de código.

## 6. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-3Q.1 — Envío por profesional matriculado

**Dado** un profesional autenticado con legajo vinculado en el tenant `dev`.  
**Cuando** envía `POST /v1/sugerencias` con `{"tipo":"queja","texto":"La última circular llegó fuera de término para renovar la documentación."}`.  
**Entonces** recibe `201` con la sugerencia en estado `nueva`, la fila guarda su `autorProfesionalId` y el envío queda auditado como `sugerencia.registrar` sin el texto en el detalle.

### HU-3Q.2 — Sin envío para paciente, público ni roles administrativos

**Dado** un usuario con rol `paciente` autenticado.  
**Cuando** envía el mismo POST.  
**Entonces** recibe `403 SIN_PERMISO` y la denegación queda auditada.  
**Y dado** una persona sin sesión, **cuando** envía el POST, **entonces** recibe `401 NO_AUTENTICADO`.  
**Y dado** tesorería autenticada, **cuando** envía el POST, **entonces** recibe `403 SIN_PERMISO`, porque la matriz solo habilita el envío al profesional.

### HU-3Q.3 — Lectura solo para directivos

**Dado** dos sugerencias registradas.  
**Cuando** presidencia envía `GET /v1/sugerencias?estado=nueva`.  
**Entonces** recibe `200 Pagina<Sugerencia>` con la que está `nueva` y la lectura queda auditada como `sugerencia.leer` sin valores.  
**Y dado** secretaría autenticada, **cuando** envía el mismo GET mientras PA-3.15 esté abierta, **entonces** recibe `403 SIN_PERMISO`.  
**Y dado** el profesional autor, **cuando** envía `GET /v1/sugerencias/{sugerenciaId}` incluso de la suya, **entonces** recibe `403 SIN_PERMISO`, porque la matriz no le da lectura.

### HU-3Q.4 — Nunca expuesta en el portal público

**Dado** una sugerencia registrada cuyo texto menciona a la comisión.  
**Cuando** una persona sin sesión recorre las rutas públicas del portal (`padron`, `contenidos` y perfiles).  
**Entonces** ninguna respuesta contiene el texto, el tipo ni la existencia de la sugerencia.  
**Y** no existe ninguna ruta `/v1/publico/{tenantSlug}/…` que la devuelva: el contrato no la incluye.

### HU-3Q.5 — Gestión completa: revisión, respuesta y cierre

**Dado** una sugerencia en estado `nueva`.  
**Cuando** presidencia envía `PATCH /v1/sugerencias/{sugerenciaId}` con `{"estado":"en_revision"}`.  
**Entonces** recibe `200` con el estado actualizado y la gestión queda auditada como `sugerencia.gestionar`.  
**Y cuando** luego envía `{"estado":"respondida","respuesta":"La circular salió en fecha; revisamos el envío con secretaría."}`.  
**Entonces** la sugerencia queda `respondida` con `respuesta`, `respondidaPor` y `respondidaEn` registrados.  
**Y cuando** finalmente envía `{"estado":"cerrada"}`, **entonces** la sugerencia queda `cerrada` y ya no admite más cambios.

### HU-3Q.6 — Transición inválida y cerrada final

**Dado** una sugerencia en estado `nueva`.  
**Cuando** presidencia intenta pasarla directamente a `respondida`.  
**Entonces** recibe `409 ESTADO_INVALIDO`, porque `nueva` solo puede pasar a `en_revision` o `cerrada`, y nada cambia.  
**Y dado** una sugerencia en estado `en_revision` sin respuesta registrada, **cuando** se intenta pasar a `respondida` sin enviar `respuesta`, **entonces** recibe `400 SOLICITUD_INVALIDA` y el estado no cambia.  
**Y dado** una sugerencia `cerrada`, **cuando** se intenta cualquier PATCH, **entonces** recibe `409 ESTADO_INVALIDO` sin efectos.

### HU-3Q.7 — El autor siempre queda registrado

**Dado** una sugerencia enviada por una profesional.  
**Cuando** presidencia consulta el detalle con la configuración por defecto.  
**Entonces** la respuesta incluye `autor` con su identificación y nombre.  
**Y dado** la configuración del tenant `sugerencias.mostrarAutor` en `false` —si la comisión así lo decide—, **cuando** se consulta el mismo detalle, **entonces** la respuesta omite el nombre pero la fila en la base conserva `autor_profesional_id` y la auditoría sigue registrando al autor del envío.

### HU-3Q.8 — Texto y tipo validados

**Dado** un profesional autenticado.  
**Cuando** envía un texto vacío, menor a 10 caracteres o un tipo fuera de `queja`/`sugerencia`.  
**Entonces** recibe `400 SOLICITUD_INVALIDA` y no se crea la fila.

### HU-3Q.9 — Borrado lógico y restauración auditados

**Dado** una sugerencia vigente y presidencia autenticada.\
**Cuando** envía `DELETE /v1/sugerencias/{sugerenciaId}?motivo=<motivo válido>`.\
**Entonces** la fila queda eliminada lógicamente, desaparece del listado normal y la acción `sugerencia.eliminar` queda auditada con el motivo.\
**Y cuando** repite el mismo borrado, **entonces** recibe 404 uniforme porque ya no hay una fila vigente.\
**Y cuando** consulta el listado con `incluirEliminados=true` teniendo `eliminados.ver`, **entonces** puede verla como eliminada; sin ese permiso recibe `403`.\
**Y cuando** envía `POST /v1/sugerencias/{sugerenciaId}/restaurar`, **entonces** vuelve a estar visible con su estado anterior y `sugerencia.restaurar` queda auditada.\
**Y cuando** intenta restaurar una sugerencia vigente, **entonces** recibe `409 NO_ESTA_ELIMINADO`.\
**Y en ningún caso** el texto ni el autor se editan durante borrado o restauración.

## 7. Reglas de negocio

- RN-3Q.1 `tipo` es `queja` o `sugerencia`. No hay más categorías ni etiquetas.
- RN-3Q.2 `texto` entre 10 y 5.000 caracteres de texto plano. No se renderiza HTML: cualquier vista lo muestra como texto.
- RN-3Q.3 El autor es siempre el profesional autenticado, tomado del contexto (`profesional_id` del legajo vinculado), nunca de un parámetro del cuerpo. Un profesional sin legajo vinculado no puede enviar: `403 PROFESIONAL_NO_VINCULADO`, igual que en la etapa 1.
- RN-3Q.4 Estados: `nueva` (inicial), `en_revision`, `respondida`, `cerrada` (final). Transiciones permitidas: `nueva` → `en_revision` o `cerrada`; `en_revision` → `respondida` o `cerrada`; `respondida` → `cerrada`. Toda otra transición produce `409 ESTADO_INVALIDO`. No hay reapertura.
- RN-3Q.5 Pasar a `respondida` exige `respuesta` entre 10 y 5.000 caracteres, en el mismo PATCH o ya registrada. La respuesta puede editarse mientras la sugerencia no esté `cerrada`; al editarla se actualizan `respondida_por` y `respondida_en`. Cerrar no exige respuesta: una queja puede cerrarse sin responder, y eso también queda registrado.
- RN-3Q.6 El autor nunca se borra de la fila. La visualización del nombre depende de `sugerencias.mostrarAutor` (default `true`) y es solo de presentación. Ver §4.
- RN-3Q.7 Ninguna ruta pública expone quejas o sugerencias, ni directamente ni en agregados. El módulo de contenidos no se usa para esto.
- RN-3Q.8 Se auditan el envío (`sugerencia.registrar`), cada lectura de listado y detalle (`sugerencia.leer`, sin valores en el detalle del evento), cada cambio de estado o respuesta (`sugerencia.gestionar` con la acción) y las denegaciones. La lectura auditada es obligatoria porque el contenido es interno y puede contener datos personales o cuestionamientos a personas.
- RN-3Q.9 Borrado lógico con la convención de ADR 0014 (`eliminado_en`, `eliminado_por`, `motivo_eliminacion`); nunca borrado físico. Eliminar es excepcional, exige motivo y queda auditado; ver y restaurar eliminadas sigue la convención general (`eliminados.ver`, `sugerencia.restaurar` como permiso del recurso).
- RN-3Q.10 La respuesta al autor no genera notificación automática en esta versión: se comunica por los canales institucionales. Si en el futuro el profesional gana lectura de las propias, eso es un cambio de matriz con su decisión explícita.
- RN-3Q.11 Cuando la comisión responda PA-3.15 o PA-3.16, la matriz de permisos y las políticas RLS se actualizan en el mismo cambio. Mientras tanto, «A definir» es denegado.

## 8. Cambios al modelo de datos

Pack nuevo del template tenant `db/migrations/tenant/`, por ejemplo `YYYYMMDDHHMMSS_sugerencias.sql`. Tabla en el schema del tenant, referenciada sin calificar en las consultas:

```sql
sugerencias (
  id uuid pk default gen_random_uuid(),
  tenant_id uuid not null references public.tenants,
  tipo text not null check (tipo in ('queja','sugerencia')),
  texto text not null check (char_length(texto) between 10 and 5000),
  autor_profesional_id uuid not null,        -- siempre identificado, nunca se borra
  estado text not null default 'nueva'
    check (estado in ('nueva','en_revision','respondida','cerrada')),
  respuesta text null check (char_length(respuesta) between 10 and 5000),
  respondida_por uuid null,
  respondida_en timestamptz null,
  cerrada_en timestamptz null,
  eliminado_en, eliminado_por, motivo_eliminacion,
  created_at, updated_at,
  check tenant fijo,
  FK compuesta (tenant_id, autor_profesional_id) a profesionales
)
```

Insumos y políticas:

- Índice `(tenant_id, estado, created_at)` para el listado de gestión e índice de la FK de autor.
- `ENABLE` y `FORCE ROW LEVEL SECURITY`, política de aislamiento por tenant con `(SELECT app.current_tenant_id())` y `GRANT` explícito a `app_user` de las operaciones que el servidor usa; nada a `anon` ni `authenticated`.
- Políticas `RESTRICTIVE`: INSERT para el profesional solo cuando la fila lleva su propio `autor_profesional_id` (`app.current_profesional_id()`); SELECT/UPDATE inicialmente solo para presidencia dentro del tenant. Las celdas «A definir» de la matriz quedan denegadas y, cuando la comisión defina PA-3.15, las políticas se amplían en la misma migración/actualización que la matriz.
- `autor_profesional_id` es NOT NULL hoy porque el único emisor habilitado es el profesional. Si PA-3.16 habilita el envío a pacientes o al público, la migración de ese momento redefine el modelo del autor (por ejemplo tipo de autor y referencias alternativas) manteniendo la invariante de que el sistema siempre identifica al remitente.
- El UPDATE de la tabla queda limitado a los campos de gestión (estado, respuesta y fechas): ni el texto ni el autor se editan después del envío. Si el autor se equivocó, envía otra; la gestión puede cerrar la primera. Corrección del texto por borrado lógico con motivo, no por edición.

## 9. Endpoints de la API

| Método | Ruta                                       | Rol                           | Cache    |
| ------ | ------------------------------------------ | ----------------------------- | -------- |
| POST   | `/v1/sugerencias`                          | profesional                   | no-store |
| GET    | `/v1/sugerencias`                          | presidencia (PA-3.15 abierta) | no-store |
| GET    | `/v1/sugerencias/{sugerenciaId}`           | presidencia (PA-3.15 abierta) | no-store |
| PATCH  | `/v1/sugerencias/{sugerenciaId}`           | presidencia (PA-3.15 abierta) | no-store |
| DELETE | `/v1/sugerencias/{sugerenciaId}?motivo=…`  | presidencia                   | no-store |
| POST   | `/v1/sugerencias/{sugerenciaId}/restaurar` | presidencia                   | no-store |

Throttler `global` en todas: el envío es autenticado y ya está acotado por la cuenta. No existe ninguna ruta pública.

Permisos (fijados el 2026-12-14, ya en la matriz como datos): `sugerencia.registrar` para el envío, `sugerencia.leer` para listado y detalle, `sugerencia.gestionar` para el PATCH de estado/respuesta y para el borrado lógico, y `sugerencia.restaurar` para restaurar. El listado además admite `incluirEliminados=true` solo si el actor tiene `eliminados.ver`.

DTOs:

`SugerenciaAlta`:

| Campo | Tipo   | Regla                         |
| ----- | ------ | ----------------------------- |
| tipo  | enum   | `queja/sugerencia`, requerido |
| texto | string | requerido, 10 a 5.000         |

`Sugerencia`: `id`, `tipo`, `estado`, `extracto`, `creadoEn`, `respuesta` (si existe), `respondidaEn`, `cerradaEn` y `autor: { profesionalId, nombreCompleto }` según la configuración de visualización (§4). `extracto` está truncado a 200 caracteres para reducir exposición en pantallas compartidas. El `texto` completo se incluye en el detalle, en la respuesta de creación y en las respuestas de gestión/restauración; nunca en el listado.

`SugerenciaGestion`:

| Campo     | Tipo   | Regla                                                                                              |
| --------- | ------ | -------------------------------------------------------------------------------------------------- |
| estado    | enum   | opcional; transición válida según RN-3Q.4                                                          |
| respuesta | string | opcional, 10 a 5.000; requerida si el estado destino es `respondida` y no hay respuesta registrada |

Al menos uno de los dos campos; PATCH vacío produce `400`.

Fichas:

- `POST /v1/sugerencias`: 201 `Sugerencia`; errores 400, 401, 403 (`SIN_PERMISO` o `PROFESIONAL_NO_VINCULADO`).
- `GET /v1/sugerencias`: query `estado`, `tipo`, `incluirEliminados`, `limite`, `cursor`; orden `creadoEn` descendente; 200 `Pagina<Sugerencia>`. `incluirEliminados=true` exige además `eliminados.ver`; sin ese permiso responde `403`. Cada respuesta escribe `sugerencia.leer` en auditoría.
- `GET /v1/sugerencias/{sugerenciaId}`: 200 o 404 uniforme para inexistente, ajena o eliminada. Lectura auditada.
- `PATCH /v1/sugerencias/{sugerenciaId}`: 200 `Sugerencia`; errores 400, 403, 404 uniforme, 409 `ESTADO_INVALIDO`.
- `DELETE /v1/sugerencias/{sugerenciaId}?motivo=<2 a 300>`: borrado lógico excepcional y auditado; 204 al eliminar una fila vigente. Repetirlo sobre una fila ya eliminada, inexistente o ajena responde 404 uniforme porque la operación trabaja sobre filas vigentes. La implementación usa el permiso `sugerencia.gestionar` y la acción auditada `sugerencia.eliminar`.
- `POST /v1/sugerencias/{sugerenciaId}/restaurar`: restaura una eliminada con permiso `sugerencia.restaurar`; 200 `Sugerencia`. Si no existe o es ajena responde 404 uniforme; si existe pero está vigente responde `409 NO_ESTA_ELIMINADO`.

## 10. Validaciones y errores

| Campo     | Regla                                  |
| --------- | -------------------------------------- |
| tipo      | enum `queja/sugerencia`                |
| texto     | 10 a 5.000, texto plano                |
| estado    | enum y transición válida según RN-3Q.4 |
| respuesta | 10 a 5.000                             |

| Código                   | Status | Cuándo                                                              |
| ------------------------ | ------ | ------------------------------------------------------------------- |
| SOLICITUD_INVALIDA       | 400    | tipo o texto inválido, PATCH vacío, respuesta faltante al responder |
| NO_AUTENTICADO           | 401    | sin sesión                                                          |
| SIN_PERMISO              | 403    | rol sin el permiso de la acción                                     |
| PROFESIONAL_NO_VINCULADO | 403    | profesional sin legajo vinculado que intenta enviar                 |
| NO_ENCONTRADO            | 404    | sugerencia inexistente, ajena o eliminada                           |
| ESTADO_INVALIDO          | 409    | transición no permitida o sugerencia ya cerrada                     |

## 11. Seguridad y privacidad

| Amenaza                                                          | Mitigación concreta                                                                             | Test                               |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------- |
| Lectura por roles no directivos                                  | guard por permiso con matriz denegada en «A definir» + RLS restrictiva inicial solo presidencia | `test/rls/sugerencias.rls-spec.ts` |
| Exposición pública accidental                                    | sin rutas públicas en el contrato; test de que el portal nunca incluye el recurso               | test de contrato y e2e del portal  |
| Suplantación de autor                                            | el autor sale del contexto autenticado, nunca del cuerpo; sin parámetro de autor en el DTO      | `test/e2e/sugerencias.e2e-spec.ts` |
| Datos personales o cuestionamientos a terceros leídos sin rastro | lectura auditada de listado y detalle, sin valores en el detalle del evento                     | test de auditoría de lectura       |
| Edición posterior del texto o del autor                          | UPDATE limitado a la gestión; texto y autor inmutables por diseño y por policy                  | test de update restringido         |
| «Anonimato» falso prometido al autor                             | el texto de la interfaz no promete anonimato; la postura está documentada (§4)                  | revisión de textos del frontend    |
| XSS por texto libre en la vista de directivos                    | texto plano, nunca HTML renderizado                                                             | test de payload en validación      |
| Acceso entre tenants                                             | schema tenant + RLS + tests de aislamiento A/B como el resto del data plane                     | `test/rls/sugerencias.rls-spec.ts` |

Marco legal: Ley 25.326. El texto de una queja puede contener datos personales del autor o de terceros: la base es del Colegio tenant, la finalidad es la gestión institucional interna y la identificación del autor es parte de esa finalidad, no un exceso. El acceso restringido, la lectura auditada y la minimización de la visualización son las medidas de protección. El ejercicio de derechos del titular sigue el circuito general de la etapa 0.

## 12. Dependencias

- Etapa 0: matriz de permisos, auditoría, borrado lógico, configuración del tenant en `<schema>.configuracion(datos)`.
- Etapa 1: el profesional con legajo vinculado (`profesional_id` del contexto).
- Frontend: la pestaña de quejas y sugerencias solo visible con el permiso `sugerencia.leer` efectivo desde `/v1/auth/me`, la vista de gestión para directivos y el formulario de envío del profesional. Los textos de la interfaz no prometen anonimato (§4).

## 13. Riesgos y mitigaciones

| Riesgo                                                                       | Mitigación                                                                                                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La comisión tarda en definir PA-3.15 y secretaría espera acceso              | comportamiento explícito: solo presidencia hasta la definición; actualización en un cambio                                                                   |
| Contenido difamatorio o muy sensible en el texto                             | acceso restringido, lectura auditada, sin publicación y borrado lógico excepcional con motivo                                                                |
| El profesional cree que el envío es anónimo y escribe algo que no escribiría | la interfaz no promete anonimato y este anexo documenta la postura; PA-3.16 decide la visualización                                                          |
| Represalias percibidas si el nombre se muestra                               | la visualización puede ocultarse por configuración sin perder la trazabilidad (§4)                                                                           |
| Pedido de buzón público «de yapa»                                            | rechazado por [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md): cualquier apertura es decisión de la comisión en PA-3.16 con sus mitigaciones |
| El autor no recibe la respuesta por no tener lectura                         | la gestión la comunica por los canales institucionales; riesgo operativo aceptado y explícito                                                                |

## 14. Preguntas abiertas

- [PA-3.15](../preguntas-abiertas.md#sitio-y-portal): qué roles, además de presidencia, ven y gestionan las quejas y sugerencias. Lo define la comisión directiva; hasta entonces secretaría, tesorería y administrador_institucion quedan denegados.
- [PA-3.16](../preguntas-abiertas.md#sitio-y-portal): quién puede enviar quejas y sugerencias además de los profesionales matriculados (¿pacientes?, ¿público?) y si en la visualización se oculta el autor. La invariante ya decidida: el sistema siempre registra al autor; lo abierto es la visualización y el emisor.

## 15. Desglose de tareas

| Tarea  | Trabajo                                                              | Terminado cuando                                         |
| ------ | -------------------------------------------------------------------- | -------------------------------------------------------- |
| T-3Q.1 | Migración tenant del pack `sugerencias` con RLS restrictiva          | RLS, checks e índices pasan en CI                        |
| T-3Q.2 | Envío autenticado del profesional con autor de contexto              | HU-3Q.1, HU-3Q.2 y HU-3Q.8 pasan                         |
| T-3Q.3 | Listado y detalle con lectura auditada y extracto truncado           | HU-3Q.3 pasa y la auditoría de lectura tiene test        |
| T-3Q.4 | Gestión: cambios de estado, respuesta y cierre                       | HU-3Q.5 y HU-3Q.6 pasan                                  |
| T-3Q.5 | Visualización del autor por configuración `sugerencias.mostrarAutor` | HU-3Q.7 pasa en ambos valores de la configuración        |
| T-3Q.6 | Permisos `sugerencia.*` en la matriz y e2e endpoint × rol            | Matriz sincronizada y e2e en verde                       |
| T-3Q.7 | Actualización del OpenAPI y del contrato                             | Test de contrato en verde y sin ruta pública del recurso |
| T-3Q.8 | Borrado lógico, listado con `incluirEliminados` y restauración       | HU-3Q.9 pasa y las acciones quedan auditadas             |
