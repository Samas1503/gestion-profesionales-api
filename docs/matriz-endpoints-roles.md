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
| `GET /v1/contenidos` | `listContenidos` | `contenido.leer` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/contenidos` | `createContenido` | `contenido.crear` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `GET /v1/contenidos/{contenidoId}` | `getContenido` | `contenido.leer` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `PATCH /v1/contenidos/{contenidoId}` | `updateContenido` | `contenido.actualizar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `DELETE /v1/contenidos/{contenidoId}` | `deleteContenido` | `contenido.eliminar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/contenidos/{contenidoId}/restaurar` | `restoreContenido` | `contenido.restaurar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/documentos` | `listDocumentos` | `documento.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/documentos` | `createDocumento` | `documento.crear` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `PATCH /v1/documentos/{documentoId}` | `updateDocumento` | `documento.actualizar` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `GET /v1/documentos/faltantes` | `listDocumentosFaltantes` | `documento.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `GET /v1/estadisticas` | `getEstadisticas` | `estadistica.leer` | Sí | Sí | Sí | Sí | No | No | No | No | 401 |
| `GET /v1/finanzas/movimientos` | `FinanzasController_ejecutar_v1` | — | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | 401 |
| `GET /v1/historias-clinicas` | `HistoriaClinicaController_ejecutar_v1` | — | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | No (stub) | 401 |
| `GET /v1/notificaciones` | `listNotificaciones` | `notificacion.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `GET /v1/pacientes/{pacienteId}/turnos` | `listTurnosPaciente` | `paciente.leer` | No | No | No | No | Propio | No | No | No | 401 |
| `POST /v1/personal` | `designarPersonal` | `personal.designar` | No | No | No | Sí | No | No | No | No | 401 |
| `GET /v1/profesionales` | `listProfesionales` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `POST /v1/profesionales` | `createProfesional` | `profesional.crear` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/profesionales/{profesionalId}` | `getProfesional` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `PATCH /v1/profesionales/{profesionalId}` | `updateProfesional` | `profesional.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/profesionales/{profesionalId}/credencial` | `getCredencial` | `credencial.leer` | Sí | Sí | No | No | Propio | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/credencial` | `issueCredencial` | `credencial.emitir` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/credencial/revocar` | `revokeCredencial` | `credencial.revocar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion` | `createFormacion` | `formacion.crear` | Sí | Sí | No | No | No | No | No | No | 401 |
| `PATCH /v1/profesionales/{profesionalId}/formacion/{formacionId}` | `updateFormacion` | `formacion.actualizar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `DELETE /v1/profesionales/{profesionalId}/formacion/{formacionId}` | `deleteFormacion` | `formacion.eliminar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `POST /v1/profesionales/{profesionalId}/formacion/{formacionId}/restaurar` | `restoreFormacion` | `formacion.restaurar` | Sí | Sí | No | No | No | No | No | No | 401 |
| `GET /v1/profesionales/yo` | `getMiLegajo` | `profesional.leer` | Sí | Sí | Sí | No | Propio | No | No | No | 401 |
| `GET /v1/profesionales/yo/credencial` | `getMiCredencial` | `credencial.leer` | Sí | Sí | No | No | Propio | No | No | No | 401 |
| `GET /v1/publico/{tenantSlug}/contenidos` | `listContenidosPublicos` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}` | `getContenidoPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/contenidos/{contenidoId}/portada` | `getPortadaContenidoPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/padron` | `getPadronPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/profesionales` | `listPerfilesPublicos` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/publico/{tenantSlug}/profesionales/{profesionalId}` | `getPerfilPublico` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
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
| `GET /v1/tenants/actual` | `getCurrentTenant` | `tenant.leer` | Sí | Sí | Sí | Sí | Sí | Sí | No | No | 401 |
| `GET /v1/tipos-documento` | `listTiposDocumento` | `tipo_documento.leer` | Sí | Sí | Sí | No | No | No | No | No | 401 |
| `POST /v1/tipos-documento` | `createTipoDocumento` | `tipo_documento.crear` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `PATCH /v1/tipos-documento/{tipoDocumentoId}` | `updateTipoDocumento` | `tipo_documento.actualizar` | Sí | Sí | A definir | No | No | No | No | No | 401 |
| `GET /v1/turnos` | `listTurnos` | `turno.leer` | Sí | Sí | No | No | Propio | Propio | No | No | 401 |
| `GET /v1/turnos/{turnoId}` | `getTurno` | `turno.leer` | Sí | Sí | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/cancelar` | `cancelTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/confirmar` | `confirmTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `POST /v1/turnos/{turnoId}/reprogramar` | `rescheduleTurno` | `turno.actualizar` | No | No | No | No | Propio | Propio | No | No | 401 |
| `GET /v1/usuarios` | `listarUsuarios` | `usuario.leer` | Sí | Sí | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/{userId}/roles` | `asignarRolUsuario` | `usuario.asignar_rol` | Sí | No | No | Sí | No | No | No | No | 401 |
| `DELETE /v1/usuarios/{userId}/roles/{rol}` | `quitarRolUsuario` | `usuario.asignar_rol` | Sí | No | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/{userId}/validar` | `validarUsuario` | `usuario.validar` | No | Sí | No | Sí | No | No | No | No | 401 |
| `POST /v1/usuarios/registro` | `registrarUsuario` | — | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | Sí (autenticado) | 401 |
| `GET /v1/verificacion/{token}` | `verifyCredencial` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `GET /v1/webhooks/whatsapp/{tenantSlug}` | `verificarWebhookWhatsapp` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
| `POST /v1/webhooks/whatsapp/{tenantSlug}` | `recibirWebhookWhatsapp` | — | Público | Público | Público | Público | Público | Público | Público | Público | Público |
