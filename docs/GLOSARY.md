# Glosario

Términos del dominio y de esta base. Los códigos de la base van sin acento y en minúscula.

## Del Colegio y de la atención

**Bloqueo.** Intervalo en el que un profesional no atiende. Ocupa la agenda igual que un turno y por eso no se puede reservar encima.

**Cancelado.** Estado de un turno que ya no ocupa el hueco. La fila del turno se conserva.

**Chatbot.** Conversación por WhatsApp para pedir turnos, pedida en la etapa 2. No hay guion definido.

**Colegio.** Tenant de tipo `colegio`. El primero previsto es el Colegio de Podólogos de la Provincia de Jujuy.

**Comisión.** 2026-12-09: Se elimina el rol `comision` por decisión del responsable. Roles finales: presidencia, secretaria, tesoreria, administrador_institucion, profesional, paciente, administrador_plataforma y público.

**Confirmado.** El paciente aceptó el turno. En la referencia, el botón del recordatorio se llama Confirmo. El mapeo exacto al estado está descrito en el módulo de turnos y todavía se confirma con el Colegio.

**Credencial.** Identificación del matriculado con un QR. El QR lleva un token opaco, no la matrícula.

**Cuota.** Obligación de un matriculado en un período (etapa 5). No confundir con la comisión por uso de la etapa 6. El valor y el formato del período no están definidos. `monto` puede ser nulo.

**DNI.** Documento con el que el paciente pide el turno, según la propuesta. La columna admite otro `documento_tipo`.

**Ficha gráfica.** Registro de la zona afectada en el pie, en la línea de la ficha que usan los odontólogos. El catálogo de zonas no existe todavía. En la base es `fichas_graficas.zona`.

**Habilitado.** Matriculado que el Colegio considera en condiciones de ejercer. Valores: `habilitado`, `no_habilitado`, `pendiente`. Solo `habilitado` entra al padrón público y hace que la verificación del QR responda que sí.

**Historia clínica.** Registro de la atención de un paciente. En este schema hay una por paciente y profesional del tenant. Si debe ser compartida entre profesionales, la regla cambia.

**Horario.** Franja semanal en la que un profesional atiende. `dia_semana` 1 es lunes y 7 es domingo. No ocupa la agenda por sí solo: Libre se calcula.

**Legajo.** Expediente digital del matriculado: identidad, matrícula, habilitación y documentos. Los campos sueltos que todavía no se conocen van en `profesionales.datos`.

**Libre.** Hueco que se puede reservar. No es una fila: es horario menos ocupaciones.

**Matrícula.** Identificador del profesional dentro del Colegio. Única por tenant.

**Matriculado.** Profesional inscripto. Código de rol, cuando tiene cuenta: `profesional`. «Matriculado» es palabra de interfaz y de dominio, no un código de rol: en la base, la API y el frontend el código es `profesional`.

**Nuevo.** Estado inicial de un turno recién reservado. Cómo se distingue de Reservado no está cerrado.

**Ocupación.** Fila de `ocupaciones_agenda` que impide otro turno o bloqueo en el mismo intervalo.

**Paciente.** Persona que saca turno. Muchos son adultos mayores y a veces reserva un familiar. Código de rol, si tiene cuenta: `paciente`. La reserva por DNI no exige que ya tenga usuario.

**Padrón.** Listado de matriculados habilitados que puede consultar el público. Sale de la vista `padron_publico`.

**Presidencia.** Autoridad del Colegio. Código: `presidencia`.

**Prontuario.** Documentación que el Colegio pide, en la práctica una vez por año. Qué piezas lo componen sale de las planillas del Colegio, que todavía no están en el repo.

**Público.** Cualquier persona sin sesión. Verifica un QR, mira el padrón, autoridades, legislación y capacitaciones. No tiene fila en `membresias`.

**Reservado.** Estado de turno previsto en la referencia de producto. La diferencia con Nuevo está abierta. Mientras tanto, también ocupa el hueco.

**Secretaría.** Quien actualiza contenidos y opera el Colegio junto con las autoridades. Código: `secretaria`.

**Servicio.** Tenant de tipo `servicio`: un prestador que no es un colegio, si más adelante se suma uno.

**Tesorería.** Quien lleva fondos, recaudación, gastos y, en la etapa 5, el estado de las cuotas. También accede a legajos según la propuesta. Código: `tesoreria`.

**Turno.** Reserva de un paciente con un profesional, con inicio y fin. No puede solaparse con otra ocupación activa de ese profesional.

## De la plataforma

**app_metadata.** Datos de autorización que solo escribe el servidor de Auth. Si algún claim viaja en el JWT, va acá, nunca en `user_metadata`. Puede quedar desactualizado hasta renovar el token.

**app_user.** Rol de Postgres con el que corre la API. No saltea RLS.

**Bitácora.** Sección de [CEREBRO.md](CEREBRO.md) donde cada sesión deja una entrada corta.

**Administrador de plataforma.** Rol propuesto (código `administrador_plataforma`) fuera de la RLS por tenant y fuera de `membresias`. Consulta el reporte de comisión por uso entre instituciones y es el único que crea y edita contratos y facturas de plataforma de la etapa 6. Se identifica con roles en la base de datos: tabla `roles_plataforma` (planificada), sin `tenant_id`, fuera de `membresias`. Sus acciones se auditan en `auditoria_plataforma`. Hoy no existe. Ver [spec etapa 6](specs/etapa-6-comision-por-uso.md).

**Comisión por uso.** Etapa 6, planificada. Suscripción de plataforma por asociado activo, cobrada a cada institución (tenant) mediante un contrato semestral o anual y facturas mensuales con una línea por asociado activo del mes. Se cobra por Mercado Pago, con destino a la cuenta del responsable (integración planificada). Es distinta de la cuota del Colegio (etapa 5): la paga el tenant al desarrollador de la plataforma. Sin valores en el repositorio.

**Usuario activo.** Para la comisión por uso (etapa 6), cada usuario que tiene acceso al sistema y está validado por la institución a la que pertenece. La validación del registro la hace `administrador_institucion` (planificado) o `secretaria`, y queda en `validaciones_registro_usuario` con quién, con qué rol y cuándo. Para contar y facturar también hace falta una solicitud de alta de socio aprobada (2026-12-08); ver **Socio activo**. Se cuenta en la corrida de conteo de los días 1 a 7 de cada mes.

**Administrador de la institución.** Rol de tenant planificado (código `administrador_institucion`) en `membresias`. Valida el registro de los usuarios de su institución, junto con `secretaria`. También ve los contratos y las facturas de su institución, en solo lectura y auditado, y pide altas de socios que resuelve `administrador_plataforma`. También designa directamente al personal administrativo de su institución. Distinto de `administrador_plataforma`.

**Auditoría de plataforma.** Tabla planificada `auditoria_plataforma`, con la misma estructura que `auditoria`, `tenant_id` opcional y `alcance` (`plataforma` o `tenant`). Registra las acciones del administrador de la plataforma sin cambiar `auditoria`, que exige `tenant_id NOT NULL`.

**Contrato de plataforma.** Etapa 6, planificada. Acuerdo semestral o anual entre el responsable y una institución, con vigencia y un monto mensual por asociado como campo configurable. Lo crea y edita solo `administrador_plataforma`; presidencia, secretaría, tesorería y el administrador de la institución lo ven en solo lectura.

**Factura de plataforma.** Etapa 6, planificada. Factura mensual emitida bajo un contrato de plataforma, con una línea por cada asociado activo del mes (foto del mes). Distinta de las cuotas del Colegio (etapa 5).

**Socio activo.** Etapa 6, planificada. Socio de la institución con acceso al sistema, validación vigente de su institución y solicitud de alta de socio aprobada. Es lo que se cuenta y se factura.

**Personal administrativo.** Usuarios de una institución con roles de personal, por ejemplo `secretaria` o `tesoreria`, designados directamente por `administrador_institucion`, sin solicitud de alta ni aprobación de plataforma. No cuentan como socios activos ni se facturan, salvo que la persona también sea socia: en ese caso pasa por la solicitud de alta normal (2026-12-08).

**Solicitud de alta de socio.** Etapa 6, planificada. Pedido de `administrador_institucion` para agregar un socio al sistema o al contrato, que `administrador_plataforma` aprueba o rechaza respetando las fechas acordadas (vigencia del contrato, ventana de conteo de los días 1 a 7 y día de corte de las altas fuera de fecha, `dia_corte_altas`, por defecto 15). El socio obtiene acceso al aprobarse. Tabla planificada `solicitudes_alta_socio`.

**Membresía.** Vínculo entre un `user_id` de Auth, un tenant y un rol.

**RLS.** Row Level Security. Postgres filtra las filas según la política, además de lo que haga la API. En esta base la política compara `tenant_id` con `app.current_tenant_id()`.

**service_role.** Clave de Supabase que saltea RLS. No se usa en esta API ni en el frontend.

**Tenant.** Institución dentro de la plataforma. Toda fila de negocio lleva `tenant_id`.

**user_metadata.** Datos que el usuario puede editar en Supabase. No se usan para autorizar.

**Auditoría global.** Registro append-only de toda acción del sistema en `auditoria`: acción `recurso.accion`, usuario, hora con zona, IP, resultado. No guarda datos personales ni clínicos. Ver [ADR 0013](adr/0013-auditoria-global.md).

**Borrado lógico.** Eliminar marca la fila con `eliminado_en`, `eliminado_por` y un motivo opcional; la fila no se borra y se puede restaurar. Ver [ADR 0014](adr/0014-borrado-logico.md).

**Permiso.** Código `recurso.accion` que un rol tiene con alcance total o propio. Sin fila, denegado. Ver [roles y permisos](roles-y-permisos.md).

**Plantilla de historia clínica.** Definición versionada de secciones y campos que cada institución adapta. Una versión publicada no cambia. Ver [anexo B de la etapa 4](specs/etapa-4-anexo-b-plantillas-configurables.md).

**Código interno de afecciones.** Simbología propia del Colegio de Podólogos: 30 códigos numéricos estables con su símbolo, que el profesional marca en el mapa del pie. Complementa al CIE-10. Solo para profesionales: el paciente y el público nunca lo ven (decisión del 2026-12-09). Ver [ADR 0016](adr/0016-codigo-interno-de-afecciones.md).
