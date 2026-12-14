# Etapa 4 — Historia clínica digital

Estado: no iniciada; especificación actualizada el 2026-12-14.

## Actualización 2026-12-14 — reunión del 13/12 con el Colegio

La especificación detallada quedó actualizada en [la spec de la etapa](../specs/etapa-4-historia-clinica.md) y sus anexos. En síntesis:

- La diabetes se registra con una clasificación estructurada (`sin_diabetes`, insulinodependiente, no insulinodependiente o no informada) y se destaca durante la atención; el circuito de obligatoriedad queda en PA-4.11.
- Todo encuentro cerrado exige al menos un diagnóstico CIE-10 asignable. El código interno del Colegio sigue siendo complementario y nunca visible para pacientes.
- La historia se crea o reutiliza al iniciar la atención de un turno, no al reservar; el vínculo vive en `encuentros.turno_id` y la agenda no expone datos clínicos.
- Las afecciones y diagnósticos ubicados se proyectan como marcas CIE-10 para el simulador 3D del pie; las marcas internas son una capa separada del anexo C.
- Las descripciones clínicas y la validación visual esperan la reunión con podólogos matriculados expertos (PA-4.12). No se inventan en esta documentación.

## Objetivo

Registrar de forma digital la historia clínica de los pacientes, con una ficha gráfica.

## Alcance

- Historia clínica por paciente.
- Ficha gráfica con la zona afectada.
- Incorporación progresiva de funciones.
- Pruebas y capacitación breve.

La ficha es del pie, en la línea de la que usan los odontólogos. El catálogo de zonas y los códigos CIE-10 están especificados en el anexo A, y el render usa el prototipo 3D aprobado; la validación anatómica y clínica final sigue abierta con expertos. También se mencionó la foto del paciente y el teléfono como identificadores. Esas columnas están en `pacientes` y el momento en que se cargan sigue abierto.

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
