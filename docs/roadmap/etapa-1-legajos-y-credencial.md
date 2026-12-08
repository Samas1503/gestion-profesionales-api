# Etapa 1 — Legajos digitales y credencial con QR

Estado: no iniciada.

## Objetivo

Contar con los legajos de todos los matriculados en un sistema de acceso restringido y habilitar la verificación pública de la matrícula mediante QR.

## Alcance

- Ingreso con cuenta y contraseña para tesorería, autoridades y secretaría.
- Legajo digital por matriculado, con estado de habilitación.
- Control de documentación presentada y faltante.
- Carga de los datos de las planillas y registros entregados por el Colegio.
- Código QR para las credenciales, con página pública de verificación.
- Pruebas y capacitación breve.

La página que muestra el resultado del QR es del frontend. Esta API expone la verificación. El QR lleva un token opaco.

## Historias de usuario

Derivadas de los criterios de aceptación. Todavía no salieron de una entrevista propia: si una entrevista las cambia, se actualiza este archivo.

- Como persona autorizada del Colegio, quiero entrar con mi cuenta y ver los legajos, para dejar de buscarlos en papel y en Excel.
- Como tesorería, quiero ver qué documentación presentó cada matriculado y cuál falta, y listar a quienes no presentaron, para pedir solo eso.
- Como público, quiero escanear el QR de una credencial y saber si ese profesional está matriculado y habilitado en el Colegio.
- Como quien carga los datos, quiero que las contradicciones entre planillas y papel queden revisadas con el Colegio antes de dar el legajo por bueno.

## Criterios de aceptación

- Solo las personas autorizadas ingresan al sistema y acceden a los legajos.
- Cada matriculado tiene su legajo con los datos entregados por el Colegio.
- Es posible ver, para cada matriculado, qué documentación presentó y cuál falta, y obtener el listado de quienes no presentaron.
- Al escanear el QR de una credencial se muestra si el profesional está matriculado y habilitado en el Colegio.
- Los datos contradictorios detectados en la carga fueron revisados con el Colegio.

## Notas para esta API

El guard de JWT y la RLS de roles todavía no cumplen el primer criterio. No se da por cerrada la etapa con las tablas solas. La verificación no debe devolver más que nombre, matrícula, habilitación y nombre del Colegio.
