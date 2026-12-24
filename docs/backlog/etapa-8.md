# Backlog — Etapa 8, simulador 3D ampliado (planificada)

Estado al 2026-12-24: **planificada, no iniciada**. No implementar hasta la aprobación de la etapa. La reunión del 2026-12-13 la ubicó después de la etapa 6. No hay endpoints implementados, migraciones, catálogo de zonas de cuerpo completo, correlaciones ni modelo 3D ampliado.

## Decisiones de diseño ya cerradas

- [x] Ubicación en el roadmap: etapa futura posterior a la etapa 6.
- [x] Extiende el mapa 3D del pie de la etapa 4 hacia el resto del cuerpo.
- [x] Uso educativo y de apoyo clínico; no es diagnóstico automatizado ni calcula probabilidades/conductas.
- [x] Las correlaciones deben ser contenido curado por profesionales expertos y acompañado de fuentes.
- [x] No escribe automáticamente en la historia clínica.
- [x] No agrega permisos nuevos: usa `historia.leer` y `historia.escribir` de la etapa 4.
- [x] Mantiene la visibilidad de la etapa 4: el código interno de afecciones nunca se muestra a pacientes ni público.
- [x] Depende de la etapa 4 implementada y del simulador 3D del pie funcionando.

## Trabajo preliminar pendiente

- [ ] Cerrar PA-8.1: fuentes clínicas, criterio de evidencia, validadores, proceso editorial y versionado de correlaciones.
- [ ] Coordinar la reunión con podólogos matriculados expertos y relacionarla con PA-4.12 de la tanda 2026-12-14 para no duplicar descripciones de afecciones; no confundir con PA-4A.12 del anexo A, que trata el tobillo.
- [ ] Definir el catálogo de zonas de cuerpo completo sin inventar anatomía durante el desarrollo.
- [ ] Definir si las correlaciones son globales de plataforma, por tenant o mixtas, junto con el proceso editorial.
- [ ] Diseñar la interfaz para que el contenido se presente como apoyo educativo y nunca como diagnóstico del paciente.
- [ ] Esperar la implementación de la etapa 4 y del simulador 3D del pie antes de escribir contrato final, modelo físico, endpoints implementados o migraciones.

Criterios: [etapa 8](../roadmap/etapa-8-simulador-3d-ampliado.md) y [spec](../specs/etapa-8-simulador-3d-ampliado.md).
