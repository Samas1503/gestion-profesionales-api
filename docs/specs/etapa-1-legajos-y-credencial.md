# Etapa 1 — Legajos digitales y credencial con QR

**Estado:** núcleo implementado en local; etapa no cerrada.

**Fecha de la especificación:** 2026-12-08. Estado actualizado: 2026-12-09; detalle en [../CEREBRO.md](../CEREBRO.md).

Referencias: [roadmap de la etapa](../roadmap/etapa-1-legajos-y-credencial.md), [backlog](../backlog/etapa-1.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [roles y permisos](../roles-y-permisos.md), [modelo de datos](../modelo-de-datos.md).

## 1. Objetivo y alcance

Contar con legajos digitales de acceso restringido para los matriculados, controlar documentación presentada y faltante, emitir credenciales con QR y exponer una verificación pública mínima. Incluye el importador conciliado de planillas y el alta operativa de cuentas.

Criterios de la propuesta:

- CA-1.1 Solo las personas autorizadas ingresan al sistema y acceden a los legajos.
- CA-1.2 Cada matriculado tiene su legajo con los datos entregados por el Colegio.
- CA-1.3 Es posible ver documentación presentada y faltante, y listar a quienes no presentaron.
- CA-1.4 Al escanear el QR se muestra si el profesional está matriculado y habilitado.
- CA-1.5 Las contradicciones detectadas en la carga fueron revisadas con el Colegio.

### Registro de decisiones

| Fecha      | Decisión                                                                                      | Motivo                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | El profesional tiene lectura propia de legajo resumido, faltantes y credencial; no ve `datos` | La matriz habilita presentar documentación propia; escritura, edición y presentación quedan en PA-1.2                                   |
| 2026-12-08 | La impresión usa `CredencialDetalle` sin DNI, sin vencimiento y sin estado de habilitación    | La habilitación se verifica en vivo por QR y la credencial impresa minimiza datos                                                       |
| 2026-12-09 | Se elimina el rol `comision` por decisión del responsable                                     | Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público |

## 2. Dentro / fuera de alcance

| Dentro                                           | Fuera                                               | Lo cubre                                    |
| ------------------------------------------------ | --------------------------------------------------- | ------------------------------------------- |
| Alta, lectura, edición y habilitación de legajos | Carga de archivos de documentos                     | Pregunta existente de almacén/arquitectura  |
| Catálogo de tipos de documento y faltantes       | Presentación de archivos por el propio profesional  | PA-1.2 y almacén de archivos                |
| Lectura propia de legajo resumido y credencial   | Edición propia del legajo                           | PA-1.2                                      |
| Emisión, consulta y revocación de credencial     | Formato visual e impresión de la credencial         | Frontend y pregunta existente de credencial |
| Verificación pública por token opaco             | Padrón público completo                             | Etapa 3; la función DEFINER se crea acá     |
| Importador CLI conciliado                        | Planillas dentro del repo                           | Fuera del proyecto; nunca se versionan      |
| Alta manual de cuentas y membresías por runbook  | Circuito self-service de administración de usuarios | PA-1.5                                      |
| RLS por rol y auditoría                          | Agenda, portal, historia clínica y finanzas         | Etapas 2, 3, 4 y 5                          |

`matriculados.csv`, planillas y reportes con datos reales nunca entran al repo.

## 3. Roles

| Rol         | Qué hace en esta etapa                                                                           | Fuente                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| presidencia | Todo el ciclo de legajo, documentación y credencial                                              | Matriz: legajos, documentación y credencial en Sí                                                |
| secretaria  | Todo el ciclo de legajo, documentación y credencial                                              | Matriz: legajos, documentación y credencial en Sí                                                |
| tesoreria   | Lee legajos; registra y edita documentación; lista faltantes. No crea legajo ni emite credencial | Matriz: legajos/documentación en Sí; credencial A definir                                        |
| profesional | Propio, solo lectura: su legajo resumido, sus faltantes y su credencial                          | Matriz: presentar documentación propia en Sí, que presupone ver faltantes; decisión de esta spec |
| paciente    | Sin acceso                                                                                       | Matriz: No                                                                                       |
| público     | Solo verificación del token del QR                                                               | Matriz: verificar QR en Sí                                                                       |

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-1.1 — Acceso autorizado al listado

Traza a CA-1.1.

**Dado** una usuaria con membresía `presidencia` en el tenant activo y legajos cargados.  
**Cuando** envía `GET /v1/profesionales?limite=50` con Bearer.  
**Entonces** recibe `200` con `Pagina<Profesional>` y solo filas del tenant.  
**Y dado** una request sin token, **cuando** repite la ruta, **entonces** recibe `401 NO_AUTENTICADO`.  
**Y dado** una usuaria con rol `paciente`, **cuando** repite la request, **entonces** recibe `403 SIN_PERMISO`.

### HU-1.2 — Alta de legajo

Traza a CA-1.2.

**Dado** secretaría autenticada y la matrícula `MP-0000` sin usar en el tenant.  
**Cuando** envía `POST /v1/profesionales` con body `{"nombreCompleto":"Ana Ejemplo","matricula":"MP-0000"}`.  
**Entonces** recibe `201`, header `Location` y `estadoHabilitacion: "pendiente"`.  
**Y cuando** repite el alta con la misma matrícula en el mismo tenant, **entonces** recibe `409 MATRICULA_DUPLICADA`.  
**Y dado** tesorería autenticada, **cuando** envía el alta, **entonces** recibe `403`.

### HU-1.3 — Cambio de habilitación

Traza a CA-1.2.

**Dado** presidencia autenticada y un profesional `pendiente`.  
**Cuando** envía `PATCH /v1/profesionales/{profesionalId}` con `{"estadoHabilitacion":"habilitado"}`.  
**Entonces** recibe `200 ProfesionalDetalle` y queda auditoría `profesional.cambiar_habilitacion` con `detalle` igual a nombres de campos, sin valores personales.

### HU-1.4 — Tipos de documento

Traza a CA-1.3.

**Dado** secretaría autenticada.  
**Cuando** envía `POST /v1/tipos-documento` con `{"codigo":"titulo","nombre":"Título habilitante","obligatorio":true}`.  
**Entonces** recibe `201 TipoDocumento`.  
**Y cuando** repite el mismo `codigo` en el tenant, **entonces** recibe `409 CODIGO_DUPLICADO`.

### HU-1.5 — Documento presentado

Traza a CA-1.3.

**Dado** tesorería autenticada, un profesional y un tipo obligatorio existentes.  
**Cuando** envía `POST /v1/documentos` con `{"profesionalId":"<uuid>","tipoDocumentoId":"<uuid>","estado":"presentado","anio":2026}`.  
**Entonces** recibe `201 Documento` con `presentadoEn` completado.  
**Y cuando** repite el mismo tipo y año, **entonces** recibe `409 DOCUMENTO_DUPLICADO`.

### HU-1.6 — Faltantes

Traza a CA-1.3.

**Dado** un matriculado sin un tipo obligatorio presentado en el año consultado.  
**Cuando** tesorería envía `GET /v1/documentos/faltantes?anio=2026`.  
**Entonces** recibe `200 Pagina<FaltanteProfesional>` que incluye ese matriculado y el tipo faltante.

### HU-1.7 — Emisión de credencial

Traza a CA-1.4.

**Dado** secretaría autenticada, un profesional con credencial vigente y la base de verificación configurada.  
**Cuando** envía `POST /v1/profesionales/{profesionalId}/credencial`.  
**Entonces** recibe `201 CredencialDetalle` con las claves exactas del DTO, la credencial anterior queda con `revocada_en` no nulo en la misma transacción y el token solo aparece como sufijo de `urlVerificacion`.

### HU-1.8 — Verificación pública

Traza a CA-1.4.

**Dado** una credencial vigente con token válido.  
**Cuando** el público envía `GET /v1/verificacion/{token}` sin sesión.  
**Entonces** recibe `200` con exactamente `nombreCompleto`, `matricula`, `habilitado` y `tenantNombre`.  
**Y dado** un token desconocido, revocado o mal formado, **cuando** consulta la ruta, **entonces** recibe el mismo `404 NO_ENCONTRADO` en los tres casos.

### HU-1.9 — No habilitado con credencial vigente

Traza a CA-1.4.

**Dado** un profesional `no_habilitado` cuya credencial sigue vigente.  
**Cuando** el público consulta `GET /v1/verificacion/{token}`.  
**Entonces** recibe `200` con `habilitado: false`: la credencial sigue vigente y así funciona `app.verificar_credencial` actualmente. Si PA-1.6 decide revocar automáticamente al deshabilitar, cambia esta regla.

### HU-1.10 — Importación en simulación

Traza a CA-1.5.

**Dado** una planilla exportada a CSV fuera del repo con una matrícula repetida.  
**Cuando** el responsable ejecuta el importador en modo simulación.  
**Entonces** el proceso termina con código 0, los conteos de legajos, documentos y credenciales en base quedan iguales a los anteriores, y existe un archivo de reporte fuera del repo que lista el conflicto de matrícula repetida, habilitación distinta o documentación contradictoria.

### HU-1.11 — Importación aplicada solo con resoluciones

Traza a CA-1.5.

**Dado** un reporte con conflictos y un archivo de resoluciones incompleto.  
**Cuando** se ejecuta el importador en modo aplicación.  
**Entonces** el proceso termina con código distinto de 0 y los conteos en base no cambian.  
**Y dado** resolución registrada para cada conflicto, **cuando** se ejecuta de nuevo, **entonces** termina con código 0, los conteos en base coinciden con el reporte y existe una fila de auditoría `legajo.importar` con esos conteos.

### HU-1.12 — Alta de cuenta operativa

Traza a CA-1.1.

**Dado** una persona autorizada del Colegio y el runbook de cuentas.  
**Cuando** el responsable crea su usuario en Supabase Auth y su membresía con la URL directa.  
**Entonces** `GET /v1/auth/me` responde `200` con ese rol, existe la fila correspondiente en `membresias` y el contrato no contiene ninguna operación que inserte membresías mediante `app_user`.

### HU-1.13 — Datos para imprimir la credencial

Traza a CA-1.4.

**Dado** secretaría autenticada, un profesional con credencial vigente y `tenants.configuracion.credencial.urlVerificacionBase` configurada con una URL https válida.  
**Cuando** envía `GET /v1/profesionales/{profesionalId}/credencial`.  
**Entonces** recibe `200` y el cuerpo tiene exactamente las claves `id, nombreCompleto, matricula, emitidaEn, urlVerificacion, fotoUrl`; `urlVerificacion` empieza con la base configurada y termina en un token de 43 caracteres base64url; el cuerpo no tiene `documento`, `dni`, `vencimiento`, `estadoHabilitacion` ni `habilitado`.  
**Y dado** la base de verificación ausente o inválida, **cuando** repite la consulta, **entonces** recibe `422 CONFIGURACION_INCOMPLETA`.  
Test: `test/e2e/credencial-impresion.e2e-spec.ts` con aserción de claves exactas.

### HU-1.14 — Lectura del legajo propio

Traza a CA-1.1.

**Dado** un profesional con legajo vinculado y un tipo obligatorio sin presentar.  
**Cuando** envía `GET /v1/profesionales/yo` con Bearer.  
**Entonces** recibe `200 LegajoPropio` con ese tipo en `documentacionFaltante` y sin la clave `datos`.  
**Y cuando** envía `GET /v1/profesionales/{idDeOtro}` para otro profesional, **entonces** recibe `403 SIN_PERMISO`.  
**Y dado** un usuario con rol `profesional` sin legajo vinculado, **cuando** consulta `/v1/profesionales/yo`, **entonces** recibe `403 PROFESIONAL_NO_VINCULADO`.  
Test: `test/e2e/legajo-propio.e2e-spec.ts` y casos de aislamiento en `test/rls/roles-etapa1.spec.ts`.

### HU-1.15 — Credencial propia

Traza a CA-1.4.

**Dado** un profesional con legajo vinculado y credencial vigente.  
**Cuando** envía `GET /v1/profesionales/yo/credencial` con Bearer.  
**Entonces** recibe `200 CredencialDetalle` con su matrícula.  
**Y cuando** no tiene credencial vigente, **entonces** recibe `404 NO_ENCONTRADO`.

## 5. Reglas de negocio

- RN-1.1 Matrícula única por tenant. Puede corregirse por PATCH con auditoría.
- RN-1.2 `estadoHabilitacion` pertenece a `habilitado`, `no_habilitado`, `pendiente`. Alta sin estado produce `pendiente`.
- RN-1.3 No hay DELETE de legajos. Quien deja de ejercer pasa a `no_habilitado`.
- RN-1.4 Faltante = tipo obligatorio sin documento `presentado` para el año pedido, o cualquier presentado si no se filtra por año, o una fila explícita `faltante`. Periodicidad por tipo: PA-1.1.
- RN-1.5 Una sola credencial vigente por profesional. Emitir revoca la vigente en la misma transacción.
- RN-1.6 Token: 32 bytes aleatorios en base64url sin padding, 43 caracteres y 256 bits. Nunca derivado de matrícula, DNI o id. Se guarda en claro para reimprimir el QR; su exposición solo permite ver la respuesta pública ya minimizada.
- RN-1.7 La verificación devuelve exactamente `nombreCompleto`, `matricula`, `habilitado`, `tenantNombre`. Campos finales sujetos a PA-1.3.
- RN-1.8 El token debe cumplir `^[A-Za-z0-9_-]{43}$` antes de ir a la base. Formato inválido, desconocido y revocado responden el mismo 404 con cuerpo uniforme y tiempo comparable.
- RN-1.9 `urlVerificacion` se arma en el servidor como `tenants.configuracion.credencial.urlVerificacionBase` + `/` + token. La base es preferencia no secreta del tenant: https obligatorio en producción, sin query ni fragmento, validada al leerla. El path exacto lo decide el frontend y forma parte de esa base. Si falta o es inválida: `422 CONFIGURACION_INCOMPLETA`. El token nunca viaja como campo suelto. `CredencialDetalle` no incluye DNI, fecha de vencimiento, estado de habilitación ni texto "Activo": la habilitación se consulta en vivo por el QR.
- RN-1.10 El profesional propio sale de `profesionalId` del contexto (`app.membresias_de_usuario`), nunca de un parámetro. Si no tiene legajo vinculado: `403 PROFESIONAL_NO_VINCULADO`. `documentacionFaltante` usa la misma regla RN-1.4 aplicada solo a su legajo. `LegajoPropio` no incluye `datos`, porque ese jsonb mezcla campos de planillas y `_origen`; qué campos adicionales ve sigue en PA-1.2.
- RN-1.11 `datos` acepta objeto plano de claves string con valores string, number, boolean o null; máximo 50 claves y 16 kB. Claves con prefijo `_` reservadas al importador.
- RN-1.12 El importador no elige ganadores, no escribe con conflictos sin resolver, registra origen en `datos._origen.<campo>`, corre como `app_user` con tenant fijado, rechaza rutas dentro del repo, usa una transacción por corrida y audita conteos.
- RN-1.13 Altas de cuentas y membresías solo por runbook con `DATABASE_URL_UNPOOLED`. Circuito futuro: PA-1.5.
- RN-1.14 Se auditan alta/edición de legajo, cambio de habilitación, alta/edición de tipo, alta/edición de documento, emisión/revocación de credencial e importación.

## 6. Cambios al modelo de datos

(2026-12-10: estas tablas se implementaron primero en la línea legacy y hoy viven en el pack legajos del template tenant `db/migrations/tenant/`, dentro del schema `tenant_<slug_seguro>_<uuid12>` de cada institución; el índice opaco de verificación es `public.ruteo_credenciales`. Las referencias a `public.<tabla>` de esta sección quedaron reemplazadas en lo físico por [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md).)

Migración nueva sugerida en el diseño original: `supabase/migrations/<timestamp>_etapa1_legajos_roles.sql` (línea legacy, ya aplicada y hoy solo referencia).

Cambios:

1. Índice único parcial de credencial vigente:

```sql
CREATE UNIQUE INDEX credenciales_vigente_unica
ON public.credenciales (tenant_id, profesional_id)
WHERE revocada_en IS NULL;
```

2. Índice único parcial de expresión para evitar documento presentado repetido:

```sql
CREATE UNIQUE INDEX documentos_presentado_unico
ON public.documentos (tenant_id, profesional_id, tipo_documento_id, (coalesce(anio, 0)))
WHERE estado = 'presentado';
```

3. Políticas RESTRICTIVE por rol, además del aislamiento por tenant:

- `profesionales`: SELECT para presidencia/secretaria/tesoreria y para el profesional solo cuando `id = app.current_profesional_id()`; INSERT/UPDATE para presidencia/secretaria.
- `tipos_documento`: SELECT para presidencia/secretaria/tesoreria/profesional; INSERT/UPDATE para presidencia/secretaria.
- `documentos`: SELECT para presidencia/secretaria/tesoreria y para el profesional solo de su `profesional_id`; INSERT/UPDATE para presidencia/secretaria/tesoreria.
- `credenciales`: SELECT para presidencia/secretaria y para el profesional solo de su `profesional_id`; INSERT/UPDATE para presidencia/secretaria.

Las escrituras no cambian: el profesional no escribe nada en esta etapa.

Ejemplo para `profesionales`:

```sql
CREATE POLICY profesionales_roles_lectura ON public.profesionales
AS RESTRICTIVE FOR SELECT TO app_user
USING (
  (SELECT app.tiene_rol('presidencia'))
  OR (SELECT app.tiene_rol('secretaria'))
  OR (SELECT app.tiene_rol('tesoreria'))
  OR (
    (SELECT app.tiene_rol('profesional'))
    AND id = (SELECT app.current_profesional_id())
  )
);
```

4. Como esas políticas dejan sin filas la vista `padron_publico` para requests públicos, se crea `app.padron_publico(p_tenant_id uuid)` SECURITY DEFINER que devuelve solo `nombre_completo, matricula` de habilitados. Se hace `DROP VIEW public.padron_publico` en esta migración. Nadie la usa todavía. La función será consumida en etapa 3.

5. `app.verificar_credencial` sigue igual. Las funciones de agenda e historia no se tocan.

Nota de acceso: los contextos públicos de otras etapas nunca leen `profesionales` directo; solo lo hacen por funciones DEFINER (`app.padron_publico`, `app.verificar_credencial` y `app.profesionales_con_agenda` de etapa 2). La cuota de etapa 5 sí lee `profesionales` porque tesorería tiene SELECT.

Toda tabla nueva futura de esta etapa debe cumplir `tenant_id NOT NULL`, FK compuestas `(tenant_id, id)`, índice de FK, `ENABLE` y `FORCE ROW LEVEL SECURITY`, política con `(SELECT app.current_tenant_id())`, `GRANT` explícito a `app_user` y ningún grant a `anon` ni `authenticated`.

## 7. Endpoints de la API

Rutas autenticadas con throttler `global` salvo indicación. Listados usan `Pagina<T>`.

| Método | Ruta                                                   | Rol                                | Novedad                   |
| ------ | ------------------------------------------------------ | ---------------------------------- | ------------------------- |
| GET    | `/v1/profesionales`                                    | presidencia, secretaria, tesoreria | paginación y filtros      |
| POST   | `/v1/profesionales`                                    | presidencia, secretaria            | completa request/response |
| GET    | `/v1/profesionales/yo`                                 | profesional                        | `LegajoPropio`            |
| GET    | `/v1/profesionales/yo/credencial`                      | profesional                        | `CredencialDetalle`       |
| GET    | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria, tesoreria | `ProfesionalDetalle`      |
| PATCH  | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria            | `ProfesionalCambios`      |
| GET    | `/v1/tipos-documento`                                  | presidencia, secretaria, tesoreria | nuevo                     |
| POST   | `/v1/tipos-documento`                                  | presidencia, secretaria            | nuevo                     |
| PATCH  | `/v1/tipos-documento/{tipoDocumentoId}`                | presidencia, secretaria            | nuevo                     |
| GET    | `/v1/documentos`                                       | presidencia, secretaria, tesoreria | objeto `tipoDocumento`    |
| POST   | `/v1/documentos`                                       | presidencia, secretaria, tesoreria | agrega requestBody        |
| PATCH  | `/v1/documentos/{documentoId}`                         | presidencia, secretaria, tesoreria | nuevo                     |
| GET    | `/v1/documentos/faltantes`                             | presidencia, secretaria, tesoreria | nuevo                     |
| GET    | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria            | completa response         |
| POST   | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria            | nuevo                     |
| POST   | `/v1/profesionales/{profesionalId}/credencial/revocar` | presidencia, secretaria            | nuevo                     |
| GET    | `/v1/verificacion/{token}`                             | público                            | errores y 429             |

### Fichas y DTOs

`Profesional`: `id` uuid, `nombreCompleto` string, `matricula` string, `estadoHabilitacion` enum.

`ProfesionalAlta`:

| Campo              | Tipo         | Regla                                        |
| ------------------ | ------------ | -------------------------------------------- |
| nombreCompleto     | string       | requerido, 2 a 200 caracteres                |
| matricula          | string       | requerida, 1 a 30, `^[A-Za-z0-9./-]+$`, trim |
| estadoHabilitacion | enum         | opcional; default `pendiente`                |
| datos              | objeto plano | opcional; RN-1.11                            |

`ProfesionalDetalle`: campos de `Profesional`, `datos`, `creadoEn`, `actualizadoEn`, `documentacion.presentados` entero, `documentacion.faltantes` entero.

`ProfesionalCambios`: todos los campos de alta opcionales y al menos uno presente.

`TipoDocumento`: `id` uuid, `codigo` string 1 a 50, `nombre` string 2 a 200, `obligatorio` boolean.

`TipoDocumentoAlta`: `codigo`, `nombre` y `obligatorio` requeridos.

`TipoDocumentoCambios`: `codigo`, `nombre` y `obligatorio` opcionales, con al menos uno presente.

`DocumentoAlta`:

| Campo           | Tipo                       | Regla                                            |
| --------------- | -------------------------- | ------------------------------------------------ |
| profesionalId   | uuid                       | requerido                                        |
| tipoDocumentoId | uuid                       | requerido                                        |
| estado          | enum `presentado/faltante` | requerido                                        |
| anio            | entero                     | opcional; entre 2000 y año actual más 1          |
| presentadoEn    | date-time                  | requerido si estado es `presentado`; default now |

`Documento`: `id`, `profesionalId`, `tipoDocumento: {id,codigo,nombre}`, `estado`, `anio`, `presentadoEn`.

`DocumentoCambios`: `estado`, `anio` y `presentadoEn` opcionales, con al menos uno presente.

`FaltanteProfesional`: `profesional: {id,nombreCompleto,matricula}`, `tiposFaltantes: [{id,codigo,nombre}]`.

`CredencialDetalle`:

| Campo           | Tipo          | Regla                                                                          |
| --------------- | ------------- | ------------------------------------------------------------------------------ |
| id              | uuid          | requerido                                                                      |
| nombreCompleto  | string        | nombre del legajo                                                              |
| matricula       | string        | matrícula del legajo                                                           |
| emitidaEn       | date-time     | fecha de emisión que se imprime; el frontend la formatea en la zona del tenant |
| urlVerificacion | string        | URL https armada en el servidor; el token solo viaja como último segmento      |
| fotoUrl         | string o null | hoy siempre null; ligada a PA-1.7                                              |

`CredencialDetalle` no incluye DNI, fecha de vencimiento, estado de habilitación ni texto "Activo": la habilitación se consulta en vivo por el QR.

`LegajoPropio`: `id`, `nombreCompleto`, `matricula`, `estadoHabilitacion`, `documentacionFaltante: [{ codigo, nombre }]`. No incluye `datos`.

`Verificacion`: `nombreCompleto`, `matricula`, `habilitado`, `tenantNombre`.

### Detalles de endpoints

- `GET /v1/profesionales`: operationId `listProfesionales`; filtros `estadoHabilitacion`, `q` prefijo de nombre o matrícula de 2 a 50 caracteres, `limite`, `cursor`. Orden `nombreCompleto,id`. Errores 400, 401, 403, 429.
- `POST /v1/profesionales`: 201 `ProfesionalDetalle`, `Location`, 400, 403, `409 MATRICULA_DUPLICADA`.
- `GET /v1/profesionales/yo`: operationId `getMiLegajo`; rol `profesional`; `Cache-Control: no-store`; 200 `LegajoPropio`; `403 PROFESIONAL_NO_VINCULADO` si no hay legajo vinculado. La ruta `yo` se declara antes de `{profesionalId}` y `{profesionalId}` usa validación UUID, así `yo` nunca se interpreta como id.
- `GET /v1/profesionales/yo/credencial`: operationId `getMiCredencial`; rol `profesional`; `Cache-Control: no-store`; 200 `CredencialDetalle`; 404 si no tiene vigente; `422 CONFIGURACION_INCOMPLETA` si la base de verificación no sirve.
- `GET /v1/profesionales/{profesionalId}`: operationId `getProfesional`; 404 uniforme si no existe o pertenece a otro tenant.
- `PATCH /v1/profesionales/{profesionalId}`: 200, 400, 403, 404, `409 MATRICULA_DUPLICADA`.
- `POST /v1/tipos-documento`: 201, `409 CODIGO_DUPLICADO`.
- `GET /v1/documentos`: filtros `profesionalId`, `tipoDocumentoId`, `estado`, `anio`.
- `POST /v1/documentos`: 201, `409 DOCUMENTO_DUPLICADO`, `422 REFERENCIA_INVALIDA`.
- `PATCH /v1/documentos/{documentoId}`: cambia estado, año y fecha de presentación.
- `GET /v1/documentos/faltantes`: filtros `anio`, `tipoDocumentoId`, `estadoHabilitacion`.
- `GET /v1/profesionales/{profesionalId}/credencial`: operationId `getCredencial`; 200 `CredencialDetalle`, 404 si no hay vigente y `422 CONFIGURACION_INCOMPLETA` si la base de verificación no sirve; `Cache-Control: no-store`.
- `POST /v1/profesionales/{profesionalId}/credencial`: operationId `issueCredencial`; `Idempotency-Key` opcional; 201 `CredencialDetalle`; `422 CONFIGURACION_INCOMPLETA` si la base de verificación no sirve.
- `POST /v1/profesionales/{profesionalId}/credencial/revocar`: 204; 404 si no hay vigente.
- `GET /v1/verificacion/{token}`: `@Publico`, throttler `verificacion`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`. 200 o 404 uniforme; 429. Se llama directo desde el navegador (RN-0.37). Límite por IP con `req.ip` según `TRUST_PROXY`; `X-Forwarded-For` falsificado no evade el límite (HU-0.14).

### Cambios al contrato `docs/openapi/v1.yaml`

Agregar: `listTiposDocumento`, `createTipoDocumento`, `updateTipoDocumento`, `updateDocumento`, `listDocumentosFaltantes`, `issueCredencial`, `revokeCredencial`, `getMiLegajo`, `getMiCredencial`.

Completar/cambiar: requestBody y responses de `createProfesional`, `updateProfesional`, `createDocumento`, `getCredencial`; `Documento.tipo` pasa a `tipoDocumento`; listados a `Pagina`; errores a `Problema`; agregar `ProfesionalDetalle`, `ProfesionalCambios`, `TipoDocumento`, `TipoDocumentoAlta`, `TipoDocumentoCambios`, `DocumentoAlta`, `DocumentoCambios`, `FaltanteProfesional`, `LegajoPropio`, `CredencialDetalle`; cambiar `Credencial` por `CredencialDetalle` en `getCredencial` e `issueCredencial`; agregar 429 a `verifyCredencial`.

## 8. Validaciones y errores

| Campo                 | Regla                                           |
| --------------------- | ----------------------------------------------- |
| nombreCompleto        | 2 a 200 caracteres                              |
| matricula             | 1 a 30, caracteres permitidos, única por tenant |
| estadoHabilitacion    | enum permitido                                  |
| datos                 | objeto plano, máximo 50 claves y 16 kB          |
| codigo tipo documento | 1 a 50, único por tenant                        |
| anio                  | 2000 hasta año actual más 1                     |
| presentadoEn          | obligatorio si `presentado`                     |
| token QR              | exactamente 43 caracteres base64url             |
| Idempotency-Key       | UUID si se envía en emisión                     |

| Código                   | Status | Cuándo                                                    |
| ------------------------ | ------ | --------------------------------------------------------- |
| MATRICULA_DUPLICADA      | 409    | matrícula repetida en tenant                              |
| CODIGO_DUPLICADO         | 409    | código de tipo repetido                                   |
| DOCUMENTO_DUPLICADO      | 409    | presentado repetido para mismo profesional, tipo y año    |
| CONFIGURACION_INCOMPLETA | 422    | falta o es inválida la base de verificación de credencial |
| PROFESIONAL_NO_VINCULADO | 403    | rol profesional sin legajo vinculado                      |
| REFERENCIA_INVALIDA      | 422    | profesional o tipo inexistente en tenant                  |
| NO_ENCONTRADO            | 404    | recurso inexistente, ajeno o token inválido               |
| SIN_PERMISO              | 403    | rol sin acceso                                            |
| DEMASIADAS_SOLICITUDES   | 429    | throttler superado                                        |

## 9. Seguridad y privacidad

| Amenaza                      | Mitigación concreta                                          | Test                                          |
| ---------------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| IDOR entre tenants           | RLS, FK compuestas, 404 uniforme                             | `test/rls/legajos.rls-spec.ts`                |
| Escalamiento de rol          | membresías, RolesGuard, políticas RESTRICTIVE                | `test/rls/roles-etapa1.spec.ts`               |
| Enumeración del QR           | token de 256 bits, formato validado, 404 uniforme, throttler | `test/e2e/verificacion.e2e-spec.ts`           |
| Fuga en verificación         | función DEFINER con cuatro columnas                          | `test/contract/verificacion.contract.spec.ts` |
| Scraping por verificación    | sin búsqueda por nombre y rate limit                         | `test/e2e/verificacion.e2e-spec.ts`           |
| Token en logs                | ruta enmascarada                                             | `test/unit/logging.interceptor.spec.ts`       |
| Planillas en git             | `.gitignore`, importador rechaza rutas del repo              | test del importador                           |
| Importación saltando RLS     | corre como `app_user` con tenant fijado                      | `test/integration/importador.spec.ts`         |
| `datos` como vector de abuso | validación de forma y tamaño                                 | `test/unit/profesionales.dto.spec.ts`         |
| Cuenta comprometida          | JWT corto, revocación inmediata por membresía, auditoría     | `test/e2e/authz.e2e-spec.ts`                  |

Marco legal: Ley 25.326. Finalidad: control institucional de matrícula y habilitación. Minimización en verificación. Seguridad y confidencialidad en acceso restringido. Publicidad del padrón y verificación: PA-1.4. Derechos e inscripción: PA-0.8.

## 10. Requisitos no funcionales

| Requisito                      | Objetivo propuesto                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| Lecturas autenticadas          | p95 ≤ 300 ms                                                                                   |
| Escrituras                     | p95 ≤ 500 ms                                                                                   |
| Verificación pública           | p95 ≤ 250 ms con compute activo                                                                |
| Importador                     | ≤ 2 minutos para el volumen esperado de cerca de 30 matriculados; cantidad final sigue abierta |
| Disponibilidad de verificación | 99,5 % mensual propuesta                                                                       |
| Auditoría                      | 100 % de escrituras de la etapa                                                                |

## 11. Estrategia de tests

- Unit: regla de faltantes con tabla de casos, emisión revoca anterior, validación de `datos`, conflictos del importador.
- Integración: repositorios con RLS por rol, índice único de credencial, importador en transacción.
- RLS: matriz rol × tabla de la etapa; padrón DEFINER devuelve solo dos columnas; el profesional A no ve legajo, documentos ni credencial de B.
- E2E: cada HU, incluida `test/e2e/credencial-impresion.e2e-spec.ts` con claves exactas y `test/e2e/legajo-propio.e2e-spec.ts`.
- Contrato: schemas y operationIds.
- Seguridad: tres clases de token inválido con respuestas idénticas y claves exactas del JSON.
- Propiedades si PA-0.7: token siempre de 43 caracteres del alfabeto; normalización de matrícula idempotente.

## 12. Dependencias

- Etapa 0 completa: guard, runner, errores, auditoría, idempotencia y contrato.
- Frontend: `/panel/legajos`, `/panel/documentacion`, `/panel/credenciales`, `/verificar`.
- Supabase Auth y operación manual de usuarios.

Inconsistencias con el frontend:

- Frontend espera `/v1/verificacion/:matricula` y `/verificar/[matricula]`; backend define QR por token opaco y el frontend debe aceptar el token recibido en `urlVerificacion`. Verificación manual queda cubierta por búsqueda exacta en padrón de etapa 3.
- `/profesional/mi-legajo` consume `GET /v1/profesionales/yo`.
- `/profesional/mi-credencial` consume `GET /v1/profesionales/yo/credencial`.
- Campos de verificación: PA-1.3.
- Frontend espera `/v1/legajos` y `/v1/documentacion/pendiente`; backend usa `/v1/profesionales` y `/v1/documentos/faltantes`.
- Frontend menciona `/v1/auth/sesion`; backend define `/v1/auth/me`.
- El frontend adopta el código `profesional`; su borrador de código se corrige en la T-0.01 del frontend.
- `X-Tenant-Slug` es selector autenticado, no identificador público.

## 13. Riesgos y mitigaciones

| Riesgo                           | Mitigación                                                             |
| -------------------------------- | ---------------------------------------------------------------------- |
| Planillas contradictorias        | importador en simulación y resolución explícita                        |
| Datos personales en git          | rechazo de rutas del repo, `.gitignore`, revisión PR                   |
| Token expuesto en QR físico      | exposición limitada a datos públicos mínimos y revocación disponible   |
| Roles excesivos en tesorería     | deny by default en emisión y alta de legajo                            |
| Periodicidad documental incierta | no calcular vencimientos hasta PA-1.1                                  |
| Acceso propio excesivo           | solo lectura, sin `datos`, RLS por legajo vinculado y 404/403 uniforme |

## 14. Preguntas abiertas

- [PA-1.1](../preguntas-abiertas.md#legajos): periodicidad por tipo de documento.
- [PA-1.2](../preguntas-abiertas.md#legajos): campos adicionales, edición y presentación documental del profesional.
- [PA-1.3](../preguntas-abiertas.md#legajos): campos finales de verificación pública.
- [PA-1.4](../preguntas-abiertas.md#legal-y-datos-personales): aviso y base de legitimación del padrón.
- [PA-1.5](../preguntas-abiertas.md#plataforma-e-infraestructura): circuito de alta de cuentas y membresías.
- [PA-1.6](../preguntas-abiertas.md#legajos): credencial vigente al pasar a `no_habilitado`.
- [PA-1.7](../preguntas-abiertas.md#legajos): foto del profesional en la credencial impresa.
- Existentes: [campos del legajo, prontuario y formato de credencial](../preguntas-abiertas.md#legajos); [roles](../preguntas-abiertas.md#roles).

## 15. Desglose de tareas

| Tarea  | Trabajo                                           | Terminado cuando                                                 |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------- |
| T-1.1  | Migración etapa 1 y tests RLS                     | Índices, función de padrón y políticas aplican en Postgres de CI |
| T-1.2  | Repository, service y controller de profesionales | HU-1.1 a HU-1.3 pasan e2e                                        |
| T-1.3  | Tipos de documento                                | HU-1.4 pasa y duplicado produce 409                              |
| T-1.4  | Documentos                                        | HU-1.5 pasa y duplicado produce 409                              |
| T-1.5  | Listado de faltantes                              | Tabla de casos obligatorio/faltante/año pasa                     |
| T-1.6  | Credenciales e idempotencia                       | HU-1.7 y HU-1.13 pasan; reintento no crea credenciales extra     |
| T-1.7  | Verificación pública                              | HU-1.8 y tests de enumeración pasan                              |
| T-1.8  | Runbook de cuentas                                | HU-1.12 puede ejecutarse sin secretos en repo                    |
| T-1.9  | Importador en simulación                          | HU-1.10 genera reporte fuera del repo sin escribir               |
| T-1.10 | Importador con resoluciones                       | HU-1.11 aborta incompleto y aplica completo                      |
| T-1.11 | Actualización del YAML y contrato                 | `openapi:diff` no muestra diferencias                            |
| T-1.12 | Prueba de aceptación con el Colegio               | Validación operativa registrada sin datos en git                 |
| T-1.13 | Capacitación breve                                | Sesión operativa realizada; no requiere código                   |
| T-1.14 | Legajo y credencial propios                       | HU-1.14 y HU-1.15 pasan; ruteo `yo` y RLS de aislamiento pasan   |

Bloqueadas: edición y presentación documental propias del profesional, por PA-1.2 y el almacén; periodicidad anual fina, por PA-1.1.
