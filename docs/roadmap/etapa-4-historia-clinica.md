# Etapa 4 — Historia clínica digital

Estado: no iniciada.

## Objetivo

Registrar de forma digital la historia clínica de los pacientes, con una ficha gráfica.

## Alcance

- Historia clínica por paciente.
- Ficha gráfica con la zona afectada.
- Incorporación progresiva de funciones.
- Pruebas y capacitación breve.

La ficha es del pie, en la línea de la que usan los odontólogos. El catálogo de zonas no está definido: no se dibuja uno en el schema. También se mencionó la foto del paciente y el teléfono como identificadores. Esas columnas están en `pacientes` y el momento en que se cargan sigue abierto.

La incorporación progresiva significa que esta etapa no tiene que copiar Geblix entero. Videoconsultas quedan afuera.

## Historias de usuario

- Como profesional, quiero crear y consultar la historia clínica de mis pacientes.
- Como profesional, quiero marcar la zona afectada en la ficha y que quede guardada en la historia.
- Como paciente, quiero que mi historia no la abra quien no es el profesional autorizado.

## Criterios de aceptación

- El profesional puede crear y consultar la historia clínica de sus pacientes.
- La ficha gráfica permite indicar la zona afectada y queda guardada en la historia clínica.
- Solo el profesional autorizado accede a la historia clínica de sus pacientes.

## Notas para esta API

La RLS de `historias_clinicas`, `entradas_historia` y `fichas_graficas` ya exige el profesional del contexto. Falta el caso de uso y definir si "autorizado" incluye a alguien más. Hasta entonces, nadie más lee la nota clínica.
