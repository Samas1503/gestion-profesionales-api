# Etapa 1 — Legajos digitales y credencial con QR

**Estado al 2026-12-24:** implementada y desplegada en producción; etapa no cerrada por datos institucionales y pendientes menores opcionales. El listado interno de credenciales está desplegado y su migración RLS ya está aplicada en Neon producción.

**Fecha de la especificación:** 2026-12-08. Estado actualizado: 2026-12-09; detalle en [../CEREBRO.md](../CEREBRO.md).

Referencias: [roadmap de la etapa](../roadmap/etapa-1-legajos-y-credencial.md), [backlog](../backlog/etapa-1.md), [etapa 0](etapa-0-fundacion-arquitectura.md), [roles y permisos](../roles-y-permisos.md), [modelo de datos](../modelo-de-datos.md), [anexo de lanzamiento, dominio y almacenamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md).

**2026-12-14 — Decisiones de la reunión con el Colegio del 13/12.** Presidencia aprobó la etapa 1 con entrega el **2026-12-19**; el Colegio coordina el lanzamiento y la dirección web. Se suman a la etapa: documentación del legajo con respaldos digitales reales (15 documentos requeridos según la reunión; la lista exacta y cuáles son obligatorios la confirma el Colegio en PA-1.13); presentación de documentación por el propio profesional y circuito de revisión por presidencia o secretaría (`documento.revisar`: aprobar, observar con motivo o rechazar; lo observado vuelve al profesional); bloqueo de la emisión de credencial cuando falta al menos un documento obligatorio (`409 DOCUMENTACION_INCOMPLETA`); validación de la formación por el personal antes de exhibirla como verificada (`formacion.validar`), con tipos de formación `especializacion`, `diploma`, `curso` y `otro`, y orden de exhibición que prioriza especializaciones; panel de inicio para presidencia y secretaría (`panel.leer`) con indicadores, actividad reciente y la vista de documentación faltante; y exportación CSV del listado de legajos (`profesional.exportar`), auditada y con el filtrado de campos por rol. El detalle normativo está en la [sección 16](#16-actualización-2026-12-14--documentación-real-revisión-validación-de-formación-panel-y-exportación). Donde una sección anterior difiere, manda esta actualización. Fuente: [resumen de la reunión](../referencias/reunion-2026-12-13.md).

## 1. Objetivo y alcance

Contar con legajos digitales de acceso restringido para los matriculados, controlar documentación presentada y faltante, emitir credenciales con QR y exponer una verificación pública mínima. Incluye el importador conciliado de planillas y el alta operativa de cuentas.

Criterios de la propuesta:

- CA-1.1 Solo las personas autorizadas ingresan al sistema y acceden a los legajos.
- CA-1.2 Cada matriculado tiene su legajo con los datos entregados por el Colegio.
- CA-1.3 Es posible ver documentación presentada y faltante, y listar a quienes no presentaron.
- CA-1.4 Al escanear el QR se muestra si el profesional está matriculado y habilitado.
- CA-1.5 Las contradicciones detectadas en la carga fueron revisadas con el Colegio.

### Registro de decisiones

| Fecha      | Decisión                                                                                                                                               | Motivo                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | El profesional tiene lectura propia de legajo resumido, faltantes y credencial; no ve `datos`                                                          | La matriz habilita presentar documentación propia; escritura, edición y presentación quedan en PA-1.2                                              |
| 2026-12-08 | La impresión usa `CredencialDetalle` sin DNI, sin vencimiento y sin estado de habilitación                                                             | La habilitación se verifica en vivo por QR y la credencial impresa minimiza datos                                                                  |
| 2026-12-09 | Se elimina el rol `comision` por decisión del responsable                                                                                              | Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público            |
| 2026-12-14 | La documentación del legajo tiene respaldo digital real y circuito de revisión con estados; sin obligatorio aprobado no se emite credencial            | Decisión del Colegio en la reunión del 13/12: 15 documentos requeridos, el profesional sube lo que falta y presidencia o secretaría revisa y emite |
| 2026-12-14 | La formación se valida por el personal antes de mostrarse como verificada y solo la validada se publica; las especializaciones encabezan la exhibición | Decisión del Colegio: la carga de cursos y diplomas completa el CV y las especializaciones importan más que los cursos                             |
| 2026-12-14 | El panel de inicio y la exportación CSV son de presidencia y secretaría; tesorería queda en PA-1.15                                                    | La matriz fijada en la interfaz común da `panel.leer` y `profesional.exportar` en Sí a presidencia y secretaría, y A definir a tesorería           |

## 2. Dentro / fuera de alcance

| Dentro                                                                                             | Fuera                                                                  | Lo cubre                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta, lectura, edición y habilitación de legajos                                                   | Almacén durable de archivos en la nube                                 | Cloudflare R2 productivo por [anexo de lanzamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md); quedan endurecimientos operativos de evidencia, backup e inventario |
| Catálogo de tipos de documento, faltantes, presentación propia y circuito de revisión (2026-12-14) | Lista exacta de los 15 documentos requeridos y cuáles son obligatorios | PA-1.13                                                                                                                                                                         |
| Lectura propia de legajo resumido y credencial                                                     | Edición propia del legajo                                              | PA-1.2                                                                                                                                                                          |
| Emisión, consulta y revocación de credencial                                                       | Formato visual e impresión de la credencial                            | Frontend y pregunta existente de credencial                                                                                                                                     |
| Verificación pública por token opaco                                                               | Padrón público completo                                                | Etapa 3; la función DEFINER se crea acá                                                                                                                                         |
| Importador CLI conciliado                                                                          | Planillas dentro del repo                                              | Fuera del proyecto; nunca se versionan                                                                                                                                          |
| Alta manual de cuentas y membresías por runbook                                                    | Circuito self-service de administración de usuarios                    | PA-1.5                                                                                                                                                                          |
| RLS por rol y auditoría                                                                            | Agenda, portal, historia clínica y finanzas                            | Etapas 2, 3, 4 y 5                                                                                                                                                              |

`matriculados.csv`, planillas y reportes con datos reales nunca entran al repo.

## 3. Roles

| Rol         | Qué hace en esta etapa                                                                                                                                                                     | Fuente                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| presidencia | Todo el ciclo de legajo, documentación y credencial; revisa documentación y valida formación; panel de inicio y exportación CSV (2026-12-14)                                               | Matriz: legajos, documentación y credencial en Sí; `documento.revisar`, `formacion.validar`, `panel.leer` y `profesional.exportar` en Sí |
| secretaria  | Todo el ciclo de legajo, documentación y credencial; revisa documentación y valida formación; panel de inicio y exportación CSV (2026-12-14)                                               | Ídem presidencia                                                                                                                         |
| tesoreria   | Lee legajos; registra y edita documentación; lista faltantes. No crea legajo ni emite credencial; no revisa documentación ni valida formación (2026-12-14); panel y exportación en PA-1.15 | Matriz: legajos/documentación en Sí; credencial A definir; permisos nuevos sin fila                                                      |
| profesional | Propio: su legajo resumido, sus faltantes y su credencial; **presenta y re-presenta su documentación** y ve los motivos de revisión (2026-12-14)                                           | Matriz: presentar documentación propia en Sí, que presupone ver faltantes; decisión de esta spec                                         |
| paciente    | Sin acceso                                                                                                                                                                                 | Matriz: No                                                                                                                               |
| público     | Solo verificación del token del QR                                                                                                                                                         | Matriz: verificar QR en Sí                                                                                                               |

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
**Cuando** el responsable provisiona la cuenta inicial con el importador de usuarios o el circuito operativo autorizado y le asigna la membresía correspondiente.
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
- RN-1.4 **Histórica, reemplazada por RN-1.18:** la definición original era tipo obligatorio sin documento `presentado` para el año pedido, o cualquier presentado si no se filtraba por año, o una fila explícita `faltante`. Ya no existen filas `faltante` ni esa regla operativa. Periodicidad por tipo: PA-1.1.
- RN-1.5 Una sola credencial vigente por profesional. Emitir revoca la vigente en la misma transacción.
- RN-1.6 Token: 32 bytes aleatorios en base64url sin padding, 43 caracteres y 256 bits. Nunca derivado de matrícula, DNI o id. Se guarda en claro para reimprimir el QR; su exposición solo permite ver la respuesta pública ya minimizada.
- RN-1.7 La verificación devuelve exactamente `nombreCompleto`, `matricula`, `habilitado`, `tenantNombre`. Campos finales sujetos a PA-1.3.
- RN-1.8 El token debe cumplir `^[A-Za-z0-9_-]{43}$` antes de ir a la base. Formato inválido, desconocido y revocado responden el mismo 404 con cuerpo uniforme y tiempo comparable.
- RN-1.9 `urlVerificacion` se arma en el servidor como `tenants.configuracion.credencial.urlVerificacionBase` + `/` + token. La base es preferencia no secreta del tenant: https obligatorio en producción, sin query ni fragmento, validada al leerla. El path exacto lo decide el frontend y forma parte de esa base. Si falta o es inválida: `422 CONFIGURACION_INCOMPLETA`. El token nunca viaja como campo suelto. `CredencialDetalle` no incluye DNI, fecha de vencimiento, estado de habilitación ni texto "Activo": la habilitación se consulta en vivo por el QR.
- RN-1.10 El profesional propio sale de `profesionalId` del contexto (`app.membresias_de_usuario`), nunca de un parámetro. Si no tiene legajo vinculado: `403 PROFESIONAL_NO_VINCULADO`. `documentacionFaltante` usa la regla vigente RN-1.18 aplicada solo a su legajo. `LegajoPropio` no incluye `datos`, porque ese jsonb mezcla campos de planillas y `_origen`; qué campos adicionales ve sigue en PA-1.2.
- RN-1.11 `datos` acepta objeto plano de claves string con valores string, number, boolean o null; máximo 50 claves y 16 kB. Claves con prefijo `_` reservadas al importador.
- RN-1.12 El importador no elige ganadores, no escribe con conflictos sin resolver, registra origen en `datos._origen.<campo>`, corre como `app_user` con tenant fijado, rechaza rutas dentro del repo, usa una transacción por corrida y audita conteos.
- RN-1.13 Altas de cuentas y membresías solo por runbook con `DATABASE_URL_UNPOOLED`. Circuito futuro: PA-1.5.
- RN-1.14 Se auditan alta/edición de legajo, cambio de habilitación, alta/edición de tipo, alta/edición de documento, emisión/revocación de credencial e importación. La actualización 2026-12-14 suma: presentación y re-presentación de documentos, cada transición de revisión, validación y revocación de validación de formación, y la exportación CSV (RN-1.16, RN-1.20 y RN-1.25).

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

| Método | Ruta                                                   | Rol                                                | Novedad                         |
| ------ | ------------------------------------------------------ | -------------------------------------------------- | ------------------------------- |
| GET    | `/v1/profesionales`                                    | presidencia, secretaria, tesoreria                 | paginación y filtros            |
| POST   | `/v1/profesionales`                                    | presidencia, secretaria                            | completa request/response       |
| GET    | `/v1/profesionales/yo`                                 | profesional                                        | `LegajoPropio`                  |
| PATCH  | `/v1/profesionales/yo`                                 | profesional                                        | `DatosPersonalesPropiosCambios` |
| GET    | `/v1/profesionales/yo/credencial`                      | profesional                                        | `CredencialDetalle`             |
| GET    | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria, tesoreria                 | `ProfesionalDetalle`            |
| PATCH  | `/v1/profesionales/{profesionalId}`                    | presidencia, secretaria                            | `ProfesionalCambios`            |
| GET    | `/v1/tipos-documento`                                  | presidencia, secretaria, tesoreria, profesional    | nuevo                           |
| POST   | `/v1/tipos-documento`                                  | presidencia, secretaria                            | nuevo                           |
| PATCH  | `/v1/tipos-documento/{tipoDocumentoId}`                | presidencia, secretaria                            | nuevo                           |
| GET    | `/v1/documentos`                                       | presidencia, secretaria, tesoreria                 | objeto `tipoDocumento`          |
| POST   | `/v1/documentos`                                       | presidencia, secretaria, tesoreria                 | agrega requestBody              |
| PATCH  | `/v1/documentos/{documentoId}`                         | presidencia, secretaria, tesoreria                 | nuevo                           |
| GET    | `/v1/documentos/faltantes`                             | presidencia, secretaria, tesoreria                 | nuevo                           |
| GET    | `/v1/credenciales`                                     | presidencia, secretaria, administrador_institucion | galería paginada                |
| GET    | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria, administrador_institucion | completa response               |
| POST   | `/v1/profesionales/{profesionalId}/credencial`         | presidencia, secretaria                            | nuevo                           |
| POST   | `/v1/profesionales/{profesionalId}/credencial/revocar` | presidencia, secretaria                            | nuevo                           |
| GET    | `/v1/verificacion/{token}`                             | público                                            | errores y 429                   |

Rutas sumadas por la actualización 2026-12-14 (detalle en la sección 16):

| Método | Ruta                                                                           | Permiso                 | Novedad                                  |
| ------ | ------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------- |
| POST   | `/v1/profesionales/yo/documentos`                                              | `documento.presentar`   | presentación propia, estado `presentado` |
| GET    | `/v1/profesionales/yo/documentos`                                              | `documento.leer` Propio | estados y motivos propios                |
| PATCH  | `/v1/profesionales/yo/documentos/{documentoId}`                                | `documento.presentar`   | re-presentación tras observado           |
| POST   | `/v1/documentos/{documentoId}/aprobar`                                         | `documento.revisar`     | revisión: aprobar                        |
| POST   | `/v1/documentos/{documentoId}/observar`                                        | `documento.revisar`     | revisión: observar con motivo            |
| POST   | `/v1/documentos/{documentoId}/rechazar`                                        | `documento.revisar`     | revisión: rechazar con motivo            |
| POST   | `/v1/profesionales/{profesionalId}/formacion/{formacionId}/validar`            | `formacion.validar`     | valida contra respaldo aprobado          |
| POST   | `/v1/profesionales/{profesionalId}/formacion/{formacionId}/revocar-validacion` | `formacion.validar`     | quita la validación, motivo requerido    |
| GET    | `/v1/panel/resumen`                                                            | `panel.leer`            | indicadores y actividad reciente         |
| GET    | `/v1/panel/documentacion-faltante`                                             | `panel.leer`            | bandeja de documentación incompleta      |
| GET    | `/v1/profesionales/exportacion`                                                | `profesional.exportar`  | CSV auditado del listado de legajos      |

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

| Campo           | Tipo          | Regla                                                                                                             |
| --------------- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| id              | uuid          | requerido                                                                                                         |
| nombreCompleto  | string        | nombre del legajo                                                                                                 |
| matricula       | string        | matrícula del legajo                                                                                              |
| emitidaEn       | date-time     | fecha de emisión que se imprime; el frontend la formatea en la zona del tenant                                    |
| urlVerificacion | string        | URL https armada en el servidor; el token solo viaja como último segmento                                         |
| fotoUrl         | string o null | nullable; si se edita por API debe ser URL válida HTTPS. La carga/vinculación gestionada de fotos sigue en PA-1.7 |

`CredencialDetalle` no incluye DNI, fecha de vencimiento, estado de habilitación ni texto "Activo": la habilitación se consulta en vivo por el QR.

`CredencialResumenListado` (ítem de `GET /v1/credenciales`; se nombra así porque `CredencialResumen` ya es el resumen embebido del detalle del legajo):

| Campo              | Tipo          | Regla                                                |
| ------------------ | ------------- | ---------------------------------------------------- |
| profesionalId      | uuid          | requerido                                            |
| nombreCompleto     | string        | nombre del legajo                                    |
| matricula          | string        | matrícula del legajo                                 |
| fotoUrl            | string o null | foto del legajo                                      |
| emitidaEn          | date-time     | fecha de la credencial vigente; null si no tiene     |
| urlVerificacion    | string o null | URL completa del QR si hay vigente; null si no tiene |
| estadoHabilitacion | enum          | `habilitado`, `no_habilitado` o `pendiente`          |

`CredencialResumenListado` nunca incluye DNI ni el token como campo suelto: el token solo viaja como último segmento de `urlVerificacion` cuando existe credencial vigente.

`LegajoPropio`: `id`, `nombreCompleto`, `matricula`, `estadoHabilitacion`, `nombre`, `apellido`, `fechaAltaMatricula`, `fotoUrl`, `lugarAtencion`, `documentacionFaltante: [{ codigo, nombre }]`, `formacion` y `datosPersonales`. No incluye `datos` ni `userId`.

`Verificacion`: `nombreCompleto`, `matricula`, `habilitado`, `tenantNombre`.

### Detalles de endpoints

- `GET /v1/profesionales`: operationId `listProfesionales`; filtros `estadoHabilitacion`, `q` prefijo de nombre o matrícula de 2 a 50 caracteres, `limite`, `cursor`. Orden `nombreCompleto,id`. Errores 400, 401, 403, 429.
- `GET /v1/credenciales`: operationId `listCredenciales`; permiso `credencial.leer` con alcance general. Filtros `q` prefijo de nombre completo o matrícula de 2 a 50 caracteres, con el mismo criterio que `GET /v1/profesionales`, `conCredencial` (`true`/`false`), `limite` y `cursor`. Una fila por legajo vigente, tenga o no credencial; orden `nombreCompleto,id`; 200 `PaginaCredenciales`; `Cache-Control: no-store`. El alcance `propio` del profesional no habilita la colección (403). Errores 400, 401, 403, 429; además 422 `CONFIGURACION_INCOMPLETA` cuando la página contiene al menos una credencial vigente y la base de verificación falta o es inválida (si la página no tiene credenciales, todos los campos de credencial salen en null y no hace falta la base).
- `POST /v1/profesionales`: 201 `ProfesionalDetalle`, `Location`, 400, 403, `409 MATRICULA_DUPLICADA`.
- `GET /v1/profesionales/yo`: operationId `getMiLegajo`; rol `profesional`; `Cache-Control: no-store`; 200 `LegajoPropio`; `403 PROFESIONAL_NO_VINCULADO` si no hay legajo vinculado. La ruta `yo` se declara antes de `{profesionalId}` y `{profesionalId}` usa validación UUID, así `yo` nunca se interpreta como id.
- `PATCH /v1/profesionales/yo`: operationId `updateMiLegajo`; permiso `datos_personales.actualizar_propio` Propio; `Cache-Control: no-store`; 200 `LegajoPropio`; actualiza solo los cuatro campos permitidos de RN-1.27 y rechaza cualquier otra clave con 400. También se declara antes de `PATCH {profesionalId}`.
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

Agregar: `listTiposDocumento`, `createTipoDocumento`, `updateTipoDocumento`, `updateDocumento`, `listDocumentosFaltantes`, `issueCredencial`, `revokeCredencial`, `getMiLegajo`, `getMiCredencial`, `listCredenciales`.

Completar/cambiar: requestBody y responses de `createProfesional`, `updateProfesional`, `createDocumento`, `getCredencial`; `Documento.tipo` pasa a `tipoDocumento`; listados a `Pagina`; errores a `Problema`; agregar `ProfesionalDetalle`, `ProfesionalCambios`, `TipoDocumento`, `TipoDocumentoAlta`, `TipoDocumentoCambios`, `DocumentoAlta`, `DocumentoCambios`, `FaltanteProfesional`, `LegajoPropio`, `CredencialDetalle`, `CredencialResumenListado`, `PaginaCredenciales`; cambiar `Credencial` por `CredencialDetalle` en `getCredencial` e `issueCredencial`; agregar 429 a `verifyCredencial`.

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

| Código                   | Status | Cuándo                                                                             |
| ------------------------ | ------ | ---------------------------------------------------------------------------------- |
| MATRICULA_DUPLICADA      | 409    | matrícula repetida en tenant                                                       |
| CODIGO_DUPLICADO         | 409    | código de tipo repetido                                                            |
| DOCUMENTO_DUPLICADO      | 409    | presentado repetido para mismo profesional, tipo y año                             |
| DOCUMENTACION_INCOMPLETA | 409    | emisión de credencial con al menos un documento obligatorio sin aprobar (RN-1.17)  |
| TRANSICION_INVALIDA      | 409    | revisión o re-presentación de un documento en un estado que no la admite (RN-1.15) |
| RESPALDO_NO_APROBADO     | 422    | validación de formación sin documento de respaldo aprobado (RN-1.18)               |
| EXPORTACION_EXCEDIDA     | 422    | la exportación CSV supera el tope defensivo de filas (RN-1.20)                     |
| CONFIGURACION_INCOMPLETA | 422    | falta o es inválida la base de verificación de credencial                          |
| PROFESIONAL_NO_VINCULADO | 403    | rol profesional sin legajo vinculado                                               |
| REFERENCIA_INVALIDA      | 422    | profesional o tipo inexistente en tenant                                           |
| NO_ENCONTRADO            | 404    | recurso inexistente, ajeno o token inválido                                        |
| SIN_PERMISO              | 403    | rol sin acceso                                                                     |
| DEMASIADAS_SOLICITUDES   | 429    | throttler superado                                                                 |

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
- Autenticación propia y operación gobernada de usuarios/cuentas iniciales.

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

| Riesgo                           | Mitigación                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| Planillas contradictorias        | importador en simulación y resolución explícita                                              |
| Datos personales en git          | rechazo de rutas del repo, `.gitignore`, revisión PR                                         |
| Token expuesto en QR físico      | exposición limitada a datos públicos mínimos y revocación disponible                         |
| Roles excesivos en tesorería     | deny by default en emisión y alta de legajo                                                  |
| Periodicidad documental incierta | no calcular vencimientos hasta PA-1.1                                                        |
| Acceso propio excesivo           | lectura/escritura por lista blanca, sin `datos`, RLS por legajo vinculado y 404/403 uniforme |

## 14. Preguntas abiertas

- [PA-1.1](../preguntas-abiertas.md#legajos): periodicidad por tipo de documento.
- [PA-1.2](../preguntas-abiertas.md#legajos): campos adicionales y edición del legajo por el profesional. La **presentación documental propia** quedó resuelta por la actualización 2026-12-14 (sección 16.1) y la autoedición de `fechaNacimiento`, `email`, `telefono` y `domicilio` por la actualización 2026-12-22 (sección 17); siguen abiertos los demás campos que ve y puede editar.
- [PA-1.3](../preguntas-abiertas.md#legajos): campos finales de verificación pública.
- [PA-1.4](../preguntas-abiertas.md#legal-y-datos-personales): aviso y base de legitimación del padrón.
- [PA-1.5](../preguntas-abiertas.md#plataforma-e-infraestructura): circuito de alta de cuentas y membresías.
- [PA-1.6](../preguntas-abiertas.md#legajos): credencial vigente al pasar a `no_habilitado`.
- [PA-1.7](../preguntas-abiertas.md#legajos): foto del profesional en la credencial impresa.
- PA-1.12 quedó cerrada como capacidad técnica el 2026-12-24: la impresión individual/en lote está implementada en el frontend. La logística de una tanda real es operación fuera de esta API y no altera `CredencialDetalle`.
- [PA-1.13](../preguntas-abiertas.md#legajos): lista exacta de los 15 documentos requeridos del legajo y cuáles son obligatorios. La confirma el Colegio. Hasta cerrarla no se pueden cargar los tipos de documento reales ni se conoce el alcance exacto del bloqueo de emisión (RN-1.18).
- [PA-1.14](../preguntas-abiertas.md#legajos): contenido exacto de la credencial (dato institucional pendiente). Condiciona el formato visual de impresión, que sigue fuera de esta API.
- [PA-1.15](../preguntas-abiertas.md#legajos): si tesorería ve el panel de inicio y la exportación CSV. La matriz los fijó en **A definir** (= denegado) para tesorería y `administrador_institucion`.
- Existentes: [campos del legajo, prontuario, formato de credencial y acceso por roles a datos personales](../preguntas-abiertas.md#legajos).

## 15. Desglose de tareas

| Tarea  | Trabajo                                           | Terminado cuando                                                                          |
| ------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| T-1.1  | Migración etapa 1 y tests RLS                     | Índices, función de padrón y políticas aplican en Postgres de CI                          |
| T-1.2  | Repository, service y controller de profesionales | HU-1.1 a HU-1.3 pasan e2e                                                                 |
| T-1.3  | Tipos de documento                                | HU-1.4 pasa y duplicado produce 409                                                       |
| T-1.4  | Documentos                                        | HU-1.5 pasa y duplicado produce 409                                                       |
| T-1.5  | Listado de faltantes                              | Tabla de casos obligatorio/faltante/año pasa                                              |
| T-1.6  | Credenciales e idempotencia                       | HU-1.7 y HU-1.13 pasan; reintento no crea credenciales extra                              |
| T-1.7  | Verificación pública                              | HU-1.8 y tests de enumeración pasan                                                       |
| T-1.8  | Runbook de cuentas                                | HU-1.12 puede ejecutarse sin secretos en repo                                             |
| T-1.9  | Importador en simulación                          | HU-1.10 genera reporte fuera del repo sin escribir                                        |
| T-1.10 | Importador con resoluciones                       | HU-1.11 aborta incompleto y aplica completo                                               |
| T-1.11 | Actualización del YAML y contrato                 | `openapi:diff` no muestra diferencias                                                     |
| T-1.12 | Prueba de aceptación con el Colegio               | Validación operativa registrada sin datos en git                                          |
| T-1.13 | Capacitación breve                                | Sesión operativa realizada; no requiere código                                            |
| T-1.14 | Legajo y credencial propios                       | HU-1.14 y HU-1.15 pasan; ruteo `yo` y RLS de aislamiento pasan                            |
| T-1.15 | Circuito de revisión de documentos                | HU-1.16 y HU-1.17 pasan; estados, motivos, re-presentación y auditoría de cada transición |
| T-1.16 | Bloqueo de emisión por documentación incompleta   | HU-1.18 pasa; `409 DOCUMENTACION_INCOMPLETA` con la extensión `documentosFaltantes`       |
| T-1.17 | Validación de formación y orden de exhibición     | HU-1.19 pasa; perfil público solo muestra validadas y especializaciones primero           |
| T-1.18 | Panel de inicio                                   | HU-1.20 pasa; minimización verificada para secretaría (sin datos de auditoría)            |
| T-1.19 | Exportación CSV                                   | HU-1.21 pasa; columnas por permiso, anti inyección y fila de auditoría de la exportación  |
| T-1.20 | Autoedición de datos personales propios           | HU-1.22 pasa; allowlist estricta, upsert propio, auditoría sin valores y RLS propia       |

Bloqueadas: edición de campos adicionales del legajo por el profesional, por PA-1.2; periodicidad anual fina, por PA-1.1; la carga de los tipos de documento reales, por PA-1.13. El almacén Cloudflare R2 ya es productivo; los endurecimientos operativos restantes se siguen en el [anexo de lanzamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md).

## 16. Actualización 2026-12-14 — documentación real, revisión, validación de formación, panel y exportación

Salida de la [reunión con el Colegio del 2026-12-13](../referencias/reunion-2026-12-13.md) (requerimientos 6 y 7, y decisión de entrega). Esta sección manda sobre cualquier sección anterior que difiera. Los permisos nuevos y sus valores de matriz son los fijados en la interfaz común del [plan de la rama](plan-specs-etapas.md): `documento.revisar` (presidencia Sí, secretaría Sí, `administrador_institucion` A definir), `formacion.validar` (ídem), `panel.leer` (presidencia Sí, secretaría Sí, tesorería A definir, `administrador_institucion` A definir) y `profesional.exportar` (ídem que `panel.leer`). «A definir» se implementa como denegado.

### 16.1 Documentación del legajo con respaldo digital y circuito de revisión

La reunión fijó **15 documentos requeridos** para el legajo, con documentos reales como respaldos digitales. La lista exacta de los 15 y cuáles son obligatorios la confirma el Colegio: es PA-1.13 y no se inventa acá. El ejemplo dado en la reunión de documento obligatorio es el DNI. Cada tipo de documento se carga en `tipos_documento` con su `obligatorio` correspondiente cuando PA-1.13 se cierre; mientras tanto el circuito se implementa de forma genérica.

#### HU-1.16 — Presentación propia de documentación por el profesional

Traza a CA-1.3.

**Dado** un profesional con legajo vinculado, un tipo de documento `dni` cargado como obligatorio y un archivo propio subido con contexto `documentos/legajo`.  
**Cuando** envía `POST /v1/profesionales/yo/documentos` con `{"tipoDocumentoId":"<uuid>","anio":2026,"archivoId":"<uuid>"}`.  
**Entonces** recibe `201 Documento` con `estado: "presentado"` y queda auditoría `documento.presentar`.  
**Y cuando** repite el mismo tipo y año teniendo ya una fila en `presentado`, `aprobado` u `observado`, **entonces** recibe `409 DOCUMENTO_DUPLICADO`.  
**Y dado** un `archivoId` de otro profesional, de otro tenant o de un contexto distinto de `documentos/legajo`, **cuando** presenta, **entonces** recibe `422 REFERENCIA_INVALIDA`.  
**Y dado** su documento quedó `observado`, **cuando** envía `PATCH /v1/profesionales/yo/documentos/{documentoId}` con un `archivoId` nuevo, **entonces** recibe `200` con el documento otra vez en `presentado` y queda auditoría `documento.presentar`.  
**Y dado** un usuario sin rol `profesional` o sin legajo vinculado, **cuando** presenta, **entonces** recibe `403` (`SIN_PERMISO` o `PROFESIONAL_NO_VINCULADO` según corresponda).

#### HU-1.17 — Revisión de documentación por presidencia o secretaría

Traza a CA-1.3.

**Dado** secretaría autenticada y un documento en estado `presentado`.  
**Cuando** envía `POST /v1/documentos/{documentoId}/observar` con `{"motivo":"La imagen está borrosa"}`.  
**Entonces** recibe `200 Documento` con `estado: "observado"`, el motivo y la fecha de revisión quedan visibles para el profesional en `GET /v1/profesionales/yo/documentos` y existe auditoría `documento.observar` con el estado anterior y el nuevo, sin datos personales.  
**Y cuando** envía `POST /v1/documentos/{documentoId}/aprobar` sobre un documento en `presentado`, **entonces** recibe `200` con `estado: "aprobado"`.  
**Y cuando** envía `POST /v1/documentos/{documentoId}/rechazar` sin `motivo` o con motivo vacío, **entonces** recibe `400 SOLICITUD_INVALIDA`.  
**Y cuando** envía cualquiera de las tres acciones sobre un documento `observado` o `rechazado`, **entonces** recibe `409 TRANSICION_INVALIDA`.  
**Y dado** tesorería autenticada, **cuando** intenta revisar, **entonces** recibe `403 SIN_PERMISO` porque `documento.revisar` no está habilitado para ese rol.

#### Reglas de negocio del circuito

```mermaid
stateDiagram-v2
    [*] --> presentado: profesional presenta o personal registra
    presentado --> presentado: profesional actualiza el respaldo (PATCH propio)
    presentado --> aprobado: revisión aprueba
    presentado --> observado: revisión observa (motivo)
    presentado --> rechazado: revisión rechaza (motivo)
    aprobado --> observado: revisión corrige una aprobación (motivo)
    aprobado --> rechazado: revisión corrige una aprobación (motivo)
    observado --> presentado: profesional re-presenta (PATCH propio)
    rechazado --> [*]: fila terminal; una nueva presentación crea otra fila
```

- RN-1.15 Estados del documento: `presentado` (en revisión), `aprobado`, `observado` y `rechazado`. «Pendiente de presentación» no es una fila: es la ausencia de documento activo para el tipo. Toda presentación entra en `presentado`, la haga el profesional por `/v1/profesionales/yo/documentos` o la registre el personal por `POST /v1/documentos` con la documentación física recibida en secretaría. Las acciones de revisión son tres endpoints distintos (`/aprobar`, `/observar`, `/rechazar`) bajo el permiso `documento.revisar`, coherentes con el estilo de `/credencial/revocar`; solo aplican a documentos en `presentado` o `aprobado` (este último caso corrige una aprobación equivocada) y cualquier otro estado responde `409 TRANSICION_INVALIDA`. El profesional puede actualizar el respaldo con PATCH propio mientras el documento está `presentado` (permanece en revisión) y **debe** hacerlo cuando está `observado`: la re-presentación lo devuelve a `presentado` sobre la misma fila. El PATCH propio sobre un documento `aprobado` o `rechazado` responde `409 TRANSICION_INVALIDA`. `rechazado` es terminal para la fila: una nueva presentación del mismo tipo y año crea una fila nueva. Esta regla reemplaza el estado `faltante` explícito del diseño original: ya no existen filas en `faltante`, el faltante se deriva (RN-1.18).
- RN-1.16 Observar y rechazar exigen `motivo` de 2 a 500 caracteres; aprobar no admite motivo. Cada transición se audita en la misma transacción con acción `documento.presentar`, `documento.aprobar`, `documento.observar` o `documento.rechazar`, con diff de lista blanca (estado anterior y nuevo, `tipoDocumentoId`), nunca el contenido del archivo ni datos personales. `Documento` expone `motivoRevision` y `revisadoEn` de la última revisión, visibles también para el profesional: necesita saber qué corregir. La unicidad activa pasa a ser una sola fila por `(tenant_id, profesional_id, tipo_documento_id, coalesce(anio, 0))` en estados `presentado`, `aprobado` u `observado`; los `rechazado` quedan fuera del índice para permitir la nueva presentación. Este índice reemplaza al `documentos_presentado_unico` de la sección 6.
- RN-1.17 El respaldo digital es un `archivoId` opcional que referencia a `/v1/archivos` con contexto `documentos/legajo` (módulo implementado detrás de `AlmacenamientoArchivosService`, con driver `local` fuera de producción y driver `r2` para Cloudflare R2). La revisión es una decisión humana que puede apoyarse en el archivo digital o en el documento físico presentado en secretaría, por eso el sistema no exige el archivo para aprobar. La tecnología elegida es Cloudflare R2 y el almacén está configurado como destino productivo. Como endurecimiento operativo queda consolidar la evidencia del smoke de subida/descarga, backup/retención e inventario/migración de objetos si existieran; esas tareas no vuelven a abrir la elección del proveedor. La foto de credencial (PA-1.7) depende del mismo almacén.

#### Modelo y contrato del circuito

`documentos` suma las columnas `estado` ampliado (`presentado`/`aprobado`/`observado`/`rechazado`, default `presentado`), `archivo_id` uuid nulo con FK compuesta al tenant, `motivo_revision` texto nulo y `revisado_en` timestamptz nulo. En el momento de esa migración no existían presentaciones documentales reales que conciliar; las filas ficticias en `faltante` del seed se reescribieron y el enum viejo se migró en la misma migración. Esta aclaración es histórica: hoy sí hay operación productiva con datos reales y cualquier cambio nuevo exige conciliación verificada. RLS: las políticas actuales de `documentos` ya cubren al profesional para su propio `profesional_id` en SELECT; INSERT/UPDATE propios se habilitan con la misma restricción de fila y `WITH CHECK` que impide escribir el documento de otro profesional o pasarlo directo a `aprobado`/`observado`/`rechazado` (el profesional solo puede dejarlo en `presentado`).

`Documento` suma en el contrato: `estado` (enum nuevo), `archivoId` uuid o null, `motivoRevision` string o null, `revisadoEn` date-time o null.

`DocumentoAlta` ya no acepta `estado`: toda presentación registrada por el personal entra en `presentado` igual que la del profesional, porque el circuito es uniforme. `DocumentoCambios` (el PATCH administrativo) ya no cambia `estado` —las transiciones pasan solo por los endpoints de revisión, así tesorería no puede aprobar sin tener `documento.revisar`— y queda para correcciones de metadatos (`anio`, `presentadoEn`, `archivoId`); esas correcciones no alteran el estado del documento.

`DocumentoPresentacion` (POST propio): `tipoDocumentoId` requerido, `anio` opcional con la misma regla de siempre, `archivoId` opcional. `DocumentoRePresentacion` (PATCH propio): `archivoId` requerido y distinto del actual. `DocumentoObservacion` y `DocumentoRechazo`: `motivo` requerido de 2 a 500 caracteres.

`LegajoPropio.documentacionFaltante` se enriquece: cada ítem suma `situacion` con enum `sin_presentar`, `en_revision`, `observado`, `rechazado`, para que el profesional vea qué le falta presentar, qué está en revisión y qué tiene que corregir.

### 16.2 Bloqueo de la emisión de credencial por documentación incompleta

Decisión de la reunión: si falta al menos un documento obligatorio —el ejemplo dado fue el DNI— no se puede emitir la credencial.

#### HU-1.18 — Emisión bloqueada con documentación obligatoria sin aprobar

Traza a CA-1.4.

**Dado** secretaría autenticada, un profesional habilitado y el tipo obligatorio `dni` sin documento `aprobado`.  
**Cuando** envía `POST /v1/profesionales/{profesionalId}/credencial`.  
**Entonces** recibe `409 DOCUMENTACION_INCOMPLETA` en `application/problem+json` con la extensión `documentosFaltantes` que lista cada tipo obligatorio sin aprobar como `{codigo, nombre}`; no se crea credencial y la vigente, si existe, queda intacta.  
**Y dado** el mismo profesional con el `dni` en `presentado` pero todavía en revisión, **cuando** repite la emisión, **entonces** recibe el mismo `409`: presentar no alcanza, tiene que estar aprobado.  
**Y dado** todos los tipos obligatorios con documento `aprobado`, **cuando** emite, **entonces** recibe `201` como en HU-1.7.

#### Reglas de negocio del bloqueo

- RN-1.18 Faltante, redefinido: un tipo obligatorio está «sin aprobar» cuando el profesional no tiene ningún documento `aprobado` de ese tipo (sin importar `anio` mientras PA-1.1 no defina periodicidad). Esta definición reemplaza a RN-1.4 en todo lo que difiera: el faltante ya no depende de filas explícitas ni del año salvo que PA-1.1 lo reintroduzca. `GET /v1/documentos/faltantes`, `LegajoPropio.documentacionFaltante`, el panel y la exportación usan esta misma definición, y la `situacion` distingue `sin_presentar` (nunca presentó o solo tiene rechazados), `en_revision`, `observado` y `rechazado`. La emisión de credencial exige que **ningún** tipo obligatorio esté sin aprobar; el incumplimiento responde `409 DOCUMENTACION_INCOMPLETA` antes de cualquier escritura, así el reintento es seguro y la credencial vigente no se toca. La revocación no cambia: se puede revocar siempre, incluso con documentación incompleta.
- RN-1.19 El cuerpo del `409 DOCUMENTACION_INCOMPLETA` es problem+json estándar con `type: "urn:problema:documentacion_incompleta"` y la extensión `documentosFaltantes: [{codigo, nombre}]` ordenada por `codigo`. Los roles que emiten (presidencia y secretaría) ya pueden ver la documentación, así que la extensión no expone nada nuevo; igualmente no incluye datos personales, solo el catálogo de tipos.

### 16.3 Emisión por presidencia o secretaría

La reunión confirmó que presidencia o secretaría emiten la credencial. Es exactamente lo que la matriz ya fijaba (`credencial.emitir`: presidencia Sí, secretaría Sí; el resto de los roles queda denegado), así que no hay cambio de permisos: la sección queda como verificación de coherencia. Lo único que cambia en la emisión es la validación previa de RN-1.18.

### 16.4 Validación de la formación y orden de exhibición

La reunión aprobó que la carga de cursos y diplomas completa el CV del profesional, que esa formación es validada por el personal antes de mostrarse como verificada y que las especializaciones importan más que los cursos. La carga la sigue haciendo el personal (`formacion.crear`: presidencia y secretaría); la autocarga por el profesional sigue en PA-1.2. No se inventa un catálogo de especializaciones: cada ítem es texto libre del legajo como hasta ahora.

#### HU-1.19 — Validación de formación contra su respaldo

Traza a CA-1.2.

**Dado** presidencia autenticada, un profesional y un ítem de formación tipo `curso` con `documentoId` apuntando a un documento propio en estado `aprobado`.  
**Cuando** envía `POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/validar`.  
**Entonces** recibe `200 Formacion` con `estadoValidacion: "validada"` y `validadaEn` completado, y queda auditoría `formacion.validar`.  
**Y cuando** repite la validación sobre el ítem ya validado, **entonces** recibe `200` sin cambios (operación idempotente).  
**Y dado** un ítem sin `documentoId` o cuyo documento está en `presentado`, `observado` o `rechazado`, **cuando** valida, **entonces** recibe `422 RESPALDO_NO_APROBADO`.  
**Y dado** un ítem validado, **cuando** secretaría edita su `titulo` por PATCH, **entonces** el ítem vuelve a `estadoValidacion: "pendiente"` en la misma transacción.  
**Y cuando** envía `POST .../revocar-validacion` con `{"motivo":"El certificado no coincide con el ítem"}`, **entonces** recibe `200` con el ítem en `pendiente` y auditoría `formacion.revocar_validacion`; sin `motivo` recibe `400`.  
**Y dado** tesorería autenticada, **cuando** intenta validar, **entonces** recibe `403 SIN_PERMISO`.  
**Y dado** el perfil público del profesional, **cuando** el público consulta `GET /v1/publico/{tenantSlug}/profesionales/{profesionalId}`, **entonces** la formación lista solo ítems validados, con las especializaciones primero.

#### Reglas de negocio de la formación

- RN-1.20 Validación: todo ítem nace en `estadoValidacion: "pendiente"`. Validar exige `documentoId` apuntando a un documento **del mismo profesional** en estado `aprobado` (la insignia de verificación no puede prometer lo que el sistema no verifica). La validación y su revocación son endpoints de acción (`/validar`, `/revocar-validacion`) bajo el permiso `formacion.validar`, auditados como `formacion.validar` y `formacion.revocar_validacion`; revocar exige `motivo` de 2 a 500 caracteres y ambas son idempotentes (repetir sobre el estado destino devuelve 200 sin cambios). Cualquier edición de los campos de contenido (`tipo`, `titulo`, `institucion`, `fecha`, `anio`, `horas`, `detalle`, `documentoId`) devuelve el ítem a `pendiente`, porque la validación certificaba la correspondencia exacta con el respaldo; el borrado lógico y la restauración no alteran el estado que el ítem tenía. Si el documento de respaldo deja de estar `aprobado` (la revisión corrige la aprobación pasándolo a `observado` o `rechazado`), todo ítem validado contra ese documento vuelve a `pendiente` en la misma transacción de la revisión, porque la validación ya no tiene respaldo que la sostenga.
- RN-1.21 Tipos de formación y orden de exhibición: el enum de `tipo` pasa a `especializacion`, `diploma`, `curso` y `otro`, reemplazando a `curso`/`titulo`/`certificacion` del diseño de la adenda. En el momento de esa migración no había datos reales que preservar; fue directa y los seeds ficticios se reescribieron: `titulo` pasa a `diploma` y `certificacion` se reparte entre `especializacion` y `otro` según el caso de cada fixture. `horas` sigue siendo solo de `curso`. El orden de exhibición —en el perfil público, en el legajo propio y en el detalle interno— es: primero `especializacion`, después `diploma`, `curso` y `otro`; dentro de cada tipo, por `fecha` descendente con nulos al final y desempate por `titulo`. El perfil público (`app.formaciones_publicas` y los DTOs públicos) **solo expone ítems validados**: lo pendiente de validación no se publica, porque el portal del Colegio avala lo que muestra. La vista interna y el legajo propio muestran todo con su `estadoValidacion`. `tieneRespaldo` se mantiene como hoy y es independiente de la validación.

`Formacion` suma en el contrato: `tipo` con el enum nuevo, `estadoValidacion` enum `pendiente`/`validada` y `validadaEn` date-time o null. `FormacionPublica` no cambia de campos: todo lo que muestra ya está validado por construcción.

### 16.5 Panel de inicio

La reunión pidió un panel de inicio para presidencia y secretaría con matriculados registrados, habilitados y pendientes, actividades recientes y la vista de quienes tienen documentación faltante. Tesorería y `administrador_institucion` quedaron A definir en la matriz: PA-1.15.

#### HU-1.20 — Resumen y bandeja del panel

**Dado** secretaría autenticada y legajos en estados variados, con dos profesionales con obligatorios sin aprobar y uno con una presentación en revisión.  
**Cuando** envía `GET /v1/panel/resumen`.  
**Entonces** recibe `200 PanelResumen` con los conteos de registrados, habilitados y pendientes correctos, `documentacion.incompletos` en dos, `documentacion.presentacionesEnRevision` en uno y una `actividadReciente` de hasta 10 entradas que solo contiene tipo de evento, fecha y referencia del legajo, sin actor, IP, user agent ni diff.  
**Y cuando** envía `GET /v1/panel/documentacion-faltante`, **entonces** recibe `200 Pagina<ProfesionalDocumentacionPendiente>` que incluye exactamente a los dos profesionales con obligatorios sin aprobar, ordenados de más incompleto a menos, con el desglose por situación de cada tipo.  
**Y dado** tesorería autenticada, **cuando** consulta cualquiera de las dos rutas, **entonces** recibe `403 SIN_PERMISO` hasta que PA-1.15 se cierre.

#### Reglas, endpoints y DTOs del panel

- RN-1.22 El panel es una vista operativa derivada, no la auditoría: exige `panel.leer` y nada más. Secretaría no tiene `auditoria.leer` (decisión de la misma reunión), así que `actividadReciente` se arma con una lista blanca de tipos de evento de la etapa (`legajo.crear`, `documento.presentar`, `documento.aprobar`, `documento.observar`, `documento.rechazar`, `credencial.emitir`, `credencial.revocar`, `formacion.validar`) y muestra solo tipo, `ocurridoEn` y `{id, nombreCompleto, matricula}` del legajo afectado cuando aplica; nunca actor, IP, user agent, diff ni filtros. Todo lo demás que expone el panel son conteos agregados o datos que presidencia y secretaría ya pueden ver por `profesional.leer` y `documento.leer`; el panel no incluye DNI ni datos de contacto. Ambas rutas responden `Cache-Control: no-store` y sus lecturas quedan registradas por el interceptor como toda request (RN-0.A1), sin generar evento de dominio adicional.

`GET /v1/panel/resumen` — operationId `getPanelResumen`; sin parámetros; 200 `PanelResumen`; errores 401, 403, 429.

`PanelResumen`:

| Campo                                  | Tipo        | Regla                                                                    |
| -------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| generadoEn                             | date-time   | instante del cálculo en UTC                                              |
| matriculados.registrados               | entero      | total de legajos activos (no eliminados) del tenant                      |
| matriculados.habilitados               | entero      | con `estadoHabilitacion` = `habilitado`                                  |
| matriculados.noHabilitados             | entero      | con `estadoHabilitacion` = `no_habilitado`                               |
| matriculados.pendientes                | entero      | con `estadoHabilitacion` = `pendiente`                                   |
| documentacion.incompletos              | entero      | profesionales con al menos un obligatorio sin aprobar (RN-1.18)          |
| documentacion.presentacionesEnRevision | entero      | documentos en estado `presentado` esperando revisión                     |
| actividadReciente                      | array       | máximo 10 entradas, más reciente primero, lista blanca de RN-1.22        |
| actividadReciente[].tipo               | enum        | uno de los tipos de la lista blanca                                      |
| actividadReciente[].ocurridoEn         | date-time   |                                                                          |
| actividadReciente[].profesional        | objeto/null | `{id, nombreCompleto, matricula}` del legajo afectado; null si no aplica |

`GET /v1/panel/documentacion-faltante` — operationId `getPanelDocumentacionFaltante`; filtros `estadoHabilitacion` opcional, `limite` y `cursor` como los demás listados; 200 `Pagina<ProfesionalDocumentacionPendiente>`; orden por cantidad de obligatorios sin aprobar descendente, `nombreCompleto`, `id`; solo incluye profesionales con al menos un tipo obligatorio sin aprobar. Es la bandeja de trabajo del circuito de revisión y convive con `GET /v1/documentos/faltantes` (que sigue disponible para tesorería por `documento.leer` y no desglosa situaciones).

`ProfesionalDocumentacionPendiente`: `profesional: {id, nombreCompleto, matricula, estadoHabilitacion}`, conteos `sinPresentar`, `enRevision`, `observados` y `rechazados` (cantidad de tipos obligatorios en cada situación) y `tiposPendientes: [{id, codigo, nombre, situacion}]` con `situacion` en `sin_presentar`, `en_revision`, `observado`, `rechazado`.

El panel no reemplaza a `GET /v1/estadisticas` (`estadistica.leer`): el tablero de estadísticas es analítico, por bloques y para más roles; el panel es la vista operativa de inicio de presidencia y secretaría.

### 16.6 Exportación CSV del listado de legajos

#### HU-1.21 — Exportación auditada

**Dado** presidencia autenticada, que tiene `datos_personales.leer`, y tres legajos activos.  
**Cuando** envía `GET /v1/profesionales/exportacion?formato=csv`.  
**Entonces** recibe `200` con `Content-Type: text/csv; charset=utf-8`, `Content-Disposition` de adjunto, la primera fila de encabezados en español, tres filas de datos que incluyen la columna `DNI`, y existe una fila de auditoría `profesional.exportar` con la cantidad de filas exportadas y los nombres de los filtros usados, sin valores.  
**Y dado** un legajo cuyo domicilio empieza con `=`, **cuando** se exporta, **entonces** ese valor aparece prefijado con `'` y ninguna celda es interpretable como fórmula.  
**Y dado** tesorería autenticada, **cuando** pide la exportación, **entonces** recibe `403 SIN_PERMISO` hasta que PA-1.15 se cierre.

#### Reglas de la exportación

- RN-1.23 Endpoint: `GET /v1/profesionales/exportacion`, operationId `exportProfesionalesCsv`, permiso `profesional.exportar`. Se declara antes de `/v1/profesionales/{profesionalId}` igual que `yo` (y el id valida UUID, así que no hay colisión). Parámetros: `formato` opcional, único valor admitido `csv` (default `csv`; otro valor es `400 SOLICITUD_INVALIDA`) y `estadoHabilitacion` opcional con el mismo filtro del listado. Respuesta `200 text/csv; charset=utf-8` con BOM (`EF BB BF`) para que Excel en español abra el archivo con codificación correcta de un doble clic, `Content-Disposition: attachment; filename="legajos-AAAAMMDD.csv"` con la fecha en la zona del tenant, `Cache-Control: no-store`. Delimitador `;` por la convención regional de Excel en Argentina, donde la coma es separador decimal; campos que contengan `;`, comillas dobles o saltos de línea se encierran en comillas dobles y las comillas internas se duplican. Fechas en `DD/MM/AAAA`, vacías si el dato es nulo; booleanos como `si`/`no`; `estadoHabilitacion` se exporta como `habilitado`, `no habilitado` o `pendiente`. Todo valor de texto que empiece con `=`, `+`, `-`, `@`, tabulación o retorno de carro se prefija con `'` contra la inyección de fórmulas. Orden de filas: `apellido`, `nombre`, `matricula`, con los legajos sin apellido ordenados por `nombreCompleto` al final. Es un snapshot completo sin paginación, con un tope defensivo de 10.000 filas —muy por encima del volumen esperado— que de superarse responde `422 EXPORTACION_EXCEDIDA` indicando filtrar por `estadoHabilitacion`.
- RN-1.24 Columnas base, en este orden: `Matrícula`, `Nombre completo`, `Apellido`, `Nombre`, `Estado de habilitación`, `Fecha de alta de matrícula`, `Documentación completa` (`si` cuando ningún obligatorio está sin aprobar según RN-1.18, `no` en caso contrario), `Obligatorios sin aprobar` (entero) y `Credencial vigente` (`si`/`no`). Si el actor además tiene `datos_personales.leer` en el tenant se agregan al final `DNI`, `Fecha de nacimiento`, `Teléfono`, `Email` y `Domicilio`; sin ese permiso las columnas **no existen** en el archivo (no van vacías). Es la capa 3 de filtrado por rol aplicada a la exportación: ningún archivo contiene datos que el rol no podría ver por la API. Hoy presidencia y secretaría tienen ambos permisos; si PA-1.15 u otra decisión habilita a exportar a un rol sin `datos_personales.leer`, su exportación sale sin esas columnas sin cambiar el contrato. `Apellido` y `Nombre` van vacíos cuando el legajo solo tiene `nombreCompleto` cargado.
- RN-1.25 Toda exportación queda auditada con acción `profesional.exportar` en la misma transacción lógica de la operación, registrando cantidad de filas y nombres de los filtros usados, sin valores ni datos personales, igual que la lectura auditada de RN-0.A15.

### 16.7 Entrega, lanzamiento y dependencias

- Presidencia aprobó la etapa 1 en la reunión y fijó entrega el **2026-12-19**. Cuando esté lista, el Colegio coordina el lanzamiento y la dirección web.
- Las credenciales con datos reales se generan recién con el dominio propio del Colegio activo, por [ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md); la operativa de dominio y almacenamiento está en el [anexo de lanzamiento](etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md). El driver de almacenamiento Cloudflare R2 ya existe y está configurado como destino productivo. Queda como endurecimiento documentar evidencia de smoke, inventario/migración de objetos si existieran y backup/retención; esas tareas condicionan la robustez operativa de PA-1.2 y PA-1.7, no la elección del servicio.
- PA-1.12 quedó cerrada como capacidad técnica. PA-1.14: contenido exacto de la credencial, dato institucional pendiente — el formato visual de impresión sigue fuera de esta API y `CredencialDetalle` no cambia.
- La entrega incluye la capacitación breve ya prevista (T-1.13) y la prueba de aceptación con el Colegio (T-1.12), ahora recorrida también sobre el circuito de revisión, el panel y la exportación.

### 16.8 Cambios al contrato sumados por esta actualización

Estas operaciones ya están implementadas y deben permanecer sincronizadas en `docs/openapi/v1.yaml`: operationIds `createMiDocumento`, `listMisDocumentos`, `updateMiDocumento`, `aprobarDocumento`, `observarDocumento`, `rechazarDocumento`, `validarFormacion`, `revocarValidacionFormacion`, `getPanelResumen`, `getPanelDocumentacionFaltante`, `exportProfesionalesCsv`; schemas `DocumentoPresentacion`, `DocumentoRePresentacion`, `DocumentoObservacion`, `DocumentoRechazo`, `PanelResumen`, `ProfesionalDocumentacionPendiente` y su `Pagina`; actualizar `Documento` (estado nuevo, `archivoId`, `motivoRevision`, `revisadoEn`), `Formacion` (tipo, `estadoValidacion`, `validadaEn`), `LegajoPropio` (`situacion` por faltante) y el catálogo de códigos de `Problema` con `DOCUMENTACION_INCOMPLETA`, `TRANSICION_INVALIDA` (ya usado en agenda), `RESPALDO_NO_APROBADO` y `EXPORTACION_EXCEDIDA`.

### 16.9 Tests sumados por esta actualización

- E2E de cada HU nueva (HU-1.16 a HU-1.21), incluidas las claves exactas del CSV (encabezados completos y orden) y del problem+json del bloqueo.
- RLS: el profesional solo inserta/actualiza documentos de su propio legajo y nunca en estados de revisión; tesorería no revisa ni valida.
- Unit: máquina de estados del documento con tabla de transiciones válidas e inválidas; faltante redefinido; orden de exhibición de formación; escape anti inyección y armado del CSV con tabla de casos.
- Contrato: la exportación no incluye columnas de datos personales cuando el actor no tiene `datos_personales.leer`; el panel no contiene actor, IP ni diff en ninguna entrada de actividad.

## 17. Actualización 2026-12-22 — autoedición de datos personales y catálogo documental propio

Decisión operativa posterior a la entrega: el profesional puede completar y corregir una parte estrictamente acotada de sus datos personales desde su cuenta. Esta sección manda sobre cualquier sección anterior que difiera.

### HU-1.22 — Autoedición propia de datos personales

**Dado** un usuario autenticado con rol `profesional` y legajo vinculado.  
**Cuando** envía `PATCH /v1/profesionales/yo` con alguna de las claves `fechaNacimiento`, `email`, `telefono` o `domicilio`.  
**Entonces** recibe `200 LegajoPropio` con la misma forma de `GET /v1/profesionales/yo`, los cambios quedan persistidos en la misma transacción y existe auditoría `datos_personales.actualizar_propio` con los nombres de los campos, sin sus valores.  
**Y cuando** envía `dni`, `matricula`, `nombre`, `apellido`, `estado`, `datosProfesionales`, un id o cualquier otra clave, **entonces** recibe `400` y ningún campo permitido del mismo body se aplica.  
**Y dado** un profesional sin legajo vinculado, **cuando** usa la ruta, **entonces** recibe `403 PROFESIONAL_NO_VINCULADO`.  
**Y dado** presidencia o secretaría, **cuando** usa la ruta propia sin tener también rol `profesional`, **entonces** recibe `403`: su edición interna sigue siendo `PATCH /v1/profesionales/{profesionalId}`.

### Reglas de la autoedición

- RN-1.26 Endpoint: `PATCH /v1/profesionales/yo`, operationId `updateMiLegajo`, permiso `datos_personales.actualizar_propio` con alcance `propio` solo para el rol `profesional`. Se declara antes de `PATCH /v1/profesionales/{profesionalId}`. El profesional se resuelve exclusivamente desde `profesionalId` del contexto de sesión; ningún id del path o del body participa. Responde `Cache-Control: no-store`, `401`, `403`, `400` y `429` según corresponda.
- RN-1.27 `DatosPersonalesPropiosCambios` admite exactamente `fechaNacimiento`, `email`, `telefono` y `domicilio`, con las mismas validaciones que esos campos tienen en `DatosPersonalesCambios`. La validación estricta de DTO rechaza cualquier otra clave antes de tocar la base y el service repite esa lista blanca como defensa en profundidad. `null` borra un valor anulable; omitir la clave lo conserva. Un body sin ninguna clave permitida responde `400`.
- RN-1.28 La escritura usa el mismo upsert 1:1 de datos personales del PATCH interno. La RLS del tenant permite al rol `profesional` insertar o actualizar únicamente la fila cuyo `profesional_id` coincide con `app.current_profesional_id()`, tanto en `USING` como en `WITH CHECK`. No se habilita `DELETE` ni edición del legajo institucional.
- RN-1.29 No existe unicidad de email de contacto ni validación estricta de formato de teléfono en el PATCH de secretaría: el teléfono solo comparte el límite de 30 caracteres y el email la validación `IsEmail` más 254 caracteres. El email persistido tampoco se normaliza a minúsculas en ese circuito. La normalización trim/lowercase pertenece a la precarga de primer ingreso de ADR 0023; esta ruta exige una cuenta ya autenticada y vinculada, no genera ni re-vincula cuentas y por eso no crea precargas nuevas ni modifica la identidad de login.
- RN-1.30 La respuesta vuelve a armar `LegajoPropio` desde la base y, como incluye datos personales, conserva la auditoría de lectura `datos_personales.leer` además del evento de dominio de actualización. Ninguna de las dos filas guarda valores de DNI, nacimiento, teléfono, email ni domicilio.

### Lectura del catálogo documental por el profesional

- RN-1.31 `GET /v1/tipos-documento` exige `tipo_documento.leer` con alcance `si` porque es un catálogo del tenant, no una fila propiedad de un profesional. El rol `profesional` recibe ese permiso solo para lectura. No recibe `tipo_documento.crear`, `tipo_documento.actualizar` ni permisos internos de documentos de otros legajos. El listado sigue filtrando borrados lógicos; en el modelo actual no existe una columna `activo`, así que “vigente” significa `eliminado_en is null`.

### Contrato y tests sumados por esta actualización

- OpenAPI: operationId `updateMiLegajo`, schema `DatosPersonalesPropiosCambios`, respuesta `LegajoPropio` y `x-roles` de `GET /v1/tipos-documento` con `profesional`.
- E2E: actualización de las cuatro claves, rechazo sin mutación de cada clave prohibida, body vacío, validaciones inválidas, sin sesión, roles internos/paciente, profesional sin legajo, upsert cuando la fila no existe, ruteo `yo`, auditoría sin valores y lectura del catálogo.
- RLS: el profesional inserta/actualiza solo su fila de datos personales; no puede insertar ni actualizar la de otro legajo. El catálogo sigue siendo legible pero no escribible por el profesional.
