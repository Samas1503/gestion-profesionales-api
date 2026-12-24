# ADR 0029 — Almacenamiento privado de archivos en Cloudflare R2 detrás de un driver interno

- Estado: aceptada e implementada en backend; configuración productiva cargada para arranque y verificación operativa real pendiente
- Fecha de decisión operativa: 2026-12-22; documentada como ADR el 2026-12-23

## Contexto

El módulo `/v1/archivos` inicialmente guardaba binarios en el filesystem configurado por `UPLOADS_DIR`. Eso sirve para desarrollo y tests, pero no para el despliegue serverless/productivo: el filesystem es efímero, no se comparte entre instancias y no ofrece durabilidad ni restauración. El anexo de lanzamiento ya exigía almacenamiento en la nube para imágenes/fotos y dejaba la selección en PA-0.15.

El responsable ordenó implementar Cloudflare R2 para la cuenta del Colegio de Podólogos, sin exponer objetos directamente y sin cambiar endpoints ni permisos.

## Decisión

- Toda escritura/lectura física de archivos pasa por la abstracción interna `AlmacenamientoArchivosService`. Los módulos de negocio no conocen si el destino es disco o R2.
- `STORAGE_DRIVER=local` conserva disco solo para desarrollo/tests. En `NODE_ENV=production` el arranque falla si falta `STORAGE_DRIVER` o si se configura `local`.
- `STORAGE_DRIVER=r2` usa la API compatible con S3 de Cloudflare R2 mediante `@aws-sdk/client-s3`, `region: 'auto'`, endpoint derivado de `R2_ACCOUNT_ID` salvo que `R2_ENDPOINT` explícito tenga prioridad, y credenciales `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` solo por entorno.
- El bucket es privado. La API no genera URLs públicas ni firmadas. La descarga sigue pasando por la API, que aplica tenant, autenticación/permiso, minimización y streaming.
- Las claves usan la convención `<tenantSlug>/<contexto>/<yyyy>/<mm>/<archivoId>.<ext>`. La validación de rutas/claves es compartida entre drivers y rechaza separadores ambiguos, valores absolutos, traversal y longitudes excesivas.
- La subida preserva el `ContentType` recibido/validado y usa `IfNoneMatch: '*'` para no pisar objetos existentes. El SDK se carga perezosamente solo cuando una operación R2 lo necesita.
- `abrir` es asíncrono y verifica existencia/metadata antes de streamear. Si falta el objeto físico, el dominio responde `NO_ENCONTRADO`/404 antes de comenzar la respuesta.
- El rollback de una subida usa `eliminar` del driver, no operaciones de filesystem acopladas al módulo.
- La configuración inválida falla cerrado y nombra variables faltantes sin imprimir valores. `R2_ENDPOINT` debe ser URL válida, HTTPS en producción y sin credenciales embebidas.

## Consecuencias

- Cloudflare R2 queda elegido como tecnología implementada; PA-0.15 queda acotada a contratación/provisión real, evaluación legal/residencia, configuración de cuenta/bucket y operación. No hace falta volver a elegir el motor salvo una decisión nueva.
- El backend arranca en producción con la configuración cargada, pero la operación real sigue pendiente hasta verificar cuenta/bucket/credenciales con una prueba real de subida/descarga. Si esa verificación revela provisión incompleta, hay que completarla antes de depender de archivos productivos.
- Si existieran archivos previos en disco o en un entorno efímero, no se asume migración automática: hace falta inventario, copia verificada por hash, conciliación de huérfanos y corte auditado.
- Los endpoints, DTOs, permisos y contrato público no cambian. La autorización sigue estando en la API y no en reglas públicas del bucket.
- La disponibilidad de descargas pasa a depender de R2 y de la configuración de red/credenciales. Hace falta monitoreo/runbook y una política de backup/retención coherente con Neon.
- El antivirus/escaneo de contenido del anexo de lanzamiento sigue siendo un endurecimiento pendiente: R2 no lo provee por sí solo.

## Alternativas descartadas

- **Seguir en filesystem productivo:** efímero en serverless, sin compartición entre instancias ni durabilidad operativa.
- **URLs públicas del bucket:** expone objetos sin pasar por permisos/tenant y rompe minimización.
- **URLs firmadas:** delega control de acceso en credenciales temporales fuera de la API y complica revocación/auditoría; la descarga proxificada conserva una sola frontera de autorización.
- **Acoplar R2 directamente en `ArchivosService`:** impediría conservar desarrollo/tests simples y mezclaría infraestructura con reglas de negocio.
