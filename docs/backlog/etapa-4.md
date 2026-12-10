# Backlog — Etapa 4, historia clínica

Estado al 2026-12-09: **no iniciada** y fuera del entregable de la fase 1. La spec y los anexos fueron actualizados hacia una historia clínica genérica por plantillas versionadas, con catálogo CIE-10 y código interno de afecciones solo para profesionales. No hay endpoints ni flujos implementados.

## Antes de implementar

- [ ] Releer la spec vigente del núcleo y los anexos antes de escribir migraciones o endpoints; no usar la migración inicial como diseño completo.
- [ ] Cerrar las preguntas clínicas y legales PA-4.x, PA-4A.x, PA-4B.x y PA-4C.x que condicionan plantillas, anatomía, exportación, cifrado, auditoría de lecturas y validación profesional.
- [ ] Validar con la profesional de referencia las plantillas, el mapa corporal, los símbolos internos y la anatomía del prototipo.
- [ ] Investigar la novedad de Geblix y conocer el export real antes de prometer migración de historias.
- [ ] Definir el almacén de archivos y el tratamiento de adjuntos/fotos antes de implementarlos.

## Implementación pendiente

- [ ] Crear y leer la historia de los pacientes del profesional autenticado.
- [ ] Guardar la ficha con la zona afectada en esa historia.
- [ ] Mantener la RLS que impide leer la historia de otro profesional.
- [ ] Implementar el núcleo relacional y las plantillas versionadas según la spec vigente, sin copiar Geblix entero.
- [ ] Incorporar funciones de a una, con auditoría de lectura/escritura y minimización de datos clínicos.
- [ ] Recién migrar historias de Geblix cuando se conozca el export y la novedad mencionada para enero.

Criterios: [etapa 4](../roadmap/etapa-4-historia-clinica.md) y [spec](../specs/etapa-4-historia-clinica.md).
