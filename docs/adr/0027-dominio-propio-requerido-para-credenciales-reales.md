# ADR 0027 — Dominio propio requerido para credenciales reales

- Estado: aceptada; dominio del frontend activo y verificación operativa final pendiente

> **Lectura vigente 2026-12-23:** el dominio institucional del frontend ya existe y el backend permanece deliberadamente en su URL multi-institución `vercel.app`. La condición de fondo sigue vigente: no imprimir/usar credenciales reales sin comprobar que `credencial.urlVerificacionBase` del tenant productivo apunta a la ruta pública correcta y que una credencial controlada resuelve end-to-end. La custodia/renovación del dominio debe quedar documentada fuera del repo.

- Fecha: 2026-12-14

## Contexto

La credencial de la etapa 1 imprime una URL de verificación con un token opaco. El token se resuelve a través de `public.ruteo_credenciales` y la verificación pública devuelve un resultado mínimo; el QR no lleva matrícula, documento ni datos personales. Esa minimización es una invariante de seguridad y no se revisa en esta decisión.

En desarrollo y previews las URLs públicas cambian o pertenecen a direcciones de prueba. Si una credencial real se imprime con una de esas direcciones, el código queda ligado a una URL fuera del control institucional del Colegio. Cambiarla después no edita el papel ya impreso: exige mantener redirecciones o reemitir credenciales. Además, una dirección de prueba debilita la confianza de quien verifica antes de atenderse.

En la [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md) el Colegio decidió usar un dominio propio en lugar de la dirección de prueba, comprarlo con el mail del Colegio y generar las credenciales con datos reales recién cuando ese dominio exista. Quién ejecuta la compra/registración quedó abierto en PA-0.14.

## Decisión

- Ninguna credencial con datos reales se emite antes de que el dominio propio del Colegio esté activo con HTTPS y configurado como base pública de verificación. Esta es una condición de salida, no una recomendación de despliegue.
- Antes de esa condición solo se emiten credenciales de prueba con datos ficticios. Desarrollo, CI y previews pueden usar localhost o direcciones de prueba exclusivamente con ese tipo de datos.
- La base de verificación de producción es una ruta pública del frontend bajo el dominio propio, configurada en `<schema>.configuracion(datos).credencial.urlVerificacionBase`. La URL completa del QR es HTTPS y termina en el token opaco como último segmento.
- Esta decisión **coexiste sin cambios** con el diseño de verificación por token opaco: `public.ruteo_credenciales` sigue siendo el índice de ruteo y `/v1/verificacion/{token}` sigue devolviendo el resultado mínimo. El dominio propio no reintroduce matrícula, documento, email ni datos personales en el QR ni en la respuesta pública.
- El dominio propio no es un control de autenticación ni reemplaza la validación de configuración, la revocación de credenciales o la minimización de la verificación. Es la raíz institucional estable donde esas protecciones se publican.
- La misma salida exige coherencia de las URLs públicas relacionadas: `CORS_ORIGINS` con orígenes exactos y sin comodín, `ENLACES_BASE_URL` HTTPS para enlaces de notificaciones/portal, destinos finales de ingreso con Google y, cuando se habilite, URLs exactas de Google Calendar. Ninguna configuración real apunta a localhost ni a la dirección de prueba.
- El dominio se compra con el mail del Colegio y la titularidad/recuperación quedan bajo control institucional. PA-0.14 define quién ejecuta la compra y la registración. Los datos operativos y accesos se documentan fuera del repositorio, sin secretos.
- Cambiar el dominio después de imprimir credenciales reales es un cambio incompatible. Solo se admite con un plan operativo de redirección permanente, comunicación y/o reemisión; no se asume como camino normal.
- La implementación técnica de la puerta de salida y el checklist operativo se especifican en el [anexo de lanzamiento, dominio y almacenamiento](../specs/etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md). Esta ADR no implementa esa validación ni modifica el contrato de verificación.

## Consecuencias

- El lanzamiento de credenciales impresas con datos reales queda condicionado a verificar operativamente dominio/base de verificación/resolución end-to-end, aunque el software de la etapa 1 esté implementado y el dominio ya exista. Las pruebas con datos ficticios pueden continuar sin esperar esa verificación.
- Las credenciales generadas en entornos previos no tienen valor institucional real y no deben presentarse como tales. Al momento de la decisión no había datos reales ni migración de credenciales históricas que hacer; si aparecieran credenciales reales emitidas antes de la verificación final, hoy sí haría falta inventario y decisión operativa de reemisión.
- La configuración de `credencial.urlVerificacionBase` deja de ser solo una preferencia de formato: antes de producción real, su ausencia, su uso de HTTP, una dirección de prueba o una URL fuera del dominio deben fallar cerrados para emisión real.
- La verificación pública mantiene 404 uniforme y respuesta mínima para token inválido/revocado; no se agrega un endpoint público nuevo ni se expone información adicional por estar en el dominio institucional.
- Coordinar dominio, frontend, API, proveedor de identidad y notificaciones se vuelve parte del checklist de salida. Un error en cualquiera de esas URLs puede dejar fuera de servicio ingreso, enlaces o verificación aunque la base esté correcta.
- La compra/registración efectiva no queda automatizada por el sistema. El dominio ya existe; PA-0.14 queda reducida a documentar custodia/renovación/recuperación y verificar la configuración real por entorno.
- Si el dominio cambiara después del lanzamiento, el costo operativo de redirección o reemisión queda explícitamente aceptado como excepción, no como diseño.

## Alternativas descartadas

- **Emitir credenciales reales con la dirección de prueba y cambiarla después:** deja documentos físicos ligados a una URL no institucional y potencialmente transitoria. La redirección futura no está garantizada ni corrige la confianza inicial.
- **Usar la matrícula o documento en la URL para independizarse del dominio:** viola la minimización del QR y expone identificadores personales en cualquier lectura del código.
- **Redirigir siempre la dirección de prueba al dominio final:** mantiene dependencia operativa de la dirección anterior y no soluciona credenciales ya distribuidas si esa redirección se interrumpe.
- **Esperar a que el primer despliegue defina cualquier dominio estable:** confunde una URL técnica de hosting con la identidad institucional. El dominio tiene que pertenecer y ser recuperable por el Colegio.
