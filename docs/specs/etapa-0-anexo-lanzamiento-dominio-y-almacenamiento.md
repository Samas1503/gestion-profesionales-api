# Etapa 0 — Anexo: lanzamiento, dominio y almacenamiento

**Estado al 2026-12-24:** implementado en lo sustancial y configurado en producción. El dominio institucional del frontend está activo y el backend usa el driver de almacenamiento `r2` compatible con Cloudflare R2 en producción; quedan endurecimientos operativos menores: evidencia/consolidación del smoke de subida/descarga, migración/inventario de objetos si existieran, custodia documentada del dominio, backups/retención y controles de salida.

**Fecha de la especificación:** 2026-12-14, a partir de la [reunión con el Colegio del 2026-12-13](../referencias/reunion-2026-12-13.md).

Referencias: [spec de etapa 0](etapa-0-fundacion-arquitectura.md), [etapa 1](etapa-1-legajos-y-credencial.md), [etapa 4](etapa-4-historia-clinica.md), [ADR 0020](../adr/0020-schema-por-institucion-con-control-plane-en-public.md), [ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md), [preguntas abiertas](../preguntas-abiertas.md).

**Nota de implementación actual.** El módulo `archivos` usa la abstracción `AlmacenamientoArchivosService`: `STORAGE_DRIVER=local` conserva disco fuera de producción y `STORAGE_DRIVER=r2` escribe en un bucket privado de Cloudflare R2 mediante API compatible con S3, sin URLs públicas ni firmadas y con descarga proxificada/autorizada por la API. En producción el arranque falla si falta `STORAGE_DRIVER` o si se intenta usar `local`. La elección tecnológica y la configuración productiva de Cloudflare R2 quedan cerradas al 2026-12-24; PA-0.15 se conserva solo como trazabilidad resuelta. La evaluación legal/regional y los controles de backup/retención se siguen como endurecimiento dentro de PA-0.3/PA-0.4 y de las tareas operativas, no como una nueva elección de motor.

## 1. Objetivo y alcance

Preparar el lanzamiento real del primer tenant con dos condiciones transversales decididas por el Colegio:

1. usar un **dominio propio del Colegio** en lugar de la dirección de prueba, de modo que las credenciales impresas, los enlaces enviados y las redirecciones de ingreso apunten a una dirección institucional estable;
2. usar **almacenamiento en la nube** para imágenes y fotos, incluidas las de historias clínicas, de modo que los archivos no dependan de una computadora local ni de una instancia efímera de la API.

Criterios de aceptación transversales:

- **CA-0L.1** El lanzamiento real usa únicamente orígenes y URLs públicas del dominio propio configurado; las direcciones de prueba quedan fuera de producción.
- **CA-0L.2** Ninguna credencial con datos reales se emite antes de que el dominio propio esté activo y configurado como base de verificación. Las credenciales previas son solo de prueba y con datos ficticios.
- **CA-0L.3** El QR de una credencial real contiene una URL HTTPS del dominio propio con un token opaco; nunca contiene matrícula, documento ni datos personales.
- **CA-0L.4** Un archivo subido sigue disponible después de reiniciar, reemplazar o escalar la instancia de la API.
- **CA-0L.5** Todo acceso a un archivo queda autorizado y auditado sin registrar el contenido del archivo ni secretos de acceso.

### Registro de decisiones

| Fecha      | Decisión                                                                  | Motivo                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-14 | Las credenciales con datos reales se generan recién con el dominio propio | El QR impreso queda ligado a la URL pública; cambiarla después invalidaría o degradaría credenciales ya usadas                                                                                                                                        |
| 2026-12-14 | El dominio se compra con el mail del Colegio                              | La titularidad y recuperación del dominio tienen que ser institucionales                                                                                                                                                                              |
| 2026-12-14 | El almacenamiento de imágenes y fotos será en la nube                     | Evitar dependencia de una computadora local y de filesystems efímeros                                                                                                                                                                                 |
| 2026-12-14 | La contratación del servicio queda abierta en PA-0.15                     | Requiere un servicio pago, a definir por separado. **Actualización 2026-12-24:** la tecnología elegida y configurada en producción es Cloudflare R2; la evaluación legal/regional y backup se sigue como endurecimiento, no como reelección del motor |

## 2. Dentro / fuera de alcance

| Dentro                                                                               | Fuera                                                                        | Lo cubre                                                      |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Reglas de dominio propio, HTTPS, CORS, sesión y redirecciones                        | Custodia documentada y verificación final del dominio ya activo              | Endurecimiento operativo; PA-0.14 resuelta                    |
| Puerta de salida para credenciales reales                                            | Contenido visual y campos finales de la credencial                           | PA-1.14 y frontend                                            |
| Configuración de enlaces de WhatsApp, QR y OAuth                                     | Implementación de cambios de código                                          | Tareas de este anexo                                          |
| Criterios de selección del almacenamiento en la nube                                 | Cloudflare R2 elegido y configurado en producción                            | PA-0.15 resuelta; evaluación legal/regional enlazada a PA-0.3 |
| Invariantes de seguridad, residencia, validación, URLs firmadas, backups y auditoría | Precios, montos, planes comerciales o condiciones económicas                 | Fuera del repositorio                                         |
| Relación con fotos del legajo, documentación e imágenes clínicas                     | Definir qué puede editar el profesional o si la foto aparece en credencial   | PA-1.2 y PA-1.7                                               |
| Referencia para adjuntos clínicos de la etapa 4                                      | Reglas clínicas de consentimiento, retención legal fina y endpoints clínicos | Etapa 4 y PA-4.6                                              |
| Migración conceptual desde filesystem local a almacenamiento de objetos              | Migración real de datos ni borrado de archivos existentes                    | Implementación posterior; hoy solo hay archivos ficticios     |

## 3. Roles y responsabilidades

Este anexo no agrega permisos ni modifica la matriz. Las responsabilidades operativas no son necesariamente roles del sistema.

| Actor/rol                 | Qué hace en este anexo                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Colegio como institución  | Decide y custodia el dominio; contrata o autoriza los servicios externos cuando corresponda                                                      |
| presidencia / secretaria  | Emiten o consultan credenciales según la matriz cuando la configuración esté completa; no administran DNS                                        |
| profesional               | Sube o lee archivos propios solo cuando la etapa correspondiente y la matriz lo habiliten                                                        |
| administrador_institucion | Opera usuarios y configuración institucional dentro de sus permisos; no recibe acceso a secretos de plataforma                                   |
| administrador_plataforma  | No tiene una función funcional de lanzamiento definida; si opera infraestructura, queda fuera de la matriz tenant y debe documentarse en runbook |
| público                   | Abre la verificación del QR y contenidos públicos por el dominio propio, sin sesión                                                              |
| responsable técnico       | Configura DNS, hosting, variables de entorno, proveedor OAuth y almacenamiento; nunca versiona secretos                                          |

## 4. Historias de usuario con criterios Dado/Cuando/Entonces

### HU-0L.1 — CORS solo con el dominio propio

Traza a CA-0L.1.

**Dado** producción con `CORS_ORIGINS` configurado con el origen exacto del frontend institucional.  
**Cuando** el navegador hace un preflight desde ese origen hacia una ruta pública llamada directo desde el navegador.  
**Entonces** la respuesta incluye ese origen exacto y permite los encabezados previstos.  
**Y dado** un preflight desde la dirección de prueba o desde otro origen, **cuando** se repite, **entonces** no queda autorizado por CORS.

### HU-0L.2 — Credencial real bloqueada antes del dominio

Traza a CA-0L.2.

**Dado** un entorno candidato a producción sin dominio propio verificado o con `credencial.urlVerificacionBase` apuntando a una dirección de prueba.  
**Cuando** se intenta emitir o consultar datos para imprimir una credencial con datos reales.  
**Entonces** la operación falla cerrada con `CONFIGURACION_INCOMPLETA` o el control operativo equivalente, y no se genera la credencial real.  
**Y dado** un entorno de desarrollo, **cuando** se usan legajos y personas ficticias, **entonces** sí pueden emitirse credenciales de prueba.

### HU-0L.3 — QR de credencial real sobre el dominio propio

Traza a CA-0L.3.

**Dado** el dominio propio activo y `<schema>.configuracion(datos).credencial.urlVerificacionBase` configurado con una URL HTTPS de ese dominio.  
**Cuando** presidencia o secretaría consulta los datos de impresión de una credencial real.  
**Entonces** `urlVerificacion` usa esa base y termina en un token opaco de 43 caracteres base64url.  
**Y** la URL no contiene matrícula, documento, email ni nombre del matriculado.

### HU-0L.4 — Enlaces de WhatsApp fuera de la dirección de prueba

Traza a CA-0L.1.

**Dado** producción con `ENLACES_BASE_URL` configurado con el frontend institucional.  
**Cuando** el worker genera un enlace de acción o de portal para una notificación de WhatsApp.  
**Entonces** el enlace completo es HTTPS y pertenece al dominio propio.  
**Y** ninguna notificación de producción contiene localhost ni la dirección de prueba del despliegue.

### HU-0L.5 — Redirecciones de Google coherentes

Traza a CA-0L.1.

**Dado** el ingreso con Google habilitado en el proveedor externo de identidad y, cuando corresponda, la integración de Google Calendar.  
**Cuando** una persona inicia el flujo OAuth/OIDC en producción.  
**Entonces** las URLs de redirección permitidas y el destino final del navegador corresponden al dominio propio o a la URL técnica exacta exigida por el proveedor, sin localhost ni comodines.  
**Y cuando** el flujo termina, **entonces** vuelve al frontend institucional configurado, nunca a una URL arbitraria enviada por el cliente.

### HU-0L.6 — Archivo disponible sin depender de la instancia

Traza a CA-0L.4.

**Dado** un archivo subido correctamente al almacenamiento de producción.  
**Cuando** la instancia de la API se reinicia, se reemplaza o se despliega en otro contenedor.  
**Entonces** la metadata sigue en la base del tenant y el binario sigue accesible desde el almacenamiento en la nube.  
**Y** no hace falta copiar manualmente un directorio desde una computadora local.

### HU-0L.7 — Lectura de archivo privado denegada a otro profesional

Traza a CA-0L.5.

**Dado** un archivo del contexto `profesionales/foto` o `documentos/legajo` vinculado al profesional A.  
**Cuando** el profesional B intenta leer su metadata o contenido.  
**Entonces** recibe 404 uniforme o la denegación prevista por el contrato, sin diferenciar existencia de inexistencia.  
**Y** el intento queda auditado como acceso denegado, sin datos personales ni contenido.

### HU-0L.8 — Adjunto clínico sin exposición pública

Traza a CA-0L.5.

**Dado** una imagen clínica almacenada para una historia de la etapa 4.  
**Cuando** una request pública o un rol administrativo intenta acceder al objeto.  
**Entonces** no existe URL pública que lo exponga y la API lo deniega según la matriz clínica.  
**Y** solo el profesional autorizado por la etapa 4 puede acceder, con auditoría del acceso.

### HU-0L.9 — Archivo inválido no queda disponible

Traza a CA-0L.5.

**Dado** un archivo cuyo tipo real no coincide con el declarado, supera el límite configurado o es detectado como malicioso por la validación.  
**Cuando** se intenta subir.  
**Entonces** no queda disponible para descarga, se registra el resultado sin guardar contenido en auditoría y el archivo queda rechazado o en cuarentena según el flujo de implementación.

### HU-0L.10 — Portada pública sin abrir el almacén

Traza a CA-0L.5.

**Dado** una portada asociada a un contenido publicado.  
**Cuando** el público la solicita.  
**Entonces** la API sirve o redirige solo esa imagen asociada al contenido publicado.  
**Y** no se expone listado del contenedor, otras rutas de objetos ni archivos privados del tenant.

## 5. Reglas

### Dominio y lanzamiento

- **RN-0L.1** El dominio propio del Colegio es requisito de salida para credenciales con datos reales. La decisión está en ADR 0027 y no reemplaza la verificación por token opaco ni la minimización de la respuesta pública.
- **RN-0L.2** El dominio se compra con el mail del Colegio. El dominio del primer tenant ya existe, está activo y es el usado por producción; PA-0.14 queda resuelta en lo que dependía de este repositorio. Documentar titularidad, custodia, renovación y acceso de recuperación es un endurecimiento operativo en runbook fuera del repositorio, sin secretos.
- **RN-0L.3** Producción usa HTTPS extremo a extremo. No se configuran URLs con HTTP, mixed content ni redirecciones a localhost. La terminación TLS y HSTS dependen del hosting, pero la verificación de salida tiene que comprobarlas.
- **RN-0L.4** `CORS_ORIGINS` sigue siendo una lista de orígenes exactos, sin `*` y con `credentials: false` mientras la API use Bearer. En producción contiene el o los orígenes finales del frontend y excluye las direcciones de prueba. Las llamadas servidor a servidor no dependen de CORS, pero usan la URL final configurada.
- **RN-0L.5** La autenticación actual de la API es Bearer y no requiere cookies compartidas con el dominio de la API. Si el frontend usa cookies para su propia sesión, deben ser `Secure`, `HttpOnly` cuando no tengan que leerse desde JavaScript, con `SameSite` coherente y con alcance de host lo más acotado posible. Adoptar autenticación de API por cookies sería un cambio nuevo: exige revisar CORS, CSRF, `SameSite`, dominio y contrato antes de implementarlo.
- **RN-0L.6** Las redirecciones de ingreso con Google se configuran en dos capas: la URL técnica exacta que exija el proveedor OAuth y la lista de destinos permitidos del proveedor de identidad/frontend. En producción esos destinos finales pertenecen al dominio propio; no se registran localhost, direcciones de prueba ni comodines.
- **RN-0L.7** La integración de Google Calendar, cuando se habilite, usa `GOOGLE_CALENDAR_REDIRECT_URI` apuntando al callback exacto de la API en su origen final y `GOOGLE_CALENDAR_FRONTEND_RESULT_URL` apuntando al frontend institucional. No se acepta un destino arbitrario enviado por el cliente.
- **RN-0L.8** `ENLACES_BASE_URL` es la base pública del frontend para enlaces firmados enviados por WhatsApp y para el portal del paciente. En producción es HTTPS y pertenece al dominio propio. Los enlaces llevan tokens opacos o firmados según la etapa 2; el dominio no reemplaza esas protecciones.
- **RN-0L.9** `credencial.urlVerificacionBase` de la configuración del tenant apunta a la ruta pública de verificación del frontend bajo el dominio propio antes de emitir credenciales reales. Mantiene las reglas de la etapa 1: HTTPS en producción, sin query ni fragmento, token opaco como último segmento y 404 uniforme para token inválido o revocado.
- **RN-0L.10** Antes del dominio propio solo se generan credenciales de prueba con datos ficticios. Una credencial de prueba no se presenta como real ni se usa para operación institucional.
- **RN-0L.11** Una vez impresas credenciales reales, cambiar el dominio es un cambio incompatible: las URLs ya impresas dejarían de resolver salvo redirección permanente o reemisión. Por eso el dominio tiene que ser estable antes del lanzamiento. Si aun así se cambia, hace falta un plan operativo de redirección, comunicación y reemisión.
- **RN-0L.12** Las direcciones de prueba pueden seguir existiendo en desarrollo, preview o sandbox. No se mezclan con datos reales ni se publican como canal oficial del Colegio.

### Almacenamiento en la nube

- **RN-0L.13** El destino de producción para imágenes y fotos, incluidas las de historias clínicas, es almacenamiento en la nube. La tecnología implementada es Cloudflare R2 en bucket privado y su configuración productiva queda cerrada. Como endurecimiento quedan consolidar evidencia del smoke de subida/descarga, inventario/migración de objetos si existieran, backup/retención y evaluación legal/regional coordinada con PA-0.3.
- **RN-0L.14** La categoría de referencia para evaluar proveedores es almacenamiento de objetos compatible con S3 o una capacidad equivalente: objetos identificados por clave, control de acceso, URLs firmadas, cifrado en reposo, versionado o protección ante borrado, registros de acceso y mecanismos de backup/exportación.
- **RN-0L.15** En producción los binarios no viven en el filesystem de la API, en una computadora local ni en un volumen efímero. El filesystem local queda permitido solo para desarrollo y tests descartables.
- **RN-0L.16** La metadata sigue en la base del schema tenant: identificador, contexto, vínculo lógico, tipo declarado/verificado, tamaño, hash de integridad, clave o referencia opaca del objeto, actor y fechas. Los bytes van fuera de Postgres. Nada de esto cambia por sí solo los permisos `archivo.leer` y `archivo.crear`.
- **RN-0L.17** El contenedor o bucket no es público ni admite listado. Las claves de objeto son opacas e incorporan tenant/contexto/fecha/identificador técnico, sin documento, matrícula ni nombre de persona.
- **RN-0L.18** Todo acceso privado pasa primero por la autorización de la API. La descarga puede ser proxy a través de la API o usar URL firmada generada después de autorizar. Si se usan URLs firmadas, son de corta duración, de un solo propósito, restringen método/tipo/tamaño cuando el proveedor lo permita, nunca se registran en logs ni auditoría y no se generan para público en archivos clínicos.
- **RN-0L.19** La validación no confía en la extensión ni en el `Content-Type` declarado. Verifica tipo real del contenido, tamaño máximo por contexto y reglas de formato. Todo archivo que no supere la validación queda rechazado o en cuarentena, nunca disponible.
- **RN-0L.20** El análisis antivirus o de contenido malicioso es requisito de salida. Puede ser síncrono o en cuarentena asincrónica según el servicio elegido, pero un archivo pendiente o sospechoso no se descarga.
- **RN-0L.21** Los límites de tamaño se definen por contexto y configuración, no por una constante global implícita. La implementación tiene que rechazar antes de persistir en el almacén cuando el tamaño ya supera el límite.
- **RN-0L.22** La residencia de datos y la transferencia internacional se evalúan según la Ley 25.326 art. 12, igual que la región de Neon en PA-0.3. El análisis de región, subprocesadores, cifrado, custodia de claves y base de legitimación de Cloudflare R2 se documenta como parte de PA-0.3/PA-0.4 y del endurecimiento operativo; no reabre PA-0.15.
- **RN-0L.23** El servicio elegido tiene que permitir cifrado en reposo y tránsito, credenciales separadas por entorno, rotación de claves o credenciales, ausencia de acceso público y borrado/protección compatible con la retención legal y clínica.
- **RN-0L.24** Las imágenes clínicas son datos sensibles de salud. No se publican, no se indexan, no se sirven con caché compartida y no se exponen a roles administrativos. Su acceso queda subordinado al profesional autorizado y al consentimiento/reglas de la etapa 4.
- **RN-0L.25** Las fotos de legajo y credencial dependen de PA-1.2 y PA-1.7: este anexo habilita la infraestructura, pero no decide qué campos edita el profesional ni si la foto aparece impresa.
- **RN-0L.26** La migración real desde `UPLOADS_DIR` se diseña antes del corte a R2. Si hubiera archivos reales o valiosos, exige inventario, copia verificada por hash, conciliación de huérfanos y corte auditado. Reprovisionar solo es aceptable cuando se confirme que no hay objetos reales que conservar.
- **RN-0L.27** Backup y restauración cubren dos partes: metadata en Postgres y objetos en el almacén. La prueba de restauración tiene que verificar ambos y detectar objetos faltantes u huérfanos. La retención de adjuntos clínicos se alinea con la etapa 4 y PA-0.4.
- **RN-0L.28** Las credenciales del almacén viven en el gestor de secretos del entorno. Nunca entran al repositorio, al frontend, a logs ni a auditoría.

## 6. Modelo de configuración y referencias de datos

### Configuración de dominio

| Configuración                                                       | Uso                                                                 | Regla de producción                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------- |
| `CORS_ORIGINS`                                                      | orígenes exactos del frontend que llaman directo desde el navegador | solo orígenes del dominio propio; sin `*`; `credentials: false` |
| `ENLACES_BASE_URL`                                                  | base del frontend para enlaces firmados de WhatsApp/portal          | HTTPS y dominio propio                                          |
| `credencial.urlVerificacionBase` en `<schema>.configuracion(datos)` | base de la ruta de verificación que se imprime en el QR             | HTTPS, dominio propio, sin query ni fragmento                   |
| URLs permitidas del proveedor de identidad                          | destino final del flujo de ingreso con Google                       | dominio propio o URL técnica exacta exigida por el proveedor    |
| `GOOGLE_CALENDAR_REDIRECT_URI`                                      | callback OAuth de Google Calendar en la API                         | URL exacta del origen final de la API                           |
| `GOOGLE_CALENDAR_FRONTEND_RESULT_URL`                               | destino final del profesional después del callback de Calendar      | URL exacta del frontend institucional                           |

La configuración de dominio no es secreta, pero sí es sensible operativamente: cambiarla exige despliegue/control de cambios y una verificación de punta a punta.

### Referencia lógica de archivos

El modelo conceptual de producción separa metadata y bytes:

```text
Base del schema tenant          Almacenamiento de objetos
----------------------          -------------------------
archivos.id                 ->  objeto con clave opaca
archivos.contexto               sin listado público
archivos.entidad_tipo/id        cifrado en reposo
archivos.mime_type              acceso solo autorizado
archivos.tamano_bytes
archivos.sha256
archivos.referencia_objeto
archivos.subido_por
archivos.creado_en/actualizado_en
```

Los nombres físicos pueden ajustarse en la migración de implementación. Las invariantes son:

- la metadata pertenece al schema tenant y mantiene tenant/RLS como el resto del data plane;
- la referencia al objeto es opaca y no incluye datos personales;
- el hash de integridad sirve para verificar copias y conciliaciones;
- el contenido nunca se copia a auditoría, logs ni respuestas JSON;
- una portada pública sigue siendo una excepción de lectura controlada por el contenido publicado, no una apertura del contenedor.

### Contextos previstos

Los contextos ya existentes en el módulo de desarrollo sirven como referencia inicial: `usuarios/foto`, `profesionales/foto`, `documentos/legajo`, `historias-clinicas/imagen`, `contenidos/curso`, `contenidos/evento` y `contenidos/general`. Este anexo no agrega contextos ni decide su habilitación funcional; la etapa dueña de cada contexto define quién y cuándo lo usa.

## 7. Endpoints y superficies afectadas

No se agregan endpoints en esta especificación. Las superficies existentes o previstas que deben respetar el dominio y el almacenamiento son:

| Superficie                                                      | Efecto del anexo                                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `POST /v1/archivos`                                             | subida autorizada; persiste bytes en el almacén de producción, valida tipo/tamaño/contenido y audita |
| `GET /v1/archivos` y `GET /v1/archivos/{archivoId}`             | metadata autorizada; acceso auditado según corresponda                                               |
| `GET /v1/archivos/{archivoId}/contenido`                        | descarga proxy o emisión controlada de acceso al objeto; siempre autorizada y auditada               |
| `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}/portada` | excepción pública solo para portada de contenido publicado                                           |
| `GET /v1/profesionales/{profesionalId}/credencial`              | construye `urlVerificacion` con la base del dominio propio                                           |
| `GET /v1/verificacion/{token}`                                  | verificación pública mínima; token opaco y respuesta uniforme sin cambios                            |
| flujo de ingreso con Google                                     | configuración de redirección del dominio propio; contrato de API sin cambios en este anexo           |
| `GET /v1/agenda/calendario/google/callback`                     | callback exacto de Calendar cuando la integración se habilite                                        |
| enlaces de recordatorios/portal de la etapa 2                   | se generan con `ENLACES_BASE_URL` del dominio propio                                                 |

Si la implementación introduce endpoints nuevos de administración de archivos, dominio o almacenamiento, se documentan en OpenAPI y en la matriz endpoint × rol en el mismo cambio.

## 8. Validaciones y errores

Además del catálogo general de la etapa 0:

| Código/situación           | Status | Cuándo                                                                                       |
| -------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| `SOLICITUD_INVALIDA`       | 400    | tipo de archivo no permitido, contexto inválido o inconsistencia entre tipo real y declarado |
| `NO_AUTENTICADO`           | 401    | lectura/subida privada sin sesión                                                            |
| `SIN_PERMISO`              | 403    | rol sin permiso para la operación o intento fuera del alcance propio                         |
| `NO_ENCONTRADO`            | 404    | archivo/token inexistente, revocado o no autorizado para saber que existe                    |
| `CUERPO_DEMASIADO_GRANDE`  | 413    | archivo o cuerpo por encima del límite configurado                                           |
| `CONFIGURACION_INCOMPLETA` | 422    | base de verificación, enlaces o configuración de dominio faltante/inválida para la operación |
| `SERVICIO_NO_DISPONIBLE`   | 503    | almacenamiento en la nube o dependencia de escaneo no disponible luego de reintentos         |

Notas:

- CORS no es una autenticación: un origen no listado simplemente no recibe autorización CORS del navegador. No se usa para revelar si una ruta existe.
- Un archivo en cuarentena o pendiente de escaneo no está disponible; el error exacto se define en implementación sin distinguir detalles internos del análisis.
- La emisión de credencial real antes de la configuración del dominio debe fallar cerrada. En desarrollo, una credencial ficticia puede usar la URL local o de prueba explícitamente configurada.

## 9. Seguridad y privacidad

| Amenaza                                               | Mitigación concreta                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| QR reales impresos con una dirección de prueba        | puerta de salida de ADR 0027 y validación de `credencial.urlVerificacionBase` antes de emitir                 |
| Cambio futuro de dominio que rompe QRs impresos       | dominio estable antes del lanzamiento; si cambia, redirección o reemisión planificada                         |
| CORS amplio o comodín                                 | lista exacta de orígenes, `credentials: false`, producción no arranca con configuración vacía                 |
| Redirección OAuth manipulada                          | URLs exactas en proveedor, sin comodines, sin destino arbitrario del cliente y `state`/PKCE donde corresponda |
| Enlaces de WhatsApp apuntando a un entorno equivocado | `ENLACES_BASE_URL` por entorno, obligatoria y HTTPS en producción                                             |
| Objeto público por error de configuración             | contenedor privado, sin listado, acceso solo por API autorizada o URL firmada posterior a autorización        |
| URL firmada filtrada o compartida                     | corta duración, no se registra, no se copia en auditoría y se prefere proxy para archivos clínicos            |
| Malware o contenido activo en una subida              | validación de tipo real, límites, antivirus/cuarentena, `nosniff` y entrega sin ejecutar contenido            |
| Acceso cruzado entre tenants o profesionales          | metadata tenant-local, autorización de API, alcance propio, RLS y claves opacas                               |
| Exposición de imágenes clínicas                       | datos sensibles: sin URL pública, sin caché compartida, sin roles administrativos y con auditoría             |
| Transferencia internacional sin base                  | evaluación de residencia y Ley 25.326 art. 12, coordinada con PA-0.3/PA-0.4 y el endurecimiento de R2         |
| Pérdida de archivos por filesystem efímero            | almacenamiento externo obligatorio en producción y prueba de restauración                                     |
| Filtración de secretos del proveedor                  | gestor de secretos, credenciales separadas por entorno, nunca en repo/logs/frontend                           |

Marco legal: las imágenes clínicas son datos sensibles de salud según Ley 25.326 arts. 2, 7 y 8, y la historia clínica además queda bajo Ley 26.529. Este anexo no reemplaza el análisis clínico de la etapa 4; fija la infraestructura mínima para que ese análisis pueda cumplirse.

## 10. Auditoría y requisitos no funcionales

### Auditoría de archivos

Se auditan, como mínimo:

- subida creada o rechazada;
- lectura de metadata cuando expone un archivo individual;
- descarga del contenido o emisión de una URL firmada;
- acceso denegado por falta de permiso o vínculo;
- validación fallida por tipo, tamaño o resultado de escaneo, sin detalles internos sensibles;
- cambios operativos de referencia/migración de almacenamiento.

El detalle queda limitado a identificadores técnicos y campos permitidos: acción, actor, tenant, `archivo_id`, contexto, tipo de entidad/vínculo cuando corresponda, resultado, fecha con zona, IP y `request_id`. Puede registrar metadata técnica no identificatoria como tipo MIME y tamaño. No registra bytes, miniaturas, texto extraído, URL firmada, secretos, nombre original del archivo si puede contener datos personales ni contenido clínico. La escritura de la auditoría forma parte del flujo de acceso: si no puede registrarse, el acceso privado falla cerrado.

### Requisitos no funcionales

- La descarga tiene que ser por streaming o por redirección controlada, sin cargar archivos completos en memoria cuando el tamaño lo desaconseje.
- La validación y el escaneo no pueden hacer disponible un archivo antes de terminar.
- La solución elegida debe documentar objetivos de disponibilidad, durabilidad, recuperación y consistencia sin copiar condiciones comerciales al repositorio.
- La restauración se prueba junto con la base: metadata sin objeto u objeto sin metadata se reporta como inconsistencia operativa.
- Los límites por contexto evitan que una subida desproporcionada degrade la API o el ancho de banda del tenant.
- Los logs operativos del proveedor pueden usarse para incidentes, pero no reemplazan la auditoría funcional de la plataforma.

## 11. Estrategia de pruebas

- **Configuración:** producción rechaza CORS vacío/comodín, `ENLACES_BASE_URL` HTTP o vacía y bases de verificación inválidas; desarrollo permite explícitamente URLs locales.
- **CORS:** preflight acepta solo el origen institucional exacto y no acepta la dirección de prueba ni un origen parecido.
- **Dominio/credencial:** sin dominio configurado no se emite credencial real; con dominio configurado la URL es HTTPS, pertenece al dominio y termina en token opaco conforme al formato de la etapa 1.
- **Notificaciones:** los enlaces generados por worker usan `ENLACES_BASE_URL` final y no contienen localhost ni dirección de prueba.
- **OAuth:** la configuración de redirección registrada coincide exactamente con las URLs esperadas y el callback final no acepta destinos arbitrarios.
- **Contrato de almacenamiento:** el mismo comportamiento de subir/listar/leer/descargar se verifica contra el adaptador local de desarrollo y contra el adaptador de nube en un entorno controlado.
- **Persistencia:** un archivo sigue accesible después de reiniciar la API o recrear el contenedor/serverless.
- **Autorización:** profesional B no lee archivo propio de A; otro tenant no lo lee; público no accede a archivos privados; portada pública solo si el contenido está publicado.
- **Validación:** extensión renombrada, tipo declarado falso, archivo vacío, tamaño excedido y muestra inofensiva de prueba de malware quedan rechazados o en cuarentena.
- **Auditoría:** subida, metadata, descarga/emisión de acceso y denegación quedan registradas; se verifica que el detalle no contiene contenido, URL firmada ni secretos.
- **Restauración:** una copia de prueba restaura metadata y objetos; la conciliación detecta faltantes y huérfanos.
- **Secretos:** escaneo del repositorio sin claves del proveedor, URLs internas con credenciales ni datos personales reales.

## 12. Dependencias

- PA-0.14 y PA-0.15 quedan resueltas al 2026-12-24 en lo que respecta a dominio activo y servicio/productividad de Cloudflare R2. Los pendientes son operativos: runbook de custodia del dominio, evidencia de smoke, inventario/backup/retención y evaluación legal/regional coordinada con PA-0.3/PA-0.4.
- PA-0.2: alojamiento de API/worker y consecuencias serverless, especialmente filesystem efímero y cron/worker.
- PA-0.3: región y transferencia internacional de datos; la evaluación del almacenamiento tiene que ser coherente con la de la base.
- PA-0.4: retención/custodia de respaldos, incluida la reconciliación base-objetos.
- Etapa 1: credencial QR, PA-1.2 (edición/presentación documental propia), PA-1.7 (foto de credencial) y PA-1.14 (contenido de la credencial).
- Etapa 2: enlaces firmados/portal y Google Calendar.
- Etapa 4: adjuntos clínicos, consentimiento de fotos y PA-4.6. Cloudflare R2 es el servicio transversal ya elegido; la etapa 4 sigue definiendo sus reglas clínicas, cifrado fino y retención.
- Autenticación propia y, si se habilita en el futuro, Google Cloud/OAuth para las URLs de ingreso o Calendar.
- Módulo `archivos` actual como punto de partida funcional, sin que su filesystem local sea apto para producción.

## 13. Riesgos y mitigaciones

| Riesgo                                                            | Mitigación                                                                                                  |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Pérdida de control o renovación del dominio                       | custodia documentada, acceso de recuperación institucional y checklist de renovación sin secretos           |
| Credenciales reales impresas antes de tiempo                      | bloqueo operativo/técnico hasta verificar dominio; datos ficticios en todos los entornos previos            |
| Cambio de dominio posterior al lanzamiento                        | redirección permanente si existe, comunicación y reemisión; evitarlo como requisito de salida               |
| Error de CORS o de redirect que deja el ingreso fuera de servicio | checklist de configuración y smoke de login/preflight antes de abrir                                        |
| Adopción accidental de cookies de API sin análisis                | mantener Bearer/`credentials: false`; cualquier cambio exige decisión nueva y revisión CSRF/CORS            |
| Archivos perdidos por filesystem efímero                          | prohibición de filesystem local en producción y puerta de salida con adaptador de nube                      |
| Filtración de imágenes clínicas                                   | contenedor privado, acceso autorizado, sin caché compartida, URLs firmadas restringidas o proxy y auditoría |
| Archivos maliciosos distribuidos por la plataforma                | validación de tipo/tamaño, antivirus/cuarentena y entrega segura                                            |
| Inconsistencia entre metadata y objetos                           | conciliación por hash/referencia, monitoreo operativo y prueba de restauración                              |
| Dependencia excesiva de un proveedor                              | evaluar compatibilidad con S3/exportación, backups independientes y runbook de salida                       |
| Transferencia internacional mal evaluada                          | análisis de residencia/subprocesadores, coordinado con PA-0.3/PA-0.4 y el endurecimiento de R2              |

## 14. Preguntas abiertas

- PA-0.14 resuelta al 2026-12-24: el dominio propio está activo en producción. Falta solo el runbook institucional sin secretos como endurecimiento operativo.
- PA-0.15 resuelta al 2026-12-24: Cloudflare R2 es la tecnología implementada y configurada como destino productivo. Quedan evidencia de smoke, backup/retención, inventario y evaluación legal/regional como endurecimiento coordinado con PA-0.3/PA-0.4.
- [PA-0.3](../preguntas-abiertas.md#plataforma-e-infraestructura): región/transferencia internacional de datos, ahora también aplicable al almacenamiento de objetos.
- [PA-0.4](../preguntas-abiertas.md#plataforma-e-infraestructura): retención y custodia de respaldos, incluida la parte de objetos.
- [PA-1.2](../preguntas-abiertas.md#legajos): qué puede editar/presentar el profesional. Este anexo no la cierra; solo remueve el bloqueo de infraestructura porque PA-0.15 ya está resuelta.
- [PA-1.7](../preguntas-abiertas.md#legajos): si la foto del profesional aparece en la credencial impresa. Este anexo no la cierra; `fotoUrl` sigue su decisión.
- PA-4.6 de la spec de etapa 4: cifrado fino, consentimiento y retención de adjuntos/firmas en imagen. Cloudflare R2 ya es la infraestructura transversal; la etapa 4 conserva su análisis clínico.

## 15. Desglose de tareas

| Tarea   | Trabajo                                                           | Terminado cuando                                                                                                |
| ------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| T-0L.1  | Checklist operativo de dominio                                    | existe runbook sin secretos con titularidad, DNS, HTTPS, renovación y responsables                              |
| T-0L.2  | Configurar dominio, TLS, frontend y API de producción             | las URLs públicas responden por el dominio propio y la dirección de prueba queda fuera de la configuración real |
| T-0L.3  | Actualizar `CORS_ORIGINS` y verificar preflight                   | el origen institucional exacto pasa y los orígenes de prueba/localhost no pasan en producción                   |
| T-0L.4  | Revisar cookies/sesión del frontend                               | se documenta que la API sigue Bearer/`credentials: false` o se escribe una decisión nueva antes de cambiarlo    |
| T-0L.5  | Actualizar redirecciones de ingreso/OAuth configuradas            | los flujos activos vuelven al dominio propio y no quedan destinos localhost/prueba en producción                |
| T-0L.6  | Actualizar Google Calendar cuando se habilite                     | callback y resultado usan las URLs finales exactas                                                              |
| T-0L.7  | Configurar `ENLACES_BASE_URL` y verificar enlaces de WhatsApp     | una notificación de prueba en producción contiene solo enlaces HTTPS del dominio propio                         |
| T-0L.8  | Configurar `credencial.urlVerificacionBase` y puerta ADR 0027     | sin dominio propio no sale credencial real; con dominio, el QR usa la base correcta y token opaco               |
| T-0L.9  | Completar evaluación operativa/legal de Cloudflare R2             | quedan documentados región/residencia, cifrado, política de acceso, límites, backups y evidencia de smoke       |
| T-0L.10 | Diseñar adaptador de almacenamiento de objetos                    | el módulo `archivos` puede usar nube en producción y filesystem solo en desarrollo/test, sin cambiar permisos   |
| T-0L.11 | Definir validación de archivos y antivirus/cuarentena             | un archivo no validado nunca queda descargable y el flujo tiene tests                                           |
| T-0L.12 | Implementar o especificar URLs firmadas/proxy                     | toda descarga privada queda autorizada, expira o es proxificada, y no aparece en logs/auditoría                 |
| T-0L.13 | Auditar accesos a archivos                                        | subida, metadata, descarga/emisión y denegación quedan registradas sin contenido ni URLs firmadas               |
| T-0L.14 | Plan de backup/restauración y conciliación base-objetos           | la prueba restaura metadata y bytes, detecta huérfanos/faltantes y queda documentada sin secretos               |
| T-0L.15 | Actualizar documentación operativa y OpenAPI si cambian endpoints | cualquier endpoint nuevo o cambio de contrato queda sincronizado en OpenAPI y matriz endpoint × rol             |
