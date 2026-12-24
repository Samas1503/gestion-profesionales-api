# Etapa 4 — Historia clínica digital

Estado al 2026-12-24: no iniciada; especificación y anexos actualizados. Solo stubs/contrato objetivo donde aplique; no implementar hasta orden explícita.

## Actualización 2026-12-14 — reunión del 13/12 con el Colegio

La especificación detallada quedó actualizada en [la spec de la etapa](../specs/etapa-4-historia-clinica.md) y sus anexos. En síntesis:

- La diabetes se registra con una clasificación estructurada (`sin_diabetes`, insulinodependiente, no insulinodependiente o no informada) en el núcleo relacional `hc_antecedentes` —no solo en el JSONB de la plantilla, que es solo el mecanismo de captura— y se destaca durante la atención; el circuito de obligatoriedad queda en PA-4.11.
- Todo encuentro cerrado exige al menos un diagnóstico CIE-10 asignable (`422 DIAGNOSTICO_CIE10_FALTANTE` si falta). El código interno del Colegio sigue siendo complementario y nunca visible para pacientes.
- La historia se crea o reutiliza al iniciar la atención de un turno (`POST /v1/turnos/{turnoId}/atencion`), no al reservar; el vínculo vive en `encuentros.turno_id` y la agenda no expone datos clínicos. La primera visita como tipo de turno más largo y la marca `turnos.es_primera_visita` pertenecen a la [sección 16 de la spec de etapa 2](../specs/etapa-2-agenda-de-turnos.md#16-actualización-2026-12-14--reunión-del-1312-con-el-colegio); acá solo se consumen.
- Las afecciones y diagnósticos ubicados se proyectan como marcas CIE-10 para el simulador 3D del pie (`GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas`); las marcas internas son una capa separada del anexo C. El impacto de la afección en el resto del cuerpo pertenece a la [etapa 8](../specs/etapa-8-simulador-3d-ampliado.md).
- Las descripciones clínicas y la validación visual esperan la reunión con podólogos matriculados expertos (PA-4.12 del núcleo, distinta de PA-4A.12, que es solo la decisión sobre la zona de tobillo). No se inventan en esta documentación.

### Tareas especificadas para la implementación

El desglose completo está en las specs; el orden sugerido para esta etapa es:

1. **Núcleo** (T-4.1 a T-4.18 de la spec principal): tablas, RLS, endpoints y cierre transaccional.
2. **Integración con agenda** (T-4.19): `encuentros.turno_id` única y nullable, endpoint de inicio de atención con idempotencia, agenda sin exposición clínica. Requiere validar contra la etapa 2 implementada los estados de turno y la lectura de `turnos.paciente_id`.
3. **Diabetes estructurada** (T-4.20 + T-4B.17): dominio reservado de cuatro códigos, catálogo cerrado, materialización al cerrar y lectura derivada de la clasificación vigente; la obligatoriedad espera PA-4.11.
4. **CIE-10 obligatorio** (T-4.21 + T-4B.18): validación de publicación `PLANTILLA_SIN_CIE10`, precedencia de errores de esquema/dominio y rollback completo.
5. **Simulador 3D** (T-4.22 + T-4A.12 a T-4A.14 del anexo A): endpoint consolidado de marcas, ubicación opcional sin inferencia y capas separadas.
6. **Proyecciones de plantilla** (T-4B.20): lista blanca de mapeos `nucleo_destino` por tipo de campo.
7. **Validación experta** (T-4.23 + T-4B.19): bloqueada por PA-4.12; incorpora descripciones y ajustes de catálogos solo después de la reunión.

## Objetivo

Registrar de forma digital la historia clínica de los pacientes, con una ficha gráfica.

## Alcance

- Historia clínica por paciente.
- Ficha gráfica con la zona afectada.
- Incorporación progresiva de funciones.
- Pruebas y capacitación breve.

La ficha es del pie, en la línea de la que usan los odontólogos. El catálogo de zonas y los códigos CIE-10 están especificados en el anexo A, y el render usa el prototipo 3D aprobado; la validación anatómica y clínica final sigue abierta con expertos. También se mencionó la foto del paciente y el teléfono como identificadores: el teléfono ya vive en `pacientes`, mientras que la foto sigue pendiente de la decisión de almacenamiento de archivos (PA-4.4/PA-4.6) y el momento de carga de ambos datos sigue abierto.

La incorporación progresiva significa que esta etapa no tiene que copiar Geblix entero. Videoconsultas quedan afuera.

## Historias de usuario

- Como profesional, quiero crear y consultar la historia clínica de mis pacientes.
- Como profesional, quiero iniciar la atención desde un turno y que cada atención quede vinculada a la historia sin copiar datos a mano.
- Como profesional, quiero marcar la zona afectada en la ficha y que quede guardada en la historia.
- Como profesional, quiero ver la clasificación de diabetes y las marcas/diagnósticos codificados sobre el modelo 3D del pie.
- Como paciente, quiero que mi historia no la abra quien no es el profesional autorizado.

## Criterios de aceptación

- El profesional puede crear y consultar la historia clínica de sus pacientes.
- Al atender el primer turno se crea o reutiliza la historia; los turnos siguientes pueden generar encuentros vinculados sin duplicar filas.
- Todo encuentro cerrado tiene al menos un diagnóstico CIE-10 asignable.
- La clasificación de diabetes queda registrada de forma estructurada y visible para el profesional.
- La ficha gráfica permite indicar la zona afectada y queda guardada en la historia clínica.
- El profesional puede leer las marcas CIE-10 ubicables del modelo 3D; los diagnósticos sin zona no se ubican por inferencia.
- Solo el profesional autorizado accede a la historia clínica de sus pacientes.

## Notas para esta API

La especificación ya define núcleo relacional, plantillas configurables, catálogos CIE-10/zonas, integración con agenda y capa de marcas para el modelo 3D. La implementación sigue no iniciada. Cuando se ejecute, la RLS debe exigir el profesional del contexto y la agenda no debe exponer `encuentroId` ni datos clínicos. Sigue abierto si "autorizado" incluye a alguien más (PA-4.5/PA-4.7); hasta entonces, nadie más lee la nota clínica.
