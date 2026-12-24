# Etapa 1 — Legajos digitales y credencial con QR

Estado al 2026-12-24: implementada y desplegada en producción. La primera línea productiva usa datos reales del Colegio; `GET /v1/credenciales` fue promovido con la PR #20 (commit `ffad706`) y la migración `20261223171500_admin_lectura_credenciales.sql` ya está aplicada en Neon producción, con `credencial.leer` para `administrador_institucion` y `turno.crear` propio para `profesional`. La etapa sigue abierta solo por datos/definiciones institucionales y pendientes menores opcionales: catálogo documental 2026, alta de documentación recibida en papel y autosubida en _Mi formación_. Spec: [etapa 1](../specs/etapa-1-legajos-y-credencial.md).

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

## Actualización 2026-12-14 — reunión con el Colegio del 13/12

De la [reunión del 2026-12-13](../referencias/reunion-2026-12-13.md) (requerimientos 6 y 7). Detalle normativo en la [sección 16 de la spec](../specs/etapa-1-legajos-y-credencial.md).

Alcance sumado:

- Documentación del legajo con respaldos digitales reales: 15 documentos requeridos según la reunión; la lista exacta y cuáles son obligatorios la confirma el Colegio (PA-1.13).
- El profesional presenta por su cuenta la documentación que falta y presidencia o secretaría la revisa: aprobar, observar con motivo o rechazar; lo observado vuelve al profesional (`documento.revisar`).
- Si falta al menos un documento obligatorio no se puede emitir la credencial (`409 DOCUMENTACION_INCOMPLETA`). La emisión la hacen presidencia o secretaría, como ya estaba.
- La formación del legajo (cursos, diplomas, especializaciones) la valida el personal antes de mostrarse como verificada (`formacion.validar`); las especializaciones se exhiben primero.
- Panel de inicio para presidencia y secretaría (`panel.leer`): registrados, habilitados, pendientes, actividad reciente y la bandeja de documentación faltante.
- Exportación del listado de legajos a CSV (`profesional.exportar`), auditada y con el filtrado de campos por rol.

Condiciones de la entrega del 2026-12-19:

- Las credenciales con datos reales se generan recién con el dominio propio del Colegio ([ADR 0027](../adr/0027-dominio-propio-requerido-para-credenciales-reales.md)); la operativa está en el [anexo de lanzamiento](../specs/etapa-0-anexo-lanzamiento-dominio-y-almacenamiento.md).
- Abiertas y bloqueantes a su modo: la lista de los 15 documentos (PA-1.13), el contenido exacto de la credencial (PA-1.14) y si tesorería ve el panel y la exportación (PA-1.15). La capacidad técnica de impresión ya existe; la logística de una tanda real es operación fuera del repo.

Historias de usuario sumadas:

- Como profesional, quiero subir la documentación que me falta y ver qué me observaron, para completar mi legajo sin ir a secretaría.
- Como secretaría, quiero revisar lo presentado y observar lo que no sirve con un motivo, para que el profesional lo corrija.
- Como presidencia o secretaría, quiero que el sistema impida emitir una credencial cuando falta documentación obligatoria, para no habilitar a quien no corresponde.
- Como presidencia o secretaría, quiero ver al entrar cuántos matriculados hay, cuántos están habilitados y quiénes deben documentación, para organizar el trabajo del día.
- Como presidencia o secretaría, quiero exportar el listado de legajos a CSV, para trabajarlo en la planilla del Colegio.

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

Criterios sumados por la reunión del 2026-12-13:

- El profesional puede presentar documentación por su cuenta y la revisión deja trazado el resultado y el motivo.
- No se puede emitir credencial a un profesional con documentación obligatoria sin aprobar.
- La formación solo se muestra como verificada tras la validación del personal, y las especializaciones encabezan la exhibición.
- Presidencia y secretaría tienen el panel de inicio con los indicadores y la documentación faltante.
- La exportación CSV sale auditada y sin datos que el rol no pueda ver.

## Notas para esta API

El guard, la RLS por rol, la auditoría y el borrado lógico ya están activos en los flujos implementados y cubiertos por tests. La verificación pública no devuelve más que nombre, matrícula, habilitación y nombre del Colegio. En el backend ya están la revisión de documentación, el bloqueo de emisión por documentación incompleta, la validación de formación, el panel operativo, la exportación CSV auditada, la autoedición de datos personales propios y el listado interno de credenciales, ya promovido y con su migración RLS aplicada en producción. Lo que falta para cerrar está en el [backlog](../backlog/etapa-1.md).
