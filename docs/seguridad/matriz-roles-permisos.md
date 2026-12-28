# Matriz de roles y permisos

Documento generado desde `src/modules/permisos/matriz.ts` con `npm run docs:matriz`. No editar a mano: el test de la matriz falla si no coincide.

Nota de decisión: «2026-12-09: se elimina el rol comision por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.»

Valores: **Sí** (acceso), **Propio** (solo lo suyo), **No** (denegado), **A definir** (denegado hasta cerrar la pregunta). Sin fila en `rol_permiso` equivale a No.

## Etapa 0 — Fundación

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `sesion.leer` | Consultar la propia sesión (GET /v1/auth/me), con cualquier membresía validada | Sí | Sí | Sí | Sí | Sí | Sí | No | No |
| `tenant.leer` | Leer los datos del tenant actual (GET /v1/tenants/actual) | Sí | Sí | Sí | Sí | Sí | Sí | No | No |
| `usuario.leer` | Listar los usuarios del tenant y su estado de validación | Sí | Sí | No | Sí | No | No | No | No |
| `usuario.validar` | Validar o rechazar el registro de un usuario del tenant | No | Sí | No | Sí | No | No | No | No |
| `usuario.asignar_rol` | Asignar o quitar roles de tenant a un usuario validado | Sí | No | No | Sí | No | No | No | No |
| `personal.designar` | Designar personal administrativo (secretaria o tesoreria) de la institución | No | No | No | Sí | No | No | No | No |
| `eliminados.ver` | Listar filas eliminadas lógicamente cuando el recurso lo permite | Sí | Sí | No | Sí | No | No | No | No |
| `auditoria.leer` | Consultar la auditoría del tenant | Sí | No | No | Sí | No | No | No | No |
| `estadistica.leer` | Ver el tablero de estadísticas del tenant (GET /v1/estadisticas); cada bloque además exige su permiso de base | Sí | Sí | Sí | Sí | No | No | No | No |
| `archivo.leer` | Ver metadata y contenido de archivos subidos del tenant | Sí | Sí | Sí | Sí | Propio | No | No | No |
| `archivo.crear` | Subir imágenes y documentos del tenant al almacenamiento institucional | Sí | Sí | No | Sí | Propio | No | No | No |

## Etapa 1 — Legajos y credencial

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `profesional.leer` | Ver legajos del colegio | Sí | Sí | Sí | No | Propio | No | No | No |
| `profesional.crear` | Crear un legajo | Sí | Sí | No | No | No | No | No | No |
| `profesional.actualizar` | Editar un legajo | Sí | Sí | No | No | No | No | No | No |
| `profesional.eliminar` | Eliminar un legajo (RN-1.3: no se borra; pasa a no_habilitado) | No | No | No | No | No | No | No | No |
| `profesional.restaurar` | Restaurar un legajo eliminado | No | No | No | No | No | No | No | No |
| `datos_personales.leer` | Ver DNI y datos personales del legajo | Sí | Sí | A definir | No | Propio | No | No | No |
| `datos_personales.actualizar_propio` | Actualizar fecha de nacimiento, email, teléfono y domicilio del propio legajo | No | No | No | No | Propio | No | No | No |
| `formacion.leer` | Ver la formación del legajo | Sí | Sí | Sí | No | Propio | No | No | No |
| `formacion.crear` | Agregar formación a un legajo | Sí | Sí | No | No | No | No | No | No |
| `formacion.actualizar` | Editar formación de un legajo | Sí | Sí | No | No | No | No | No | No |
| `formacion.eliminar` | Eliminar (borrado lógico) formación de un legajo | Sí | Sí | No | No | No | No | No | No |
| `formacion.restaurar` | Restaurar formación eliminada | Sí | Sí | No | No | No | No | No | No |
| `tipo_documento.leer` | Ver los tipos de documento vigentes del tenant | Sí | Sí | Sí | No | Sí | No | No | No |
| `tipo_documento.crear` | Crear tipos de documento | Sí | Sí | A definir | No | No | No | No | No |
| `tipo_documento.actualizar` | Editar tipos de documento | Sí | Sí | A definir | No | No | No | No | No |
| `tipo_documento.eliminar` | Eliminar tipos de documento | A definir | A definir | No | No | No | No | No | No |
| `tipo_documento.restaurar` | Restaurar tipos de documento eliminados | A definir | A definir | No | No | No | No | No | No |
| `documento.leer` | Ver documentación presentada y faltante de todos los legajos | Sí | Sí | Sí | No | Propio | No | No | No |
| `documento.crear` | Registrar documentación presentada por el personal | Sí | Sí | Sí | No | No | No | No | No |
| `documento.actualizar` | Corregir metadatos de documentación registrada | Sí | Sí | Sí | No | No | No | No | No |
| `documento.presentar` | Presentar y re-presentar documentación del propio legajo | No | No | No | No | Propio | No | No | No |
| `documento.eliminar` | Eliminar documentación registrada | A definir | A definir | No | No | No | No | No | No |
| `documento.restaurar` | Restaurar documentación eliminada | A definir | A definir | No | No | No | No | No | No |
| `documento.revisar` | Aprobar, observar o rechazar documentación del legajo | Sí | Sí | No | A definir | No | No | No | No |
| `formacion.validar` | Validar o revocar la validación de formación del legajo | Sí | Sí | No | A definir | No | No | No | No |
| `panel.leer` | Ver el panel operativo de inicio | Sí | Sí | A definir | A definir | No | No | No | No |
| `profesional.exportar` | Exportar el listado de legajos en CSV | Sí | Sí | A definir | A definir | No | No | No | No |
| `credencial.leer` | Ver credenciales de los legajos | Sí | Sí | No | Sí | Propio | No | No | No |
| `credencial.emitir` | Emitir la credencial digital | Sí | Sí | A definir | No | No | No | No | No |
| `credencial.revocar` | Revocar la credencial digital | Sí | Sí | A definir | No | No | No | No | No |
| `verificacion.consultar` | Verificar el token del QR de una credencial | Sí | Sí | Sí | Sí | Sí | Sí | No | Sí |
| `padron.leer` | Consultar el padrón de habilitados | Sí | Sí | Sí | Sí | Sí | Sí | No | Sí |

## Etapa 2 — Agenda de turnos

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `horario.leer` | Ver horarios de atención de la agenda | No | No | No | No | Propio | No | No | No |
| `horario.crear` | Configurar horarios de atención | No | No | No | No | Propio | No | No | No |
| `horario.actualizar` | Editar horarios de atención | No | No | No | No | Propio | No | No | No |
| `horario.eliminar` | Eliminar horarios de atención | No | No | No | No | Propio | No | No | No |
| `bloqueo.leer` | Ver bloqueos de la agenda | No | No | No | No | Propio | No | No | No |
| `bloqueo.crear` | Crear bloqueos de la agenda | No | No | No | No | Propio | No | No | No |
| `bloqueo.actualizar` | Editar bloqueos de la agenda | No | No | No | No | Propio | No | No | No |
| `bloqueo.eliminar` | Eliminar bloqueos de la agenda | No | No | No | No | Propio | No | No | No |
| `turno.leer` | Ver la agenda y quién reservó | Sí | Sí | No | No | Propio | Propio | No | No |
| `turno.crear` | Reservar un turno o darlo de alta manualmente en la propia agenda | No | No | No | No | Propio | Sí | No | Sí |
| `turno.actualizar` | Confirmar, reprogramar o cancelar un turno | No | No | No | No | Propio | Propio | No | No |
| `turno.eliminar` | Eliminar un turno | No | No | No | No | No | No | No | No |
| `paciente.leer` | Ver pacientes de la agenda | No | No | No | No | Propio | No | No | No |
| `paciente.crear` | Registrar pacientes | No | No | No | No | Propio | No | No | No |
| `paciente.actualizar` | Editar pacientes | No | No | No | No | Propio | No | No | No |
| `notificacion.leer` | Ver notificaciones de turnos | No | No | No | No | Propio | No | No | No |
| `integracion.conectar` | Conectar, ver estado, reconectar o desconectar Google Calendar propio | No | No | No | No | Propio | No | No | No |

## Etapa 3 — Portal público

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `contenido.leer` | Leer contenidos del portal en administración, incluidos los no publicados | Sí | Sí | A definir | No | No | No | No | No |
| `contenido.crear` | Publicar cursos, eventos, autoridades y legislación | Sí | Sí | A definir | No | No | No | No | No |
| `contenido.actualizar` | Editar contenidos del portal | Sí | Sí | A definir | No | No | No | No | No |
| `contenido.eliminar` | Eliminar (borrado lógico) contenidos del portal | Sí | Sí | A definir | No | No | No | No | No |
| `contenido.restaurar` | Restaurar contenidos eliminados | Sí | Sí | No | No | No | No | No | No |
| `contenido_publico.leer` | Ver contenidos publicados del portal | Sí | Sí | Sí | Sí | Sí | Sí | No | Sí |
| `solicitud_matriculacion.registrar` | Enviar la solicitud pública de matriculación | No | No | No | No | No | No | No | Sí |
| `solicitud_matriculacion.leer` | Leer solicitudes de matriculación | Sí | Sí | No | A definir | No | No | No | No |
| `solicitud_matriculacion.resolver` | Observar, aprobar o rechazar solicitudes de matriculación | Sí | Sí | No | A definir | No | No | No | No |
| `sugerencia.registrar` | Enviar una queja o sugerencia identificada | No | No | No | No | Propio | A definir | No | A definir |
| `sugerencia.leer` | Leer quejas y sugerencias del tenant | Sí | A definir | A definir | A definir | No | No | No | No |
| `sugerencia.gestionar` | Gestionar estado y respuesta de quejas y sugerencias | Sí | A definir | A definir | A definir | No | No | No | No |
| `sugerencia.restaurar` | Restaurar quejas o sugerencias eliminadas | Sí | No | No | No | No | No | No | No |
| `disertante.leer` | Listar y consultar el catálogo interno de disertantes | Sí | Sí | No | No | No | No | No | No |
| `disertante.crear` | Crear disertantes internos o externos | Sí | Sí | No | No | No | No | No | No |
| `disertante.actualizar` | Editar disertantes y asignarlos a cursos o eventos | Sí | Sí | No | No | No | No | No | No |
| `disertante.eliminar` | Eliminar lógicamente disertantes | Sí | Sí | No | No | No | No | No | No |
| `convocatoria.leer` | Consultar la convocatoria interna de un curso | Sí | Sí | No | No | No | No | No | No |
| `convocatoria.actualizar` | Configurar o reemplazar la convocatoria de un curso | Sí | Sí | No | No | No | No | No | No |
| `inscripcion.leer` | Listar y consultar inscripciones a cursos | Sí | Sí | Sí | No | Propio | No | No | No |
| `inscripcion.crear` | Registrar inscripciones manuales o autoinscripciones | Sí | Sí | No | No | Propio | No | No | No |
| `inscripcion.actualizar` | Confirmar o cancelar inscripciones | Sí | Sí | No | No | No | No | No | No |
| `inscripcion.cobrar` | Registrar el cobro y comprobante interno de una inscripción | No | No | Sí | No | No | No | No | No |
| `declaracion_jurada.leer` | Consultar declaraciones juradas de atención del tenant | Sí | Sí | No | Sí | Propio | No | No | No |
| `declaracion_jurada.presentar` | Presentar y firmar la declaración jurada propia | No | No | No | No | Propio | No | No | No |
| `declaracion_jurada_texto.leer` | Leer el texto vigente de la declaración jurada de atención | Sí | Sí | No | Sí | Propio | No | No | No |
| `declaracion_jurada_texto.gestionar` | Crear versiones del texto configurable de la declaración jurada | Sí | No | No | Sí | No | No | No | No |
| `perfil_publico.leer` | Ver el perfil público de un profesional habilitado | Sí | Sí | Sí | Sí | Sí | Sí | No | Sí |

## Etapa 4 — Historia clínica

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `historia.leer` | Leer historias clínicas propias, encuentros y respuestas | No | No | No | No | Propio | No | No | No |
| `historia.escribir` | Abrir historias, atender turnos, registrar encuentros y evoluciones | No | No | No | No | Propio | No | No | No |
| `historia.exportar` | Exportar el documento clínico de un encuentro propio | No | No | No | No | Propio | No | No | No |
| `consentimiento.registrar` | Registrar consentimientos informados firmados | No | No | No | No | Propio | No | No | No |
| `consentimiento.revocar` | Revocar consentimientos con motivo | No | No | No | No | Propio | No | No | No |
| `afeccion.leer` | Leer afecciones registradas en la historia | No | No | No | No | Propio | No | No | No |
| `afeccion.escribir` | Registrar, actualizar, resolver o anular afecciones por eventos | No | No | No | No | Propio | No | No | No |
| `catalogo.leer` | Leer los catálogos de la historia clínica (CIE-10, zonas) | No | No | No | No | Sí | No | No | No |
| `plantilla_hc.leer` | Leer definiciones de plantillas y catálogos de historia clínica | No | No | No | Sí | Sí | No | No | No |
| `plantilla_hc.administrar` | Crear y editar plantillas de historia clínica del tenant | No | No | No | Sí | No | No | No | No |
| `plantilla_hc.publicar` | Publicar o retirar versiones de plantilla del tenant | No | No | No | Sí | No | No | No | No |
| `catalogo_hc.ajustar` | Ajustar catálogos de historia clínica del tenant | No | No | No | Sí | No | No | No | No |

## Etapa 5 — Gestión económica

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `movimiento.leer` | Consultar fondos, recaudación y gastos | A definir | A definir | Sí | No | No | No | No | No |
| `movimiento.crear` | Registrar ingresos y gastos | A definir | A definir | Sí | No | No | No | No | No |
| `movimiento.actualizar` | Corregir movimientos | No | No | No | No | No | No | No | No |
| `movimiento.eliminar` | Eliminar movimientos | No | No | No | No | No | No | No | No |
| `cuota.leer` | Ver estado de cuotas de los matriculados | A definir | A definir | Sí | No | A definir | No | No | No |
| `cuota.crear` | Generar cuotas | No | No | Sí | No | No | No | No | No |
| `cuota.actualizar` | Gestionar cuotas (pagos, estados) | No | No | Sí | No | No | No | No | No |
| `cuota.eliminar` | Eliminar cuotas | No | No | A definir | No | No | No | No | No |

## Etapa 6 — Comisión por uso (solo permisos)

| Permiso | Descripción | Presidencia | Secretaría | Tesorería | Admin. institución | Profesional | Paciente | Admin. plataforma | Público |
| ------- | ----------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `contrato_plataforma.leer` | Ver contratos con la plataforma (la institución, los suyos, en solo lectura) | Sí | Sí | Sí | Sí | No | No | Sí | No |
| `contrato_plataforma.crear` | Crear contratos de plataforma | No | No | No | No | No | No | Sí | No |
| `contrato_plataforma.actualizar` | Editar contratos de plataforma | No | No | No | No | No | No | Sí | No |
| `factura_plataforma.leer` | Ver facturas mensuales de plataforma (la institución, las suyas, en solo lectura) | Sí | Sí | Sí | Sí | No | No | Sí | No |
| `factura_plataforma.crear` | Emitir facturas de plataforma | No | No | No | No | No | No | Sí | No |
| `solicitud_alta.leer` | Ver solicitudes de alta de socios | No | No | No | Propio | No | No | Sí | No |
| `solicitud_alta.crear` | Enviar solicitudes de alta de socios | No | No | No | Sí | No | No | No | No |
| `solicitud_alta.resolver` | Aprobar o rechazar solicitudes de alta de socios | No | No | No | No | No | No | Sí | No |
| `reporte_uso.leer` | Consultar el reporte de comisión por uso entre instituciones | No | No | No | No | No | No | Sí | No |

## Diagrama ER de usuarios, roles y permisos

```mermaid
erDiagram
  usuarios ||--o{ usuario_institucion : "pertenece"
  tenants ||--o{ usuario_institucion : "recibe"
  usuario_institucion ||--o{ membresias : "tiene roles"
  roles ||--o{ membresias : "otorga"
  usuarios ||--o{ roles_plataforma : "rol de plataforma"
  roles ||--o{ roles_plataforma : "clasifica"
  roles ||--o{ rol_permiso : "concede"
  permisos ||--o{ rol_permiso : "se concede"
  usuario_institucion ||--o{ validaciones_registro_usuario : "historial"
  usuarios ||--o{ pacientes : "vincula"
  usuarios {
    uuid id PK
    text auth_proveedor
    text email
    text nombre_visible
    text estado
  }
  roles {
    text codigo PK
    text ambito
    smallint nivel
  }
  usuario_institucion {
    uuid tenant_id PK
    uuid user_id PK
    text estado_validacion
    uuid validado_por
    uuid designado_por
  }
  membresias {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    text rol FK
    uuid otorgado_por
  }
  roles_plataforma {
    uuid user_id PK
    text rol PK
  }
  permisos {
    text codigo PK
    smallint etapa
    text descripcion
  }
  rol_permiso {
    text rol PK
    text permiso PK
    text alcance
  }
  validaciones_registro_usuario {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    text resultado
    uuid validado_por
    text validado_por_rol
  }
```
