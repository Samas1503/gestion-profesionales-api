# Etapa 3 — Portal público, cursos y eventos

Estado al 2026-12-26: implementada y desplegada en producción. El backend ya sirve padrón/perfiles/contenidos públicos, administración de contenidos con portadas, solicitudes públicas de matriculación con revisión interna y quejas/sugerencias internas. Las convocatorias, inscripciones y disertantes de cursos, la localidad visible y la declaración jurada quedaron implementadas en la rama `feat/etapa-3-portal-publico-fase-2` (PR pendiente contra `dev`; sin mergear, desplegar ni migrar).

## Objetivo

Dar visibilidad al Colegio y a sus capacitaciones, e informar al público qué profesionales están matriculados.

## Alcance

- Páginas con autoridades, legislación y matriculados habilitados.
- Publicación de cursos, capacitaciones y eventos.
- Participación de matriculados de otras provincias en las capacitaciones.
- Contenido actualizable por secretaría y presidencia.
- Pruebas y capacitación breve.

"Participación" se lee, por el criterio de aceptación, como poder conocer las capacitaciones. El 2026-12-10 el responsable acordó además el flujo de inscripción: convocatoria por curso con destinatarios, registro de inscripciones, disertantes externos y comprobante interno de cobro integrado con finanzas. Está especificado en el [anexo de convocatorias e inscripciones](../specs/etapa-3-anexo-inscripciones-y-convocatorias.md), sin implementar y fuera de la demo de la fase 1.

El 2026-12-14, por la reunión del 13/12 con el Colegio, se sumaron a la etapa: el llamado a la acción para recién egresados con su solicitud pública de matriculación y el circuito interno de resolución; el contenido editorial que aclara que el Colegio es el ente regulador provincial y no una escuela; el aviso de información pública con la Ley 5784/18 y los pasos para verificar una credencial antes de atenderse; la quita de especialidades de los perfiles por [ADR 0022](../adr/0022-especialidades-diferidas-en-perfiles.md); y la pestaña de quejas y sugerencias solo para directivos, especificada en el [anexo de quejas y sugerencias](../specs/etapa-3-anexo-quejas-y-sugerencias.md) con [ADR 0024](../adr/0024-quejas-y-sugerencias-solo-directivos.md). El 2026-12-26 se sumaron además la publicación minimizada de la localidad del matriculado en padrón/perfil y la declaración jurada interna de consultorio/s o tratamientos a domicilio. Detalle verificable en la [spec de la etapa](../specs/etapa-3-portal-publico.md).

Si el sitio sigue en Google Sites o pasa a este sistema, está abierto. El backend igual tiene que poder servir autoridades, legislación, padrón y contenidos.

## Historias de usuario

- Como público, quiero ver el listado de matriculados habilitados, las autoridades y la legislación.
- Como secretaría o presidencia, quiero publicar y modificar capacitaciones y eventos sin pedir un cambio de código.
- Como matriculado de otra provincia, quiero enterarme de las capacitaciones disponibles.
- Como público, quiero que el listado coincida con quienes están habilitados en el legajo.
- Como recién egresado, quiero pedir mi matriculación desde el portal sin tener cuenta, dejando mis documentos de respaldo declarados, mi teléfono y mi mail (agregada el 2026-12-14).
- Como presidencia o secretaría, quiero ver las solicitudes de matriculación y aprobarlas, observarlas o rechazarlas (agregada el 2026-12-14).
- Como público, quiero saber que el Colegio es el ente regulador provincial y cómo verificar la matrícula de un profesional antes de atenderme (agregada el 2026-12-14).
- Como profesional matriculado, quiero enviar una queja o sugerencia a la comisión directiva (agregada el 2026-12-14).
- Como presidencia, quiero leer y responder las quejas y sugerencias sin exponerlas al público (agregada el 2026-12-14).

## Criterios de aceptación

- El público puede consultar el listado de matriculados habilitados, las autoridades y la legislación.
- La secretaría o la presidencia puede publicar y modificar capacitaciones y eventos sin ayuda técnica.
- Un matriculado de otra provincia puede conocer las capacitaciones disponibles.
- El listado público coincide con el estado de habilitación registrado en los legajos.
- Una persona recién egresada puede enviar la solicitud de matriculación sin cuenta y presidencia o secretaría puede resolverla; al aprobarla se inicia el alta del legajo (agregado el 2026-12-14).
- El portal aclara que el Colegio es el ente regulador provincial y muestra el aviso de información pública con los pasos de verificación y la Ley 5784/18 configurable (agregado el 2026-12-14).
- Los perfiles públicos y el legajo no muestran especialidades (agregado el 2026-12-14). La localidad sí debe mostrarse en padrón y perfil público como dato minimizado cuando se implemente la decisión del 2026-12-26; nunca se publican lugar exacto, domicilio ni modalidad de atención a domicilio.
- Las quejas y sugerencias solo las ven los directivos definidos y nunca aparecen en el portal público (agregado el 2026-12-14).

## Notas para esta API

El padrón sale de `padron_publico`, que ya filtra `habilitado`. Publicar es un `contenidos.publicado = true`. Las páginas en sí son del frontend.

De la actualización del 2026-12-14 ya están implementados el pack tenant de solicitudes, el throttler `formulario`, la escritura pública por función `SECURITY DEFINER`, la resolución interna con alta transaccional del legajo, las quejas/sugerencias internas y la omisión de especialidades en las salidas públicas. Las imágenes de contenidos están implementadas como portadas autorizadas, pero los adjuntos anónimos de la solicitud de matriculación siguen bloqueados por PA-3.17. El contenido editorial del ente regulador y el aviso de la ley no llevan endpoints nuevos: son páginas del frontend, con la Ley 5784/18 confirmada y configurable. Las convocatorias/inscripciones, la localidad pública y la declaración jurada quedaron implementadas en la rama `feat/etapa-3-portal-publico-fase-2` (PR pendiente); el consumo de frontend y la redacción legal definitiva del texto (PA-3.18) siguen pendientes.
