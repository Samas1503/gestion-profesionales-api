# Roles y permisos

Este documento reúne el modelo conceptual de roles y permisos. En la implementación vigente, la fuente ejecutable es `src/modules/permisos/matriz.ts`; el documento publicado [`docs/seguridad/matriz-roles-permisos.md`](seguridad/matriz-roles-permisos.md) se **genera desde esa matriz TypeScript** y tiene un test de sincronización. Algunos nombres de permisos de este documento conceptual todavía son anteriores a la matriz implementada: para código, guards y endpoints mandan `matriz.ts` y el documento generado. Detalle del modelo en el [anexo de etapa 0](specs/etapa-0-anexo-usuarios-roles-permisos.md) y en el [ADR 0015](adr/0015-usuarios-roles-permisos.md).

**2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.** («Etapa 6 — comisión por uso» no es el rol y no cambia.)

## Roles

| Rol                         | Ámbito     | Qué es                                                                                                              |
| --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `presidencia`               | tenant     | Autoridad máxima de la institución; gestiona legajos, documentación, credencial y contenidos; lee la auditoría      |
| `secretaria`                | tenant     | Gestiona legajos, documentación, credencial y contenidos; valida registros de usuario y asigna profesional/paciente |
| `tesoreria`                 | tenant     | Lee legajos y documentación; gestiona la economía de la institución en la etapa 5                                   |
| `administrador_institucion` | tenant     | Administra la institución: valida registros, asigna roles del tenant y designa personal administrativo              |
| `profesional`               | tenant     | Su legajo, su documentación, su agenda y las historias de sus pacientes (alcance Propio)                            |
| `paciente`                  | tenant     | Sus turnos y sus datos propios                                                                                      |
| `administrador_plataforma`  | plataforma | Contratos y facturación de la plataforma entre instituciones (etapa 6); sin acceso al negocio de los tenants        |
| público                     | —          | Sin autenticar: padrón, verificación de credencial, contenidos publicados, reserva de turno y registro de usuario   |

Una misma persona puede tener más de un rol en el mismo tenant y membresías en varios tenants. El público no tiene fila en ninguna tabla.

## Valores de la matriz

- **Sí**: acceso total dentro del tenant (o del recurso, si es público o de plataforma).
- **Propio**: solo las filas vinculadas al usuario (`profesionales.user_id`, `pacientes.user_id` o el propio usuario).
- **No**: denegado.
- **A definir**: la propuesta o la spec no lo resolvieron. En la implementación se carga como **ausencia de fila en `rol_permiso`, es decir, denegado** hasta cerrar la pregunta.

Donde una spec de etapa contradice este documento, **gana la spec** y la celda queda anotada.

## Catálogo de permisos

Código `recurso.accion` con el formato `^[a-z_]+\.[a-z_]+$` (igual que `auditoria.accion`). La ausencia de fila en `rol_permiso` es denegación.

### Etapa 0 — fundación

| Permiso               | Acción                                                      |
| --------------------- | ----------------------------------------------------------- |
| `sesion.leer`         | `GET /v1/auth/me` con roles y permisos efectivos del tenant |
| `tenant.leer`         | `GET /v1/tenants/actual`                                    |
| `auditoria.leer`      | Consultar la auditoría del tenant                           |
| `usuario.registrar`   | Registro público de cuenta                                  |
| `usuario.leer`        | Ver usuarios de la institución                              |
| `usuario.validar`     | Validar o rechazar el registro de un usuario                |
| `usuario.suspender`   | Suspender una membresía validada                            |
| `rol.asignar`         | Asignar un rol dentro del conjunto asignable                |
| `rol.retirar`         | Retirar un rol dentro del conjunto asignable                |
| `designacion.crear`   | Designar personal administrativo                            |
| `designacion.retirar` | Retirar la designación de personal administrativo           |

### Borrado lógico (todas las etapas)

| Permiso               | Acción                                   |
| --------------------- | ---------------------------------------- |
| `eliminados.ver`      | Listar con `incluirEliminados=true`      |
| `<recurso>.restaurar` | Restaurar una fila eliminada lógicamente |

Alcance por recurso en el [anexo de borrado lógico](specs/etapa-0-anexo-borrado-logico.md); sin fila, denegado.

### Etapa 1 — legajos y credencial

| Permiso                | Acción                                      |
| ---------------------- | ------------------------------------------- |
| `profesional.leer`     | Listar y ver legajos                        |
| `profesional.crear`    | Alta de legajo                              |
| `profesional.editar`   | Editar legajo y cambiar habilitación        |
| `documento.leer`       | Ver documentación presentada y faltantes    |
| `documento.registrar`  | Registrar o editar documentación presentada |
| `documento.presentar`  | Presentar documentación propia              |
| `credencial.leer`      | Ver credencial y datos de impresión         |
| `credencial.emitir`    | Emitir o revocar credencial                 |
| `credencial.verificar` | Verificación pública del token del QR       |
| `padron.leer`          | Padrón público de habilitados               |
| `importacion.simular`  | Importación de legajos en simulación        |
| `importacion.aplicar`  | Aplicar importación con resoluciones        |
| `documento.revisar`    | Aprobar u observar documentación presentada |
| `formacion.validar`    | Validar cursos y especializaciones          |
| `panel.leer`           | Indicadores del panel de inicio             |
| `profesional.exportar` | Exportar legajos a CSV                      |

### Etapa 2 — agenda de turnos

| Permiso                 | Acción                                                                |
| ----------------------- | --------------------------------------------------------------------- |
| `agenda.leer`           | Ver agenda y quién reservó                                            |
| `agenda.configurar`     | Horarios y bloqueos propios                                           |
| `turno.reservar`        | Reservar turno (público con DNI o paciente)                           |
| `turno.leer`            | Ver turnos e historial por paciente                                   |
| `turno.cancelar`        | Cancelar o reprogramar                                                |
| `turno.confirmar`       | Confirmar desde el recordatorio                                       |
| `disponibilidad.leer`   | Consultar disponibilidad y profesionales con agenda (público)         |
| `integracion.conectar`  | Conectar, ver estado, reconectar o desconectar Google Calendar propio |
| `tipo_turno.configurar` | Tipos de turno y duraciones propios                                   |
| `paciente.validar`      | Validar un usuario paciente y emitir su código de acceso único        |

### Etapa 3 — portal público

| Permiso                             | Acción                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `contenido.leer`                    | Leer contenidos publicados (público)                                   |
| `contenido.gestionar`               | Crear, editar y administrar cursos, eventos, autoridades y legislación |
| `contenido.publicar`                | Publicar o despublicar                                                 |
| `solicitud_matriculacion.registrar` | Solicitud pública de matriculación de recién egresados                 |
| `solicitud_matriculacion.leer`      | Ver solicitudes de matriculación                                       |
| `solicitud_matriculacion.resolver`  | Aprobar, observar o rechazar una solicitud de matriculación            |
| `sugerencia.registrar`              | Enviar una queja o sugerencia                                          |
| `sugerencia.leer`                   | Ver quejas y sugerencias                                               |
| `sugerencia.gestionar`              | Cambiar estado y responder quejas y sugerencias                        |

### Etapa 4 — historia clínica

| Permiso                    | Acción                                                               |
| -------------------------- | -------------------------------------------------------------------- |
| `paciente.leer`            | Buscar y ver pacientes (datos de contacto, sin clínica)              |
| `paciente.crear`           | Crear ficha de paciente                                              |
| `historia.leer`            | Leer historia clínica                                                |
| `historia.escribir`        | Crear y escribir entradas de historia clínica                        |
| `ficha.escribir`           | Marcar la ficha gráfica / mapa corporal                              |
| `consentimiento.registrar` | Registrar un consentimiento firmado                                  |
| `consentimiento.revocar`   | Revocar un consentimiento                                            |
| `historia.exportar`        | Exportar o imprimir la historia según el layout de la versión        |
| `plantilla_hc.leer`        | Leer la definición de una versión de plantilla                       |
| `plantilla_hc.administrar` | Crear y editar versiones en borrador                                 |
| `plantilla_hc.publicar`    | Publicar una versión (inmutable)                                     |
| `catalogo_hc.ajustar`      | Ocultar, renombrar, reordenar o agregar ítems de catálogo del tenant |
| `plantilla_hc.base`        | Mantener plantillas y catálogos base de plataforma                   |
| `afeccion_interna.leer`    | Leer el código interno de afecciones del Colegio (catálogo y marcas) |
| `afeccion_interna.marcar`  | Marcar o anular una afección interna en la historia                  |

### Etapa 5 — gestión económica

| Permiso            | Acción                         |
| ------------------ | ------------------------------ |
| `movimiento.crear` | Registrar ingresos y gastos    |
| `movimiento.leer`  | Consultar movimientos y fondos |
| `cuota.leer`       | Ver estado de cuotas           |
| `cuota.gestionar`  | Generar y gestionar cuotas     |

### Etapa 6 — comisión por uso (solo permisos y relaciones; sin funcionalidad)

| Permiso                     | Acción                                                        |
| --------------------------- | ------------------------------------------------------------- |
| `contrato.leer`             | Ver contratos de plataforma de la propia institución          |
| `contrato.crear`            | Crear o editar contratos de plataforma                        |
| `factura.leer`              | Ver facturas mensuales de plataforma de la propia institución |
| `factura.crear`             | Crear o editar facturas de plataforma                         |
| `reporte.leer`              | Reporte entre instituciones                                   |
| `solicitud_alta.crear`      | Crear o anular solicitud de alta de socio de la institución   |
| `solicitud_alta.leer`       | Ver solicitudes de alta de la institución                     |
| `solicitud_alta.aprobar`    | Aprobar o rechazar solicitudes de alta (plataforma)           |
| `auditoria_plataforma.leer` | Leer la auditoría de plataforma                               |

### Etapas futuras (planificadas, después de la etapa 6)

| Permiso                   | Acción                                                      |
| ------------------------- | ----------------------------------------------------------- |
| `integracion_ia.conectar` | Conectar la IA propia del profesional (etapa 7)             |
| `dictado.usar`            | Dictar y revisar el borrador de una entrada (etapa 7)       |
| `especialidad.gestionar`  | Catálogo de especialidades y asignación al legajo (etapa 9) |

La etapa 8 (simulador 3D ampliado) no agrega permisos: usa `historia.leer` y `ficha.escribir` de la etapa 4.

## Matriz por etapa

Columnas: **P** presidencia, **S** secretaria, **T** tesoreria, **AI** administrador_institucion, **Prof** profesional, **Pac** paciente, **AP** administrador_plataforma, **Púb** público.

### Etapa 0 — usuarios, sesión y auditoría

| Acción                                                | P   | S         | T         | AI  | Prof | Pac | AP    | Púb     |
| ----------------------------------------------------- | --- | --------- | --------- | --- | ---- | --- | ----- | ------- |
| Iniciar sesión y leer `/v1/auth/me` (sesion.leer)     | Sí  | Sí        | Sí        | Sí  | Sí   | Sí  | Sí    | No      |
| Leer el tenant actual (tenant.leer)                   | Sí  | Sí        | Sí        | Sí  | Sí   | Sí  | No    | Propio* |
| Registrarse como usuario (usuario.registrar)          | —   | —         | —         | —   | —    | —   | —     | Sí      |
| Ver usuarios de la institución (usuario.leer)         | Sí  | Sí        | No        | Sí  | No   | No  | No    | No      |
| Validar o rechazar registros (usuario.validar)        | No  | Sí        | No        | Sí  | No   | No  | No    | No      |
| Suspender una membresía (usuario.suspender)           | No  | A definir | No        | Sí  | No   | No  | No    | No      |
| Asignar roles (rol.asignar, según conjunto asignable) | No  | Propio**  | No        | Sí  | No   | No  | Sí*** | No      |
| Retirar roles (rol.retirar)                           | No  | Propio**  | No        | Sí  | No   | No  | Sí*** | No      |
| Designar personal administrativo (designacion.*)      | No  | No        | No        | Sí  | No   | No  | No    | No      |
| Leer la auditoría del tenant (auditoria.leer)         | Sí  | No**      | A definir | Sí  | No   | No  | No    | No      |

\* El público resuelve el tenant por slug en las rutas públicas; no es un permiso autenticado.
\** Secretaría asigna y retira **solo** `profesional` y `paciente`, y nunca sobre sí misma.
\*** `administrador_plataforma` asigna y retira solo `administrador_institucion`; la asignación del propio `administrador_plataforma` queda **A definir** (se resuelve al aprobar la etapa 6, como anota la spec).

⁴ Decisión de la reunión del 2026-12-13: secretaría no ve auditorías (acceso mínimo por rol).

**No escalamiento (RN-0.R9 del anexo):** nadie se asigna ni se retira roles a sí mismo; un rol fuera del conjunto asignable devuelve `403 ROL_NO_ASIGNABLE`.

| Quién asigna                | Roles que puede asignar o retirar                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `administrador_plataforma`  | `administrador_institucion`                                                                     |
| `administrador_institucion` | `presidencia`, `secretaria`, `tesoreria`, `profesional`, `paciente` y designaciones de personal |
| `secretaria`                | `profesional`, `paciente`                                                                       |

### Etapa 1 — legajos y credencial

| Acción                                                  | P   | S   | T         | AI        | Prof   | Pac | AP  | Púb |
| ------------------------------------------------------- | --- | --- | --------- | --------- | ------ | --- | --- | --- |
| Listar y ver legajos (profesional.leer)                 | Sí  | Sí  | Sí        | A definir | Propio | No  | No  | No  |
| Alta de legajo (profesional.crear)                      | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Editar legajo y habilitación (profesional.editar)       | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Ver documentación y faltantes (documento.leer)          | Sí  | Sí  | Sí        | A definir | Propio | No  | No  | No  |
| Registrar/editar documentación (documento.registrar)    | Sí  | Sí  | Sí        | A definir | No     | No  | No  | No  |
| Presentar documentación propia (documento.presentar)    | No  | No  | No        | No        | Propio | No  | No  | No  |
| Emitir o revocar credencial (credencial.emitir)         | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Ver credenciales y datos de impresión (credencial.leer) | Sí  | Sí  | No        | Sí        | Propio | No  | No  | No  |
| Verificar QR (credencial.verificar)                     | Sí  | Sí  | Sí        | Sí        | Sí     | Sí  | No  | Sí  |
| Ver el padrón de habilitados (padron.leer)              | Sí  | Sí  | Sí        | Sí        | Sí     | Sí  | No  | Sí  |
| Importación en simulación (importacion.simular)         | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Aplicar importación (importacion.aplicar)               | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Revisar documentación presentada (documento.revisar)    | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Validar cursos y especializaciones (formacion.validar)  | Sí  | Sí  | No        | A definir | No     | No  | No  | No  |
| Ver el panel de inicio (panel.leer)                     | Sí  | Sí  | A definir | A definir | No     | No  | No  | No  |
| Exportar legajos a CSV (profesional.exportar)           | Sí  | Sí  | A definir | A definir | No     | No  | No  | No  |

La spec de etapa 1 da a tesorería la documentación (registrar y editar) y los faltantes, pero **no** el alta de legajo ni la emisión de credencial: la matriz sigue a la spec. `administrador_institucion` no aparece en la operativa general de la etapa 1 y sigue **A definir** (= denegado) allí; por decisión posterior para habilitar la galería interna de credenciales tiene `credencial.leer` en **Sí**, solo lectura.

### Etapa 2 — agenda de turnos

| Acción                                                         | P         | S         | T         | AI        | Prof      | Pac    | AP  | Púb |
| -------------------------------------------------------------- | --------- | --------- | --------- | --------- | --------- | ------ | --- | --- |
| Configurar horarios y bloqueos (agenda.configurar)             | A definir | A definir | A definir | A definir | Propio    | No     | No  | No  |
| Ver la agenda y quién reservó (agenda.leer)                    | A definir | A definir | A definir | A definir | Propio    | Propio | No  | No  |
| Listar profesionales y disponibilidad (disponibilidad.leer)    | Sí        | Sí        | Sí        | Sí        | Sí        | Sí     | No  | Sí  |
| Reservar turno (turno.reservar)                                | A definir | A definir | A definir | A definir | A definir | Sí     | No  | Sí* |
| Ver turnos e historial por paciente (turno.leer)               | A definir | A definir | A definir | A definir | Propio    | Propio | No  | No  |
| Cancelar o reprogramar (turno.cancelar)                        | No        | A definir | A definir | No        | Propio    | Propio | No  | No  |
| Confirmar desde el recordatorio (turno.confirmar)              | No        | No        | No        | No        | No        | Propio | No  | No  |
| Conectar o desconectar Google Calendar (integracion.conectar)  | No        | No        | No        | No        | Propio    | No     | No  | No  |
| Configurar tipos de turno propios (tipo_turno.configurar)      | No        | No        | No        | No        | Propio    | No     | No  | No  |
| Validar pacientes y emitir código de acceso (paciente.validar) | A definir | A definir | A definir | A definir | A definir | No     | No  | No  |

\* La reserva pública es con DNI y no exige cuenta (criterio de la etapa 2); la ruta es pública y acotada por rate limit. Si secretaría carga turnos en nombre de otra persona está abierto (PA-2.8): las celdas administrativas quedan **A definir** como manda la spec.

### Etapa 3 — portal público

| Acción                                                          | P   | S         | T         | AI        | Prof | Pac       | AP  | Púb       |
| --------------------------------------------------------------- | --- | --------- | --------- | --------- | ---- | --------- | --- | --------- |
| Leer contenidos publicados (contenido.leer)                     | Sí  | Sí        | Sí        | Sí        | Sí   | Sí        | No  | Sí        |
| Gestionar contenidos (contenido.gestionar)                      | Sí  | Sí        | A definir | A definir | No   | No        | No  | No        |
| Publicar o despublicar (contenido.publicar)                     | Sí  | Sí        | A definir | A definir | No   | No        | No  | No        |
| Solicitar matriculación (solicitud_matriculacion.registrar)     | No  | No        | No        | No        | No   | No        | No  | Sí        |
| Ver solicitudes de matriculación (solicitud_matriculacion.leer) | Sí  | Sí        | No        | A definir | No   | No        | No  | No        |
| Resolver solicitudes (solicitud_matriculacion.resolver)         | Sí  | Sí        | No        | A definir | No   | No        | No  | No        |
| Enviar una queja o sugerencia (sugerencia.registrar)            | No  | No        | No        | No        | Sí   | A definir | No  | A definir |
| Ver quejas y sugerencias (sugerencia.leer)                      | Sí  | A definir | A definir | A definir | No   | No        | No  | No        |
| Gestionar quejas y sugerencias (sugerencia.gestionar)           | Sí  | A definir | A definir | A definir | No   | No        | No  | No        |

### Etapa 4 — historia clínica

| Acción                                                      | P   | S   | T   | AI            | Prof    | Pac       | AP  | Púb |
| ----------------------------------------------------------- | --- | --- | --- | ------------- | ------- | --------- | --- | --- |
| Buscar y ver pacientes (paciente.leer)                      | No  | No  | No  | No            | Propio  | No        | No  | No  |
| Crear paciente (paciente.crear)                             | No  | No  | No  | No            | Sí      | No        | No  | No  |
| Leer historia clínica (historia.leer)                       | No  | No  | No  | No            | Propio  | A definir | No  | No  |
| Escribir historia (historia.escribir)                       | No  | No  | No  | No            | Propio  | No        | No  | No  |
| Marcar ficha gráfica (ficha.escribir)                       | No  | No  | No  | No            | Propio  | No        | No  | No  |
| Registrar consentimiento (consentimiento.registrar)         | No  | No  | No  | No            | Propio  | No        | No  | No  |
| Revocar consentimiento (consentimiento.revocar)             | No  | No  | No  | No            | Propio  | A definir | No  | No  |
| Exportar o imprimir la historia (historia.exportar)         | No  | No  | No  | No            | Propio  | A definir | No  | No  |
| Leer definiciones de plantilla (plantilla_hc.leer)          | No  | No  | No  | Sí            | Sí      | No        | Sí  | No  |
| Editar plantillas en borrador (plantilla_hc.administrar)    | No  | No  | No  | Sí            | No      | No        | No  | No  |
| Publicar una versión de plantilla (plantilla_hc.publicar)   | No  | No  | No  | Sí            | No      | No        | No  | No  |
| Ajustar catálogos clínicos del tenant (catalogo_hc.ajustar) | No  | No  | No  | Sí            | No      | No        | No  | No  |
| Mantener plantillas y catálogos base (plantilla_hc.base)    | No  | No  | No  | No            | No      | No        | Sí  | No  |
| Leer código interno de afecciones (afeccion_interna.leer)   | No  | No  | No  | Solo catálogo | Propio* | No        | No  | No  |
| Marcar o anular afección interna (afeccion_interna.marcar)  | No  | No  | No  | No            | Propio  | No        | No  | No  |

\* Profesional miembro activo del Colegio: membresía validada y legajo propio vinculado. **Paciente = No y público = No, decidido por Samuel el 2026-12-09** («los códigos son solo para los profesionales»). Ver [anexo C](specs/etapa-4-anexo-c-codigo-interno-afecciones.md).

`administrador_institucion` configura plantillas y catálogos **sin acceso a datos clínicos**: esos permisos no devuelven respuestas de pacientes. El acceso del `paciente` a su propia historia (titularidad, Ley 26.529) queda **A definir** = denegado. Ver [anexo B](specs/etapa-4-anexo-b-plantillas-configurables.md).

La historia clínica está en **No** para todos los roles administrativos porque el criterio de aceptación dice que solo el profesional autorizado accede a la de sus pacientes, y la capa de filtrado de campos garantiza que **ningún rol administrativo recibe datos clínicos** aunque comparta endpoint (por ejemplo, un listado de pacientes). Si tesorería o secretaría llegaran a tener un acceso de auditoría, es una decisión nueva.

### Etapa 5 — gestión económica

| Acción                                           | P         | S         | T   | AI        | Prof | Pac | AP  | Púb |
| ------------------------------------------------ | --------- | --------- | --- | --------- | ---- | --- | --- | --- |
| Registrar movimientos (movimiento.crear)         | A definir | A definir | Sí  | A definir | No   | No  | No  | No  |
| Consultar movimientos y fondos (movimiento.leer) | A definir | A definir | Sí  | A definir | No   | No  | No  | No  |
| Ver estado de cuotas (cuota.leer)                | A definir | A definir | Sí  | A definir | No*  | No  | No  | No  |
| Gestionar cuotas (cuota.gestionar)               | A definir | A definir | Sí  | A definir | No   | No  | No  | No  |

\* La spec de etapa 5 niega al profesional incluso su propia cuota (pregunta existente): la matriz sigue a la spec.

### Etapa 6 — comisión por uso (solo permisos y relaciones de datos; sin funcionalidad)

| Acción                                                   | P   | S   | T   | AI  | Prof | Pac | AP  | Púb |
| -------------------------------------------------------- | --- | --- | --- | --- | ---- | --- | --- | --- |
| Ver contratos de su institución (contrato.leer)          | Sí  | Sí  | Sí  | Sí  | No   | No  | Sí  | No  |
| Crear/editar contratos de plataforma (contrato.crear)    | No  | No  | No  | No  | No   | No  | Sí  | No  |
| Ver facturas de su institución (factura.leer)            | Sí  | Sí  | Sí  | Sí  | No   | No  | Sí  | No  |
| Crear/editar facturas de plataforma (factura.crear)      | No  | No  | No  | No  | No   | No  | Sí  | No  |
| Reporte entre instituciones (reporte.leer)               | No  | No  | No  | No  | No   | No  | Sí  | No  |
| Crear/anular solicitud de alta (solicitud_alta.crear)    | No  | No  | No  | Sí  | No   | No  | No  | No  |
| Ver solicitudes de su institución (solicitud_alta.leer)  | No  | No  | No  | Sí  | No   | No  | Sí  | No  |
| Aprobar/rechazar solicitudes (solicitud_alta.aprobar)    | No  | No  | No  | No  | No   | No  | Sí  | No  |
| Validar registros de usuario (usuario.validar)           | No  | Sí  | No  | Sí  | No   | No  | No  | No  |
| Designar personal (designacion.*)                        | No  | No  | No  | Sí  | No   | No  | No  | No  |
| Leer auditoría de plataforma (auditoria_plataforma.leer) | No  | No  | No  | No  | No   | No  | Sí  | No  |

Las lecturas del tenant son solo lectura, bajo la RLS del tenant y auditadas. Los intentos de roles no autorizados reciben `403 SIN_PERMISO` sin revelar si el recurso existe. Esta tabla reproduce la sección 3.2 de la spec de etapa 6 con el rol `comision` eliminado; no agrega funcionalidad de etapa 6.

### Etapas futuras (planificadas, después de la etapa 6; sin funcionalidad hasta su aprobación)

| Acción                                                     | P   | S   | T   | AI        | Prof   | Pac | AP  | Púb |
| ---------------------------------------------------------- | --- | --- | --- | --------- | ------ | --- | --- | --- |
| Conectar la IA propia (integracion_ia.conectar, etapa 7)   | No  | No  | No  | No        | Propio | No  | No  | No  |
| Dictar y revisar borradores (dictado.usar, etapa 7)        | No  | No  | No  | No        | Propio | No  | No  | No  |
| Gestionar especialidades (especialidad.gestionar, etapa 9) | Sí  | Sí  | No  | A definir | No     | No  | No  | No  |

La etapa 8 (simulador 3D ampliado) no agrega permisos: usa los de la etapa 4. Las quejas y sugerencias (etapa 3) son visibles solo para presidencia y los roles que la comisión directiva defina (PA-3.15).

## Filtrado de campos (capa 3)

Independiente de los permisos de fila:

- **DNI y datos personales** solo para roles autorizados por el permiso del endpoint; en respuestas a profesional o paciente con alcance Propio se enmascaran los datos de terceros.
- **Datos clínicos** (historia, ficha, notas): nunca para presidencia, secretaria, tesoreria ni administrador_institucion, en ningún endpoint, aunque el permiso de fila exista.
- Las respuestas públicas (padrón, verificación de credencial) no incluyen DNI ni datos de contacto.

## Qué hace la base hoy

- Aísla por tenant a `app_user` con RLS habilitada y forzada.
- En historia clínica, entradas y fichas exige además el profesional del contexto.
- No distingue presidencia de tesorería: eso lo hace el guard con `@RequierePermiso` y después se baja a RLS con `app.tiene_permiso`.
- `app_user` no puede insertar tenants ni membresías, ni modificar o borrar movimientos, ni borrar historias.

El guard ya está implementado y los endpoints de las etapas 0, 1 y 3 aplican estas filas en HTTP. Los endpoints de etapas aún no implementadas (2, 4, 5 y 6) responden 501 sin mirar el rol.

## Rol de plataforma (etapa 6, planificada)

`administrador_plataforma` vive en `roles_plataforma` (sin `tenant_id`, fuera de `membresias`), consultada con `app.es_administrador_plataforma()` SECURITY DEFINER en el schema `app`. Sus acciones se auditan en `auditoria_plataforma` (PA-6.8). No tiene acceso al negocio de los tenants: legajos, agenda, historias y finanzas son **No** para este rol, por minimización de datos. Ver [spec etapa 6](specs/etapa-6-comision-por-uso.md).

`administrador_institucion` valida el registro de los usuarios junto con `secretaria` (solo los validados cuentan como activos para la comisión por uso), designa directamente al personal administrativo de su institución sin solicitud ni aprobación de plataforma, y ve los contratos y facturas de su institución en solo lectura auditada (confirmado por el responsable el 2026-12-08).
