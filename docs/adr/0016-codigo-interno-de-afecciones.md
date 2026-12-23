# ADR 0016 — Código interno de afecciones del Colegio como simbología complementaria al CIE-10

- Estado: aceptada
- Fecha: 2026-12-09

## Contexto

El Colegio de Podólogos de la Provincia de Jujuy usa una lámina propia de charting podológico: **30 símbolos numéricos** (heloma, onicomicosis, hallus valgus, pie plano, paciente diabético, etc.) que el profesional dibuja sobre la ficha gráfica del pie. El responsable pidió incorporarla «además de usar los códigos» CIE-10 del [ADR 0010](0010-codificacion-cie10-para-afecciones.md) y el [anexo A](../specs/etapa-4-anexo-mapa-corporal-y-afecciones.md).

Hay que decidir cómo conviven ambas codificaciones y cómo se gobierna el catálogo propio.

## Opciones

| Criterio                   | Reemplazar CIE-10 por el código interno                                                                                              | Código interno como capa complementaria                                                   | Código interno con equivalencia CIE-10 obligatoria                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Estándar sanitario         | Se pierde el estándar (CIE-10, ADR 0010): sin interoperabilidad ni estadística                                                       | Se conserva CIE-10 como clasificación oficial                                             | Se conserva, pero exige un mapeo que el Colegio no definió                                                              |
| Uso real en el consultorio | La lámina es la práctica cotidiana del Colegio, pero no alcanza para la historia clínica formal (Ley 26.529, diagnóstico codificado) | Cada capa cumple su función: símbolo rápido en el mapa, diagnóstico formal en la historia | El mapeo 1:1 no existe en varios casos (p. ej. heloma con helosis) y un mapeo inventado sería un dato clínico inventado |
| Gobierno del catálogo      | El catálogo sería del todo propio                                                                                                    | El catálogo propio queda inmutable y auditable, sin comprometer el estándar               | Depende de validar equivalencias con el Colegio                                                                         |

## Decisión

- El código interno **se suma** al CIE-10, no lo reemplaza. Es una simbología de charting podológico propia del Colegio, en una capa distinta del mapa del anexo A.
- El catálogo `catalogo_afecciones_internas` es **global, sin `tenant_id`**, de solo lectura para la API: los códigos 1–30 son inmutables por trigger (se desactivan con `activo`, nunca se borran ni renombran) y solo una migración puede extenderlo con códigos mayores a 30.
- Cada código puede llevar una columna **nullable** `cie10_sugerido` (equivalencia orientativa), que se crea **sin valores** hasta que el Colegio valide el mapeo (pregunta abierta). No se inventan equivalencias.
- La habilitación es **por tenant** mediante `catalogo_ajustes_tenant` del anexo B: el catálogo es del Colegio de Podólogos de Jujuy y otros tenants no lo ven salvo habilitación expresa.
- Los trazos de los íconos SVG (`afi-01`…`afi-30`) viven en el frontend y están **pendientes de validación por la tesorera del Colegio** (pregunta abierta); el backend solo guarda la clave del ícono.

## Consecuencias

- Las marcas (`marcas_afeccion_interna`) conviven con las afecciones CIE-10 del anexo A sin relación obligatoria entre sí; una no infiere la otra.
- La escritura queda restringida al profesional tratante miembro activo del Colegio; el acceso nunca es público, y el rol `paciente` = No (decidido por el responsable el 2026-12-09): nunca ve el código interno, ni en la API, ni en vistas del paciente, ni en exportaciones.
- La ortografía de la lámina se respeta tal cual («HALLUS», «HELOMA SÉPTICO»); cualquier corrección es una decisión del Colegio, no del sistema.
- Si el Colegio valida equivalencias CIE-10, se cargan en `cie10_sugerido` con una migración y siguen siendo orientativas, no un diagnóstico.

## Alternativas descartadas

- Reemplazar CIE-10: pierde el estándar sanitario y contradice el ADR 0010.
- Mapeo obligatorio: equivalencias inventadas serían datos clínicos falsos.
- Catálogo por tenant: la lámina es una sola y del Colegio; duplicarla por tenant rompe la inmutabilidad compartida y la comparabilidad.
