# ADR 0010 — CIE-10 como codificación de las afecciones podológicas

- Estado: aceptada
- Fecha: 2026-12-08

## Contexto

La podóloga necesita registrar las afecciones del paciente sobre una ilustración del pie, clasificadas por el código sanitario estándar. Hay que elegir qué sistema de codificación usar en Argentina, considerando oficialidad, cobertura de la práctica podológica y licencias.

## Opciones

| Criterio                | CIE-10 (OMS/OPS)                                                                                                                                                                          | CIE-11 (OMS)                                                                                   | SNOMED CT                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estado en Argentina     | Clasificación vigente para morbimortalidad: el Ministerio de Salud, a través de la DEIS y el Centro Argentino de Clasificación de Enfermedades, la usa y publica sus boletines con CIE-10 | En transición: el país asumió el compromiso de incorporarla (OPS, 2023), en foco en mortalidad | Terminología clínica recomendada para la historia clínica electrónica: Res. 680/2018 y Estrategia de Salud Digital                                        |
| Tipo                    | Clasificación estadística: una categoría por afección                                                                                                                                     | Clasificación con posible poscoordinación                                                      | Terminología clínica con conceptos muy finos (hallazgos, procedimientos, anatomía)                                                                        |
| Cobertura de podología  | Buena para afecciones: uñas, micosis, deformidades, callos, úlceras, pie diabético                                                                                                        | Mayor detalle, mapeo desde CIE-10 disponible                                                   | La mayor, incluida la anatomía y la lateralidad                                                                                                           |
| Licencia                | La OMS licencia sus clasificaciones bajo CC BY-ND 3.0 IGO: uso comercial permitido sin adaptar los códigos y con cita                                                                     | CC BY-ND 3.0 IGO; traducciones y mapeos requieren acuerdo escrito de la OMS                    | Licencia de afiliado gratuita en países miembros (Argentina desde 2018), tramitada ante el Centro Nacional de Terminología; sublicencia y reportes de uso |
| Costo de adopción ahora | Bajo: catálogo público, sin trámite                                                                                                                                                       | Medio: sin catálogo nacional vigente para morbilidad clínica                                   | Medio: trámite de licencia, contenido que no se puede redistribuir en el repositorio                                                                      |

## Decisión

- La codificación de afecciones es **CIE-10**, en el subconjunto podológico de la spec de etapa 4 (anexo A), con **versión de catálogo** referenciada por cada registro.
- Se mantiene la capacidad de evolucionar sin romper registros: `catalogo_versiones` y columnas **nulas** `cie11_codigo` y `snomed_ct_id`. No se cargan hasta cerrar la pregunta con el cliente y gestionar la licencia que corresponda.
- No se redistribuyen traducciones ni mapeos propios. Los títulos en español se toman de la edición oficial cuando se valide; hasta entonces la UI usa el título oficial de la OMS y marca el español como provisional.
- Se cita a la OMS en la UI y en los documentos: nombre de la clasificación, edición y fuente, con la aclaración de que el contenido no está modificado.

## Consecuencias

- Los códigos se obtienen del archivo oficial de la OMS (ClaML) y el script de seed falla si un código no existe: no se escriben códigos de memoria.
- Esto no es asesoría legal: los términos vigentes de cada licencia se confirman en la fuente antes de producción.
- Un cambio a CIE-11 o SNOMED CT es una versión nueva del catálogo más, en su caso, un mapeo con acuerdo y licencia.

## Alternativas descartadas

- SNOMED CT como primario: aporta valor a futuro, pero exige licencia de afiliado y sublicencia, y su contenido no puede publicarse en un repositorio abierto.
- CIE-11 como primario: sin adopción nacional para morbilidad clínica y con restricciones para mapeos y traducciones.
- Nomenclador propio: el pedido es el código sanitario estándar.

## Fuentes

- OMS: CIE-10 2019 (ClaML) en `icdcdn.who.int/icd10/claml/`; licencias de las clasificaciones en la página de permisos y licencias de la OMS y en el ICD-11 Terms of Use and License Agreement.
- Argentina: boletines de la Comisión Nacional de Clasificación de Enfermedades (DEIS); Centro Nacional de Terminología en Salud, SNOMED CT y licencia gratuita; OPS, 2023, implementación de CIE-11 en Argentina.
