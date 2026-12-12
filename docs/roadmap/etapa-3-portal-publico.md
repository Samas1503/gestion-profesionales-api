# Etapa 3 — Portal público, cursos y eventos

Estado: no iniciada.

## Objetivo

Dar visibilidad al Colegio y a sus capacitaciones, e informar al público qué profesionales están matriculados.

## Alcance

- Páginas con autoridades, legislación y matriculados habilitados.
- Publicación de cursos, capacitaciones y eventos.
- Participación de matriculados de otras provincias en las capacitaciones.
- Contenido actualizable por secretaría y presidencia.
- Pruebas y capacitación breve.

"Participación" se lee, por el criterio de aceptación, como poder conocer las capacitaciones. El 2026-12-10 el responsable acordó además el flujo de inscripción: convocatoria por curso con destinatarios, registro de inscripciones, disertantes externos y comprobante interno de cobro integrado con finanzas. Está especificado en el [anexo de convocatorias e inscripciones](../specs/etapa-3-anexo-inscripciones-y-convocatorias.md), sin implementar y fuera de la demo de la fase 1.

Si el sitio sigue en Google Sites o pasa a este sistema, está abierto. El backend igual tiene que poder servir autoridades, legislación, padrón y contenidos.

## Historias de usuario

- Como público, quiero ver el listado de matriculados habilitados, las autoridades y la legislación.
- Como secretaría o presidencia, quiero publicar y modificar capacitaciones y eventos sin pedir un cambio de código.
- Como matriculado de otra provincia, quiero enterarme de las capacitaciones disponibles.
- Como público, quiero que el listado coincida con quienes están habilitados en el legajo.

## Criterios de aceptación

- El público puede consultar el listado de matriculados habilitados, las autoridades y la legislación.
- La secretaría o la presidencia puede publicar y modificar capacitaciones y eventos sin ayuda técnica.
- Un matriculado de otra provincia puede conocer las capacitaciones disponibles.
- El listado público coincide con el estado de habilitación registrado en los legajos.

## Notas para esta API

El padrón sale de `padron_publico`, que ya filtra `habilitado`. Publicar es un `contenidos.publicado = true`. Las páginas en sí son del frontend.
