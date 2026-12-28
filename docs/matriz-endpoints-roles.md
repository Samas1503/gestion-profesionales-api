# Matriz endpoint × rol

<!-- Generado por test/e2e/matriz-roles/generar-documento.ts. No editar a mano: -->
<!-- regenerar con REGENERAR_DOCS=1 npx jest test/e2e/matriz-roles/documento-coherente -->

Cada endpoint de la API bajo `/v1` cruzado con los actores del sistema. La tabla se
deriva del documento Swagger de la propia aplicación (extensiones `x-permiso` y
`x-roles` que publican `@RequierePermiso`, `@Roles` y `@Publico`) y de la matriz de
permisos de `src/modules/permisos/matriz.ts`. El test e2e de la matriz recorre estas
mismas combinaciones y verifica el comportamiento real de los guards.

Nota de decisión: **2026-12-09: se elimina el rol comision; roles finales:
presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente,
administrador_plataforma y público.**

Ver también [docs/seguridad/matriz-roles-permisos.md](seguridad/matriz-roles-permisos.md),
la matriz permiso × rol de la que sale esta tabla.

Leyenda: **Sí** (acceso), **Propio** (acceso acotado a lo propio), **No** (403),
**A definir** (la matriz no lo resuelve y deniega), **Público** (sin autenticación),
**No (stub)** (módulo de etapa 2, 4 o 5 todavía stub: 403 a todo actor autenticado),
**Sí (autenticado)** (exige solo token válido, sin membresía), **No †** (permiso sin
fila en la matriz: deny by default), **401** (sin token o token inválido).

| Endpoint | Operación | Permiso | presidencia | secretaria | tesoreria | administrador institucion | profesional | paciente | administrador plataforma | publico | Sin token o inválido |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /v1/agenda/bloqueos` | `listBloqueos` | `bloqueo.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/agenda/bloqueos` | `createBloqueo` | `bloqueo.crear` | No | No | No | No | Propio | No | No | No | 401 |
| `DELETE /v1/agenda/bloqueos/{bloqueoId}` | `deleteBloqueo` | `bloqueo.eliminar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/agenda/calendario/conexion` | `estadoConexionCalendario` | `integracion.conectar` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/agenda/calendario/conexion` | `iniciarConexionCalendario` | `integracion.conectar` | No | No | No | No | Propio | No | No | No | 401 |
| `DELETE /v1/agenda/calendario/conexion` | `desconectarCalendario` | `integracion.conectar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/agenda/calendario/google/callback` | `callbackGoogleCalendario` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/agenda/horarios` | `listHorarios` | `horario.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `PUT /v1/agenda/horarios` | `replaceHorarios` | `horario.actualizar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/archivos` | `listArchivos` | `archivo.leer` | Sí | Sí | Sí | Sí | Propio | No | No | No | 401 |
| `POST /v1/archivos` | `uploadArchivo` | `archivo.crear` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/archivos/{archivoId}` | `getArchivo` | `archivo.leer` | Sí | Sí | Sí | Sí | Propio | No | No | No | 401 |
| `GET /v1/archivos/{archivoId}/contenido` | `downloadArchivo` | `archivo.leer` | Sí | Sí | Sí | Sí | Propio | No | No | No | 401 |
| `GET /v1/auditoria` | `listAuditoria` | `auditoria.leer` | Sí | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/auth/cambiar-contrasena` | `cambiarContrasena` | `sesion.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `POST /v1/auth/cerrar-sesion` | `cerrarSesion` | `sesion.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `POST /v1/auth/dev/sesion` | `iniciarSesionDev` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/auth/ingreso` | `ingresar` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/auth/mantener-contrasena-inicial` | `mantenerContrasenaInicial` | `sesion.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `GET /v1/auth/me` | `getMe` | `sesion.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `POST /v1/auth/vincular-google` | `vincularCuentaGoogle` | — | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | No | 401 |
| `GET /v1/catalogos-hc/{catalogo}` | `getCatalogoHc` | `plantilla_hc.leer` | No | No | No | Sí | Sí | No | No | No | 401 |
| `PUT /v1/catalogos-hc/{catalogo}/ajustes` | `putCatalogoHcAjustes` | `catalogo_hc.ajustar` | No | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/catalogos-hc/{catalogo}/items` | `createCatalogoHcItem` | `catalogo_hc.ajustar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/catalogos/codigos` | `listCatalogoCodigos` | `catalogo.leer` | No | No | No | No | Sí | No | No | No | 401 |
| `GET /v1/catalogos/versiones` | `listCatalogoVersiones` | `catalogo.leer` | No | No | No | No | Sí | No | No | No | 401 |
| `GET /v1/catalogos/zonas` | `listCatalogoZonas` | `catalogo.leer` | No | No | No | No | Sí | No | No | No | 401 |
| `GET /v1/consentimiento-plantillas/vigente` | `getConsentimientoPlantillaVigente` | `consentimiento.registrar` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/consentimientos/{consentimientoId}/revocar` | `revocarConsentimiento` | `consentimiento.revocar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/contenidos` | `listContenidos` | `contenido.leer` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/contenidos` | `createContenido` | `contenido.crear` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `GET /v1/contenidos/{contenidoId}` | `getContenido` | `contenido.leer` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `PATCH /v1/contenidos/{contenidoId}` | `updateContenido` | `contenido.actualizar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `DELETE /v1/contenidos/{contenidoId}` | `deleteContenido` | `contenido.eliminar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `GET /v1/contenidos/{contenidoId}/convocatoria` | `getConvocatoriaCurso` | `convocatoria.leer` | Sí | Sí | No | No | No | No | No | No | 401 |
| `PUT /v1/contenidos/{contenidoId}/convocatoria` | `putConvocatoriaCurso` | `convocatoria.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `PUT /v1/contenidos/{contenidoId}/disertantes` | `putDisertantesContenido` | `disertante.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/contenidos/{contenidoId}/inscripciones` | `listInscripcionesCurso` | `inscripcion.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/contenidos/{contenidoId}/inscripciones` | `createInscripcionManual` | `inscripcion.crear` | Sí | Sí | No | No | Propio | No | No | No | 401 |
| `GET /v1/contenidos/{contenidoId}/inscripciones/resumen` | `getResumenInscripcionesCurso` | `inscripcion.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/contenidos/{contenidoId}/inscripciones/yo` | `createAutoinscripcionCurso` | `inscripcion.crear` | Sí | Sí | No | No | Propio | No | No | No | 401 |
| `POST /v1/contenidos/{contenidoId}/restaurar` | `restoreContenido` | `contenido.restaurar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/credenciales` | `listCredenciales` | `credencial.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/declaraciones-juradas` | `listDeclaracionesJuradas` | `declaracion_jurada.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/declaraciones-juradas/{declaracionId}` | `getDeclaracionJurada` | `declaracion_jurada.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/declaraciones-juradas/texto` | `getTextoVigenteDeclaracionJurada` | `declaracion_jurada_texto.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/declaraciones-juradas/textos` | `listTextosDeclaracionJurada` | `declaracion_jurada_texto.gestionar` | Sí | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/declaraciones-juradas/textos` | `createTextoDeclaracionJurada` | `declaracion_jurada_texto.gestionar` | Sí | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/declaraciones-juradas/yo` | `listMisDeclaracionesJuradas` | `declaracion_jurada.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `POST /v1/declaraciones-juradas/yo` | `createMiDeclaracionJurada` | `declaracion_jurada.presentar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/disertantes` | `listDisertantes` | `disertante.leer` | Sí | Sí | No | No | No | No | No | No | 401 |
| `POST /v1/disertantes` | `createDisertante` | `disertante.crear` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/disertantes/{disertanteId}` | `getDisertante` | `disertante.leer` | Sí | Sí | No | No | No | No | No | No | 401 |
| `PATCH /v1/disertantes/{disertanteId}` | `updateDisertante` | `disertante.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `DELETE /v1/disertantes/{disertanteId}` | `deleteDisertante` | `disertante.eliminar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/documentos` | `listDocumentos` | `documento.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/documentos` | `createDocumento` | `documento.crear` | Sí | Sí | Sí | No | No | No | No | No | 401 |
| `PATCH /v1/documentos/{documentoId}` | `updateDocumento` | `documento.actualizar` | Sí | Sí | Sí | No | No | No | No | No | 401 |
| `POST /v1/documentos/{documentoId}/aprobar` | `aprobarDocumento` | `documento.revisar` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `POST /v1/documentos/{documentoId}/observar` | `observarDocumento` | `documento.revisar` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `POST /v1/documentos/{documentoId}/rechazar` | `rechazarDocumento` | `documento.revisar` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `GET /v1/documentos/faltantes` | `listDocumentosFaltantes` | `documento.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `GET /v1/encuentros/{encuentroId}` | `getEncuentro` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/encuentros/{encuentroId}/cerrar` | `cerrarEncuentro` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/encuentros/{encuentroId}/evoluciones` | `createEvolucion` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `PUT /v1/encuentros/{encuentroId}/respuestas` | `putRespuestas` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/estadisticas` | `getEstadisticas` | `estadistica.leer` | Sí | Sí | Sí | Sí | No | No | No | No | 401 |
| `GET /v1/finanzas/movimientos` | `FinanzasController_ejecutar_v1` | — | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | 401 |
| `GET /v1/historias-clinicas` | `listHistorias` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/historias-clinicas` | `createHistoria` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/historias-clinicas/{historiaId}` | `getHistoria` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/historias-clinicas/{historiaId}/afecciones` | `listAfecciones` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/historias-clinicas/{historiaId}/afecciones` | `createAfeccion` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/historias-clinicas/{historiaId}/afecciones/{afeccionId}` | `getAfeccion` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/historias-clinicas/{historiaId}/afecciones/{afeccionId}/eventos` | `createAfeccionEvento` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/historias-clinicas/{historiaId}/afecciones/resumen` | `getAfeccionesResumen` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/historias-clinicas/{historiaId}/encuentros` | `createEncuentro` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/historias-clinicas/{historiaId}/entradas` | `createEntrada` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/historias-clinicas/{historiaId}/mapa-3d/marcas` | `listMarcasMapa3d` | `historia.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/inscripciones/{inscripcionId}` | `getInscripcion` | `inscripcion.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `PATCH /v1/inscripciones/{inscripcionId}` | `updateInscripcion` | `inscripcion.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `POST /v1/inscripciones/{inscripcionId}/cobro` | `createCobroInscripcion` | `inscripcion.cobrar` | No | No | Sí | No | No | No | No | No | 401 |
| `GET /v1/inscripciones/yo` | `listMisInscripciones` | `inscripcion.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `GET /v1/notificaciones` | `listNotificaciones` | `notificacion.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/pacientes` | `listMisPacientes` | `paciente.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/pacientes` | `createPaciente` | `paciente.crear` | No | No | No | No | Propio | No | No | No | 401 |
| `PATCH /v1/pacientes/{pacienteId}` | `updatePaciente` | `paciente.actualizar` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/pacientes/{pacienteId}/consentimientos` | `createConsentimiento` | `consentimiento.registrar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/pacientes/{pacienteId}/turnos` | `listTurnosPaciente` | `paciente.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/panel/documentacion-faltante` | `getPanelDocumentacionFaltante` | `panel.leer` | Sí | Sí | A definir | A definir | No | No | No | No | 401 |
| `GET /v1/panel/resumen` | `getPanelResumen` | `panel.leer` | Sí | Sí | A definir | A definir | No | No | No | No | 401 |
| `POST /v1/personal` | `designarPersonal` | `personal.designar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/plantillas-hc` | `listPlantillasHc` | `plantilla_hc.leer` | No | No | No | Sí | Sí | No | No | No | 401 |
| `POST /v1/plantillas-hc` | `createPlantillaHc` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `PUT /v1/plantillas-hc/{plantillaId}/obligatoriedad` | `putPlantillaHcObligatoriedad` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/plantillas-hc/{plantillaId}/versiones` | `createPlantillaHcVersion` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/plantillas-hc/{plantillaId}/vigente` | `getPlantillaHcVigente` | `plantilla_hc.leer` | No | No | No | Sí | Sí | No | No | No | 401 |
| `PUT /v1/plantillas-hc/versiones/{versionId}` | `putPlantillaHcVersion` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `DELETE /v1/plantillas-hc/versiones/{versionId}` | `deletePlantillaHcVersion` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/plantillas-hc/versiones/{versionId}/definicion` | `getPlantillaHcVersionDefinicion` | `plantilla_hc.leer` | No | No | No | Sí | Sí | No | No | No | 401 |
| `POST /v1/plantillas-hc/versiones/{versionId}/publicar` | `publishPlantillaHcVersion` | `plantilla_hc.publicar` | No | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/plantillas-hc/versiones/{versionId}/retirar` | `retirePlantillaHcVersion` | `plantilla_hc.publicar` | No | No | No | Sí | No | No | No | No | 401 |
| `PUT /v1/plantillas-hc/versiones/{versionId}/secciones` | `putPlantillaHcSeccion` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `DELETE /v1/plantillas-hc/versiones/{versionId}/secciones/{seccionId}` | `deletePlantillaHcSeccion` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `PUT /v1/plantillas-hc/versiones/{versionId}/secciones/{seccionId}/campos` | `putPlantillaHcCampo` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `DELETE /v1/plantillas-hc/versiones/{versionId}/secciones/{seccionId}/campos/{campoId}` | `deletePlantillaHcCampo` | `plantilla_hc.administrar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/plantillas-hc/vigente` | `getPlantillaHcVigentePorEspecialidad` | `plantilla_hc.leer` | No | No | No | Sí | Sí | No | No | No | 401 |
| `GET /v1/profesionales` | `listProfesionales` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/profesionales` | `createProfesional` | `profesional.crear` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/profesionales/{profesionalId}` | `getProfesional` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `PATCH /v1/profesionales/{profesionalId}` | `updateProfesional` | `profesional.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/profesionales/{profesionalId}/credencial` | `getCredencial` | `credencial.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/credencial` | `issueCredencial` | `credencial.emitir` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/credencial/revocar` | `revokeCredencial` | `credencial.revocar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion` | `createFormacion` | `formacion.crear` | Sí | Sí | No | No | No | No | No | No | 401 |
| `PATCH /v1/profesionales/{profesionalId}/formacion/{formacionId}` | `updateFormacion` | `formacion.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `DELETE /v1/profesionales/{profesionalId}/formacion/{formacionId}` | `deleteFormacion` | `formacion.eliminar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/restaurar` | `restoreFormacion` | `formacion.restaurar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/revocar-validacion` | `revocarValidacionFormacion` | `formacion.validar` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/validar` | `validarFormacion` | `formacion.validar` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `GET /v1/profesionales/exportacion` | `exportProfesionalesCsv` | `profesional.exportar` | Sí | Sí | A definir | A definir | No | No | No | No | 401 |
| `GET /v1/profesionales/yo` | `getMiLegajo` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `PATCH /v1/profesionales/yo` | `updateMiLegajo` | `datos_personales.actualizar_propio` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/profesionales/yo/credencial` | `getMiCredencial` | `credencial.leer` | Sí | Sí | No | Sí | Propio | No | No | No | 401 |
| `GET /v1/profesionales/yo/documentos` | `listMisDocumentos` | `documento.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/profesionales/yo/documentos` | `createMiDocumento` | `documento.presentar` | No | No | No | No | Propio | No | No | No | 401 |
| `PATCH /v1/profesionales/yo/documentos/{documentoId}` | `updateMiDocumento` | `documento.presentar` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/publico/{tenantSlug}/contenidos` | `listContenidosPublicos` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}` | `getContenidoPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}/portada` | `getPortadaContenidoPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/padron` | `getPadronPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/profesionales` | `listPerfilesPublicos` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/profesionales/{profesionalId}` | `getPerfilPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/solicitudes-matriculacion` | `createSolicitudMatriculacion` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos` | `createReservaPublica` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos/acciones/{token}` | `portalPacienteAccion` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/turnos/disponibilidad` | `getDisponibilidadPublica` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/turnos/disponibilidad/eventos` | `portalPacienteEventosDisponibilidad` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/turnos/mios` | `portalPacienteMios` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/cancelar` | `portalPacienteCancelar` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos/mios/{turnoId}/reprogramar` | `portalPacienteReprogramar` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos/paciente/otp` | `portalPacienteOtp` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/publico/{tenantSlug}/turnos/paciente/sesion` | `portalPacienteSesion` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/turnos/profesionales` | `listProfesionalesAgenda` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/solicitudes-matriculacion` | `listSolicitudesMatriculacion` | `solicitud_matriculacion.leer` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `GET /v1/solicitudes-matriculacion/{solicitudId}` | `getSolicitudMatriculacion` | `solicitud_matriculacion.leer` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `POST /v1/solicitudes-matriculacion/{solicitudId}/resolver` | `resolverSolicitudMatriculacion` | `solicitud_matriculacion.resolver` | Sí | Sí | No | A definir | No | No | No | No | 401 |
| `GET /v1/sugerencias` | `listSugerencias` | `sugerencia.leer` | Sí | A definir | A definir | A definir | No | No | No | No | 401 |
| `POST /v1/sugerencias` | `createSugerencia` | `sugerencia.registrar` | No | No | No | No | Propio | A definir | No | No | 401 |
| `GET /v1/sugerencias/{sugerenciaId}` | `getSugerencia` | `sugerencia.leer` | Sí | A definir | A definir | A definir | No | No | No | No | 401 |
| `PATCH /v1/sugerencias/{sugerenciaId}` | `updateSugerencia` | `sugerencia.gestionar` | Sí | A definir | A definir | A definir | No | No | No | No | 401 |
| `DELETE /v1/sugerencias/{sugerenciaId}` | `deleteSugerencia` | `sugerencia.gestionar` | Sí | A definir | A definir | A definir | No | No | No | No | 401 |
| `POST /v1/sugerencias/{sugerenciaId}/restaurar` | `restoreSugerencia` | `sugerencia.restaurar` | Sí | No | No | No | No | No | No | No | 401 |
| `GET /v1/tenants/actual` | `getCurrentTenant` | `tenant.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `GET /v1/tipos-documento` | `listTiposDocumento` | `tipo_documento.leer` | Sí | Sí | Sí | No | Sí | No | No | No | 401 |
| `POST /v1/tipos-documento` | `createTipoDocumento` | `tipo_documento.crear` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `PATCH /v1/tipos-documento/{tipoDocumentoId}` | `updateTipoDocumento` | `tipo_documento.actualizar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `GET /v1/turnos` | `listTurnos` | `turno.leer` | Sí | Sí | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos` | `createTurnoManual` | `turno.crear` | No | No | No | No | Propio | Sí | No | No | 401 |
| `GET /v1/turnos/{turnoId}` | `getTurno` | `turno.leer` | Sí | Sí | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/atencion` | `createAtencionTurno` | `historia.escribir` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/turnos/{turnoId}/cancelar` | `cancelTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/confirmar` | `confirmTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/reprogramar` | `rescheduleTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `GET /v1/usuarios` | `listarUsuarios` | `usuario.leer` | Sí | Sí | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/{userId}/roles` | `asignarRolUsuario` | `usuario.asignar_rol` | Sí | No | No | Sí | No | No | No | No | 401 |
| `DELETE /v1/usuarios/{userId}/roles/{rol}` | `quitarRolUsuario` | `usuario.asignar_rol` | Sí | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/{userId}/validar` | `validarUsuario` | `usuario.validar` | No | Sí | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/registro` | `registrarUsuario` | — | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | No | 401 |
| `GET /v1/verificacion/{token}` | `verifyCredencial` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/webhooks/whatsapp/{tenantSlug}` | `verificarWebhookWhatsapp` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/webhooks/whatsapp/{tenantSlug}` | `recibirWebhookWhatsapp` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
