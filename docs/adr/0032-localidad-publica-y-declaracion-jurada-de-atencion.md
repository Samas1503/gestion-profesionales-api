# ADR 0032 — Localidad pública y declaración jurada de lugar de atención

- Estado: aceptada como decisión de producto; implementación pendiente
- Fecha: 2026-12-26

## Contexto

El padrón y los perfiles públicos implementados omiten la localidad del profesional porque PA-3.14 estaba abierta. El modelo actual tampoco tiene una columna estructurada `localidad`: la única fuente operativa es `profesionales.lugar_atencion`, texto libre que puede contener una dirección exacta o un domicilio. Además, el responsable pidió resguardar legalmente al Colegio mediante una declaración jurada de cada profesional sobre consultorio/s o tratamientos a domicilio.

## Decisión

- PA-3.14 queda cerrada: la localidad del matriculado debe mostrarse en el padrón público y en el perfil público.
- El contrato objetivo agrega `localidad: string | null` a `PadronItem`, `PerfilPublicoResumen` y `PerfilPublico`. `null` representa ausencia o dato todavía no confiable; no se inventan localidades ni se copia acríticamente la heurística agregada del tablero como verdad individual.
- La localidad pública es un dato minimizado asociado al lugar de atención declarado. Nunca habilita por sí misma a publicar `lugarAtencion` completo, domicilio, dirección exacta, contacto ni modalidad de tratamientos a domicilio.
- Cada profesional debe firmar una declaración jurada indicando consultorio/s donde atiende o si realiza tratamientos a domicilio, para resguardar legalmente al Colegio. La declaración acompaña altas o cambios futuros del dato y se versiona ante cambios de texto o de modalidad.
- La declaración jurada es interna/legal. Debe conservar constancia de declarante, fecha/hora, versión del texto, evidencia del medio de firma/aceptación y auditoría. No se publica completa.
- PA-3.18 deja abiertos solo el texto legal exacto, la modalidad de firma/aceptación y el momento operativo de la primera regularización de legajos ya cargados.

El detalle funcional está en la [spec de etapa 3, RN-3.23 a RN-3.30](../specs/etapa-3-portal-publico.md).

## Consecuencias

- Backend, funciones SQL públicas, DTOs, `docs/openapi/v1.yaml` y frontend actuales todavía omiten la localidad. Actualizarlos es un pendiente de implementación, no un cambio ya desplegado.
- La implementación debe normalizar o estructurar la fuente antes de exponerla. La existencia de una derivación de localidades en estadísticas no convierte ese texto libre en dato público confiable.
- No existen tablas, endpoints, permisos ni pantallas de declaración jurada. La implementación futura debe diseñarlas con minimización y auditoría.
- Publicar lugar de atención exacto sigue abierto en PA-1.10 y no queda resuelto por esta decisión.

## Alternativas descartadas

- **Exponer `lugar_atencion` completo:** puede revelar domicilio o dirección exacta y excede lo decidido.
- **Derivar y mostrar automáticamente cualquier texto como localidad:** puede publicar errores o datos no confiables.
- **Redactar un texto legal definitivo sin validación:** la redacción jurídica exacta corresponde al Colegio/legales y queda en PA-3.18.
